import { isDeepStrictEqual as isEqual } from 'node:util';
/** Storyblok treats `''` and `null` equally, so collapse `''` to `null` (recursively). */
const emptyToNull = (value) => {
    if (value === '')
        return null;
    if (Array.isArray(value))
        return value.map(emptyToNull);
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, emptyToNull(v)]));
    }
    return value;
};
/** Drop volatile field keys the Storyblok UI/API adds (`id`, `pos`). */
export const stripField = (field) => {
    const rest = emptyToNull(field);
    delete rest.id;
    delete rest.pos;
    return rest;
};
const normSchema = (schema = {}) => Object.fromEntries(Object.entries(schema).map(([key, field]) => [key, stripField(field)]));
/** Builds a normaliser that reduces a component to its schema-significant, comparable shape. */
export const makeNorm = (groups) => {
    /** Group uuids are space-specific, so compare folders by their name path instead. */
    const folderPath = (uuid) => {
        const group = groups.find((g) => g.uuid === uuid);
        if (!group)
            return null;
        const parent = folderPath(group.parent_uuid);
        return parent ? `${parent}/${group.name}` : group.name;
    };
    return (c) => ({
        name: c.name,
        display_name: c.display_name || null,
        is_root: Boolean(c.is_root),
        is_nestable: Boolean(c.is_nestable),
        color: c.color || null,
        icon: c.icon || null,
        // Storyblok treats null and '' equally; collapse both to null.
        preview_tmpl: c.preview_tmpl || null,
        preview_field: c.preview_field || null,
        folder: c.folder || folderPath(c.component_group_uuid),
        schema: normSchema(c.schema),
        order: Object.entries(c.schema ?? {})
            .sort(([, a], [, b]) => a.pos - b.pos)
            .map(([key]) => key),
    });
};
const COMPONENT_PROPS = [
    'display_name',
    'is_root',
    'is_nestable',
    'color',
    'icon',
    'preview_tmpl',
    'preview_field',
    'folder',
];
/** Render a value for a table cell. */
const fmtValue = (v) => (v === undefined ? 'undefined' : JSON.stringify(v));
const MAX_COL_WIDTH = 60;
/** Break `text` into lines of at most `width` chars, preferring word boundaries. */
const wrapText = (text, width) => {
    const lines = [];
    let remaining = text;
    while (remaining.length > width) {
        const breakAt = remaining.lastIndexOf(' ', width);
        const cut = breakAt > 0 ? breakAt : width;
        lines.push(remaining.slice(0, cut).trimEnd());
        remaining = remaining.slice(cut).trimStart();
    }
    lines.push(remaining);
    return lines;
};
/** Render rows as a plain-text table, wrapping long cells so columns stay side by side. */
export const renderTable = (headers, rows) => {
    const widths = headers.map((h, i) => Math.min(MAX_COL_WIDTH, Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length))));
    const sep = `+${widths.map((w) => '-'.repeat(w + 2)).join('+')}+`;
    const fmtLine = (cols) => `| ${cols.map((c, i) => (c ?? '').padEnd(widths[i] ?? 0)).join(' | ')} |`;
    const fmtRow = (cols) => {
        const wrapped = cols.map((c, i) => wrapText(c ?? '', widths[i] ?? 0));
        const lineCount = Math.max(...wrapped.map((w) => w.length));
        return Array.from({ length: lineCount }, (_, l) => fmtLine(wrapped.map((w) => w[l] ?? ''))).join('\n');
    };
    return [sep, fmtLine(headers), sep, rows.map(fmtRow).join(`\n${sep}\n`), sep].join('\n');
};
/** Schema-significant differences between two normalised components (`c` = left, `s` = right). */
export const fieldDiffs = (c, s) => {
    const diffs = [];
    for (const prop of COMPONENT_PROPS) {
        if (!isEqual(c[prop], s[prop])) {
            diffs.push({
                path: prop,
                code: fmtValue(c[prop]),
                storyblok: fmtValue(s[prop]),
            });
        }
    }
    const fields = [...new Set([...Object.keys(c.schema), ...Object.keys(s.schema)])];
    for (const field of fields) {
        const cf = c.schema[field];
        const sf = s.schema[field];
        if (cf && !sf) {
            diffs.push({
                path: `field ${field}`,
                code: '(present)',
                storyblok: '(missing)',
            });
        }
        else if (!cf && sf) {
            diffs.push({
                path: `field ${field}`,
                code: '(missing)',
                storyblok: '(present)',
            });
        }
        else if (cf && sf && !isEqual(cf, sf)) {
            const keys = [...new Set([...Object.keys(cf), ...Object.keys(sf)])];
            for (const key of keys) {
                if (!isEqual(cf[key], sf[key])) {
                    diffs.push({
                        path: `field ${field}.${key}`,
                        code: fmtValue(cf[key]),
                        storyblok: fmtValue(sf[key]),
                    });
                }
            }
        }
    }
    // Compare only fields present on both sides so a missing field isn't also reported as an order change.
    const common = c.order.filter((f) => s.schema[f]);
    const storyCommon = s.order.filter((f) => c.schema[f]);
    if (!isEqual(common, storyCommon)) {
        diffs.push({
            path: 'field order',
            code: common.join(', '),
            storyblok: storyCommon.join(', '),
        });
    }
    return diffs;
};
