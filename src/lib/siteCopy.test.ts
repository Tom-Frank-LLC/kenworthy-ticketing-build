import { describe, expect, it } from 'vitest';
import { copyChanges, copyProblem, defaultValues, mergeCopy, type CopyPage } from './siteCopy';

const page: CopyPage = {
  id: 'test',
  title: 'Test',
  path: '/test',
  fields: {
    'hero.title': { label: 'Title', kind: 'text', default: 'Original title' },
    'hero.body': { label: 'Body', kind: 'html', default: '<p>Original body</p>' },
  },
};

describe('mergeCopy', () => {
  it('lays stored edits over the originals, ignoring rows for fields the page no longer has', () => {
    expect(mergeCopy(page, [{ key: 'hero.title', value: 'Edited' }, { key: 'gone', value: 'x' }])).toEqual({
      'hero.title': 'Edited',
      'hero.body': '<p>Original body</p>',
    });
  });
  it('with no rows, is the originals', () => {
    expect(mergeCopy(page, [])).toEqual(defaultValues(page));
  });
});

describe('copyChanges', () => {
  const live = defaultValues(page);

  it('writes only the fields that changed', () => {
    expect(copyChanges(page, live, { ...live, 'hero.title': 'New' }, new Set())).toEqual({
      upsert: [{ key: 'hero.title', value: 'New' }],
      remove: [],
    });
  });

  it('nothing changed, nothing to do', () => {
    expect(copyChanges(page, live, { ...live }, new Set())).toEqual({ upsert: [], remove: [] });
  });

  it('a field put back to its original wording loses its row instead of storing the original', () => {
    const edited = { ...live, 'hero.title': 'Edited' };
    expect(copyChanges(page, edited, { ...edited, 'hero.title': 'Original title' }, new Set(['hero.title']))).toEqual({
      upsert: [],
      remove: ['hero.title'],
    });
  });

  it('an emptied field is stored as empty (the page hides it), not treated as the original', () => {
    expect(copyChanges(page, live, { ...live, 'hero.body': '' }, new Set())).toEqual({
      upsert: [{ key: 'hero.body', value: '' }],
      remove: [],
    });
  });
});

describe('copyProblem', () => {
  const strict: CopyPage = {
    ...page,
    fields: { ...page.fields, 'goal.1': { label: 'Goals: goal 1', kind: 'text', default: 'A goal', required: true } },
  };
  it('refuses a required field left empty, naming it', () => {
    expect(copyProblem(strict, { upsert: [{ key: 'goal.1', value: '  ' }], remove: [] })).toMatch(/Goals: goal 1/);
  });
  it('treats formatted text with no words as empty', () => {
    const rich: CopyPage = { ...page, fields: { b: { label: 'B', kind: 'html', default: '<p>x</p>', required: true } } };
    expect(copyProblem(rich, { upsert: [{ key: 'b', value: '<p></p>' }], remove: [] })).not.toBeNull();
  });
  it('lets an optional field be emptied, and a required one be restored', () => {
    expect(copyProblem(strict, { upsert: [{ key: 'hero.body', value: '' }], remove: ['goal.1'] })).toBeNull();
  });
});
