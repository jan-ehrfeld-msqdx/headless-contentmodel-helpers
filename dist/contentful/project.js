var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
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
const load = (file) => import(__rewriteRelativeImportExtension(pathToFileURL(join(modelDir, file)).href));
export const loadModel = async () => {
    const [{ registry }, { toContentful }, diff, validate] = await Promise.all([
        load("registry.ts"),
        load("content-model/fields.ts"),
        load("tooling/diff.ts"),
        load("tooling/validate.ts"),
    ]);
    return { registry, toContentful, ...diff, ...validate };
};
