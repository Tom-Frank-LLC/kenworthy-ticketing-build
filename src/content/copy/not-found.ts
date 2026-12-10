import type { CopyPage } from '@/lib/siteCopy';

/** Page not found (404) (/this-page-does-not-exist). */
export const NOT_FOUND_COPY: CopyPage = {
  id: 'not-found',
  title: 'Page not found (404)',
  path: '/this-page-does-not-exist',
  fields: {
    heading: { label: 'Heading', kind: 'text', default: '404' },
    message: { label: 'Message', kind: 'text', default: 'Oops! Page not found' },
  },
};
