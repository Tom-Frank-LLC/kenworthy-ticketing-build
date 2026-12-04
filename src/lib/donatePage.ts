import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * The prose on /donate, edited from admin Pages > Donate.
 *
 * Stored in the single-row `donate_page_content` table as editor HTML (the same
 * rich-text editor and sanitiser Press and Hiring use), so staff can change the
 * wording without a deploy. The form itself (amounts, fields, the Donate
 * button) is not copy and stays in the component.
 */
export interface DonatePageCopy {
  intro_html: string;
  mail_html: string;
  ways_html: string;
  closing_html: string;
}

export const DONATE_COPY_FIELDS = ['intro_html', 'mail_html', 'ways_html', 'closing_html'] as const;

/**
 * The wording as of December 2026, and what the migration seeds the row with.
 *
 * The page shows this only when the row cannot be read at all (a network or
 * database failure), so the donate page is never blank. It is not a fallback
 * for an empty field: a block staff clear on purpose stays gone.
 */
export const DEFAULT_DONATE_COPY: DonatePageCopy = {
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

/**
 * The page's copy: `undefined` while loading, then the stored row, or the
 * defaults if the row could not be read.
 */
export function useDonatePageCopy(): DonatePageCopy | undefined {
  const [copy, setCopy] = useState<DonatePageCopy | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    supabase
      .from('donate_page_content')
      .select('intro_html, mail_html, ways_html, closing_html')
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          if (error) console.error('donate_page_content:', error);
          setCopy(DEFAULT_DONATE_COPY);
          return;
        }
        setCopy({
          intro_html: data.intro_html ?? '',
          mail_html: data.mail_html ?? '',
          ways_html: data.ways_html ?? '',
          closing_html: data.closing_html ?? '',
        });
      });
    return () => { cancelled = true; };
  }, []);
  return copy;
}
