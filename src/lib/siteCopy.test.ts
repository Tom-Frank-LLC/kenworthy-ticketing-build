import { describe, expect, it } from 'vitest';
import {
  copyChanges,
  copyProblem,
  defaultValues,
  fillTokens,
  listDefault,
  mergeCopy,
  namespaced,
  parseImage,
  parseList,
  slice,
  stringifyImage,
  stringifyList,
  type CopyField,
  type CopyPage,
} from './siteCopy';
import { telHref } from '@/content/copy/volunteering';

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

describe('lists', () => {
  const board: CopyField = {
    label: 'Board members',
    kind: 'list',
    required: true,
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'title', label: 'Title' },
    ],
    default: listDefault([{ name: 'A', title: 'President' }]),
  };

  it('parses entries, blanking missing columns and dropping junk', () => {
    expect(parseList('[{"name":"A"},null,"x",{"name":"B","title":"T","extra":"z"}]', board)).toEqual([
      { name: 'A', title: '' },
      { name: 'B', title: 'T' },
    ]);
  });
  it('reads anything that is not a JSON array as an empty list', () => {
    expect(parseList('not json', board)).toEqual([]);
    expect(parseList('{"name":"A"}', board)).toEqual([]);
  });
  it('stores entries with a stable key order, so an unchanged list compares equal', () => {
    expect(stringifyList([{ title: 'President', name: 'A' }], board)).toBe(board.default);
  });
  it('a required list refuses an entry with an empty box, naming the entry', () => {
    const page: CopyPage = { id: 'about', title: 'About', path: '/about', fields: { 'board.list': board } };
    const value = stringifyList([{ name: 'A', title: 'President' }, { name: 'B', title: ' ' }], board);
    expect(copyProblem(page, { upsert: [{ key: 'board.list', value }], remove: [] })).toMatch(/entry 2/);
    const ok = stringifyList([{ name: 'A', title: 'President' }], board);
    expect(copyProblem(page, { upsert: [{ key: 'board.list', value: ok }], remove: [] })).toBeNull();
  });
});

describe('fillTokens', () => {
  it('fills known placeholders and leaves unknown ones as written', () => {
    expect(fillTokens('Ask {name} about {thing}.', { name: 'Jordan' })).toBe('Ask Jordan about {thing}.');
  });
  it('with no values, leaves the text alone', () => {
    expect(fillTokens('Ask {name}.', undefined)).toBe('Ask {name}.');
  });
});

describe('namespaced / slice', () => {
  it('round-trips one page’s values through the shared namespace', () => {
    const shared: CopyPage = { id: 'volunteering', title: 'V', path: '/v', fields: {} };
    const all = { ...namespaced(page, { 'hero.title': 'x' }), ...namespaced(shared, { 'coordinator.name': 'y' }) };
    expect(slice(page, all)).toEqual({ 'hero.title': 'x' });
    expect(slice(shared, all)).toEqual({ 'coordinator.name': 'y' });
  });
});

describe('telHref', () => {
  it('turns a written North American number into +1 and ten digits', () => {
    expect(telHref('(208) 882-4127')).toBe('+12088824127');
    expect(telHref('1-208-882-4127')).toBe('+12088824127');
  });
  it('keeps an international number as written, digits only', () => {
    expect(telHref('+44 20 7946 0958')).toBe('+442079460958');
  });
});

describe('images', () => {
  const pics: CopyPage = {
    id: 'pics',
    title: 'Pics',
    path: '/pics',
    fields: {
      'hero.photo': { label: 'Hero photo', kind: 'image', default: '' },
      'bg.photo': { label: 'Background photo', kind: 'image', default: '', decorative: true },
    },
  };
  const replaced = stringifyImage({ path: 'pics/hero.photo/1.jpg', alt: 'The marquee at dusk', focus: { x: 30, y: 10 } });

  it('the original is no replacement; junk reads as the original rather than a broken image', () => {
    expect(parseImage('')).toBeNull();
    expect(parseImage('not json')).toBeNull();
    expect(parseImage('{"alt":"no path"}')).toBeNull();
  });
  it('round-trips a replacement; a missing or junk focus reads as the centre', () => {
    expect(parseImage(replaced)).toEqual({ path: 'pics/hero.photo/1.jpg', alt: 'The marquee at dusk', focus: { x: 30, y: 10 } });
    expect(parseImage('{"path":"a.jpg"}')?.focus).toEqual({ x: 50, y: 50 });
    expect(parseImage('{"path":"a.jpg","focus":{"x":"left","y":5}}')?.focus).toEqual({ x: 50, y: 50 });
  });
  it('clamps and rounds the focus to whole percentages', () => {
    expect(parseImage(stringifyImage({ path: 'a.jpg', alt: '', focus: { x: 120.4, y: -3 } }))?.focus).toEqual({ x: 100, y: 0 });
    expect(parseImage(stringifyImage({ path: 'a.jpg', alt: '', focus: { x: 33.6, y: 66.4 } }))?.focus).toEqual({ x: 34, y: 66 });
  });
  it('reads the first version’s top / center / bottom as a focus', () => {
    expect(parseImage('{"path":"a.jpg","alt":"","position":"top"}')?.focus).toEqual({ x: 50, y: 0 });
    expect(parseImage('{"path":"a.jpg","alt":"","position":"bottom"}')?.focus).toEqual({ x: 50, y: 100 });
    expect(parseImage('{"path":"a.jpg","alt":"","position":"sideways"}')?.focus).toEqual({ x: 50, y: 50 });
  });
  it('stores a replacement; restoring the original deletes the row', () => {
    const live = defaultValues(pics);
    expect(copyChanges(pics, live, { ...live, 'hero.photo': replaced }, new Set())).toEqual({
      upsert: [{ key: 'hero.photo', value: replaced }],
      remove: [],
    });
    expect(copyChanges(pics, { ...live, 'hero.photo': replaced }, live, new Set(['hero.photo']))).toEqual({
      upsert: [],
      remove: ['hero.photo'],
    });
  });
  it('refuses a replacement with no description, unless the photo is decorative', () => {
    const undescribed = stringifyImage({ path: 'x.jpg', alt: ' ', focus: { x: 50, y: 50 } });
    expect(copyProblem(pics, { upsert: [{ key: 'hero.photo', value: undescribed }], remove: [] })).toMatch(/Hero photo.*describe/);
    expect(copyProblem(pics, { upsert: [{ key: 'bg.photo', value: undescribed }], remove: [] })).toBeNull();
    expect(copyProblem(pics, { upsert: [{ key: 'hero.photo', value: replaced }], remove: [] })).toBeNull();
  });
  it('refuses a stored value that is not a photo', () => {
    expect(copyProblem(pics, { upsert: [{ key: 'bg.photo', value: 'oops' }], remove: [] })).toMatch(/didn’t upload/);
  });
});
