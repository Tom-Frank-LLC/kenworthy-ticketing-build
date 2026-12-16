import { listDefault, type CopyPage } from '@/lib/siteCopy';

/** About (/about): the mission, the history of the building, the goals, and the section headings. */
export const ABOUT_COPY: CopyPage = {
  id: 'about',
  title: 'About',
  path: '/about',
  fields: {
    'hero.photo': { label: 'Hero background photo', kind: 'image', default: '', decorative: true },
    'hero.eyebrow': { label: 'Hero: small heading', kind: 'text', default: 'About Kenworthy' },
    'hero.heading': { label: 'Hero: heading', kind: 'text', default: 'Moscow’s historic downtown theatre.' },
    'hero.mission': {
      label: 'Hero: mission statement',
      kind: 'text',
      default:
        'The mission of Kenworthy Performing Arts Centre is to be Moscow’s premier historic, downtown, community performing arts venue and cinematic art house dedicated to hosting and providing high quality arts experiences to residents of and visitors to the Palouse Region.',
    },

    'theatre.heading': { label: 'The Theatre: heading', kind: 'text', default: 'The Theatre' },
    'theatre.paragraph_1': {
      label: 'The Theatre: paragraph 1',
      kind: 'text',
      default:
        'The Kenworthy theatre occupies a dominant position in the turn-of-the-century cityscape of downtown Moscow. Although the opening of Kenworthy as a public theatre by Milburn Kenworthy took place on January 4, 1926, some of the building was in use as the Crystal Theatre as early as 1908. A Robert Morgan theatre pipe organ was purchased in 1927 to accompany silent films and is now housed at the University of Idaho Auditorium. The original brick structure was enlarged by twenty-four feet to the south in 1928.',
    },
    'theatre.paragraph_2': {
      label: 'The Theatre: paragraph 2',
      kind: 'text',
      default:
        'At that time, the stage was used for vaudeville and other dramatic productions, and for silent films. Talking pictures started in 1929. The theatre was remodeled in 1949 with a new terracotta tile façade and enlarged marquee. It was run as Moscow’s premier movie theatre by the Kenworthy family until the late 1980s when it was leased until its gift to Kenworthy Performing Arts Centre, Inc. in 2000. The theatre was placed on the National Register of Historic Places in 2001.',
    },

    'goals.heading': { label: 'Goals: heading', kind: 'text', default: 'Goals' },
    'goals.list': {
      label: 'Goals',
      kind: 'list',
      required: true,
      columns: [{ key: 'text', label: 'Goal' }],
      default: listDefault([
        {
          text: 'To restore and preserve Kenworthy Theatre as an historic building, maintaining it as a living theatre while retaining its historic beauty and financial value.',
        },
        { text: 'To encourage film and other performing arts that would not otherwise be available in the area.' },
        { text: 'To provide opportunities for quality family entertainment.' },
        {
          text: 'To prohibit discrimination, in the entertainment and in the audience, on the basis of race, religion, color, national origin, gender, sexual orientation, disability, or age.',
        },
      ]),
    },

    'board.heading': { label: 'Board: heading', kind: 'text', default: 'Kenworthy Board of Directors' },
    'board.list': {
      label: 'Board members',
      kind: 'list',
      required: true,
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'title', label: 'Title' },
      ],
      default: listDefault([
        { name: 'Stevie Steely-Johnson', title: 'President' },
        { name: 'Eric Billings', title: 'Vice President' },
        { name: 'Kyle Howerton', title: 'Secretary' },
        { name: "Mike O'Brien", title: 'Treasurer' },
        { name: 'JT Steffens', title: 'Board Member' },
        { name: 'Aubree Flanery', title: 'Board Member' },
        { name: 'Jenny Ford', title: 'Board Member' },
        { name: 'Kimberly Kenworthy Manaut', title: 'Board Member' },
        { name: 'Donna Woolston', title: 'Board Member' },
        { name: 'Karen Weathermon', title: 'Board Member' },
        { name: 'Sydney Freeman, Jr.', title: 'Board Member' },
        { name: 'Cheryl Simmons', title: 'Board Member' },
      ]),
    },
    'staff.heading': { label: 'Staff: heading', kind: 'text', default: 'Kenworthy Staff' },
  },
};
