/**
 * Shared argv parser for `storyblok:diff` / `storyblok:push`.
 *
 * - `--check` → `check: true` (diff CI gate)
 * - `--external_link` / positional `external_link` → component name filter
 * - bare `--` (`npm run … -- --name`) is ignored
 */
export declare const parseArgs: (argv?: string[]) => {
    check: boolean;
    components: string[];
};
