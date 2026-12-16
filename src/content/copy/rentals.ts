import type { CopyPage } from '@/lib/siteCopy';

/**
 * Theatre Rentals (/rentals): the marquee hero, the pitch, availability,
 * rates, fees, discounts, the closing call to action, and the marquee booking
 * dialog. The rate grid and the marquee price line are data
 * (lib/rentalRates.ts) and stay in code.
 */
export const RENTALS_COPY: CopyPage = {
  id: 'rentals',
  title: 'Theatre Rentals',
  path: '/rentals',
  fields: {
    'hero.photo': { label: 'Hero photo', kind: 'image', default: '' },
    'hero.eyebrow': { label: 'Hero: small heading', kind: 'text', default: 'Rent the Historic Theatre' },
    'hero.title': { label: 'Hero: headline, first line', kind: 'text', default: 'See your name' },
    'hero.title_accent': { label: 'Hero: headline, second line (coloured)', kind: 'text', default: 'in lights.' },
    'hero.body': {
      label: 'Hero: text',
      kind: 'text',
      default:
        "See your message on downtown Moscow's historic sign — a birthday, a congratulations, a proposal, or just something you really wanted to share.",
    },

    'intro.heading': { label: 'Intro: heading', kind: 'text', default: 'Your event, on Main Street.' },
    'intro.body': {
      label: 'Intro: text',
      kind: 'text',
      default:
        'Kenworthy is pleased to offer its historic theatre space and Backstage area for private rentals — family movie nights, birthdays, recitals, private parties, and everything in between. Concessions, including beer and wine, are available for purchase during your event.',
    },

    'availability.heading': { label: 'Availability: heading', kind: 'text', default: 'Availability' },
    'availability.body': {
      label: 'Availability: text',
      kind: 'text',
      default:
        'Pick a day to see which hours are open. A day with something already on it usually still has room around it — a 7 PM screening leaves the whole morning free. We confirm every request within a few business days.',
    },
    'day.empty': {
      label: 'Availability: message before a day is picked',
      kind: 'text',
      default: 'Pick a day on the calendar to see which hours are open.',
    },
    'day.untimed': {
      label: 'Availability: day with a booking whose hours are not published',
      kind: 'text',
      default:
        "A booking holds part of this day but its hours aren't published. Send a request and we'll tell you exactly what's free.",
    },
    'day.open': { label: 'Availability: day with every hour free', kind: 'text', default: 'Wide open — every hour is free.' },
    'day.partial': {
      label: 'Availability: day with some hours taken',
      kind: 'text',
      default: 'Some hours are taken; the rest are yours to book.',
    },

    'rates.heading': { label: 'Rates: heading', kind: 'text', default: 'Rental Rates' },
    'rates.body': {
      label: 'Rates: text',
      kind: 'text',
      default:
        'Base rates are hourly and cover the space, one Kenworthy staff member, standard house lighting, and use of the marquee for day-of signage. Final pricing will be confirmed on your contract.',
    },
    'rates.late_note': {
      label: 'Rates: late-rate note under the table',
      kind: 'text',
      default:
        'Hours after 9 PM are billed at the late rate for those hours — an evening running 7 PM to 11 PM on a Saturday is charged at the evening rate until 9 and the late rate after it, not one or the other for the whole booking.',
    },

    'fees.heading': { label: 'Fees: heading', kind: 'text', default: 'Fee Menu' },
    'fees.staff.title': { label: 'Fees: staff, title', kind: 'text', default: 'Additional staff' },
    'fees.staff.detail': {
      label: 'Fees: staff, text',
      kind: 'text',
      default: '$30 / hour, per person. All rentals include 1 staff member; extra support is determined by Kenworthy management.',
    },
    'fees.cleaning.title': { label: 'Fees: cleaning, title', kind: 'text', default: 'Additional cleaning' },
    'fees.cleaning.detail': {
      label: 'Fees: cleaning, text',
      kind: 'text',
      default: '$100, assessed after the event if the theatre is soiled beyond normal standards.',
    },
    'fees.technician.title': { label: 'Fees: technician, title', kind: 'text', default: 'Technician' },
    'fees.technician.detail': {
      label: 'Fees: technician, text',
      kind: 'text',
      default: '$50 / hour for lighting, sound, or projection support.',
    },
    'fees.poster.title': { label: 'Fees: poster, title', kind: 'text', default: 'Poster design & printing' },
    'fees.poster.detail': { label: 'Fees: poster, text', kind: 'text', default: '$60 flat fee.' },
    'fees.hours.title': { label: 'Fees: additional hours, title', kind: 'text', default: 'Additional hours' },
    'fees.hours.detail': { label: 'Fees: additional hours, text', kind: 'text', default: '$50 / hour beyond your booked block.' },
    'fees.rehearsal.title': { label: 'Fees: rehearsal, title', kind: 'text', default: 'Rehearsal rate' },
    'fees.rehearsal.detail': {
      label: 'Fees: rehearsal, text',
      kind: 'text',
      default: '$30 / hour for renters who have already booked a performance.',
    },

    'discounts.heading': { label: 'Discounts: heading', kind: 'text', default: 'Discounts' },
    'discounts.nonprofit.title': { label: 'Discounts: nonprofit, title', kind: 'text', default: 'Nonprofit' },
    'discounts.nonprofit.detail': {
      label: 'Discounts: nonprofit, text',
      kind: 'text',
      default: '20% off the base rental. Must be state-registered with proof of standing. Some limitations apply.',
    },
    'discounts.consecutive.title': { label: 'Discounts: consecutive days, title', kind: 'text', default: 'Consecutive days' },
    'discounts.consecutive.detail': {
      label: 'Discounts: consecutive days, text',
      kind: 'text',
      default: '10% off the base rental for three or more consecutive days. Some limitations apply.',
    },

    'cta.heading': { label: 'Closing: heading', kind: 'text', default: 'Ready to book?' },
    'cta.body': {
      label: 'Closing: text',
      kind: 'text',
      default:
        'Submit a rental request, and we’ll be in touch with available times, a drafted contract, and answers to any questions you have.',
    },

    'marquee_form.heading': { label: 'Marquee booking dialog: heading', kind: 'text', default: 'Book the marquee' },
    'marquee_form.body': {
      label: 'Marquee booking dialog: text',
      kind: 'text',
      default:
        "$150 for one side, one day. Tell us what it should say and when — we'll confirm availability and the details by email. Sending this does not reserve the date.",
    },
    'marquee_form.sent_heading': { label: 'Marquee booking dialog: heading once sent', kind: 'text', default: 'Request sent' },
    'marquee_form.sent_body': {
      label: 'Marquee booking dialog: text once sent',
      kind: 'text',
      default:
        'Thank you — this is a request rather than a confirmed booking. Someone from the Kenworthy will be in touch to confirm the date, check the message fits the sign, and take it from there.',
    },
  },
};
