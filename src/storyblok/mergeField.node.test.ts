import { describe, expect, it } from 'vitest';

import type { SbSchema } from './types.ts';
import { mergeField, parseFieldTarget } from './mergeField.ts';

const text = { type: 'text' } as const;

const live = (): SbSchema => ({
  image: { type: 'asset', pos: 0, id: 1 },
  identifier: { ...text, pos: 1, id: 2 },
  headline: { ...text, pos: 2, id: 3 },
  extra: { ...text, pos: 3, id: 4 },
  'tab-stage': {
    type: 'tab',
    pos: 4,
    keys: ['image', 'identifier', 'headline'],
  },
  'tab-ui': { type: 'tab', pos: 5, keys: ['extra'] },
});

const code: SbSchema = {
  image: { type: 'asset', pos: 0 },
  caption: { ...text, pos: 1, display_name: 'Copyright' },
  identifier: { ...text, pos: 2 },
  headline: { ...text, pos: 3 },
  'tab-stage': {
    type: 'tab',
    pos: 4,
    keys: ['image', 'caption', 'identifier', 'headline'],
  },
};

describe('parseFieldTarget', () => {
  it('splits component.field and ignores plain component names', () => {
    expect(parseFieldTarget('--page.caption')).toEqual({
      component: 'page',
      field: 'caption',
    });
    expect(parseFieldTarget('page')).toBeUndefined();
  });
});

describe('mergeField', () => {
  it('inserts a new field after its code neighbour, in the same tab, leaving everything else', () => {
    const result = mergeField(live(), code, 'caption');

    expect(result.created).toBe(true);
    expect(result.addedToGroup).toBe('tab-stage');
    expect(result.schema.caption).toMatchObject({
      display_name: 'Copyright',
      pos: 1,
    });
    expect(result.schema['tab-stage']?.keys).toEqual([
      'image',
      'caption',
      'identifier',
      'headline',
    ]);
    expect(result.schema['tab-ui']?.keys).toEqual(['extra']);
    const order = Object.entries(result.schema)
      .sort(([, a], [, b]) => (a.pos ?? 0) - (b.pos ?? 0))
      .map(([key]) => key);
    expect(order).toEqual([
      'image',
      'caption',
      'identifier',
      'headline',
      'extra',
      'tab-stage',
      'tab-ui',
    ]);
  });

  it('keeps the live pos and tab placement of an existing field', () => {
    const liveSchema = live();
    liveSchema.headline = { ...text, pos: 2, id: 3, description: 'old' };
    liveSchema['tab-ui']!.keys = ['extra', 'headline'];
    const result = mergeField(liveSchema, code, 'headline');

    expect(result.created).toBe(false);
    expect(result.differs).toBe(true);
    expect(result.addedToGroup).toBeUndefined();
    expect(result.schema.headline).toEqual({ ...text, pos: 2 });
    expect(result.schema['tab-stage']?.keys).toEqual(liveSchema['tab-stage']?.keys);
  });

  it('reports an identical field as unchanged', () => {
    const result = mergeField(live(), code, 'identifier');
    expect(result.differs).toBe(false);
    expect(result.addedToGroup).toBeUndefined();
  });

  it('throws for a field missing in code', () => {
    expect(() => mergeField(live(), code, 'nope')).toThrow('not defined in the code schema');
  });
});
