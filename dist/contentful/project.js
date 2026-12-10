var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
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
const fail = (message) => {
    console.error(message);
    process.exit(1);
};
/** Loads a model file from `modelDir`, exiting with a readable message if it or an export is missing. */
async function load(file, exports) {
    const path = join(modelDir, file);
    const hint = `Set CONTENTFUL_MODEL_DIR to your content model folder (currently ${modelDir}; resolved from ${projectRoot}).`;
    if (!existsSync(modelDir)) {
        return fail(`Content model folder not found: ${modelDir}\n${hint}`);
    }
    if (!existsSync(path)) {
        return fail(`Missing ${file} in ${modelDir}.\nIt must export: ${exports.join(', ')}.\n${hint}`);
    }
    const mod = (await import(__rewriteRelativeImportExtension(pathToFileURL(path).href)));
    const absent = exports.filter((name) => mod[name] === undefined);
    if (absent.length) {
        return fail(`${path} does not export: ${absent.join(', ')}.`);
    }
    return mod;
}
/** `seed.ts` in `CONTENTFUL_MODEL_DIR`: `export const seedTag`, `export const loadSeed`. */
export const loadSeedModule = () => load('seed.ts', ['seedTag', 'loadSeed']);
export const loadModel = async () => {
    const [{ registry }, { toContentful }, diff, validate] = await Promise.all([
        load('registry.ts', ['registry']),
        load('content-model/fields.ts', ['toContentful']),
        load('tooling/diff.ts', [
            'diffContentTypes',
            'formatDiff',
            'hasDrift',
            'hasErrors',
            'mergeControls',
            'mergeForPush',
        ]),
        load('tooling/validate.ts', [
            'dependencyOrder',
            'validateRegistry',
        ]),
    ]);
    return { registry, toContentful, ...diff, ...validate };
};
