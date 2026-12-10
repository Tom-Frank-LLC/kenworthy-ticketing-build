import type { CopyPage } from '@/lib/siteCopy';

/**
 * Rental request form (/rental-request), and its Backstage variant
 * (/backstage-enquiry), which is the same page in another mode. Only the
 * heading, intro and thank-you copy; the form's labels and hints stay in code.
 */
export const RENTAL_REQUEST_COPY: CopyPage = {
  id: 'rental-request',
  title: 'Rental request & Backstage enquiry forms',
  path: '/rental-request',
  fields: {
    'intro.eyebrow': { label: 'Intro: small heading', kind: 'text', default: 'Event Information Sheet' },
    'intro.heading': { label: 'Intro: heading', kind: 'text', default: 'Theatre Rental Request' },
    'intro.body': {
      label: 'Intro: text',
      kind: 'text',
      default: "Tell us about your event and we'll get back to you. This form is not your contract — staff will follow up to confirm details.",
    },
    'footer.note': { label: 'Note beside the send button', kind: 'text', default: 'This form is not your contract.' },
    'thanks.heading': { label: 'Thank you: heading', kind: 'text', default: 'Thank you' },
    'thanks.body': {
      label: 'Thank you: text',
      kind: 'text',
      default: "We've received your rental request. A member of the Kenworthy team will be in touch soon to discuss availability and next steps.",
    },

    'backstage.eyebrow': { label: 'Backstage enquiry: small heading', kind: 'text', default: 'Backstage Speakeasy' },
    'backstage.heading': { label: 'Backstage enquiry: heading', kind: 'text', default: 'Enquire about Backstage' },
    'backstage.body': {
      label: 'Backstage enquiry: intro text',
      kind: 'text',
      default:
        "Tell us what you have in mind for the room behind the room and we'll get back to you. This is an enquiry, not a booking — nothing is held until we've spoken.",
    },
    'backstage.footer_note': {
      label: 'Backstage enquiry: note beside the send button',
      kind: 'text',
      default: 'This is an enquiry, not a booking.',
    },
    'backstage.thanks_body': {
      label: 'Backstage enquiry: thank-you text',
      kind: 'text',
      default:
        "We've received your Backstage enquiry. A member of the Kenworthy team will be in touch soon to talk through the evening and check the date is free. Nothing is held yet.",
    },
  },
};
