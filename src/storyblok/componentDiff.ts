import { isDeepStrictEqual as isEqual } from 'node:util';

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

/** Storyblok treats `''` and `null` equally, so collapse `''` to `null` (recursively). */
const emptyToNull = (value: unknown): unknown => {
  if (value === '') return null;
  if (Array.isArray(value)) return value.map(emptyToNull);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, emptyToNull(v)]));
  }
  return value;
};

/** Drop volatile field keys the Storyblok UI/API adds (`id`, `pos`). */
export const stripField = (field: AnyRec): AnyRec => {
  const rest = emptyToNull(field) as AnyRec;
  delete rest.id;
  delete rest.pos;
  return rest;
};

const normSchema = (schema: AnyRec = {}): Record<string, AnyRec> =>
  Object.fromEntries(
    Object.entries(schema).map(([key, field]) => [key, stripField(field as AnyRec)]),
  );

/** Builds a normaliser that reduces a component to its schema-significant, comparable shape. */
export const makeNorm = (groups: Group[]) => {
  /** Group uuids are space-specific, so compare folders by their name path instead. */
  const folderPath = (uuid: string | null | undefined): string | null => {
    const group = groups.find((g) => g.uuid === uuid);
    if (!group) return null;
    const parent = folderPath(group.parent_uuid);
    return parent ? `${parent}/${group.name}` : group.name;
  };

  return (c: AnyRec): NormComponent => ({
    name: c.name as string,
    display_name: (c.display_name as string | null) || null,
    is_root: Boolean(c.is_root),
    is_nestable: Boolean(c.is_nestable),
    color: (c.color as string | null) || null,
    icon: (c.icon as string | null) || null,
    // Storyblok treats null and '' equally; collapse both to null.
    preview_tmpl: (c.preview_tmpl as string | null) || null,
    preview_field: (c.preview_field as string | null) || null,
    folder: (c.folder as string | null) || folderPath(c.component_group_uuid as string | null),
    schema: normSchema(c.schema as AnyRec),
    order: Object.entries((c.schema as Record<string, AnyRec>) ?? {})
      .sort(([, a], [, b]) => (a.pos as number) - (b.pos as number))
      .map(([key]) => key),
  });
};

const COMPONENT_PROPS = [
  'display_name',
  'is_root',
  'is_nestable',
  'color',
  'icon',
  'preview_tmpl',
  'preview_field',
  'folder',
] as const;

/** Render a value for a table cell. */
const fmtValue = (v: unknown): string => (v === undefined ? 'undefined' : JSON.stringify(v));

const MAX_COL_WIDTH = 60;

/** Break `text` into lines of at most `width` chars, preferring word boundaries. */
const wrapText = (text: string, width: number): string[] => {
  const lines: string[] = [];
  let remaining = text;
  while (remaining.length > width) {
    const breakAt = remaining.lastIndexOf(' ', width);
    const cut = breakAt > 0 ? breakAt : width;
    lines.push(remaining.slice(0, cut).trimEnd());
    remaining = remaining.slice(cut).trimStart();
  }
  lines.push(remaining);
  return lines;
};

/** Render rows as a plain-text table, wrapping long cells so columns stay side by side. */
export const renderTable = (headers: string[], rows: string[][]): string => {
  const widths = headers.map((h, i) =>
    Math.min(MAX_COL_WIDTH, Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length))),
  );
  const sep = `+${widths.map((w) => '-'.repeat(w + 2)).join('+')}+`;
  const fmtLine = (cols: string[]) =>
    `| ${cols.map((c, i) => (c ?? '').padEnd(widths[i] ?? 0)).join(' | ')} |`;
  const fmtRow = (cols: string[]) => {
    const wrapped = cols.map((c, i) => wrapText(c ?? '', widths[i] ?? 0));
    const lineCount = Math.max(...wrapped.map((w) => w.length));
    return Array.from({ length: lineCount }, (_, l) =>
      fmtLine(wrapped.map((w) => w[l] ?? '')),
    ).join('\n');
  };
  return [sep, fmtLine(headers), sep, rows.map(fmtRow).join(`\n${sep}\n`), sep].join('\n');
};

/** Schema-significant differences between two normalised components (`c` = left, `s` = right). */
export const fieldDiffs = (c: NormComponent, s: NormComponent): DiffRow[] => {
  const diffs: DiffRow[] = [];

  for (const prop of COMPONENT_PROPS) {
    if (!isEqual(c[prop], s[prop])) {
      diffs.push({
        path: prop,
        code: fmtValue(c[prop]),
        storyblok: fmtValue(s[prop]),
      });
    }
  }

  const fields = [...new Set([...Object.keys(c.schema), ...Object.keys(s.schema)])];
  for (const field of fields) {
    const cf = c.schema[field];
    const sf = s.schema[field];
    if (cf && !sf) {
      diffs.push({
        path: `field ${field}`,
        code: '(present)',
        storyblok: '(missing)',
      });
    } else if (!cf && sf) {
      diffs.push({
        path: `field ${field}`,
        code: '(missing)',
        storyblok: '(present)',
      });
    } else if (cf && sf && !isEqual(cf, sf)) {
      const keys = [...new Set([...Object.keys(cf), ...Object.keys(sf)])];
      for (const key of keys) {
        if (!isEqual(cf[key], sf[key])) {
          diffs.push({
            path: `field ${field}.${key}`,
            code: fmtValue(cf[key]),
            storyblok: fmtValue(sf[key]),
          });
        }
      }
    }
  }

  // Compare only fields present on both sides so a missing field isn't also reported as an order change.
  const common = c.order.filter((f) => s.schema[f]);
  const storyCommon = s.order.filter((f) => c.schema[f]);
  if (!isEqual(common, storyCommon)) {
    diffs.push({
      path: 'field order',
      code: common.join(', '),
      storyblok: storyCommon.join(', '),
    });
  }

  return diffs;
};
