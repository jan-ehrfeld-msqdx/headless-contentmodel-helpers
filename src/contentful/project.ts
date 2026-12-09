import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Where the consuming project keeps its content model. Paths are resolved against the working
 * directory (the project root), never against this package.
 *
 * `CONTENTFUL_MODEL_DIR` (default `src/contentful`) must contain:
 * - `registry.ts`: `export const registry` (the code-defined content types)
 * - `content-model/fields.ts`: `export const toContentful`
 * - `tooling/diff.ts`: `diffContentTypes`, `formatDiff`, `hasDrift`, `hasErrors`, `mergeControls`, `mergeForPush`
 * - `tooling/validate.ts`: `dependencyOrder`, `validateRegistry`
 */
export const projectRoot = process.cwd();

export const modelDir = resolve(projectRoot, process.env.CONTENTFUL_MODEL_DIR ?? "src/contentful");

export const typesDir = process.env.CONTENTFUL_TYPES_DIR ?? "src/contentful/types";

export interface RemoteContentType {
  sys: { id: string };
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
  types: { id: string; status: string; changes: unknown[] }[];
  [key: string]: unknown;
}

export interface ModelRegistryEntry {
  id: string;
}

export interface ContentfulModel {
  registry: ModelRegistryEntry[];
  toContentful: (entry: ModelRegistryEntry) => ContentTypeDraft;
  diffContentTypes: (
    local: ContentTypeDraft[],
    remote: RemoteContentType[],
    controls: RemoteControls,
  ) => DiffResult;
  formatDiff: (result: DiffResult) => string[];
  hasDrift: (result: DiffResult) => boolean;
  hasErrors: (result: DiffResult) => boolean;
  mergeControls: (
    remote: RemoteControl[],
    local: RemoteControl[],
  ) => { controls: RemoteControl[]; changed: boolean };
  mergeForPush: (local: ContentTypeDraft, remote: RemoteContentType | undefined) => object;
  dependencyOrder: (registry: ModelRegistryEntry[]) => ModelRegistryEntry[];
  validateRegistry: (registry: ModelRegistryEntry[]) => string[];
}

const load = <T>(file: string): Promise<T> =>
  import(pathToFileURL(join(modelDir, file)).href) as Promise<T>;

export const loadModel = async (): Promise<ContentfulModel> => {
  const [{ registry }, { toContentful }, diff, validate] = await Promise.all([
    load<Pick<ContentfulModel, "registry">>("registry.ts"),
    load<Pick<ContentfulModel, "toContentful">>("content-model/fields.ts"),
    load<
      Pick<
        ContentfulModel,
        | "diffContentTypes"
        | "formatDiff"
        | "hasDrift"
        | "hasErrors"
        | "mergeControls"
        | "mergeForPush"
      >
    >("tooling/diff.ts"),
    load<Pick<ContentfulModel, "dependencyOrder" | "validateRegistry">>("tooling/validate.ts"),
  ]);
  return { registry, toContentful, ...diff, ...validate };
};
