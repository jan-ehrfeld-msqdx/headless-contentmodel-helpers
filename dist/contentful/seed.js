#!/usr/bin/env node
// Seeds demo content for every content type in the project's seed definition (`seed.ts` in
// CONTENTFUL_MODEL_DIR). All seeded entries and assets carry the seed tag; each run first deletes
// everything with that tag and then recreates it. Content types are owned by the code: run the
// contentful push script first.
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { managementClient } from "./client.js";
import { loadSeedModule, projectRoot } from "./project.js";
const { loadSeed, seedTag } = await loadSeedModule();
const client = managementClient();
const isNotFound = (err) => err?.name === 'NotFound' ||
    String(err?.message ?? '').includes('"status": 404');
async function getOrNull(fn) {
    try {
        return await fn();
    }
    catch (err) {
        if (isNotFound(err))
            return null;
        throw err;
    }
}
async function ensureTag() {
    if (await getOrNull(() => client.tag.get({ tagId: seedTag })))
        return;
    await client.tag.createWithId({ tagId: seedTag }, { name: seedTag, sys: { visibility: 'public' } });
    console.log(`created tag ${seedTag}`);
}
async function removeAll(resource, getMany, unpublish, remove) {
    const query = { 'metadata.tags.sys.id[in]': seedTag, limit: 100 };
    for (;;) {
        const { items } = await getMany({ query });
        if (!items.length)
            return;
        for (const item of items) {
            const params = { [`${resource}Id`]: item.sys.id };
            const current = item.sys.publishedVersion ? await unpublish(params) : item;
            await remove(params, current);
            console.log(`deleted ${resource} ${item.sys.id}`);
        }
    }
}
async function removeById(resource, get, unpublish, remove, ids) {
    for (const id of ids) {
        const params = { [`${resource}Id`]: id };
        const item = await getOrNull(() => get(params));
        if (!item)
            continue;
        const current = item.sys.publishedVersion ? await unpublish(params) : item;
        await remove(params, current);
        console.log(`deleted ${resource} ${id}`);
    }
}
async function main() {
    const { assets, entries } = await loadSeed();
    const locales = await client.locale.getMany({});
    const locale = locales.items.find((l) => l.default)?.code ?? 'en-US';
    const loc = (value) => ({ [locale]: value });
    const entryLink = (id) => ({ sys: { type: 'Link', linkType: 'Entry', id } });
    const assetLink = (id) => ({ sys: { type: 'Link', linkType: 'Asset', id } });
    const metadata = {
        tags: [{ sys: { type: 'Link', linkType: 'Tag', id: seedTag } }],
    };
    const { items: types } = await client.contentType.getMany({ query: { limit: 1000 } });
    const published = new Set(types.filter((t) => t.sys.publishedVersion).map((t) => t.sys.id));
    const missing = [...new Set(entries.map((e) => e.type))].filter((t) => !published.has(t));
    if (missing.length) {
        console.error(`Missing content types: ${missing.join(', ')}. Run the contentful push script first.`);
        process.exit(1);
    }
    await ensureTag();
    // Entries first, they reference the assets.
    await removeAll('entry', (p) => client.entry.getMany(p), (p) => client.entry.unpublish(p), (p) => client.entry.delete(p));
    await removeAll('asset', (p) => client.asset.getMany(p), (p) => client.asset.unpublish(p), (p) => client.asset.delete(p));
    // Leftovers from runs that failed before the tag was set.
    await removeById('entry', (p) => client.entry.get(p), (p) => client.entry.unpublish(p), (p) => client.entry.delete(p), entries.map((e) => e.id));
    await removeById('asset', (p) => client.asset.get(p), (p) => client.asset.unpublish(p), (p) => client.asset.delete(p), assets.map((a) => a.id));
    for (const { id, title, description, file, contentType } of assets) {
        const upload = await client.upload.create({}, { file: (await readFile(resolve(projectRoot, file))) });
        const created = await client.asset.createWithId({ assetId: id }, {
            metadata,
            fields: {
                title: loc(title),
                description: loc(description),
                file: loc({
                    contentType,
                    fileName: basename(file),
                    uploadFrom: { sys: { type: 'Link', linkType: 'Upload', id: upload.sys.id } },
                }),
            },
        });
        const processed = await client.asset.processForAllLocales({ assetId: id }, created);
        await client.asset.publish({ assetId: id }, processed);
        console.log(`created asset ${id}`);
    }
    for (const { id, type, fields, links = {}, assetLinks = {} } of entries) {
        const localized = Object.fromEntries([
            ...Object.entries(fields).map(([k, v]) => [k, loc(v)]),
            ...Object.entries(links).map(([k, ids]) => [k, loc(ids.map(entryLink))]),
            ...Object.entries(assetLinks).map(([k, assetId]) => [k, loc(assetLink(assetId))]),
        ]);
        const created = await client.entry.createWithId({ contentTypeId: type, entryId: id }, { metadata, fields: localized });
        await client.entry.publish({ entryId: id }, created);
        console.log(`created entry ${id}`);
    }
    console.log('\nDone.');
}
main().catch((err) => {
    console.error(err);
    process.exit(1);
});
