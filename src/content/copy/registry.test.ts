import { describe, expect, it } from 'vitest';
import { SITE_COPY_PAGES } from './index';
import { parseList } from '@/lib/siteCopy';

// `?raw` via import.meta.glob rather than node:fs: the app tsconfig has no
// node types (same as embedNames.test.ts).
const SOURCES = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('site copy registry', () => {
  it('page ids and field keys fit the table’s CHECK constraints, and ids are unique', () => {
    const ids = SITE_COPY_PAGES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const page of SITE_COPY_PAGES) {
      expect(page.id).toMatch(/^[a-z0-9-]{1,40}$/);
      for (const key of Object.keys(page.fields)) expect(key, `${page.id}.${key}`).toMatch(/^[a-z0-9_.-]{1,80}$/);
    }
  });

  it('every field has a label and its original wording', () => {
    for (const page of SITE_COPY_PAGES) {
      for (const [key, f] of Object.entries(page.fields)) {
        expect(f.label.trim(), `${page.id}.${key} label`).not.toBe('');
        // An image's original is bundled and drawn by the page; '' stands for it.
        if (f.kind === 'image') {
          expect(f.default, `${page.id}.${key} image default`).toBe('');
          continue;
        }
        expect(f.default.trim(), `${page.id}.${key} default`).not.toBe('');
        if (f.kind === 'html') expect(f.default, `${page.id}.${key} is HTML`).toMatch(/^</);
        if (f.kind === 'list') {
          expect(f.columns?.length, `${page.id}.${key} has columns`).toBeGreaterThan(0);
          const items = JSON.parse(f.default);
          expect(Array.isArray(items) && items.length > 0, `${page.id}.${key} default is a non-empty array`).toBe(true);
          expect(parseList(f.default, f), `${page.id}.${key} default round-trips`).toEqual(items);
        }
        if (f.tokens) {
          for (const t of Object.keys(f.tokens)) expect(f.default, `${page.id}.${key} uses {${t}}`).toContain(`{${t}}`);
        }
      }
    }
  });

  // A key that names no field throws at render. This finds it at test time
  // instead, for every literal key in the source. It cannot tell which page a
  // component is on, so it checks the key exists on some registered page.
  it('every <Copy k>, <CopyRich k>, <CopyImage k> and useCopy key in the source exists', () => {
    const all = new Set(SITE_COPY_PAGES.flatMap((p) => Object.keys(p.fields)));
    const missing: string[] = [];
    for (const [file, text] of Object.entries(SOURCES)) {
      for (const m of text.matchAll(/<Copy(?:Rich|List|Image)?\s[^>]*?\bk="([^"]+)"/g)) if (!all.has(m[1])) missing.push(`${file}: ${m[1]}`);
      for (const m of text.matchAll(/useCopy\(\s*['"]([^'"]+)['"]/g)) if (!all.has(m[1])) missing.push(`${file}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });
});
