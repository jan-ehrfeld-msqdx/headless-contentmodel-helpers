#!/usr/bin/env node
// Pull the current content model from Contentful and regenerate TypeScript types.
//
// Fetches all content types from the Contentful Management API and generates TypeScript type
// definitions into `CONTENTFUL_TYPES_DIR` (default `src/contentful/types`) of the project.
import { spawn } from "node:child_process";
import { typesDir } from "./project.ts";

const runCommand = (command: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, { stdio: "inherit", shell: true });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command "${command}" exited with code ${code}`));
    });
  });

const space = process.env.CONTENTFUL_SPACE_ID;
const token = process.env.CONTENTFUL_MANAGEMENT_TOKEN;
const environment = process.env.CONTENTFUL_ENVIRONMENT || "master";

if (!space) throw new Error("CONTENTFUL_SPACE_ID env var is required");
if (!token) throw new Error("CONTENTFUL_MANAGEMENT_TOKEN env var is required");

console.log(
  `🔄 Pulling Contentful content types from space ${space} (${environment}) and generating TypeScript types...\n`,
);

await runCommand(
  `npx cf-content-types-generator --spaceId ${space} --token ${token} --environment ${environment} --out ${typesDir} --response --typeguard`,
);

console.log(`\n✔ Generated types written to ${typesDir}/`);
