import { describe, expect, it } from 'vitest';
import { parsePages, safeFileName, sortByFileName, titleFromFileName } from './showProgram';

describe('parsePages', () => {
  it('keeps well-formed pages in order', () => {
    const pages = [
      { path: 'a/page-1.jpg', width: 1600, height: 2263 },
      { path: 'a/page-2.jpg', width: 1600, height: 2263 },
    ];
    expect(parsePages(pages)).toEqual(pages);
  });

  it('drops entries that would render as a broken image', () => {
    expect(
      parsePages([
        { path: 'ok.jpg', width: 10, height: 20 },
        { path: '', width: 10, height: 20 },
        { path: 'no-size.jpg' },
        { path: 'zero.jpg', width: 0, height: 20 },
        null,
        'page.jpg',
      ]),
    ).toEqual([{ path: 'ok.jpg', width: 10, height: 20 }]);
  });

  it('treats anything that is not an array as no pages', () => {
    expect(parsePages(null)).toEqual([]);
    expect(parsePages({ path: 'x.jpg', width: 1, height: 1 })).toEqual([]);
  });
});

describe('sortByFileName', () => {
  it('orders numbered scans the way a person numbered them', () => {
    const files = ['page-10.jpg', 'page-2.jpg', 'Page-1.jpg'].map((name) => ({ name }));
    expect(sortByFileName(files).map((f) => f.name)).toEqual(['Page-1.jpg', 'page-2.jpg', 'page-10.jpg']);
  });

  it('does not reorder the array it was given', () => {
    const files = [{ name: 'b' }, { name: 'a' }];
    sortByFileName(files);
    expect(files.map((f) => f.name)).toEqual(['b', 'a']);
  });
});

describe('titleFromFileName', () => {
  it('turns a file name into a readable title', () => {
    expect(titleFromFileName('La-Boheme_Program--FINAL.pdf')).toBe('La Boheme Program FINAL');
    expect(titleFromFileName('Nutcracker 2026.jpeg')).toBe('Nutcracker 2026');
  });
});

describe('safeFileName', () => {
  it('keeps only storage-safe characters', () => {
    expect(safeFileName('Program (final) é.pdf')).toBe('Program__final___.pdf');
  });

  it('never returns an empty name', () => {
    expect(safeFileName('')).toBe('file');
  });
});
