export interface PreviewTmplDrift {
  id: number;
  name: string;
  live: string | null;
  code: string;
}

/**
 * Code-owned components whose `preview_tmpl` differs from the live space. The Storyblok CLI strips
 * `preview_tmpl` before diffing, so `schema push` never reports (or pushes) such a change.
 * Code without a template never clears a live one.
 */
export const findPreviewTmplDrift = (
  code: { name: string; preview_tmpl?: string | undefined }[],
  live: {
    id: number;
    name: string;
    preview_tmpl?: string | null | undefined;
  }[],
  only?: string[],
): PreviewTmplDrift[] =>
  code.flatMap(({ name, preview_tmpl }) => {
    if (!preview_tmpl || (only?.length && !only.includes(name))) return [];
    const existing = live.find((component) => component.name === name);
    if (!existing) return [];
    const current = existing.preview_tmpl || null;
    return current === preview_tmpl
      ? []
      : [{ id: existing.id, name, live: current, code: preview_tmpl }];
  });
