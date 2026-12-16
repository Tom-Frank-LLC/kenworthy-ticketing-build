import type { CopyPage } from '@/lib/siteCopy';

/**
 * Concessions (/concessions). The menu itself (items, prices, combos, the
 * printed-menu PDF) comes from the concession tables and stays there.
 */
export const CONCESSIONS_COPY: CopyPage = {
  id: 'concessions',
  title: 'Concessions',
  path: '/concessions',
  fields: {
    'hero.photo': { label: 'Hero photo', kind: 'image', default: '' },
    'hero.eyebrow': { label: 'Hero: small heading', kind: 'text', default: 'At the stand' },
    'hero.heading': { label: 'Hero: heading', kind: 'text', default: 'Concessions' },
    // The page's meta description is the same sentence, kept in code
    // (Concessions.tsx, BLURB): an edit here changes the page, not search results.
    'hero.blurb': {
      label: 'Hero: text',
      kind: 'text',
      default: 'Freshly-popped popcorn, your favorite candies, and an ice-cold beverage — in combo form or à la carte.',
    },
    'menu.empty': {
      label: 'Menu: message when no items are listed',
      kind: 'text',
      default: 'The menu is being reprinted. Ask at the stand — the popcorn is still popping.',
    },
    'menu.combos_heading': { label: 'Menu: combos heading', kind: 'text', default: 'Combos' },
    'menu.footnote': {
      label: 'Menu: footnote under the menu',
      kind: 'text',
      default: 'Prices subject to change. Idaho sales tax added at the register.',
    },
  },
};
