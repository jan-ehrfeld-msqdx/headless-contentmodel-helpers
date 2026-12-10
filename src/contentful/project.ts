import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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
export const projectRoot = process.cwd();

export const modelDir = resolve(projectRoot, process.env.CONTENTFUL_MODEL_DIR ?? 'src/contentful');

export const typesDir = process.env.CONTENTFUL_TYPES_DIR ?? 'src/contentful/types';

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
  loadSeed: () => Promise<{ assets: SeedAsset[]; entries: SeedEntry[] }>;
}

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

/** Loads a model file from `modelDir`, exiting with a readable message if it or an export is missing. */
async function load<T>(file: string, exports: string[]): Promise<T> {
  const path = join(modelDir, file);
  const hint = `Set CONTENTFUL_MODEL_DIR to your content model folder (currently ${modelDir}; resolved from ${projectRoot}).`;
  if (!existsSync(modelDir)) {
    return fail(`Content model folder not found: ${modelDir}\n${hint}`);
  }
  if (!existsSync(path)) {
    return fail(`Missing ${file} in ${modelDir}.\nIt must export: ${exports.join(', ')}.\n${hint}`);
  }
  const mod = (await import(pathToFileURL(path).href)) as Record<string, unknown>;
  const absent = exports.filter((name) => mod[name] === undefined);
  if (absent.length) {
    return fail(`${path} does not export: ${absent.join(', ')}.`);
  }
  return mod as T;
}

/** `seed.ts` in `CONTENTFUL_MODEL_DIR`: `export const seedTag`, `export const loadSeed`. */
export const loadSeedModule = (): Promise<ContentfulSeed> =>
  load<ContentfulSeed>('seed.ts', ['seedTag', 'loadSeed']);

export const loadModel = async (): Promise<ContentfulModel> => {
  const [{ registry }, { toContentful }, diff, validate] = await Promise.all([
    load<Pick<ContentfulModel, 'registry'>>('registry.ts', ['registry']),
    load<Pick<ContentfulModel, 'toContentful'>>('content-model/fields.ts', ['toContentful']),
    load<
      Pick<
        ContentfulModel,
        | 'diffContentTypes'
        | 'formatDiff'
        | 'hasDrift'
        | 'hasErrors'
        | 'mergeControls'
        | 'mergeForPush'
      >
    >('tooling/diff.ts', [
      'diffContentTypes',
      'formatDiff',
      'hasDrift',
      'hasErrors',
      'mergeControls',
      'mergeForPush',
    ]),
    load<Pick<ContentfulModel, 'dependencyOrder' | 'validateRegistry'>>('tooling/validate.ts', [
      'dependencyOrder',
      'validateRegistry',
    ]),
  ]);
  return { registry, toContentful, ...diff, ...validate };
};
