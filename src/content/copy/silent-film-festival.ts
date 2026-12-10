import type { CopyPage } from '@/lib/siteCopy';

/**
 * Silent Film Festival (/silent-film-festival): the page's own headings and
 * standing lines. The festival's name, its About text and the between-seasons
 * note are in the `festivals` table, each year's blurb, trailer and photograph
 * in `festival_years`, all edited from Pages › Festival Programs, so none of
 * them is here.
 */
export const SILENT_FILM_FESTIVAL_COPY: CopyPage = {
  id: 'silent-film-festival',
  title: 'Silent Film Festival',
  path: '/silent-film-festival',
  fields: {
    'pass.note': {
      label: 'Festival pass: line after the price',
      kind: 'text', required: true,
      default: 'good at every screening below.',
    },

    'this_year.heading': { label: 'This Year: heading', kind: 'text', required: true, default: 'This Year' },
    'this_year.coming_soon': {
      label: 'This Year: message before the lineup is announced',
      kind: 'text',
      default: 'This year’s lineup is coming soon.',
    },
    'lineup.passed': {
      label: 'Lineup: label on a screening that has passed',
      kind: 'text',
      default: 'This screening has passed',
    },

    'programme.heading': { label: 'This Year’s Programme: heading', kind: 'text', required: true, default: 'This Year’s Programme' },
    'programme.not_scanned': {
      label: 'Programme viewer: message when a year has no scanned pages',
      kind: 'text',
      default: 'This programme has not been scanned page by page yet.',
    },
    'programme.booklet_below': {
      label: 'Programme viewer: line pointing to the booklet download',
      kind: 'text',
      default: 'The full booklet is available below.',
    },

    'archive.heading': { label: 'Past Programs: heading', kind: 'text', required: true, default: 'Past Programs' },
    'archive.empty': {
      label: 'Past Programs: message when there are none yet',
      kind: 'text',
      default: 'Programs from past festivals will appear here.',
    },
  },
};
