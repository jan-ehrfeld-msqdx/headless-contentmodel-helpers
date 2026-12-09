/**
 * Shared normalisation + diffing of Storyblok component definitions, used by
 * `storyblok:diff` (code vs snapshot) and `storyblok:pull` (old vs new snapshot).
 */
export type AnyRec = Record<string, unknown>;
export interface Group {
    name: string;
    uuid: string;
    parent_uuid: string | null;
}
export interface NormComponent {
    name: string;
    display_name: string | null;
    is_root: boolean;
    is_nestable: boolean;
    color: string | null;
    icon: string | null;
    preview_tmpl: string | null;
    preview_field: string | null;
    folder: string | null;
    schema: Record<string, AnyRec>;
    /** Field names in editor order (by `pos`). */
    order: string[];
}
export interface DiffRow {
    path: string;
    code: string;
    storyblok: string;
}
/** Drop volatile field keys the Storyblok UI/API adds (`id`, `pos`). */
export declare const stripField: (field: AnyRec) => AnyRec;
/** Builds a normaliser that reduces a component to its schema-significant, comparable shape. */
export declare const makeNorm: (groups: Group[]) => (c: AnyRec) => NormComponent;
/** Render rows as a plain-text table, wrapping long cells so columns stay side by side. */
export declare const renderTable: (headers: string[], rows: string[][]) => string;
/** Schema-significant differences between two normalised components (`c` = left, `s` = right). */
export declare const fieldDiffs: (c: NormComponent, s: NormComponent) => DiffRow[];
