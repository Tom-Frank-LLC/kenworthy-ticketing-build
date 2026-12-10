import { listDefault, type CopyPage } from '@/lib/siteCopy';

/**
 * Shared by /volunteer and /hiring: the volunteer duties and the volunteer
 * coordinator's contact details. One copy page, so a changed phone number or
 * duty changes on both pages; either page's "Edit page" can edit it. Was
 * lib/volunteering.ts, ported from kenworthy.org/hiring and /volunteer.
 */
export const VOLUNTEERING_COPY: CopyPage = {
  id: 'volunteering',
  title: 'Volunteering (shown on Volunteer and Hiring)',
  path: '/volunteer',
  fields: {
    duties: {
      label: 'Volunteer duties',
      kind: 'list',
      required: true,
      columns: [{ key: 'text', label: 'Duty' }],
      default: listDefault([
        { text: 'Help prepare, serve, and sell our iconic movie popcorn, candy, and sodas' },
        { text: 'Assist patrons with ticket purchases in the box office' },
        { text: 'Help clean-up after a show' },
        { text: 'Assist with special events' },
      ]),
    },
    'coordinator.name': { label: 'Volunteer coordinator: name', kind: 'text', required: true, default: 'Jordan Goins' },
    'coordinator.title': { label: 'Volunteer coordinator: title', kind: 'text', required: true, default: 'Volunteer Coordinator' },
    'coordinator.email': { label: 'Volunteer coordinator: email', kind: 'text', required: true, default: 'hiring@kenworthy.org' },
    'coordinator.phone': { label: 'Volunteer coordinator: phone', kind: 'text', required: true, default: '(208) 882-4127' },
  },
};

/**
 * The `tel:` address for a phone number as written. A ten-digit number is
 * taken as North American (+1); anything else keeps its digits and any
 * leading "+". So an admin can write the number however reads best.
 */
export function telHref(phone: string): string {
  const plus = phone.trim().startsWith('+');
  const digits = phone.replace(/\D/g, '');
  if (!plus && digits.length === 10) return `+1${digits}`;
  if (!plus && digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return plus ? `+${digits}` : digits;
}
