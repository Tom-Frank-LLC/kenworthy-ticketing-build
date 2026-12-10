import type { CopyPage } from '@/lib/siteCopy';

/**
 * Hiring (/hiring). The paid openings are job_postings rows and the volunteer
 * duties list and coordinator details come from lib/volunteering (shared with
 * /volunteer), so neither is here.
 */
export const HIRING_COPY: CopyPage = {
  id: 'hiring',
  title: 'Hiring',
  path: '/hiring',
  fields: {
    'hero.eyebrow': { label: 'Hero: small heading', kind: 'text', default: 'Job / Volunteer' },
    'hero.heading': { label: 'Hero: heading', kind: 'text', default: 'Job Opportunities' },
    'hero.intro': {
      label: 'Hero: introduction',
      kind: 'text',
      default:
        'Kenworthy staff members and volunteers help fulfill the mission by preparing the theatre for various film screenings, rentals, performances, special events and meetings. They are integral members to the success of Kenworthy.',
    },

    'openings.heading': { label: 'Paid openings: heading (shown when any are posted)', kind: 'text', default: 'Current Openings' },

    'volunteer.heading': { label: 'Volunteering: heading', kind: 'text', default: 'Volunteer Positions Available' },
    'volunteer.lead': {
      label: 'Volunteering: first line',
      kind: 'text',
      default: 'Be a part of Moscow history: volunteer at the historic Kenworthy Performing Arts Centre!',
    },
    'volunteer.intro': {
      label: 'Volunteering: paragraph',
      kind: 'text',
      default: 'If you love movies, music, live entertainment, and the arts, consider donating your time as a Kenworthy volunteer.',
    },
    'volunteer.duties_heading': { label: 'Volunteering: heading above the duties list', kind: 'text', default: 'Our volunteers' },
    'volunteer.shifts': {
      label: 'Volunteering: shifts and requirements',
      kind: 'text',
      default:
        'Weekday, weekend, and evening shifts are available, and your time commitment can range from helping each week to coming in once a month. All volunteers will receive training to feel comfortable in their roles as well as free movie passes in exchange for their work. Must be at least 16 years of age.',
    },

    'contact.heading': { label: 'Contact: heading', kind: 'text', default: 'Contact our Volunteer Coordinator' },

    'closing.no_openings': {
      label: 'Closing line when no paid openings are posted',
      kind: 'text',
      default: 'No paid openings are posted right now — check back, and consider volunteering in the meantime.',
    },
    'closing.end': {
      label: 'Closing line when paid openings are posted',
      kind: 'text',
      default: 'You’ve reached the end. Stay tuned for more job openings in the future!',
    },
  },
};
