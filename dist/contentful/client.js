import { createClient } from "contentful-management";
export function managementClient() {
    const { CONTENTFUL_SPACE_ID: spaceId, CONTENTFUL_ENVIRONMENT: environmentId, CONTENTFUL_MANAGEMENT_TOKEN: accessToken, } = process.env;
    if (!spaceId || !environmentId || !accessToken) {
        console.error("Set CONTENTFUL_SPACE_ID, CONTENTFUL_ENVIRONMENT and CONTENTFUL_MANAGEMENT_TOKEN in .env first.");
        process.exit(1);
    }
    console.log(`Space ${spaceId}, environment ${environmentId}\n`);
    return createClient({ accessToken }, { type: "plain", defaults: { spaceId, environmentId } });
}
export async function fetchRemoteContentTypes(client) {
    const { items } = await client.contentType.getMany({ query: { limit: 1000 } });
    return items;
}
export async function fetchRemoteControls(client) {
    const { items } = await client.editorInterface.getMany({ query: { limit: 1000 } });
    return new Map(items.map((ei) => [ei.sys.contentType.sys.id, (ei.controls ?? [])]));
}
export const flag = (name) => process.argv.includes(`--${name}`);
