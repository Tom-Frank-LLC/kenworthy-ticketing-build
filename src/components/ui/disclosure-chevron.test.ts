import { describe, expect, it } from 'vitest';

/**
 * The site's rule for expand/collapse arrows (Tom, 16 Dec 2026): right when
 * collapsed, down when expanded (ui/disclosure-chevron.tsx). Before it, several
 * sections pointed down when closed and flipped up when open. This finds that
 * pattern coming back.
 */
const SOURCES = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('disclosure arrows', () => {
  it('nothing flips an arrow to point up when it opens', () => {
    const found: string[] = [];
    for (const [file, text] of Object.entries(SOURCES)) {
      // A state-driven half turn: `open ? 'rotate-180'`, `data-[state=open]…:rotate-180`.
      for (const m of text.matchAll(/(?:\b(?:open|expanded|isOpen)\b[^\n]{0,40}rotate-180|data-\[state=open\][^\s"'`]*rotate-180)/g)) {
        found.push(`${file}: ${m[0]}`);
      }
    }
    expect(found).toEqual([]);
  });

  it('ChevronUp is used only by the select list’s scroll button', () => {
    const allowed = new Set(['/src/components/ui/select.tsx']);
    const found = Object.entries(SOURCES)
      .filter(([file, text]) => !allowed.has(file) && /<ChevronUp\b/.test(text))
      .map(([file]) => file);
    expect(found).toEqual([]);
  });
});
