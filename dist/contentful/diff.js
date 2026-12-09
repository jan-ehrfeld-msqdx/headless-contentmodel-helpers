#!/usr/bin/env node
// Compares the code-defined content model with the Contentful space (read-only).
// --check: exit 1 if the space differs from the code (for CI).
import { fetchRemoteContentTypes, fetchRemoteControls, flag, managementClient } from "./client.js";
import { loadModel } from "./project.js";
const { registry, toContentful, diffContentTypes, formatDiff, hasDrift } = await loadModel();
const client = managementClient();
const result = diffContentTypes(registry.map(toContentful), await fetchRemoteContentTypes(client), await fetchRemoteControls(client));
console.log(formatDiff(result).join("\n"));
if (hasDrift(result)) {
    console.log("\nThe space differs from the code. Run the contentful push script to apply.");
    if (flag("check"))
        process.exit(1);
}
else {
    console.log("\n✔ The space matches the code.");
}
