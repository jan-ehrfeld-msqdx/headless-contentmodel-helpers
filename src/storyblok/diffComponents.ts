#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  fieldDiffs,
  makeNorm,
  renderTable,
  type AnyRec,
  type DiffRow,
  type Group,
} from './componentDiff.ts';
import { parseArgs } from './parseArgs.ts';
import { loadComponentsRegistry, storyblokDir } from './project.ts';
/**
 * Report drift between the **code-owned** components (authored in the co-located
 * `blok.ts` files, gathered in `<STORYBLOK_SCHEMA_DIR>/components.ts`) and the last pulled
 * Storyblok components (`.storyblok/components/<space>/`, see `pullComponents.ts`).
 *
 * Each component is labelled by ownership:
 *   ✓ owned     — has frontend code; code is the source of truth (in sync).
 *   ⚠ conflict  — code-owned **and** the UI snapshot differs; `pushSchema.ts`
 *                 applies the code, overwriting the UI state. If the UI change
 *                 is wanted, port it into the `blok.ts` first.
 *   ○ ui-only   — no frontend code; managed in the UI, passed through on push.
 *
 * Volatile / UI-only metadata (`id`, `pos`, timestamps, presets, …) is stripped
 * so only meaningful schema differences surface.
 *
 * Pass `--check` to exit non-zero when any ⚠ conflict exists (pre-push / CI).
 * Pass `--external_link` (or positional `external_link`) to limit the report to
 * that component name; repeat for multiple.
 */
const space = process.env.STORYBLOK_SPACE_ID;

if (!space) throw new Error('STORYBLOK_SPACE_ID env var is required');

const readSnapshot = async <T>(file: string): Promise<T> =>
  JSON.parse(await readFile(join(storyblokDir, 'components', space, file), 'utf8')) as T;

const ComponentsMap = await readSnapshot<AnyRec[]>('components.json');
const groups = await readSnapshot<Group[]>('groups.json');
const { codeComponents, codeComponentNames } = await loadComponentsRegistry();

const norm = makeNorm(groups);
const code = (codeComponents as unknown as AnyRec[]).map(norm);
const story = ComponentsMap.map(norm);

const codeMap = new Map(code.map((c) => [c.name, c]));
const storyMap = new Map(story.map((c) => [c.name, c]));
const { check, components: filter } = parseArgs();
const allNames = [...new Set([...codeMap.keys(), ...storyMap.keys()])].sort();
const names = (() => {
  if (!filter.length) return allNames;
  const unknown = filter.filter((name) => !codeMap.has(name) && !storyMap.has(name));
  if (unknown.length) {
    throw new Error(`Unknown component(s): ${unknown.join(', ')}`);
  }
  return allNames.filter((name) => filter.includes(name));
})();

interface DiffRowExtended extends DiffRow {
  isWhitelistDiff?: boolean;
  added?: string[];
  removed?: string[];
}

/** Extract component whitelist changes from nested field diffs. */
const extractWhitelistDiff = (
  diffs: DiffRow[],
): { whitelistDiff: DiffRowExtended | null; otherDiffs: DiffRow[] } => {
  const whitelistDiff = diffs.find((d) => d.path.includes('body.component_whitelist'));

  if (!whitelistDiff) {
    return { whitelistDiff: null, otherDiffs: diffs };
  }

  const otherDiffs = diffs.filter((d) => d !== whitelistDiff);

  // Parse the whitelist diff to extract added/removed components
  try {
    const codeVal = JSON.parse(whitelistDiff.code);
    const storyVal = JSON.parse(whitelistDiff.storyblok);
    const codeList = Array.isArray(codeVal) ? codeVal : [];
    const storyList = Array.isArray(storyVal) ? storyVal : [];

    const codeSet = new Set(codeList);
    const storySet = new Set(storyList);

    const added = codeList.filter((c) => !storySet.has(c)).sort();
    const removed = storyList.filter((s) => !codeSet.has(s)).sort();

    return {
      whitelistDiff: {
        ...whitelistDiff,
        isWhitelistDiff: true,
        added,
        removed,
      },
      otherDiffs,
    };
  } catch {
    return { whitelistDiff: null, otherDiffs: diffs };
  }
};

const owned: string[] = [];
const uiOnly: string[] = [];
const conflicts: string[] = [];

for (const name of names) {
  const c = codeMap.get(name);
  const s = storyMap.get(name);
  const isOwned = codeComponentNames.has(name);

  if (isOwned && c && s) {
    const diffs = fieldDiffs(c, s);
    if (diffs.length) {
      const { whitelistDiff, otherDiffs } = extractWhitelistDiff(diffs);

      let conflictMsg = `⚠ conflict  ${name}  (differs from UI snapshot — push applies code, overwriting the UI)\n`;

      // Display whitelist changes first with prominent formatting
      if (
        whitelistDiff?.isWhitelistDiff &&
        (whitelistDiff.added?.length || whitelistDiff.removed?.length)
      ) {
        conflictMsg += '\n⚡ COMPONENT WHITELIST CHANGES:\n';
        if (whitelistDiff.removed?.length) {
          conflictMsg += `  ❌ Removed from whitelist:\n`;
          for (const comp of whitelistDiff.removed) {
            conflictMsg += `     - ${comp}\n`;
          }
        }
        if (whitelistDiff.added?.length) {
          conflictMsg += `  ✅ Added to whitelist:\n`;
          for (const comp of whitelistDiff.added) {
            conflictMsg += `     + ${comp}\n`;
          }
        }
        conflictMsg += '\n';
      }

      // Display other diffs in table format
      if (otherDiffs.length) {
        const table = renderTable(
          ['Path', 'Code', 'Storyblok'],
          otherDiffs.map((d) => [d.path, d.code, d.storyblok]),
        );
        conflictMsg += table;
      }

      conflicts.push(conflictMsg);
    } else {
      owned.push(`✓ owned     ${name}`);
    }
    continue;
  }
  if (isOwned && c && !s) {
    owned.push(`✓ owned     ${name}  (new — push creates it)`);
    continue;
  }
  // Not code-owned → managed in the UI, passed through on push.
  uiOnly.push(`○ ui-only   ${name}`);
}

const sections = [
  owned.length ? owned.join('\n') : null,
  uiOnly.length ? uiOnly.join('\n') : null,
  conflicts.length ? conflicts.join('\n\n') : null,
].filter(Boolean);

console.log('Ownership: code-owned blok.ts  vs  Storyblok snapshot (storyblok-components.json)\n');
console.log(sections.join('\n\n'));
console.log(
  `\n${owned.length} owned, ${uiOnly.length} ui-only, ${conflicts.length ? 'conflicts present' : 'no conflicts'}.` +
    (conflicts.length
      ? ' Port UI edits into the code blok.ts before pushing.'
      : ' Refresh the pulled components with the pull script.'),
);

if (check && conflicts.length) process.exit(1);
