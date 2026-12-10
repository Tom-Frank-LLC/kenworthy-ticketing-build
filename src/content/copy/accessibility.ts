import type { CopyPage } from '@/lib/siteCopy';

/**
 * Accessibility (/accessibility). The building facts are KPAC's own (#237):
 * read the comment at the top of src/pages/Accessibility.tsx before rewording
 * them, and keep src/pages/Terms.tsx, which carries an overlapping subset, in
 * step.
 */
export const ACCESSIBILITY_COPY: CopyPage = {
  id: 'accessibility',
  title: 'Accessibility',
  path: '/accessibility',
  fields: {
    'hero.kicker': { label: 'Small heading above the title', kind: 'text', default: 'Everyone at the Kenworthy' },
    'hero.title': { label: 'Page title', kind: 'text', default: 'Accessibility' },
    'hero.last_updated': { label: 'Last updated (date)', kind: 'text', default: 'September 4, 2026' },

    intro: {
      label: 'Introduction',
      kind: 'html',
      default:
        '<p>The Kenworthy has been a public building on Main Street since 1926, and we want a century-old theatre to be a place anyone can spend an evening in. This page sets out what we have, what we do not have yet, and how to ask us for something.</p>' +
        '<p><strong>If something on this page or on this website gets in your way, tell us.</strong> Call the box office on <a href="tel:+12088824127">208-882-4127</a> or email <a href="mailto:events@kenworthy.org">events@kenworthy.org</a>. We will help you directly — with a seat, with a booking, or by reading you what is on the screen.</p>',
    },

    'building.heading': { label: 'In the building: heading', kind: 'text', default: 'In the building' },
    'building.body': {
      label: 'In the building: text',
      kind: 'html',
      default:
        '<ul>' +
        '<li><strong>Stairless entry, and access throughout the entire auditorium.</strong></li>' +
        '<li><strong>Wheelchair seating</strong> in the auditorium.</li>' +
        '<li><strong>One ADA restroom.</strong></li>' +
        '<li>A <strong>stage lift</strong>.</li>' +
        '<li><strong>Assistive listening devices</strong>, available from the box office.</li>' +
        '<li><strong>Open caption screening options.</strong> Ask us which screenings are captioned, or request one.</li>' +
        '</ul>' +
        '<p>Seating for most screenings is general admission and is not reserved, so <strong>please contact the box office as far in advance as you can</strong> for an accessible seat or any other request. The lobby and box office typically open 30 minutes before start time. A request made in advance is one we can plan around; a request made at the door is one we will still do our best with. Neither costs anything, and neither needs documentation.</p>',
    },

    'website.heading': { label: 'On this website: heading', kind: 'text', default: 'On this website' },
    'website.body': {
      label: 'On this website: text',
      kind: 'html',
      default:
        '<p>We build and test this site against <strong>WCAG 2.2 Level AA</strong> — the standard the Americans with Disabilities Act and Section 508 are generally read against. That is the target we work to, not a certificate we hold.</p>' +
        '<p>What that means in practice:</p>' +
        '<ul>' +
        '<li>Buying a ticket, buying a film pass and making a donation can each be completed <strong>using only a keyboard</strong>, with a visible focus indicator throughout.</li>' +
        '<li>Every form field has a label a screen reader can read, and form errors are announced rather than only shown.</li>' +
        "<li>Text is sized in relative units and the whole interface scales with your browser zoom or your operating system's large-text setting. The default is deliberately larger than most sites.</li>" +
        '<li>If your device is set to <strong>reduce motion</strong>, the site stops animating.</li>' +
        '<li>Body text and interface colours are checked against the AA contrast thresholds by calculation, not by eye.</li>' +
        '</ul>',
    },

    'gaps.heading': { label: 'What is not there yet: heading', kind: 'text', default: 'What is not there yet' },
    'gaps.body': {
      label: 'What is not there yet: text',
      kind: 'html',
      default:
        '<p>We would rather list these than let you discover them:</p>' +
        '<ul>' +
        '<li>The <strong>Silent Film Festival programmes</strong> on <a href="/silent-film-festival">our festival page</a> are shown as page images. The <strong>2025</strong> booklet can be downloaded as a PDF whose text a screen reader can read; the <strong>2024</strong> and <strong>2023</strong> programmes cannot be read that way yet. Email or call us and we will tell you what is in any programme you are interested in.</li>' +
        "<li><strong>Film trailers</strong> come from the studios and distributors that made them, and we cannot add captions to someone else's video. Our player asks for captions to be switched on wherever the distributor supplied them, but some trailers have none. Trailers are never the only place a showing's details appear — the title, date, time, price and synopsis are always in text on the same page.</li>" +
        '<li>Some parts of the <strong>staff-facing admin tools</strong> are still being brought up to the same standard as the public site.</li>' +
        '</ul>',
    },

    'report.heading': { label: 'Telling us about a problem: heading', kind: 'text', default: 'Telling us about a problem' },
    'report.body': {
      label: 'Telling us about a problem: text',
      kind: 'html',
      default:
        '<p>If you hit a barrier on this site, we want to hear about it, and we would rather hear about it early than politely. Tell us what page you were on and what happened; if you know what you were using — a screen reader, magnification, keyboard only, voice control — that helps us reproduce it, but it is not required.</p>' +
        '<p>We aim to reply within two business days, and to tell you either that it is fixed or when it will be. In the meantime the box office can complete any purchase for you over the phone.</p>',
    },
  },
};
