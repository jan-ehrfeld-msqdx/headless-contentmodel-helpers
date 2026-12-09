import type { SbSchema } from './types.ts';
/**
 * Merge logic of the field-level push (`./pushFields.ts`): single code-owned fields go into the
 * live component schema instead of replacing the whole component, so other UI edits survive.
 * Plain Node context: relative imports only.
 */
/** `page.caption` (or `--page.caption`) → component + field name; `undefined` for a plain component name. */
export declare const parseFieldTarget: (arg: string) => {
    component: string;
    field: string;
} | undefined;
export interface FieldMerge {
    /** The live schema with only the requested field (and its tab/section entry) changed. */
    schema: SbSchema;
    /** The field does not exist in the live component yet. */
    created: boolean;
    /** The field definition itself differs from the live one (`id`/`pos` ignored). */
    differs: boolean;
    /** Tab/section the field was added to (only when the live component lists it in none). */
    addedToGroup: string | undefined;
}
/**
 * Merge one code field into the live schema. An existing field keeps its live `pos`, and a field
 * already listed in a live tab/section stays where it is, so nobody's field order changes. A new
 * field is placed after its nearest preceding code field (later live fields shift by one `pos`,
 * which keeps their relative order) and appended after the same neighbour in the code's tab/section.
 */
export declare const mergeField: (live: SbSchema, code: SbSchema, name: string) => FieldMerge;
