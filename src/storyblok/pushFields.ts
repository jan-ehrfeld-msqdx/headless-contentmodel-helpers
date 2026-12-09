#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';
import { styleText } from 'node:util';

import { stripField } from './componentDiff.ts';
import { mergeField, parseFieldTarget } from './mergeField.ts';
import { loadCodeComponents } from './project.ts';
import type { SbField, SbSchema } from './types.ts';

/**
 * Push single fields instead of whole components: `storyblok-push-fields page.caption
 * story_page.caption` (`--dry-run` previews). Each `component.field` is merged into the live
 * component through the Management API, so other UI edits and the live field order stay untouched
 * (see `./mergeField.ts`). `pushSchema.ts` (CLI) always replaces the whole component. The component
 * must already exist in the space; a new component needs `pushSchema.ts`.
 *
 * Needs `STORYBLOK_SPACE_ID` + `STORYBLOK_PERSONAL_ACCESS_TOKEN`. Asks for confirmation and aborts
 * without a TTY.
 */
const space = process.env.STORYBLOK_SPACE_ID;
const token = process.env.STORYBLOK_PERSONAL_ACCESS_TOKEN;

if (!space) throw new Error('STORYBLOK_SPACE_ID env var is required');
if (!token) throw new Error('STORYBLOK_PERSONAL_ACCESS_TOKEN env var is required');

const codeComponents = await loadCodeComponents();

const args = process.argv.slice(2).filter((arg) => arg !== '--');
const dryRun = args.includes('--dry-run');
const names = args.filter((arg) => arg !== '--dry-run');
const targets = names.flatMap((name) => parseFieldTarget(name) ?? []);

if (!targets.length || targets.length !== names.length) {
  throw new Error('Usage: push-fields [--dry-run] <component.field>...');
}

const mapi = async (path: string, init: RequestInit = {}) => {
  const response = await fetch(`https://mapi.storyblok.com/v1/spaces/${space}${path}`, {
    ...init,
    headers: { Authorization: token, 'Content-Type': 'application/json' },
  });
  if (!response.ok)
    throw new Error(`Storyblok API ${path}: ${response.status} ${await response.text()}`);
  return response.json() as Promise<unknown>;
};

const { components: live } = (await mapi('/components')) as {
  components: { id: number; name: string; schema: SbSchema }[];
};
const updates: { id: number; name: string; schema: SbSchema }[] = [];

for (const name of new Set(targets.map(({ component }) => component))) {
  const code = codeComponents.find((component) => component.name === name);
  if (!code) throw new Error(`Unknown code-owned component: ${name}`);
  const current = live.find((component) => component.name === name);
  if (!current) {
    throw new Error(`${name} does not exist in space ${space}; create it with storyblok:push.`);
  }

  let schema = current.schema;
  let changed = false;
  for (const { field } of targets.filter(({ component }) => component === name)) {
    const existing = schema[field];
    const merge = mergeField(schema, code.schema, field);
    schema = merge.schema;
    if (!merge.differs && !merge.addedToGroup) {
      console.log(`  = ${name}.${field} (up to date)`);
      continue;
    }
    changed = true;
    const group = merge.addedToGroup ? ` (added to ${merge.addedToGroup})` : '';
    console.log(styleText('yellow', `  ${merge.created ? '+' : '~'} ${name}.${field}${group}`));
    if (existing) console.log(`      live: ${JSON.stringify(stripField(existing))}`);
    console.log(`      code: ${JSON.stringify(stripField(code.schema[field] as SbField))}`);
  }
  if (changed) updates.push({ id: current.id, name, schema });
}

if (!updates.length) {
  console.log('\nNothing to push.');
  process.exit(0);
}
if (dryRun) process.exit(0);
if (!process.stdin.isTTY) {
  console.error('Refusing to push: confirmation needs an interactive terminal.');
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question(
  `\nPush ${names.join(', ')}? Everything else in these components stays as it is live. [y/N] `,
);
rl.close();
if (!['y', 'yes'].includes(answer.trim().toLowerCase())) {
  console.error('Aborted — nothing was pushed.');
  process.exit(1);
}

for (const { id, name, schema } of updates) {
  await mapi(`/components/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ component: { schema } }),
  });
  console.log(`Updated ${name}`);
}
