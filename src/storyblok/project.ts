import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { SbComponent } from './types.ts';

/**
 * Where the consuming project keeps its content model. All paths are resolved against the working
 * directory the script runs in (the project root), never against this package.
 *
 * - `STORYBLOK_SCHEMA_DIR` (default `src/storyblok/schema`) must contain `codeComponents.ts`
 *   (exports `codeComponents`), `components.ts` (exports `codeComponentNames`) and `schema.ts`
 *   (the entry file of `storyblok schema push`, see the README).
 * - `.storyblok/` is where the Storyblok CLI writes its pull output.
 */
export const projectRoot = process.cwd();

export const schemaDir = resolve(
  projectRoot,
  process.env.STORYBLOK_SCHEMA_DIR ?? 'src/storyblok/schema',
);

export const storyblokDir = join(projectRoot, '.storyblok');

/** Entry file as the Storyblok CLI expects it: relative to the project root, forward slashes. */
export const entryFile = relative(projectRoot, join(schemaDir, 'schema.ts')).replaceAll('\\', '/');

const loadSchemaModule = <T>(file: string): Promise<T> =>
  import(pathToFileURL(join(schemaDir, file)).href) as Promise<T>;

export const loadCodeComponents = async (): Promise<SbComponent[]> =>
  (await loadSchemaModule<{ codeComponents: SbComponent[] }>('codeComponents.ts')).codeComponents;

/** The merged registry (`components.ts`): pulled snapshot ⊕ code-owned, plus the code-owned names. */
export const loadComponentsRegistry = (): Promise<{
  codeComponents: SbComponent[];
  codeComponentNames: ReadonlySet<string>;
}> => loadSchemaModule('components.ts');
