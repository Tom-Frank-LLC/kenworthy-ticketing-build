import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * The words on /donate, edited in place on the page by signed-in staff.
 *
 * Stored in the single-row `donate_page_content` table, so staff can change
 * the wording without a deploy. The headings are plain text; the `_html`
 * blocks are editor HTML (the same rich-text editor and sanitiser Press and
 * Hiring use). The form itself (amounts, fields, the Donate button) is not
 * copy and stays in the component.
 */
export interface DonatePageCopy {
  eyebrow: string;
  heading: string;
  intro_html: string;
  mail_heading: string;
  mail_html: string;
  ways_heading: string;
  ways_html: string;
  closing_html: string;
}

export const DONATE_COPY_FIELDS = [
  'eyebrow',
  'heading',
  'intro_html',
  'mail_heading',
  'mail_html',
  'ways_heading',
  'ways_html',
  'closing_html',
] as const satisfies readonly (keyof DonatePageCopy)[];

/**
 * The wording as of December 2026, and what the migration seeds the row with.
 *
 * The page shows this only when the row cannot be read at all (a network or
 * database failure), so the donate page is never blank. It is not a fallback
 * for an empty field: a block staff clear on purpose stays gone.
 */
export const DEFAULT_DONATE_COPY: DonatePageCopy = {
  eyebrow: 'Support the Mission',
  heading: 'Keep the Marquee Lit',
  mail_heading: 'Or Mail Your Support',
  ways_heading: 'Additional Ways to Support',
  intro_html:
    '<p>Operational income covers about 70% of what we need to maintain the historic building, ' +
    'exceptional programming, and our role as a community gathering space. The rest comes from ' +
    'passionate people like you. Your tax-deductible gift secures the future of the arts on the Palouse.</p>',
  mail_html:
    '<p><strong>Kenworthy Performing Arts Centre</strong><br>PO Box 8126<br>Moscow, ID 83843</p>',
  ways_html:
    '<p><strong>Qualified Charitable Distribution (QCD)</strong><br>' +
    'A direct transfer of funds from your IRA custodian, payable to a qualified charity. ' +
    'QCDs can count toward satisfying your required minimum distributions (RMDs) for the year. ' +
    'Instruct the firm that manages your IRA to direct some or all of your RMD to Kenworthy.</p>' +
    '<p><strong>Stock Transfers</strong><br>' +
    'Contact your broker or financial advisor to send an electronic transfer using:</p>' +
    '<ul>' +
    '<li><p>Tax ID #: 82-0519693</p></li>' +
    '<li><p>DTC #: 0361</p></li>' +
    '<li><p>Account #: 44906167</p></li>' +
    '<li><p>Broker: DA Davidson &amp; Co.</p></li>' +
    '<li><p>872 Troy Rd Ste 130, Moscow, ID 83843</p></li>' +
    '<li><p>Contact: Rusty Schatz, 208-883-5396 or rschatz@dadco.com</p></li>' +
    '</ul>',
  closing_html:
    '<p>Would love to meet with you personally to discuss your desired level of giving. ' +
    '<a href="mailto:support@kenworthy.org?subject=Donation%20Inquiry">Send us an email</a> ' +
    'with any questions.</p>',
};

export interface DonatePageCopyState {
  /** `undefined` while loading. */
  copy: DonatePageCopy | undefined;
  /**
   * Whether `copy` is the stored row. False when the row could not be read
   * and the page is showing DEFAULT_DONATE_COPY instead, which must never be
   * offered for editing: saving it would overwrite whatever staff last wrote.
   */
  fromDatabase: boolean;
  /** Show a just-saved version without reading the row back. */
  replace: (next: DonatePageCopy) => void;
}

/** Fill any missing or null column with an empty string. */
function fromRow(row: Partial<Record<keyof DonatePageCopy, string | null>>): DonatePageCopy {
  const out = {} as DonatePageCopy;
  for (const f of DONATE_COPY_FIELDS) out[f] = row[f] ?? '';
  return out;
}

/** The page's copy, and whether it came from the database. */
export function useDonatePageCopy(): DonatePageCopyState {
  const [copy, setCopy] = useState<DonatePageCopy | undefined>(undefined);
  const [fromDatabase, setFromDatabase] = useState(false);
  useEffect(() => {
    let cancelled = false;
    supabase
      .from('donate_page_content')
      .select(DONATE_COPY_FIELDS.join(', '))
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          if (error) console.error('donate_page_content:', error);
          setCopy(DEFAULT_DONATE_COPY);
          setFromDatabase(false);
          return;
        }
        setCopy(fromRow(data as Partial<Record<keyof DonatePageCopy, string | null>>));
        setFromDatabase(true);
      });
    return () => { cancelled = true; };
  }, []);
  return { copy, fromDatabase, replace: setCopy };
}

/**
 * Write the whole copy back to the row.
 *
 * The row is seeded by migration and there is no INSERT policy, so this is an
 * UPDATE. `.select()` because a write RLS refuses comes back as 204 with no
 * error, which reads as success: no row back means nothing was saved.
 */
export async function saveDonatePageCopy(next: DonatePageCopy): Promise<void> {
  if (!next.heading.trim()) throw new Error('The page title can’t be empty.');
  const { data, error } = await supabase
    .from('donate_page_content')
    .update({ ...next })
    .eq('id', true)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Nothing was saved: this account can’t edit this page.');
}
