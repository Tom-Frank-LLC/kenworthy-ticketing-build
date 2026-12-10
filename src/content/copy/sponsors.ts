import type { CopyPage } from '@/lib/siteCopy';

/** Sponsors (/sponsors): the thank-you, the supporter quote, and the investor pitch. */
export const SPONSORS_COPY: CopyPage = {
  id: 'sponsors',
  title: 'Sponsors',
  path: '/sponsors',
  fields: {
    'intro.eyebrow': { label: 'Intro: small heading', kind: 'text', default: 'Our Supporters' },
    'intro.heading': { label: 'Intro: heading', kind: 'text', default: 'Thank You' },
    'intro.body': {
      label: 'Intro: paragraph',
      kind: 'text',
      default:
        "To the foundations and businesses who have played a vital role in providing an investment to the community's non-profit cinematic art-house theatre. This financial support has helped sustain and expand our renowned programming, education activities, and operations.",
    },

    'quote.text': {
      label: 'Supporter quote: the quote',
      kind: 'text', required: true,
      default: '"This is such a cool opportunity! Thanks for letting us be a part of this!"',
    },
    'quote.attribution': {
      label: 'Supporter quote: who said it',
      kind: 'text',
      default: 'Clark Rasmussen · Idaho Central Credit Union',
    },

    'invest.eyebrow': { label: 'Become an Investor: small heading', kind: 'text', default: 'Making a Difference' },
    'invest.heading': { label: 'Become an Investor: heading', kind: 'text', default: 'Become an Investor' },
    'invest.paragraph_1': {
      label: 'Become an Investor: paragraph 1',
      kind: 'text',
      default:
        "Our business investors and friends are dedicated to the historical, cultural, and economic vitality of Moscow's Main Street. Kenworthy presents an array of innovative programs — film, theatre, opera and more — that bring recognition and exposure to the businesses, foundations, and agencies whose financial support keeps it all running.",
    },
    'invest.paragraph_2': {
      label: 'Become an Investor: paragraph 2',
      kind: 'text',
      default:
        'For your annual investment in the historic cinema in downtown Moscow, your business will receive a valuable ROI that maintains the same creative and collaborative spirit Kenworthy has been known to provide for nearly a century.',
    },
  },
};
