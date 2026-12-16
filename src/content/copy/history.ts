import type { CopyPage } from '@/lib/siteCopy';

/**
 * History (/history). The milestones, Centennial tickets and film archive are
 * database data, edited from Admin › Pages › History, so they are not here.
 * The archive table's heading ("Every film, 1926–2026") is built from the
 * archive's year span and stays in FilmArchiveTable, which the admin Archive
 * tab shares; its introduction is passed in from the page.
 */
export const HISTORY_COPY: CopyPage = {
  id: 'history',
  title: 'History',
  path: '/history',
  fields: {
    'hero.photo': { label: 'Hero background photo', kind: 'image', default: '', decorative: true },
    'hero.eyebrow': { label: 'Hero: small heading', kind: 'text', default: 'Est. 1926 · 508 S Main St, Moscow, Idaho' },
    'hero.heading': { label: 'Hero: heading', kind: 'text', default: 'A Century on Main Street' },
    'timeline.on_screen': {
      label: 'Timeline: label over each ticket’s list of films',
      kind: 'text',
      default: 'On screen that year',
    },
    'archive.intro': {
      label: 'Film archive: introduction',
      kind: 'text',
      default:
        'Every title the Kenworthy is recorded as having screened, drawn from a century of newspaper listings and theater records. Search by title, year, director, cast or genre, or pick a year from the timeline above.',
    },
  },
};
