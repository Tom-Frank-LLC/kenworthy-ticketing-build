import type { CopyPage } from '@/lib/siteCopy';

/**
 * Today’s Program (/program), reached by the QR code in the house. The
 * program’s own title and pages are not here: staff post those from
 * /staff/program.
 */
export const PROGRAM_COPY: CopyPage = {
  id: 'program',
  title: 'Today’s Program',
  path: '/program',
  fields: {
    heading: {
      label: 'Page heading (and the small heading above the program’s title)',
      kind: 'text',
      default: 'Today’s Program',
    },
    loading: { label: 'Message while the program loads', kind: 'text', default: 'Loading the program…' },
    error: {
      label: 'Message when the program does not load',
      kind: 'text',
      default: 'The program didn’t load. The signal inside the theatre can be weak — try again in a moment.',
    },
    empty: { label: 'Message when no program is posted', kind: 'text', default: 'There’s no program posted right now.' },
    zoom_hint: { label: 'Hint after the page count', kind: 'text', default: 'Pinch to zoom.' },
  },
};
