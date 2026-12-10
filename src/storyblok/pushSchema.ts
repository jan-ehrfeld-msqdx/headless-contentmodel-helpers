#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { styleText, stripVTControlCharacters } from 'node:util';

import { entryFile, loadCodeComponents, requireEntryFile } from './project.ts';
import { findPreviewTmplDrift, type PreviewTmplDrift } from './previewTmplDrift.ts';

/**
 * Log in and push the code-authored block schema with `storyblok schema push`
 * (entry file: `<STORYBLOK_SCHEMA_DIR>/schema.ts`, see `./project.ts`).
 *
 * Pass `--dry-run` to print the diff without applying it, and component names
 * (`--audio_player` or positional `audio_player`) to push only those. UI-only components are
 * not in the entry file and stay untouched — never add `--delete` here.
 *
 * Use `pushFields.ts` to push single fields without replacing the rest of a component.
 *
 * A real push first prints the live dry-run diff, lists the components that would overwrite
 * existing Storyblok state and asks for confirmation (scoped: `y`; unscoped: `all` or a list of
 * components to push only those). It aborts without a TTY, so there is no way to skip the prompt.
 *
 * The entry file reads `STORYBLOK_SCHEMA_ONLY` (comma-separated names) to limit the schema to the
 * scoped components.
 */
const ENTRY_FILE = entryFile;
requireEntryFile();
const codeComponents = await loadCodeComponents();

/** Runs a command with inherited stdio; `capture` also tees stdout and stderr (keeping colors) into the result;
 * the CLI prints its diff to stderr. */
const runCommand = (command: string, { capture = false } = {}): Promise<string> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, {
      stdio: ['inherit', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
      shell: true,
      // Piped output would make the CLI drop its colors.
      env: capture && process.stdout.isTTY ? { ...process.env, FORCE_COLOR: '1' } : process.env,
    });
    let output = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString();
      process.stdout.write(chunk);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      output += chunk.toString();
      process.stderr.write(chunk);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(`Command "${command}" exited with code ${code}`));
    });
  });

const space = process.env.STORYBLOK_SPACE_ID;
const token = process.env.STORYBLOK_PERSONAL_ACCESS_TOKEN;

if (!space) throw new Error('STORYBLOK_SPACE_ID env var is required');
if (!token) throw new Error('STORYBLOK_PERSONAL_ACCESS_TOKEN env var is required');

const args = process.argv.slice(2).filter((arg) => arg !== '--');
const dryRun = args.includes('--dry-run');
const only = args.filter((arg) => arg !== '--dry-run').map((arg) => arg.replace(/^--/, ''));

// Scoped push: `pushSchema.ts --audio_player [--fact]` (see `schema.ts`).
if (only.length) process.env.STORYBLOK_SCHEMA_ONLY = [...new Set(only)].join(',');

interface DryRunChanges {
  /** Existing components that differ from the space (`~`): pushing overwrites them. */
  updated: string[];
  /** Components missing in the space (`+`): pushing creates them. */
  created: string[];
  /** Whether any component line was found (guards against a changed CLI output format). */
  parsed: boolean;
}

/** Reads the `Components` section of the CLI diff: `  ~ name (tag)`, `  + name`, `  = name`. */
const parseDryRun = (output: string): DryRunChanges => {
  const changes: DryRunChanges = { updated: [], created: [], parsed: false };
  let inComponents = false;
  for (const line of stripVTControlCharacters(output).split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      inComponents = line.trim() === 'Components';
      continue;
    }
    const match = inComponents ? /^ {2}([+~=-]) (\S+)/.exec(line) : null;
    if (!match) continue;
    changes.parsed = true;
    if (match[1] === '~') changes.updated.push(match[2] as string);
    else if (match[1] === '+') changes.created.push(match[2] as string);
  }
  return changes;
};

/** `undefined` scope = push exactly what the dry run showed. */
type Decision = { push: false } | { push: true; scope?: string[] };

/** Needs an explicit answer; refuses instead of hanging without a TTY. */
const confirmPush = async ({ updated, created }: DryRunChanges): Promise<Decision> => {
  if (!process.stdin.isTTY) {
    console.error('Refusing to push: confirmation needs an interactive terminal.');
    return { push: false };
  }
  if (updated.length) {
    console.log(
      `\nThese ${updated.length} component(s) already exist in space ${space} and would be overwritten:`,
    );
    for (const name of updated) console.log(styleText('yellow', `  ~ ${name}`));
  } else {
    console.log(
      `\nNo existing components would be overwritten (${created.length} would be created).`,
    );
  }
  const completer = (line: string): [string[], string] => {
    const word = line.split(/[\s,]+/).pop() ?? '';
    const candidates = [...updated, ...created];
    return [candidates.filter((name) => name.startsWith(word)), word];
  };
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    completer: only.length ? undefined : completer,
  });
  try {
    if (only.length) {
      const answer = await rl.question(`\nPush ${[...new Set(only)].join(', ')}? [y/N] `);
      return { push: ['y', 'yes'].includes(answer.trim().toLowerCase()) };
    }
    const answer = await rl.question(
      '\nList specific components (space-separated) to push only those (or type "all" to push everything and overwrite all UI changes): ',
    );
    const names = [...new Set(answer.split(/[\s,]+/).map((n) => n.replace(/^--/, '')))].filter(
      Boolean,
    );
    if (names.length === 1 && names[0] === 'all') return { push: true };
    const unknown = names.filter((n) => !codeComponents.some((c) => c.name === n));
    if (unknown.length) {
      console.error(`Unknown code-owned component(s): ${unknown.join(', ')}`);
      return { push: false };
    }
    return names.length ? { push: true, scope: names } : { push: false };
  } finally {
    rl.close();
  }
};

const pushCommand = `npx --yes storyblok schema push ${ENTRY_FILE} --space ${space} --no-write-components`;

// The CLI strips `preview_tmpl` before diffing, so those changes go through the Management API.
const mapi = async (path: string, init: RequestInit = {}) => {
  const response = await fetch(`https://mapi.storyblok.com/v1/spaces/${space}${path}`, {
    ...init,
    headers: { Authorization: token, 'Content-Type': 'application/json' },
  });
  if (!response.ok)
    throw new Error(`Storyblok API ${path}: ${response.status} ${await response.text()}`);
  return response.json() as Promise<unknown>;
};

const fetchLiveComponents = async () =>
  (
    (await mapi('/components')) as {
      components: Parameters<typeof findPreviewTmplDrift>[1];
    }
  ).components;

const applyPreviewTmpl = async (drift: PreviewTmplDrift[]) => {
  for (const { id, name, code } of drift) {
    await mapi(`/components/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ component: { preview_tmpl: code } }),
    });
    console.log(`Updated preview_tmpl of ${name}`);
  }
};

await runCommand(`npx --yes storyblok login --token ${token} --region eu`);
// `--no-write-components`: otherwise push writes one JSON per component next to
// `components.json`, which makes the following `components pull` fail.
const dryRunOutput = await runCommand(`${pushCommand} --dry-run`, {
  capture: true,
});
const drift = findPreviewTmplDrift(codeComponents, await fetchLiveComponents(), only);
for (const { name, live, code } of drift) {
  console.log(
    styleText('yellow', `  ~ ${name} (preview_tmpl, not covered by the CLI diff)`) +
      `\n      ${JSON.stringify(live)} -> ${JSON.stringify(code)}`,
  );
}
if (!dryRun) {
  const changes = parseDryRun(dryRunOutput);
  const hasCliChanges = changes.updated.length > 0 || changes.created.length > 0;
  if (changes.parsed && !hasCliChanges && !drift.length) {
    console.log('\nNothing to push.');
    process.exit(0);
  }
  for (const { name } of drift) if (!changes.updated.includes(name)) changes.updated.push(name);
  const decision = await confirmPush(changes);
  if (!decision.push) {
    console.error('Aborted — nothing was pushed.');
    process.exit(1);
  }
  if (decision.scope) process.env.STORYBLOK_SCHEMA_ONLY = decision.scope.join(',');
  if (!changes.parsed || hasCliChanges) await runCommand(pushCommand);
  const scope = decision.scope;
  await applyPreviewTmpl(drift.filter(({ name }) => !scope || scope.includes(name)));
}
