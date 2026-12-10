/**
 * Where the consuming project keeps its content model. Paths are resolved against the working
 * directory (the project root), never against this package.
 *
 * `CONTENTFUL_MODEL_DIR` (default `src/contentful`) must contain:
 * - `registry.ts`: `export const registry` (the code-defined content types)
 * - `content-model/fields.ts`: `export const toContentful`
 * - `tooling/diff.ts`: `diffContentTypes`, `formatDiff`, `hasDrift`, `hasErrors`, `mergeControls`, `mergeForPush`
 * - `tooling/validate.ts`: `dependencyOrder`, `validateRegistry`
 * - `seed.ts` (only for the seed script): `seedTag`, `loadSeed`
 */
export declare const projectRoot: string;
export declare const modelDir: string;
export declare const typesDir: string;
export interface RemoteContentType {
    sys: {
        id: string;
    };
    [key: string]: unknown;
}
export type RemoteControl = Record<string, unknown>;
export type RemoteControls = Map<string, RemoteControl[]>;
export interface ContentTypeDraft {
    id: string;
    controls: RemoteControl[];
    [key: string]: unknown;
}
export interface DiffResult {
    types: {
        id: string;
        status: string;
        changes: unknown[];
    }[];
    [key: string]: unknown;
}
export interface ModelRegistryEntry {
    id: string;
}
export interface ContentfulModel {
    registry: ModelRegistryEntry[];
    toContentful: (entry: ModelRegistryEntry) => ContentTypeDraft;
    diffContentTypes: (local: ContentTypeDraft[], remote: RemoteContentType[], controls: RemoteControls) => DiffResult;
    formatDiff: (result: DiffResult) => string[];
    hasDrift: (result: DiffResult) => boolean;
    hasErrors: (result: DiffResult) => boolean;
    mergeControls: (remote: RemoteControl[], local: RemoteControl[]) => {
        controls: RemoteControl[];
        changed: boolean;
    };
    mergeForPush: (local: ContentTypeDraft, remote: RemoteContentType | undefined) => object;
    dependencyOrder: (registry: ModelRegistryEntry[]) => ModelRegistryEntry[];
    validateRegistry: (registry: ModelRegistryEntry[]) => string[];
}
export interface SeedAsset {
    id: string;
    title: string;
    description: string;
    /** Path relative to the project root. */
    file: string;
    contentType: string;
}
export interface SeedEntry {
    id: string;
    type: string;
    fields: Record<string, unknown>;
    /** Field name -> ids of linked entries. */
    links?: Record<string, string[]>;
    /** Field name -> id of the linked asset. */
    assetLinks?: Record<string, string>;
}
export interface ContentfulSeed {
    seedTag: string;
    loadSeed: () => Promise<{
        assets: SeedAsset[];
        entries: SeedEntry[];
    }>;
}
/** `seed.ts` in `CONTENTFUL_MODEL_DIR`: `export const seedTag`, `export const loadSeed`. */
export declare const loadSeedModule: () => Promise<ContentfulSeed>;
export declare const loadModel: () => Promise<ContentfulModel>;
