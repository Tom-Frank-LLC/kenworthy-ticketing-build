import type { CopyPage } from '@/lib/siteCopy';

/** The home page (/): the marquee, the Upcoming band, Staff Pick, and the Backstage teaser. */
export const HOME_COPY: CopyPage = {
  id: 'home',
  title: 'Home',
  path: '/',
  fields: {
    'marquee.photo': { label: 'Marquee photo', kind: 'image', default: '' },
    'marquee.title': { label: 'Marquee headline, first line', kind: 'text', default: 'A Century of Stories' },
    'marquee.subtitle': { label: 'Marquee headline, second line', kind: 'text', default: 'Shared on a Single Screen' },
    'marquee.address': { label: 'Marquee address', kind: 'text', default: '508 S Main St · Moscow, ID' },

    'upcoming.eyebrow': { label: 'Upcoming: small heading', kind: 'text', default: "What's Playing" },
    'upcoming.heading': { label: 'Upcoming: heading', kind: 'text', default: 'Upcoming' },
    'upcoming.hint_calendar': { label: 'Upcoming: hint in calendar view', kind: 'text', default: "Click on a day to see what's playing" },
    'upcoming.hint_phone': { label: 'Upcoming: hint on phones', kind: 'text', default: 'Tap a showing for details and tickets.' },
    'upcoming.hint_desktop': { label: 'Upcoming: hint on computers', kind: 'text', default: 'Click a listing on the left for a preview.' },
    'upcoming.empty': {
      label: 'Upcoming: message when nothing is on',
      kind: 'text',
      default: 'The marquee is dark for the moment. Check back soon for what’s coming next on Main Street.',
    },

    'pick.eyebrow': { label: 'Staff Pick: small heading', kind: 'text', default: 'Staff Pick' },
    'pick.heading': { label: 'Staff Pick: heading', kind: 'text', default: 'What We’re Watching' },

    'backstage.heading': { label: 'Backstage teaser: heading', kind: 'text', default: "What's behind the curtain?" },
    'backstage.body': {
      label: 'Backstage teaser: text',
      kind: 'text',
      default: 'A smaller space for intimate shows, parties, and private events.',
    },
    'backstage.address': { label: 'Backstage teaser: address', kind: 'text', default: '508 S Main St · Moscow, Idaho' },
  },
};
