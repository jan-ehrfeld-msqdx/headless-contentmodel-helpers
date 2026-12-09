import type { RemoteContentType, RemoteControls } from "./project.ts";
export declare function managementClient(): import("contentful-management").PlainClientAPI;
export declare function fetchRemoteContentTypes(client: ReturnType<typeof managementClient>): Promise<RemoteContentType[]>;
export declare function fetchRemoteControls(client: ReturnType<typeof managementClient>): Promise<RemoteControls>;
export declare const flag: (name: string) => boolean;
