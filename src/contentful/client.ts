import { createClient } from "contentful-management";
import type { RemoteContentType, RemoteControl, RemoteControls } from "./project.ts";

export function managementClient() {
  const {
    CONTENTFUL_SPACE_ID: spaceId,
    CONTENTFUL_ENVIRONMENT: environmentId,
    CONTENTFUL_MANAGEMENT_TOKEN: accessToken,
  } = process.env;

  if (!spaceId || !environmentId || !accessToken) {
    console.error(
      "Set CONTENTFUL_SPACE_ID, CONTENTFUL_ENVIRONMENT and CONTENTFUL_MANAGEMENT_TOKEN in .env first.",
    );
    process.exit(1);
  }

  console.log(`Space ${spaceId}, environment ${environmentId}\n`);
  return createClient({ accessToken }, { type: "plain", defaults: { spaceId, environmentId } });
}

export async function fetchRemoteContentTypes(
  client: ReturnType<typeof managementClient>,
): Promise<RemoteContentType[]> {
  const { items } = await client.contentType.getMany({ query: { limit: 1000 } });
  return items as unknown as RemoteContentType[];
}

export async function fetchRemoteControls(
  client: ReturnType<typeof managementClient>,
): Promise<RemoteControls> {
  const { items } = await client.editorInterface.getMany({ query: { limit: 1000 } });
  return new Map(
    items.map((ei) => [ei.sys.contentType.sys.id, (ei.controls ?? []) as unknown as RemoteControl[]]),
  );
}

export const flag = (name: string) => process.argv.includes(`--${name}`);
