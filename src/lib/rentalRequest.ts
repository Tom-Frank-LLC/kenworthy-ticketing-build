import { z } from 'zod';
import { showtimeProblem, type ShowtimeRow } from './rentalShowtimes';

/**
 * What the public rental form will accept.
 *
 * It lives here rather than inside the page so the rules can be tested without
 * booting a Supabase client.
 *
 * Dates and times are showtimes: rows of date + start time, several a day
 * allowed (BRIEF-rental-will-call). A half-filled row is refused with a
 * sentence the submitter can act on; the server refuses it too
 * (supabase/functions/_shared/rental_showtimes.ts). The first showtime fills
 * the request's proposed_date, and the last its end_date, so the database's
 * multi-day CHECK (20260814030000_rental_multiday_dates.sql) holds by
 * construction.
 */
export const rentalRequestSchema = z
  .object({
    event_title: z.string().trim().min(1, 'Required').max(200),
    applicant_name: z.string().trim().min(1, 'Required').max(120),
    email: z.string().trim().email('Invalid email').max(255),
    showtimes: z.array(z.object({ date: z.string(), time: z.string() })),
    is_ticketed: z.boolean().optional(),
    needs_digital_ticketing: z.boolean().optional(),
    ticket_price: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    const problem = showtimeProblem(v.showtimes as ShowtimeRow[]);
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem });
    const p = (v.ticket_price ?? '').trim();
    if (v.is_ticketed && v.needs_digital_ticketing && p !== '' && !(Number(p) >= 0 && Number(p) <= 10000)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'That ticket price is not valid' });
    }
  });
