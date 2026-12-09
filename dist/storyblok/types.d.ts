/** Minimal shapes of the project's code-authored components (what `codeComponents` exports). */
export interface SbField {
    type: string;
    pos?: number;
    display_name?: string;
    keys?: string[];
    [key: string]: unknown;
}
/** A component's `schema` (field name → field def). */
export type SbSchema = Record<string, SbField>;
export interface SbComponent {
    name: string;
    preview_tmpl?: string;
    schema: SbSchema;
    [key: string]: unknown;
}
