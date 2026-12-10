import type { CopyPage } from '@/lib/siteCopy';

/** Film Passes (/film-passes). The passes, prices and badges come from film_pass_types. */
export const FILM_PASSES_COPY: CopyPage = {
  id: 'film-passes',
  title: 'Film Passes',
  path: '/film-passes',
  fields: {
    'intro.heading': { label: 'Intro: heading', kind: 'text', default: 'Film Passes' },
    'intro.body': {
      label: 'Intro: text',
      kind: 'text',
      default:
        'Our film passes are printed, activated, and either handed to you at the box office or mailed to you, depending on your preference.',
    },
    'empty.heading': { label: 'Nothing on sale: heading', kind: 'text', default: 'Film Passes' },
    'empty.body': {
      label: 'Nothing on sale: text',
      kind: 'text',
      default: 'No film passes are on sale right now. Ask at the box office next time you visit.',
    },
  },
};
