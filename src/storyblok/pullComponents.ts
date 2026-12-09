#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Pull the current component schema from Storyblok and regenerate the TypeScript
 * types (the inverse of `pushSchema.ts`).
 *
 * Logs in, pulls the space's components into `.storyblok/`, runs `storyblok ts generate` to
 * emit the `Storyblok*` typings, then regenerates the type barrel (`writeTypesIndex.ts`) so app
 * code doesn't need to hardcode the space id.
 */
const runCommand = (command: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, { stdio: 'inherit', shell: true });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command "${command}" exited with code ${code}`));
    });
  });

const space = process.env.STORYBLOK_SPACE_ID;
const token = process.env.STORYBLOK_PERSONAL_ACCESS_TOKEN;

if (!space) throw new Error('STORYBLOK_SPACE_ID env var is required');
if (!token) throw new Error('STORYBLOK_PERSONAL_ACCESS_TOKEN env var is required');

await runCommand(`npx --yes storyblok login --token ${token} --region eu`);
await runCommand(`npx --yes storyblok components pull --space ${space}`);

await runCommand(
  `npx --yes storyblok ts generate --verbose --strict --type-prefix Storyblok --space ${space}`,
);

// Sibling script: `.ts` when run from source, `.js` when run from the compiled package.
const ext = import.meta.url.endsWith('.ts') ? 'ts' : 'js';
await runCommand(`node "${fileURLToPath(new URL(`./writeTypesIndex.${ext}`, import.meta.url))}"`);
