import type { CopyPage } from '@/lib/siteCopy';

/** Calendar (/calendar): the hero over the listing, and the message when nothing is on. */
export const CALENDAR_COPY: CopyPage = {
  id: 'calendar',
  title: 'Calendar',
  path: '/calendar',
  fields: {
    'hero.photo': { label: 'Hero photo', kind: 'image', default: '' },
    'hero.eyebrow': { label: 'Hero: small heading', kind: 'text', default: "What's on the" },
    'hero.heading': { label: 'Hero: heading', kind: 'text', default: 'Calendar' },
    'hero.intro': {
      label: 'Hero: intro line',
      kind: 'text',
      default: "Search for a title, or use the calendar view to see what's playing.",
    },
    'list.empty': { label: 'Message when nothing is on', kind: 'text', default: 'Nothing on the books just yet.' },
  },
};
