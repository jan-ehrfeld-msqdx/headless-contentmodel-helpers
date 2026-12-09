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
export declare const findPreviewTmplDrift: (code: {
    name: string;
    preview_tmpl?: string | undefined;
}[], live: {
    id: number;
    name: string;
    preview_tmpl?: string | null | undefined;
}[], only?: string[]) => PreviewTmplDrift[];
