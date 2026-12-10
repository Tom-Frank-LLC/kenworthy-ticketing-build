import type { CopyPage } from '@/lib/siteCopy';

/**
 * DVDs (/dvds), the lending library. Staff-only for now (see the comment in
 * src/pages/Dvds.tsx). The catalogue and the rental terms (price, loan days,
 * late fee) are data from the database, not copy. The wording behind
 * MEMBER_ACCOUNTS_ENABLED (reserving online, "Your active rentals") stays in
 * code: it never shows while patron accounts are off.
 */
export const DVDS_COPY: CopyPage = {
  id: 'dvds',
  title: 'DVDs',
  path: '/dvds',
  fields: {
    'header.eyebrow': { label: 'Small heading above the title', kind: 'text', default: 'Lending library' },
    'header.heading': { label: 'Page title', kind: 'text', default: 'DVD Rentals' },
    'header.intro': {
      label: 'Introduction (before the rental terms)',
      kind: 'text',
      default: 'Browse what is on the shelf, then ask for it at the box office on Main Street.',
    },
    'catalogue.empty': { label: 'Message when no DVD matches the search', kind: 'text', default: 'No DVDs match your search.' },
  },
};
