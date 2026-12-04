import DOMPurify from 'dompurify';
import { htmlToPlainText, toMetaDescription } from './plainText';

/**
 * The plain-text helpers live in `plainText.ts` so the Cloudflare Worker can
 * share them without pulling DOMPurify into its bundle. Re-exported here so
 * every existing import site keeps working.
 */
export { htmlToPlainText, toMetaDescription };

/**
 * The description fields hold HTML now, written by the admin rich-text editor.
 *
 * Two facts drive everything in this file:
 *
 * 1. **The rows are mixed.** Every description written before the editor
 *    shipped is plain text with newlines, and stays that way until somebody
 *    edits it. There is no migration — `toRichHtml` normalises at read time
 *    instead, so an untouched row renders exactly as it did under the old
 *    `whitespace-pre-line` markup.
 * 2. **The writers are not all staff.** `/host` lets an external event
 *    organiser edit the same `description` column the public showing page
 *    renders (`HostDashboard.tsx`). Sanitising on render is therefore
 *    load-bearing, not decoration. Nothing here trusts stored HTML.
 *
 * See `docs/briefs/FINDINGS-richtext-description-surface.md` for the full consumer map.
 */

/**
 * Everything the editor can produce, and nothing else. Deliberately small: no
 * images, no tables, no styling attributes, no `<span>`. Widening this list
 * means widening what a host account can put on a public page, so treat it as a
 * security boundary rather than a formatting preference.
 */
const ALLOWED_TAGS = [
  'p', 'br', 'strong', 'b', 'em', 'i',
  'ul', 'ol', 'li', 'a', 'h3', 'blockquote', 'hr',
];

const ALLOWED_ATTR = ['href', 'target', 'rel'];

/**
 * Absolute http(s), mail, phone, root-relative and same-page only.
 *
 * This is stricter than DOMPurify's default, which permits a longer scheme
 * list. `javascript:` and `data:` are what matter — both are excluded by not
 * being named here.
 */
const ALLOWED_URI = /^(?:https?:|mailto:|tel:|\/|#)/i;

/** Does this value already carry markup we recognise? */
const HAS_MARKUP = new RegExp(`</?(?:${ALLOWED_TAGS.join('|')})\\b[^>]*>`, 'i');

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Registered once, at module load. DOMPurify hooks are global to the module
 * instance, and this file is the only place the app sanitises, so a single
 * registration is safe — but it is the reason all sanitising must go through
 * `sanitizeRichText` rather than calling DOMPurify directly elsewhere.
 */
let hooked = false;
function ensureHook() {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof Element) || node.tagName !== 'A') return;
    const href = node.getAttribute('href') ?? '';
    // A link the allowlist rejected is left in place as plain text rather than
    // silently deleted along with the words the author wrote inside it.
    if (!ALLOWED_URI.test(href)) {
      node.removeAttribute('href');
      node.removeAttribute('target');
      node.removeAttribute('rel');
      return;
    }
    // Always set, never trusted from the stored markup: `rel` is what stops the
    // opened page from reaching back through `window.opener`.
    node.setAttribute('rel', 'noopener noreferrer');
    if (/^https?:/i.test(href)) node.setAttribute('target', '_blank');
    else node.removeAttribute('target');
  });
}

/** True when the value looks like editor output rather than legacy plain text. */
export function looksLikeHtml(value: string | null | undefined): boolean {
  return !!value && HAS_MARKUP.test(value);
}

/**
 * Legacy plain text to the markup the old renderers implied: a blank line
 * starts a paragraph, a single newline is a line break.
 *
 * This is the exact behaviour of `whitespace-pre-line` plus the blank-line
 * split that `backstageParagraphs()` used to do, which is why untouched rows
 * look unchanged after the editor ships.
 */
export function plainTextToHtml(text: string | null | undefined): string {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';
  return trimmed
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Run stored markup through the allowlist. Never skip this before rendering. */
export function sanitizeRichText(html: string | null | undefined): string {
  if (!html) return '';
  ensureHook();
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: ALLOWED_URI,
    // Keeps the text of a stripped element instead of deleting it with the tag.
    KEEP_CONTENT: true,
  });
}

/**
 * The one entry point for turning a stored description into safe display HTML,
 * whichever era it was written in. Used by `<RichText>` and by the editor when
 * it loads a value.
 */
export function toRichHtml(value: string | null | undefined): string {
  if (!value || !value.trim()) return '';
  return looksLikeHtml(value)
    ? sanitizeRichText(value)
    : plainTextToHtml(value);
}

/**
 * Whether a value carries any actual copy.
 *
 * TipTap represents an emptied editor as `<p></p>`, which is truthy and would
 * otherwise be stored — leaving every render site to decide for itself whether
 * an empty paragraph counts as a description. The forms use this to store
 * `null` instead.
 */
export function isRichTextEmpty(value: string | null | undefined): boolean {
  return htmlToPlainText(value).length === 0 && !/<hr\b/i.test(value ?? '');
}

/**
 * Keep the last few words of each paragraph on one line, so a paragraph never
 * ends on a stub like "the Palouse." sitting alone under a full line.
 *
 * CSS cannot do this on its own. `text-wrap: pretty` in Chrome only keeps a
 * *single* word from being stranded, so a two-word tail is left where it falls
 * (measured on /donate at 375, 640, 768 and 1024px, Dec 2026). `text-wrap:
 * balance` gives up past six lines, which is every phone. A no-break space
 * between the last words works in every browser and at every width.
 *
 * Done at render time, not in the stored copy, because staff edit the copy
 * and would not know to type a no-break space. It joins up to `words` words,
 * but stops before the joined tail would pass `maxChars`, so a long last word
 * is never welded into a chunk too wide for a phone. Scanning stops at a
 * `<br>`, which is already a line break of the author's own. Takes sanitised
 * HTML and returns the same HTML with only space characters changed.
 */
export function keepLastWordsTogether(html: string, words = 3, maxChars = 24): string {
  if (!html || typeof DOMParser === 'undefined') return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  for (const block of Array.from(doc.body.querySelectorAll('p, li, h3'))) {
    // Only the block's own text: a <p> inside an <li> is handled as its own block.
    if (block.querySelector('p, li')) continue;

    // Every character after the last <br>, flattened across inline elements
    // (a link or bold run at the end is still part of the last line).
    const chars: { node: Text; at: number }[] = [];
    const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeName === 'BR') chars.length = 0;
      else if (n.nodeType === Node.TEXT_NODE) {
        const t = n as Text;
        for (let i = 0; i < t.data.length; i++) chars.push({ node: t, at: i });
      }
    }
    const ch = (k: number) => chars[k].node.data[chars[k].at];

    let end = chars.length - 1;
    while (end >= 0 && /\s/.test(ch(end))) end--;
    const toJoin: number[] = [];
    for (let k = end; k >= 0 && toJoin.length < words - 1; k--) {
      if (ch(k) !== ' ') continue;
      // Joining here makes the tail run from the start of the word before.
      let wordStart = k - 1;
      while (wordStart >= 0 && !/\s/.test(ch(wordStart))) wordStart--;
      if (wordStart === k - 1) break; // two spaces in a row: leave it alone
      if (end - wordStart > maxChars) break;
      toJoin.push(k);
    }
    for (const k of toJoin) {
      const { node, at } = chars[k];
      node.data = node.data.slice(0, at) + '\u00a0' + node.data.slice(at + 1);
    }
  }
  return doc.body.innerHTML;
}
