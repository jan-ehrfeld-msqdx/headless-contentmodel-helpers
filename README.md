# headless-contentmodel-helpers

CLI helpers for headless CMS content models that are **authored in code**: Storyblok
(`src/storyblok/`) and Contentful (`src/contentful/`, see [Contentful](#contentful)).

The Storyblok helpers cover typed `blok.ts` files
instead of being clicked together in the Storyblok UI. They push the code schema to a space, push
single fields without touching the rest of a component, report drift between code and the live
space, and pull components and TypeScript types.

Extracted from `rb-frontend-astro` (`apps/website`). Plain Node, no runtime dependencies.

## Requirements

- Node `>=22.18` (runs the `.ts` files directly through built-in type stripping).
- A Storyblok **personal access token** (Management API; not the content delivery token).
- The Storyblok CLI is called through `npx --yes storyblok …` (EU region).

## Scripts

Run them with `node` from the **project root** (the working directory is the project):

| Script                   | What it does                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `src/storyblok/pushSchema.ts`      | `storyblok schema push` of the code-owned components. `--dry-run` previews; component names scope the push.        |
| `src/storyblok/pushFields.ts`      | Pushes single fields (`component.field`) by merging them into the live component. `--dry-run` previews.            |
| `src/storyblok/diffComponents.ts`  | Reports drift per component: ✓ owned, ○ ui-only, ⚠ conflict. `--check` exits non-zero on a conflict (CI/pre-push). |
| `src/storyblok/pullComponents.ts`  | Logs in, `storyblok components pull`, `storyblok ts generate` and rewrites the type barrel.                        |
| `src/storyblok/writeTypesIndex.ts` | Writes `.storyblok/types/index.d.ts`, a barrel re-exporting the types of the current `STORYBLOK_SPACE_ID`.         |

Example `package.json` scripts in the consuming project (path to this package adjusted):

```json
{
  "storyblok:push": "node --env-file-if-exists=.env ../helpers/src/storyblok/pushSchema.ts",
  "storyblok:push-fields": "node --env-file-if-exists=.env ../helpers/src/storyblok/pushFields.ts",
  "storyblok:diff": "node --env-file-if-exists=.env ../helpers/src/storyblok/diffComponents.ts",
  "storyblok:pull": "node --env-file-if-exists=.env ../helpers/src/storyblok/pullComponents.ts",
  "storyblok:types": "node --env-file-if-exists=.env ../helpers/src/storyblok/writeTypesIndex.ts"
}
```

### Push the whole schema

```
npm run storyblok:push -- --dry-run            # print the live diff only
npm run storyblok:push -- page story_page      # scoped: only these components
npm run storyblok:push                         # all code-owned components
```

A real push first prints the live diff, lists the components that would overwrite existing
Storyblok state and asks for confirmation (scoped: `y`; unscoped: `all` or a list of components).
It aborts without a TTY. Components that are not in the entry file stay untouched; `--delete` is
never passed. `preview_tmpl` changes are applied through the Management API because the CLI strips
them from its diff.

`storyblok schema push` **replaces the whole component**, so UI edits other people made to it are
lost. Use `pushFields.ts` when that is a risk.

### Push single fields

```
npm run storyblok:push-fields -- --dry-run page.caption story_page.caption
npm run storyblok:push-fields -- page.caption story_page.caption
```

Each `component.field` is merged into the **live** component through the Management API, and
everything else is sent back exactly as it is live, so other UI edits survive:

- An existing field keeps its live position and stays in the tab/section it is listed in.
- A new field is inserted after its predecessor in the code (later live fields shift one `pos`,
  their relative order does not change) and added to the same tab/section after that predecessor.
- The component must already exist in the space (create it with `pushSchema.ts`).
- Plain component names cannot be mixed with `component.field` targets.

### Diff

```
npm run storyblok:diff -- [component …] [--check]
```

Compares the code components with the last pulled components in
`.storyblok/components/<space>/`. A ⚠ conflict means the UI state differs from the code; port the
wanted UI change into the code before pushing. Volatile keys (`id`, `pos`) are ignored.

## What the consuming project provides

Everything project-specific stays in the project. Paths are resolved from the working directory;
`STORYBLOK_SCHEMA_DIR` (default `src/storyblok/schema`) points at the schema folder, which must
contain:

| File                | Must provide                                                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codeComponents.ts` | `export const codeComponents`: the code-authored components (`{ name, schema, preview_tmpl?, … }`; each field `{ type, pos, … }`, tabs/sections list their fields in `keys`). |
| `components.ts`     | `export const codeComponents` (pulled snapshot ⊕ code, used by `diff`) and `export const codeComponentNames` (a `Set` of the code-owned names).                               |
| `schema.ts`         | The entry file of `storyblok schema push`: a named `schema` export (`@storyblok/schema` `defineSchema`). It should honour `STORYBLOK_SCHEMA_ONLY` (below).                    |

Scoped pushes: `pushSchema.ts` sets `STORYBLOK_SCHEMA_ONLY=a,b` before running the CLI. The entry
file must then only contain those components, otherwise the "scope" is ignored:

```ts
const only = (process.env.STORYBLOK_SCHEMA_ONLY ?? '').split(',').filter(Boolean);
const selected = only.length ? codeComponents.filter((c) => only.includes(c.name)) : codeComponents;
```

## Environment

| Variable                          | Used by            | Meaning                                       |
| --------------------------------- | ------------------ | --------------------------------------------- |
| `STORYBLOK_SPACE_ID`              | all                | Target space                                  |
| `STORYBLOK_PERSONAL_ACCESS_TOKEN` | push, pull, fields | Management API token                          |
| `STORYBLOK_SCHEMA_DIR`            | all                | Schema folder, default `src/storyblok/schema` |

Load them from the project's `.env` with `node --env-file-if-exists=.env`.

## Contentful

Extracted from `adac-nordrhein-frontend`. Same conventions: run with `node` from the project root.
Needs `CONTENTFUL_SPACE_ID`, `CONTENTFUL_ENVIRONMENT` and `CONTENTFUL_MANAGEMENT_TOKEN`
(Management API; `pull` and `push` need write-capable tokens).

| Script                      | What it does                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `src/contentful/validate.ts` | Checks the code-defined content model for mistakes (offline).                                                     |
| `src/contentful/diff.ts`     | Read-only diff of code vs. space. `--check` exits 1 on drift (CI).                                                |
| `src/contentful/push.ts`     | Pushes content types (never deletes). `--dry-run` previews, names scope the push, `--yes` skips the prompt.       |
| `src/contentful/pull.ts`     | Generates TypeScript types with `cf-content-types-generator` into `CONTENTFUL_TYPES_DIR`.                         |
| `src/contentful/seed.ts`     | Deletes everything tagged with the seed tag, then recreates the project's demo assets and entries.                |

```json
{
  "contentful:validate": "node ../helpers/src/contentful/validate.ts",
  "contentful:diff": "node --env-file=.env ../helpers/src/contentful/diff.ts",
  "contentful:pull": "node --env-file=.env ../helpers/src/contentful/pull.ts",
  "contentful:push": "node --env-file=.env ../helpers/src/contentful/push.ts"
}
```

The project keeps its model; paths resolve from the working directory. `CONTENTFUL_MODEL_DIR`
(default `src/contentful`) must contain:

| File                      | Must provide                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `registry.ts`             | `registry`: the code-defined content types (each with an `id`).                                    |
| `content-model/fields.ts` | `toContentful(entry)`.                                                                             |
| `tooling/diff.ts`         | `diffContentTypes`, `formatDiff`, `hasDrift`, `hasErrors`, `mergeControls`, `mergeForPush`.        |
| `tooling/validate.ts`     | `dependencyOrder`, `validateRegistry`.                                                             |
| `seed.ts` (seed only)     | `seedTag`, `loadSeed()` returning `{ assets, entries }` (asset `file` paths are relative to the project root). |

Other variables: `CONTENTFUL_TYPES_DIR` (default `src/contentful/types`, used by `pull`). The seed
content itself stays in the project; run `push` before `seed`.

## Install in a project

Install straight from git (colleagues need read access to the repo). The compiled `dist/` is
committed (newer npm versions block install-time build scripts such as `prepare` for git
dependencies), so no clone or build is needed:

```
npm i -D github:jan-ehrfeld-msqdx/headless-contentmodel-helpers#v0.1.0
```

Pin a tag for reproducible installs. To release: `npm version patch` (builds, stages `dist/`, commits and tags), then `git push --follow-tags`. Then in the
consumer bump the `#tag` and run `npm i`, or use `#main` and `npm update headless-contentmodel-helpers`.

Binaries: `storyblok-push`, `storyblok-push-fields`, `storyblok-diff`, `storyblok-pull`,
`storyblok-types`, `contentful-validate`, `contentful-diff`, `contentful-pull`, `contentful-push`,
`contentful-seed`.
Consumer `package.json` scripts (`.env` loading via `--env-file`, so call the compiled file):

```json
{
  "storyblok:push": "node --env-file-if-exists=.env node_modules/headless-contentmodel-helpers/dist/storyblok/pushSchema.js",
  "storyblok:diff": "node --env-file-if-exists=.env node_modules/headless-contentmodel-helpers/dist/storyblok/diffComponents.js",
  "contentful:diff": "node --env-file=.env node_modules/headless-contentmodel-helpers/dist/contentful/diff.js"
}
```

(Or `"storyblok:diff": "storyblok-diff"` if the env vars are already set.) The paths in the examples
below that read `../helpers/src/<x>.ts` map to `node_modules/headless-contentmodel-helpers/dist/<x>.js`.

## Development

```
npm install
npm test              # vitest
npm run typecheck     # tsc --noEmit
npm run build         # tsc -> dist/ (committed; `npm version` rebuilds it)
npm run format        # prettier
```

## Package notes

- Ships compiled JS in `dist/` (Node refuses to type-strip `.ts` inside `node_modules`). The
  project's own model files (`.ts`) are still loaded from the working directory.
- **Region.** The CLI login uses `--region eu` and the Management API calls use
  `mapi.storyblok.com`; both would need a configurable region for other spaces.
