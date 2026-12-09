#!/usr/bin/env node
// Checks the code-defined content model for mistakes. Needs no network access.
import { loadModel } from "./project.js";
const { registry, validateRegistry } = await loadModel();
const errors = validateRegistry(registry);
if (errors.length) {
    console.error(`✖ ${errors.length} problem(s) in the content model:`);
    for (const e of errors)
        console.error(`  - ${e}`);
    process.exit(1);
}
console.log(`✔ ${registry.length} content types are valid.`);
