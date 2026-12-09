/**
 * Shared argv parser for `storyblok:diff` / `storyblok:push`.
 *
 * - `--check` → `check: true` (diff CI gate)
 * - `--external_link` / positional `external_link` → component name filter
 * - bare `--` (`npm run … -- --name`) is ignored
 */
export const parseArgs = (argv = process.argv.slice(2)) => {
    let check = false;
    const components = [];
    for (const arg of argv) {
        if (arg === '--')
            continue;
        if (arg === '--check') {
            check = true;
            continue;
        }
        if (arg.startsWith('--')) {
            components.push(arg.slice(2));
            continue;
        }
        components.push(arg);
    }
    return { check, components: [...new Set(components)] };
};
