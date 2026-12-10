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
export declare const projectRoot: string;
export declare const schemaDir: string;
export declare const storyblokDir: string;
/** Entry file as the Storyblok CLI expects it: relative to the project root, forward slashes. */
export declare const entryFile: string;
/** Fails early when `schema.ts`, the entry file of `storyblok schema push`, does not exist. */
export declare const requireEntryFile: () => string;
export declare const loadCodeComponents: () => Promise<SbComponent[]>;
/** The merged registry (`components.ts`): pulled snapshot ? code-owned, plus the code-owned names. */
export declare const loadComponentsRegistry: () => Promise<{
    codeComponents: SbComponent[];
    codeComponentNames: ReadonlySet<string>;
}>;
