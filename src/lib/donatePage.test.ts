import { describe, it, expect, vi } from 'vitest';
import sql from '../../supabase/migrations/20261204000916_donate_page_content.sql?raw';
import headingsSql from '../../supabase/migrations/20261204090322_donate_page_headings.sql?raw';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { DEFAULT_DONATE_COPY, DONATE_COPY_FIELDS } from './donatePage';

/**
 * The migration seeds donate_page_content, and DEFAULT_DONATE_COPY is what the
 * page shows if that row cannot be read. They must be the same words, or the
 * page reads differently depending on whether the database answered.
 */
describe('DEFAULT_DONATE_COPY', () => {
  it('matches the text the migration seeds', () => {
    const values = sql.match(/VALUES \(\s*true,([\s\S]*?)\)\s*ON CONFLICT/)![1];
    const seeded = [...values.matchAll(/'((?:[^']|'')*)'/g)].map(m => m[1].replace(/''/g, "'"));
    // Column order in the INSERT.
    expect(seeded).toEqual([
      DEFAULT_DONATE_COPY.intro_html,
      DEFAULT_DONATE_COPY.mail_html,
      DEFAULT_DONATE_COPY.ways_html,
      DEFAULT_DONATE_COPY.closing_html,
    ]);
  });

  it('matches the headings the second migration defaults to', () => {
    for (const field of ['eyebrow', 'heading', 'mail_heading', 'ways_heading'] as const) {
      const m = headingsSql.match(new RegExp(`${field}\\s+text NOT NULL DEFAULT '((?:[^']|'')*)'`));
      expect(m, field).not.toBeNull();
      expect(m![1].replace(/''/g, "'")).toBe(DEFAULT_DONATE_COPY[field]);
    }
    expect([...DONATE_COPY_FIELDS].sort()).toEqual(Object.keys(DEFAULT_DONATE_COPY).sort());
  });
});
