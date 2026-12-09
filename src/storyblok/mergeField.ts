import { isDeepStrictEqual as isEqual } from 'node:util';

import type { SbField, SbSchema } from './types.ts';
import { stripField } from './componentDiff.ts';

/**
 * Merge logic of the field-level push (`./pushFields.ts`): single code-owned fields go into the
 * live component schema instead of replacing the whole component, so other UI edits survive.
 * Plain Node context: relative imports only.
 */

/** `page.caption` (or `--page.caption`) → component + field name; `undefined` for a plain component name. */
export const parseFieldTarget = (arg: string): { component: string; field: string } | undefined => {
  const [component, ...rest] = arg.replace(/^--/, '').split('.');
  const field = rest.join('.');
  return component && field ? { component, field } : undefined;
};

const isGroup = (field: SbField | undefined): field is SbField & { keys?: string[] } =>
  field?.type === 'tab' || field?.type === 'section';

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
export const mergeField = (live: SbSchema, code: SbSchema, name: string): FieldMerge => {
  const codeField = code[name];
  if (!codeField) throw new Error(`Field "${name}" is not defined in the code schema`);

  const schema = structuredClone(live);
  const existing = schema[name];
  let pos = existing?.pos;

  if (!existing) {
    const codeOrder = Object.keys(code);
    const previous = codeOrder
      .slice(0, codeOrder.indexOf(name))
      .reverse()
      .find((key) => schema[key]);
    pos = previous ? (schema[previous]?.pos ?? 0) + 1 : 0;
    for (const field of Object.values(schema)) {
      if ((field.pos ?? 0) >= pos) field.pos = (field.pos ?? 0) + 1;
    }
  }
  schema[name] = { ...codeField, pos: pos as number };

  let addedToGroup: string | undefined;
  const listed = Object.values(schema).some(
    (field) => isGroup(field) && field.keys?.includes(name),
  );
  if (!listed) {
    const codeGroup = Object.entries(code).find(
      ([, field]) => isGroup(field) && field.keys?.includes(name),
    );
    const liveGroup = codeGroup && schema[codeGroup[0]];
    if (codeGroup && isGroup(liveGroup)) {
      const codeKeys = (codeGroup[1].keys as string[]) ?? [];
      const keys = [...(liveGroup.keys ?? [])];
      const before = codeKeys
        .slice(0, codeKeys.indexOf(name))
        .reverse()
        .find((key) => keys.includes(key));
      keys.splice(before ? keys.indexOf(before) + 1 : 0, 0, name);
      liveGroup.keys = keys;
      addedToGroup = codeGroup[0];
    }
  }

  return {
    schema,
    created: !existing,
    differs: !existing || !isEqual(stripField(existing), stripField(codeField)),
    addedToGroup,
  };
};
