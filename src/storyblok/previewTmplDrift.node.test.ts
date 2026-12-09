import { describe, expect, it } from 'vitest';
import { findPreviewTmplDrift } from './previewTmplDrift.ts';

const live = [
  { id: 1, name: 'tag_cloud', preview_tmpl: '{{it.tags.length}} tags' },
  { id: 2, name: 'fact', preview_tmpl: '{{headline}}' },
  { id: 3, name: 'accordion', preview_tmpl: null },
];

describe('findPreviewTmplDrift', () => {
  it('reports a code template that differs from the live one', () => {
    expect(
      findPreviewTmplDrift([{ name: 'tag_cloud', preview_tmpl: '{{it.tags}}' }], live),
    ).toEqual([
      {
        id: 1,
        name: 'tag_cloud',
        live: '{{it.tags.length}} tags',
        code: '{{it.tags}}',
      },
    ]);
  });

  it('treats a missing live template as null', () => {
    expect(findPreviewTmplDrift([{ name: 'accordion', preview_tmpl: 'x' }], live)).toEqual([
      { id: 3, name: 'accordion', live: null, code: 'x' },
    ]);
  });

  it('ignores matching templates', () => {
    expect(findPreviewTmplDrift([{ name: 'fact', preview_tmpl: '{{headline}}' }], live)).toEqual(
      [],
    );
  });

  it('never clears a live template when code defines none', () => {
    expect(
      findPreviewTmplDrift([{ name: 'fact' }, { name: 'tag_cloud', preview_tmpl: '' }], live),
    ).toEqual([]);
  });

  it('skips components that do not exist in the space yet', () => {
    expect(findPreviewTmplDrift([{ name: 'new_one', preview_tmpl: 'x' }], live)).toEqual([]);
  });

  it('limits the result to the requested components', () => {
    const code = [
      { name: 'tag_cloud', preview_tmpl: 'a' },
      { name: 'fact', preview_tmpl: 'b' },
    ];
    expect(findPreviewTmplDrift(code, live, ['fact']).map((d) => d.name)).toEqual(['fact']);
  });
});
