import type { CopyPage } from '@/lib/siteCopy';

/**
 * The newsletter page (/newsletter). The newsletter's own title and pages are
 * not here: admins set those under Admin › Site › Newsletters, along with the
 * home page popup's wording.
 */
export const NEWSLETTER_COPY: CopyPage = {
  id: 'newsletter',
  title: 'Newsletter',
  path: '/newsletter',
  fields: {
    eyebrow: {
      label: 'Small heading above the newsletter’s title',
      kind: 'text',
      default: 'From the Kenworthy',
    },
    reading_hint: {
      label: 'Line under the title',
      kind: 'text',
      default: '{pages} pages — scroll down to read on. Pinch or zoom to enlarge.',
      tokens: { pages: 'the number of pages' },
    },
    pdf_label: { label: 'PDF download button', kind: 'text', default: 'PDF (for printing and screen readers)' },
    heading: {
      label: 'Page heading when no newsletter is posted, or it does not load',
      kind: 'text',
      default: 'Newsletter',
    },
    loading: { label: 'Message while the newsletter loads', kind: 'text', default: 'Loading the newsletter…' },
    error: {
      label: 'Message when the newsletter does not load',
      kind: 'text',
      default: 'The newsletter couldn’t be loaded. Check your connection and try again.',
    },
    empty: { label: 'Message when no newsletter is posted', kind: 'text', default: 'There’s no newsletter posted right now.' },
    calendar_link: { label: 'Button when no newsletter is posted', kind: 'text', default: 'See what’s on' },
  },
};
