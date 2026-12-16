import type { CopyPage } from '@/lib/siteCopy';

/**
 * Volunteer (/volunteer): the hero, the section headings and paragraphs. The
 * duties list and the coordinator's details live in lib/volunteering.ts, which
 * the Hiring page shares.
 */
export const VOLUNTEER_COPY: CopyPage = {
  id: 'volunteer',
  title: 'Volunteer',
  path: '/volunteer',
  fields: {
    'hero.photo': { label: 'Hero background photo', kind: 'image', default: '', decorative: true },
    'hero.eyebrow': { label: 'Hero: small heading', kind: 'text', default: 'Support Kenworthy' },
    'hero.heading': { label: 'Hero: heading', kind: 'text', default: 'Volunteer' },
    'hero.intro': {
      label: 'Hero: intro',
      kind: 'text',
      default:
        'Your time as a volunteer is truly treasured. We rely on our volunteers to provide a friendly face as an usher, take care of our historic building during clean up days, and participate on committees that help steer the direction of the organization.',
    },

    'duties.heading': { label: 'What volunteers do: heading', kind: 'text', default: 'What our volunteers do' },
    'duties.lead': {
      label: 'What volunteers do: first line',
      kind: 'text',
      default: 'Be a part of Moscow history: volunteer at the historic Kenworthy Performing Arts Centre!',
    },
    'duties.intro': {
      label: 'What volunteers do: paragraph',
      kind: 'text',
      default:
        'If you love movies, music, live entertainment, and the arts, consider donating your time as a Kenworthy volunteer.',
    },

    'shifts.heading': { label: 'Shifts: heading', kind: 'text', default: 'Shifts, training, and perks' },
    'shifts.body': {
      label: 'Shifts: paragraph',
      kind: 'text',
      default:
        'Weekday, weekend, and evening shifts are available, and your time commitment can range from helping each week to coming in once a month. All volunteers will receive training to feel comfortable in their roles as well as free movie passes in exchange for their work. Must be at least 16 years of age.',
    },

    'signup.heading': { label: 'Sign up: heading', kind: 'text', default: 'How to sign up' },
    'signup.body': {
      label: 'How to sign up: text',
      kind: 'text',
      tokens: { name: 'the coordinator’s name' },
      default: 'Get in touch with our Volunteer Coordinator, {name}, and let us know what interests you and roughly when you’re free. We’ll take it from there.',
    },
  },
};
