import type { CopyPage } from '@/lib/siteCopy';
import { HOME_COPY } from './home';
import { CALENDAR_COPY } from './calendar';
import { ABOUT_COPY } from './about';
import { VOLUNTEER_COPY } from './volunteer';
import { VOLUNTEERING_COPY } from './volunteering';
import { SPONSORS_COPY } from './sponsors';
import { RENTALS_COPY } from './rentals';
import { RENTAL_REQUEST_COPY } from './rental-request';
import { CONCESSIONS_COPY } from './concessions';
import { FILM_PASSES_COPY } from './film-passes';
import { SILENT_FILM_FESTIVAL_COPY } from './silent-film-festival';
import { HISTORY_COPY } from './history';
import { HIRING_COPY } from './hiring';
import { ACCESSIBILITY_COPY } from './accessibility';
import { DVDS_COPY } from './dvds';
import { PROGRAM_COPY } from './program';
import { NEWSLETTER_COPY } from './newsletter';
import { NOT_FOUND_COPY } from './not-found';

/**
 * Every page whose copy admins can edit. Adding a page: write src/content/copy/<page>.ts, list it
 * here, and wrap the page in <SiteCopyPage page={…}>.
 *
 * Donate, Press and Backstage are not here: they have their own content
 * tables and editors (Donate on the page; Press and Backstage in Admin ›
 * Pages).
 */
export const SITE_COPY_PAGES: CopyPage[] = [
  HOME_COPY,
  CALENDAR_COPY,
  ABOUT_COPY,
  VOLUNTEER_COPY,
  VOLUNTEERING_COPY,
  SPONSORS_COPY,
  RENTALS_COPY,
  RENTAL_REQUEST_COPY,
  CONCESSIONS_COPY,
  FILM_PASSES_COPY,
  SILENT_FILM_FESTIVAL_COPY,
  HISTORY_COPY,
  HIRING_COPY,
  ACCESSIBILITY_COPY,
  DVDS_COPY,
  PROGRAM_COPY,
  NEWSLETTER_COPY,
  NOT_FOUND_COPY,
];
