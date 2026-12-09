var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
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
export const schemaDir = resolve(projectRoot, process.env.STORYBLOK_SCHEMA_DIR ?? 'src/storyblok/schema');
export const storyblokDir = join(projectRoot, '.storyblok');
/** Entry file as the Storyblok CLI expects it: relative to the project root, forward slashes. */
export const entryFile = relative(projectRoot, join(schemaDir, 'schema.ts')).replaceAll('\\', '/');
const loadSchemaModule = (file) => import(__rewriteRelativeImportExtension(pathToFileURL(join(schemaDir, file)).href));
export const loadCodeComponents = async () => (await loadSchemaModule('codeComponents.ts')).codeComponents;
/** The merged registry (`components.ts`): pulled snapshot ⊕ code-owned, plus the code-owned names. */
export const loadComponentsRegistry = () => loadSchemaModule('components.ts');
