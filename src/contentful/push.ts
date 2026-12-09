#!/usr/bin/env node
// Pushes the code-defined content model to Contentful. Never deletes content types or fields.
//
// Pass `--dry-run` to print the diff without applying it. Pass component names
// (`--hero` or positional `hero`) to push only those (scoped push).
//
// A push first prints the diff, lists the components that would change and asks for confirmation.
// It aborts without a TTY unless `--yes` is passed.
import { createInterface } from "node:readline/promises";
import { styleText } from "node:util";
import { fetchRemoteContentTypes, fetchRemoteControls, flag, managementClient } from "./client.ts";
import { loadModel, type ContentTypeDraft, type RemoteContentType } from "./project.ts";

const {
  registry,
  toContentful,
  diffContentTypes,
  formatDiff,
  hasErrors,
  mergeControls,
  mergeForPush,
  dependencyOrder,
  validateRegistry,
} = await loadModel();

if (validateRegistry(registry).length) {
  console.error("✖ Content model is invalid, run the contentful validate script.");
  process.exit(1);
}

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const dryRun = args.includes("--dry-run");
const only = args
  .filter((arg) => !["--dry-run", "--yes"].includes(arg))
  .map((arg) => arg.replace(/^--/, ""));

const selected = dependencyOrder(registry)
  .filter((ct) => !only.length || only.includes(ct.id))
  .map(toContentful);

const client = managementClient();
const remote = await fetchRemoteContentTypes(client);
const result = diffContentTypes(selected, remote, await fetchRemoteControls(client));

console.log(formatDiff(result).join("\n"));

if (hasErrors(result)) {
  console.error("\n✖ Some changes are not allowed by Contentful (see ✖ above). Nothing was pushed.");
  process.exit(1);
}

const toPush = result.types.filter(
  (t) => t.status === "create" || (t.status === "update" && t.changes.length > 0),
);

const changes = {
  updated: toPush.filter((t) => t.status === "update").map((t) => t.id),
  created: toPush.filter((t) => t.status === "create").map((t) => t.id),
};

if (toPush.length === 0) {
  console.log("\n✔ Nothing to push.");
  process.exit(0);
}

if (dryRun) {
  console.log(`\nDry run: ${toPush.length} content type(s) would be pushed.`);
  process.exit(0);
}

type Decision = { push: false } | { push: true; scope?: string[] };

const confirmPush = async (): Promise<Decision> => {
  if (!process.stdin.isTTY) {
    console.error("Refusing to push: confirmation needs an interactive terminal.");
    return { push: false };
  }

  if (changes.updated.length) {
    console.log(
      `\n🔄 These ${changes.updated.length} component(s) have changes and would be updated:`,
    );
    for (const name of changes.updated) console.log(styleText("yellow", `  ~ ${name}`));
  } else {
    console.log(
      `\n✨ No existing components would be updated (${changes.created.length} would be created).`,
    );
  }

  if (changes.created.length) {
    console.log(`\n✨ These ${changes.created.length} component(s) would be created:`);
    for (const name of changes.created) console.log(styleText("green", `  + ${name}`));
  }

  const completer = (line: string): [string[], string] => {
    const word = line.split(/[\s,]+/).pop() ?? "";
    const candidates = [...changes.updated, ...changes.created];
    return [candidates.filter((name) => name.startsWith(word)), word];
  };

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    completer: only.length ? undefined : completer,
  });

  try {
    if (only.length) {
      const answer = await rl.question(`\nPush ${[...new Set(only)].join(", ")}? [y/N] `);
      return { push: ["y", "yes"].includes(answer.trim().toLowerCase()) };
    }

    const answer = await rl.question(
      '\nList specific components (space-separated) to push only those (or type "all" to push everything): ',
    );

    const names = [...new Set(answer.split(/[\s,]+/).map((n) => n.replace(/^--/, "")))].filter(
      Boolean,
    );

    if (names.length === 1 && names[0] === "all") return { push: true };

    const unknown = names.filter(
      (n) => !changes.updated.includes(n) && !changes.created.includes(n),
    );
    if (unknown.length) {
      console.error(`No changes for component(s): ${unknown.join(", ")}`);
      return { push: false };
    }

    return names.length ? { push: true, scope: names } : { push: false };
  } finally {
    rl.close();
  }
};

let scope: string[] | undefined;
if (!flag("yes")) {
  const decision = await confirmPush();
  if (!decision.push) {
    console.error("Aborted — nothing was pushed.");
    process.exit(1);
  }
  scope = decision.scope;
}

const remoteById = new Map(remote.map((ct) => [ct.sys.id, ct]));
const pushOne = async (ct: ContentTypeDraft, existing: RemoteContentType | undefined) => {
  const data = mergeForPush(ct, existing);
  const saved = existing
    ? await client.contentType.update({ contentTypeId: ct.id }, { ...existing, ...data } as never)
    : await client.contentType.createWithId({ contentTypeId: ct.id }, data as never);
  await client.contentType.publish({ contentTypeId: ct.id }, saved);
  console.log(`${existing ? "updated" : "created"} ${ct.id}`);

  const editorInterface = await client.editorInterface.get({ contentTypeId: ct.id });
  const { controls, changed } = mergeControls(
    (editorInterface.controls ?? []) as unknown as Record<string, unknown>[],
    ct.controls,
  );
  if (changed) {
    await client.editorInterface.update({ contentTypeId: ct.id }, {
      ...editorInterface,
      controls,
    } as never);
    console.log(`  editor widgets of ${ct.id} updated`);
  }
};

for (const ct of selected) {
  const changed = toPush.some((t) => t.id === ct.id);
  if (!changed || (scope && !scope.includes(ct.id))) continue;
  await pushOne(ct, remoteById.get(ct.id));
}
console.log("\n✔ Done.");
