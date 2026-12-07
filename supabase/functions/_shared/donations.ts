// Donation receipts and tribute notices.
//
// The bug this fixes: the Donate page told every donor "a receipt is on its
// way to {email}" and nothing in this codebase ever sent one. The receipt it
// meant was Square's own — which Square sends only from a production account,
// and never from the sandbox — so in testing the donor got silence, and in
// production they got a card receipt that says nothing about a 501(c)(3) gift
// and cannot be used as a tax record. Separately, `notify_email` — the person a
// tribute gift is made in honour or memory *for* — was collected on the form,
// validated, stored on the row, and then read by nothing at all.
//
// So there are two messages here, and they are deliberately different:
//
//   receipt  -> the donor. Amount, date, the tax-deductible acknowledgment with
//               the EIN, and the Square receipt link when we have one.
//   tribute  -> the person being notified. Who gave, in whose honour or memory,
//               and the donor's message. Never the amount: the size of someone
//               else's gift is not the recipient's business, and every
//               fundraising CRM omits it for the same reason.
//
// Composition is pure and lives at the top (covered by donations_test.ts);
// sending is at the bottom and mirrors the ticket path in deliver.ts — dispatch
// fire-and-forget, then write every outcome back to the row, because a
// fire-and-forget send that fails silently is exactly how this went unnoticed
// the first time.

import { sendTransactionalEmail } from './deliver.ts';
import { syncDonationToLgl } from './lgl.ts';
import { brand, serif, sans } from './brand.ts';
import {
  BOX_OFFICE_ADDRESS,
  emailLayout,
  esc,
  eyebrow,
  outlineButton,
  panel,
  paragraph,
  row,
  textFooter,
  VENUE_NAME,
  VENUE_SHORT,
} from './email-layout.ts';

/**
 * The charity's EIN, stated on every receipt.
 *
 * Same number the Donate page prints, and the reason a receipt exists at all: a
 * donor substantiating a deduction needs the organization's tax ID and a
 * statement about what they got back for the gift.
 */
export const TAX_ID = '82-0519693';

export type DedicationType = 'in_honor' | 'in_memory';

export interface DonationSummary {
  amountCents: number;
  donorName: string | null;
  dedicationType: DedicationType | null;
  dedicateTo: string | null;
  notifyName: string | null;
  /**
   * Whether we hold an address for the person named above. The receipt claims
   * "we have also notified them" only when this is set, because that is the
   * same condition the tribute send is gated on — a name with no address means
   * nobody was told, and saying otherwise on a receipt is a lie the donor
   * cannot check.
   */
  notifyEmail?: string | null;
  message: string | null;
  /** Square's own receipt, when the charge produced one. */
  receiptUrl: string | null;
  /** ISO timestamp of the gift — the date that goes on the receipt. */
  createdAt: string;
  /** True when this gift was added to a ticket purchase rather than given alone. */
  bundled: boolean;
}

export function formatMoney(cents: number): string {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}

/** "August 13, 2026" — the gift date, in the theatre's own words. */
export function formatGiftDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/Los_Angeles',
  });
}

/**
 * "In honor of Jane Doe" / "In memory of Jane Doe", or null.
 *
 * Null when either half is missing: a dedication type with nobody named is not
 * a dedication, and printing "In memory of" followed by nothing is worse than
 * printing nothing.
 */
export function dedicationPhrase(
  type: DedicationType | null,
  dedicateTo: string | null,
): string | null {
  if (!type || !dedicateTo?.trim()) return null;
  const label = type === 'in_memory' ? 'In memory of' : 'In honor of';
  return `${label} ${dedicateTo.trim()}`;
}

// ---------------------------------------------------------------------------
// Donor-supplied text — bounded, and never a link
// ---------------------------------------------------------------------------
//
// The tribute notice goes to whatever address the donor typed, from the
// theatre's own verified sender, carrying the donor's own words. That is the
// point of it, and it is also a phishing kit for a dollar (audit L16): "<name>
// … Their message: claim your refund at evil.example". The HTML is escaped, so
// there is no markup injection, but mail clients turn plain-text addresses
// into links on their own.
//
// The decision is to REFUSE links at the form, not to strip or defang them:
//
//   * Stripping silently edits someone's tribute — possibly a message about a
//     person who has died — and sends the edited version in their name. They
//     are at the form, and can be asked instead.
//   * Defanging ("evil[.]example") keeps the attack. The lure is the text; a
//     reader who has been told to visit an address will type it.
//   * Nothing an honest tribute needs is lost: it is a note to a person, not a
//     place to send them.
//
// And at render, any link that is somehow in a stored row (a gift recorded
// before this rule, or written by a path that skipped it) is replaced rather
// than sent. Both emails, every free-text field: the receipt goes to an
// address the requester chose too.
//
// What this does not stop: a lure spelled out ("evil dot example") is still
// text a person could follow. The length caps bound how much of it there is.

/** Caps on every free-text field of a public gift. Far above any real one. */
export const DONATION_TEXT_CAPS = {
  donorName: 200,
  dedicateTo: 200,
  notifyName: 200,
  message: 1000,
  email: 320,
  phone: 40,
} as const;

/**
 * The top-level domains a bare `name.tld` is matched against: every two-letter
 * country code (`[a-z]{2}`), the punycode form, and the generic ones in common
 * — or abusive — use. Mail clients autolink against the real TLD list, so a
 * bare word after a dot ("J.Smith", "St.Louis") is not a link to them and
 * should not be one to us; matching any letters after a dot refused real names.
 */
const GENERIC_TLDS =
  'com|net|org|edu|gov|mil|int|info|biz|name|pro|mobi|asia|xyz|top|site|online|club|shop|store|' +
  'app|dev|page|link|click|live|life|love|art|blog|news|email|zip|mov|icu|buzz|cyou|work|fun|' +
  'space|website|tech|today|world|vip|win|bid|loan|money|support|help|services|digital|cloud|host';

/**
 * Anything a mail client would turn into a link: a scheme or `www.` address,
 * or a bare `name.tld` (which also catches the domain of an email address).
 * Errs towards matching — a false positive costs the donor one retyped word,
 * and the refusal quotes the word so they can see which.
 */
const LINK_RE = new RegExp(
  String.raw`(?:\b[a-z][a-z0-9+.-]*:\/\/|\bwww\.)[^\s<>"']+` +
    String.raw`|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*` +
    String.raw`\.(?:[a-z]{2}|xn--[a-z0-9-]{1,59}|` + GENERIC_TLDS + String.raw`)\b(?:\/[^\s<>"']*)?`,
  'i',
);

/** The first thing in `text` that would render as a link, or null. */
export function findLink(text: string | null | undefined): string | null {
  if (!text) return null;
  const m = LINK_RE.exec(text);
  return m ? m[0] : null;
}

/** `text` with every link-like run replaced. For rendering stored rows. */
export function withoutLinks(text: string | null): string | null {
  if (!text) return text;
  return text.replace(new RegExp(LINK_RE.source, 'gi'), '[link removed]');
}

export interface DonorText {
  donorName: string | null;
  donorEmail: string | null;
  donorPhone: string | null;
  dedicateTo: string | null;
  notifyName: string | null;
  notifyEmail: string | null;
  message: string | null;
}

/**
 * Why this gift's text may not be accepted, as a sentence for the donor, or
 * null. The public donation path calls this before anything is written.
 */
export function donorTextError(t: DonorText): string | null {
  const tooLong: Array<[string | null, number, string]> = [
    [t.donorName, DONATION_TEXT_CAPS.donorName, 'Your name'],
    [t.donorEmail, DONATION_TEXT_CAPS.email, 'Your email'],
    [t.donorPhone, DONATION_TEXT_CAPS.phone, 'Your phone number'],
    [t.dedicateTo, DONATION_TEXT_CAPS.dedicateTo, 'The name this gift honors'],
    [t.notifyName, DONATION_TEXT_CAPS.notifyName, 'The name to notify'],
    [t.notifyEmail, DONATION_TEXT_CAPS.email, 'The email to notify'],
    [t.message, DONATION_TEXT_CAPS.message, 'The message'],
  ];
  for (const [value, cap, label] of tooLong) {
    if (value && value.length > cap) return `${label} is too long — please keep it under ${cap} characters.`;
  }

  // Emails are fields that legitimately contain a domain; everything that
  // reaches an email body as prose must not.
  const prose: Array<[string | null, string]> = [
    [t.donorName, 'your name'],
    [t.dedicateTo, 'the name this gift honors'],
    [t.notifyName, 'the name to notify'],
    [t.message, 'the message'],
  ];
  for (const [value, label] of prose) {
    const link = findLink(value);
    if (link) {
      return `Please leave web and email addresses out of ${label} — "${link}" looks like one. We send this text by email, and links in it are not allowed.`;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Mailing address — optional, and whole or not at all
// ---------------------------------------------------------------------------

/**
 * A mailing address the donor chose to add to their donor record. Its one use
 * is Little Green Light: staff merge an online gift into the donor they
 * already know, and a name and an email were not enough to do that (staff,
 * Dec 2026). Never emailed, so no link rule; US-shaped, so no country.
 */
export interface DonorAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
}

/** Caps, matching the CHECK on donations (20261207035459). */
export const ADDRESS_CAPS = { street: 200, city: 100, state: 50, postalCode: 20 } as const;

/** The donations columns for an address, or all null for none. */
export function addressColumns(a: DonorAddress | null) {
  return {
    donor_street: a?.street ?? null,
    donor_city: a?.city ?? null,
    donor_state: a?.state ?? null,
    donor_postal_code: a?.postalCode ?? null,
  };
}

/**
 * The address in a request body, null when none was given, or a sentence for
 * the donor. Absent, null, or every field blank all mean "no address": the box
 * was not ticked. A partly filled address is refused, not half stored: the
 * donor ticked the box meaning to give one, and a street with no town merges
 * nobody.
 */
export function readDonorAddress(
  raw: unknown,
): { ok: true; address: DonorAddress | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, address: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'That mailing address could not be read.' };
  const r = raw as Record<string, unknown>;
  const field = (k: string) => (typeof r[k] === 'string' ? (r[k] as string).trim().replace(/\s+/g, ' ') : '');
  const a: DonorAddress = {
    street: field('street'),
    city: field('city'),
    state: field('state'),
    postalCode: field('postalCode'),
  };
  if (!a.street && !a.city && !a.state && !a.postalCode) return { ok: true, address: null };
  const labels: Record<keyof DonorAddress, string> = {
    street: 'street address', city: 'city', state: 'state', postalCode: 'ZIP code',
  };
  const missing = (Object.keys(labels) as Array<keyof DonorAddress>).filter((k) => !a[k]).map((k) => labels[k]);
  if (missing.length) {
    return { ok: false, error: `Please add your ${missing.join(', ')}, or untick "Add my mailing address".` };
  }
  for (const k of Object.keys(labels) as Array<keyof DonorAddress>) {
    if (a[k].length > ADDRESS_CAPS[k]) {
      return { ok: false, error: `Your ${labels[k]} is too long — please keep it under ${ADDRESS_CAPS[k]} characters.` };
    }
  }
  return { ok: true, address: a };
}

/**
 * The emails' view of a stored donation row. Every donor-typed field passes
 * through `withoutLinks` here, once, so neither email can carry a link whatever
 * path wrote the row.
 */
export function donationSummaryFromRow(d: Record<string, any>): DonationSummary {
  return {
    amountCents: Number(d.amount_cents) || 0,
    donorName: withoutLinks(d.donor_name ?? null),
    dedicationType: (d.dedication_type as DedicationType | null) ?? null,
    dedicateTo: withoutLinks(d.dedicate_to ?? null),
    notifyName: withoutLinks(d.notify_name ?? null),
    notifyEmail: d.notify_email ?? null,
    message: withoutLinks(d.message ?? null),
    receiptUrl: d.square_receipt_url ?? null,
    createdAt: d.created_at,
    bundled: d.source === 'ticket_checkout' || d.source === 'staff_pos',
  };
}

// ---------------------------------------------------------------------------
// Donor receipt
// ---------------------------------------------------------------------------

/** "$50", not "$50.00" — a subject line is read at a glance. */
export function formatMoneyCompact(cents: number): string {
  const dollars = (cents || 0) / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : formatMoney(cents);
}

/**
 * Confirmation that the tribute is going somewhere, for the donor who asked us
 * to tell someone. Gated on exactly what the send is gated on — an address for
 * the recipient, and a dedication to tell them about — so the receipt cannot
 * promise a message that was never addressed.
 *
 * Future tense on purpose. This receipt is composed and sent *before* the
 * tribute, so at the moment the donor reads it the second email has been
 * addressed but not necessarily delivered. "We will notify" is true when it is
 * written; "we have notified" would be a claim about something that had not
 * happened yet, and a failure afterwards would leave it standing as a lie.
 */
export function notifiedLine(d: DonationSummary): string | null {
  const name = d.notifyName?.trim();
  if (!name || !d.notifyEmail?.trim()) return null;
  if (!dedicationPhrase(d.dedicationType, d.dedicateTo)) return null;
  return `We will also notify ${name} of your gracious gift.`;
}

export function buildReceiptSubject(d: DonationSummary): string {
  return `Your ${formatMoneyCompact(d.amountCents)} gift to the ${VENUE_SHORT}`;
}

export function buildReceiptText(d: DonationSummary): string {
  const first = d.donorName ? d.donorName.trim().split(/\s+/)[0] : null;
  const dedication = dedicationPhrase(d.dedicationType, d.dedicateTo);
  const notified = notifiedLine(d);
  const lines: string[] = [];

  lines.push(first ? `Hi ${first},` : 'Hi there,');
  lines.push('');
  lines.push(
    d.bundled
      ? 'Thank you for adding a gift to your ticket order. It goes straight to keeping the marquee lit.'
      : 'Thank you. Your gift goes straight to keeping the marquee lit at 508 South Main.',
  );
  lines.push('');
  lines.push(`Gift: ${formatMoney(d.amountCents)}`);
  lines.push(`Date: ${formatGiftDate(d.createdAt)}`);
  if (dedication) lines.push(dedication);
  lines.push('');
  lines.push(
    `${VENUE_NAME} is a 501(c)(3) non-profit organization, Tax ID ${TAX_ID}. ` +
      'No goods or services were provided in exchange for this contribution, so it is ' +
      'tax-deductible to the full extent allowed by law. Keep this receipt for your records.',
  );
  if (d.bundled) {
    lines.push('');
    lines.push(
      'Your tickets are confirmed separately and were emailed to you on their own — this ' +
        'message covers only the donation. Sales tax applies to tickets; your gift was not taxed.',
    );
  }
  if (notified) {
    lines.push('');
    lines.push(notified);
  }
  if (d.receiptUrl) {
    lines.push('');
    lines.push(`Card receipt from Square: ${d.receiptUrl}`);
  }
  lines.push('');
  lines.push(...textFooter());
  return lines.join('\n');
}

export function buildReceiptHtml(d: DonationSummary): string {
  const first = d.donorName ? esc(d.donorName.trim().split(/\s+/)[0]) : null;
  const greeting = first ? `Hi ${first},` : 'Hi there,';
  const dedication = dedicationPhrase(d.dedicationType, d.dedicateTo);

  // Shell, palette and sign-off come from email-layout.ts, so this reads as the
  // same piece of stationery as the ticket and film-pass emails.
  const content = `
          ${row(
            `${paragraph(greeting)}
             <div style="padding-top:8px;">${paragraph(
               d.bundled
                 ? 'Thank you for adding a gift to your ticket order — it goes straight to keeping the marquee lit.'
                 : 'Thank you. Your gift goes straight to keeping the marquee lit at 508 South Main.',
             )}</div>`,
            '28px 28px 4px',
          )}

          ${row(`
            <div style="font:700 30px/1.2 ${serif};color:${brand.ink};">
              ${esc(formatMoney(d.amountCents))}
            </div>
            <div style="font:400 14px/1.6 ${sans};color:${brand.soft};padding-top:6px;">
              ${esc(formatGiftDate(d.createdAt))}
            </div>${
              dedication
                ? `
            <div style="font:400 15px/1.6 ${serif};color:${brand.body};padding-top:10px;font-style:italic;">
              ${esc(dedication)}
            </div>`
                : ''
            }
          `)}

          ${row(
            panel(`
              <div style="padding-bottom:8px;">${eyebrow('Your tax receipt')}</div>
              <div style="font:400 14px/1.7 ${sans};color:${brand.body};">
                ${esc(VENUE_NAME)} is a 501(c)(3) non-profit organization,
                Tax ID <strong style="color:${brand.ink};">${esc(TAX_ID)}</strong>.
                No goods or services were provided in exchange for this contribution,
                so it is tax-deductible to the full extent allowed by law.
                Keep this email for your records.
              </div>
            `),
          )}${
            d.bundled
              ? `

          ${row(
            `<div style="font:400 13px/1.7 ${sans};color:${brand.soft};">
              Your tickets are confirmed and were sent in their own email — this one covers
              only the donation. Sales tax applies to tickets; your gift was not taxed.
            </div>`,
            '18px 28px 0',
          )}`
              : ''
          }${
            notifiedLine(d)
              ? `

          ${row(
            `<div style="font:400 14px/1.7 ${sans};color:${brand.body};">
              ${esc(notifiedLine(d))}
            </div>`,
            '18px 28px 0',
          )}`
              : ''
          }${
            d.receiptUrl
              ? `

          <tr>
            <td align="center" style="padding:22px 28px 0;">
              ${outlineButton(d.receiptUrl, 'View your card receipt')}
            </td>
          </tr>`
              : ''
          }

          <tr><td style="height:28px;line-height:28px;font-size:0;">&nbsp;</td></tr>`;

  return emailLayout({
    title: buildReceiptSubject(d),
    preheader: `Your receipt for a ${formatMoney(d.amountCents)} tax-deductible gift to the ${VENUE_SHORT}.`,
    contentHtml: content,
  });
}

// ---------------------------------------------------------------------------
// Tribute notice — to the person the gift honours or remembers
// ---------------------------------------------------------------------------

export function buildTributeSubject(d: DonationSummary): string {
  return d.dedicationType === 'in_memory'
    ? `A gift to the ${VENUE_SHORT} in memory of someone you love`
    : `A gift to the ${VENUE_SHORT} in your honor`;
}

/** The donor as the notified person should see them named. */
function donorLabel(d: DonationSummary): string {
  const name = d.donorName?.trim();
  return name || 'Someone';
}

export function buildTributeText(d: DonationSummary): string {
  const first = d.notifyName ? d.notifyName.trim().split(/\s+/)[0] : null;
  const inWhat = d.dedicationType === 'in_memory' ? 'in memory' : 'in honor';
  const who = d.dedicateTo?.trim();
  const lines: string[] = [];

  lines.push(first ? `Hi ${first},` : 'Hi there,');
  lines.push('');
  lines.push(
    `${donorLabel(d)} has made a donation to ${VENUE_NAME} ${inWhat} of ${who || 'someone dear to them'}.`,
  );
  if (d.message) {
    lines.push('');
    lines.push('They wanted you to have this message:');
    lines.push('');
    lines.push(`  ${d.message}`);
  }
  lines.push('');
  lines.push(
    'Gifts like this one keep our 1926 theatre running — the projector, the screen, the ' +
      'marquee, and the seats our town has sat in for a hundred years.',
  );
  lines.push('');
  lines.push('With gratitude,');
  lines.push(...textFooter());
  return lines.join('\n');
}

export function buildTributeHtml(d: DonationSummary): string {
  const first = d.notifyName ? esc(d.notifyName.trim().split(/\s+/)[0]) : null;
  const greeting = first ? `Hi ${first},` : 'Hi there,';
  const inWhat = d.dedicationType === 'in_memory' ? 'in memory' : 'in honor';
  const who = esc(d.dedicateTo?.trim() || 'someone dear to them');

  // No amount anywhere in this message, by design — see the note at the top.
  const content = `
          ${row(paragraph(greeting), '28px 28px 0')}

          ${row(
            `<div style="font:400 19px/1.5 ${serif};color:${brand.ink};">
              ${esc(donorLabel(d))} has made a donation to the ${esc(VENUE_SHORT)}
              ${inWhat} of ${who}.
            </div>`,
            '18px 28px 0',
          )}${
            d.message
              ? `

          ${row(
            panel(`
              <div style="padding-bottom:8px;">${eyebrow('Their message')}</div>
              <div style="font:400 15px/1.7 ${serif};color:${brand.body};font-style:italic;">
                ${esc(d.message)}
              </div>
            `),
          )}`
              : ''
          }

          ${row(
            `<div style="font:400 14px/1.7 ${sans};color:${brand.body};">
              Gifts like this one keep our 1926 theatre running — the projector, the screen,
              the marquee, and the seats our town has sat in for a hundred years.
            </div>`,
          )}

          <tr><td style="height:28px;line-height:28px;font-size:0;">&nbsp;</td></tr>`;

  return emailLayout({
    title: buildTributeSubject(d),
    preheader: `${donorLabel(d)} made a gift to the ${VENUE_SHORT} ${inWhat} of ${d.dedicateTo?.trim() || 'someone dear to them'}.`,
    contentHtml: content,
    footerNote: 'With gratitude,',
  });
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

export type DonationEmailOutcome = 'sent' | 'skipped' | 'failed';

export interface DonationDeliveryResult {
  receipt: DonationEmailOutcome;
  tribute: DonationEmailOutcome;
  errors: string[];
}

/**
 * Send whichever of the two donation emails this row calls for.
 *
 * `admin` must be a service-role client. Safe to call twice: each message is
 * guarded by its own sent-at column, so a retry or a double dispatch does not
 * thank someone twice. `force` is for an operator re-send.
 */
export async function deliverDonationEmails(
  admin: any,
  donationId: string,
  opts: { force?: boolean } = {},
): Promise<DonationDeliveryResult> {
  const result: DonationDeliveryResult = { receipt: 'skipped', tribute: 'skipped', errors: [] };

  const { data: d, error } = await admin
    .from('donations')
    .select(
      'id, amount_cents, donor_name, donor_email, dedication_type, dedicate_to, notify_name, notify_email, message, status, square_receipt_url, created_at, source, confirmation_sent_at, notify_sent_at',
    )
    .eq('id', donationId)
    .maybeSingle();

  if (error || !d) {
    result.errors.push(error?.message || 'Donation not found');
    return result;
  }
  // Nothing is sent for a gift that did not complete: a declined card must not
  // produce a tax receipt.
  if (d.status !== 'completed') {
    result.errors.push(`Donation status is ${d.status}`);
    return result;
  }

  const summary = donationSummaryFromRow(d);

  // ---- Donor receipt ------------------------------------------------------
  if (d.donor_email && (!d.confirmation_sent_at || opts.force)) {
    const sent = await sendTransactionalEmail(
      d.donor_email,
      buildReceiptSubject(summary),
      buildReceiptHtml(summary),
      buildReceiptText(summary),
    );
    if (sent.ok) {
      result.receipt = 'sent';
      await admin
        .from('donations')
        .update({ confirmation_sent_at: new Date().toISOString(), confirmation_error: null })
        .eq('id', d.id);
    } else {
      result.receipt = 'failed';
      result.errors.push(sent.error);
      console.error('[donations] receipt failed', d.id, sent.error);
      await admin
        .from('donations')
        .update({ confirmation_error: sent.error.slice(0, 500) })
        .eq('id', d.id);
    }
  }

  // ---- Tribute notice -----------------------------------------------------
  // Only for a gift that actually names someone: a notify address with no
  // dedication would produce "in honor of nobody".
  const hasTribute =
    !!d.notify_email && !!dedicationPhrase(summary.dedicationType, summary.dedicateTo);

  if (hasTribute && (!d.notify_sent_at || opts.force)) {
    const sent = await sendTransactionalEmail(
      d.notify_email,
      buildTributeSubject(summary),
      buildTributeHtml(summary),
      buildTributeText(summary),
    );
    if (sent.ok) {
      result.tribute = 'sent';
      await admin
        .from('donations')
        .update({ notify_sent_at: new Date().toISOString(), notify_error: null })
        .eq('id', d.id);
    } else {
      result.tribute = 'failed';
      result.errors.push(sent.error);
      console.error('[donations] tribute failed', d.id, sent.error);
      await admin
        .from('donations')
        .update({ notify_error: sent.error.slice(0, 500) })
        .eq('id', d.id);
    }
  }

  return result;
}

/**
 * Everything that has to happen after a gift's money is in: the donor's
 * receipt, the tribute notice, and the gift landing in Little Green Light.
 *
 * Every donation path calls exactly this — the Donate page, a gift bundled with
 * an online ticket order, and one taken at the box office — so a donation is
 * acknowledged and recorded in the CRM the same way regardless of which door it
 * came through.
 *
 * Kept off the request's critical path by waitUntil: a slow Resend or a slow
 * LGL must never delay the thank-you screen, and neither can fail a payment
 * that already went through. Both halves write their own outcome to the
 * donation row, so a failure is visible in the admin instead of lost — which is
 * what went wrong the first time.
 */
export function settleDonation(admin: any, donationId: string): Promise<void> {
  const work = (async () => {
    const [emails, lgl] = await Promise.all([
      deliverDonationEmails(admin, donationId).catch((e): DonationDeliveryResult => ({
        receipt: 'failed',
        tribute: 'failed',
        errors: [String(e)],
      })),
      syncDonationToLgl(admin, donationId).catch((e) => ({
        ok: false as const,
        error: String(e),
        status: 500,
      })),
    ]);
    if (emails.errors.length) console.error('[donations] email issues', donationId, emails.errors);
    if (!lgl.ok) console.error('[donations] lgl sync failed', donationId, lgl.error);
  })();

  // @ts-ignore — EdgeRuntime exists only in the Supabase edge runtime.
  if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
    // @ts-ignore
    EdgeRuntime.waitUntil(work);
  }
  return work;
}
