import { describe, expect, it } from 'vitest';
import { rentalRequestSchema } from './rentalRequest';
import { cleanShowtimes, readShowtimes } from './rentalShowtimes';

/**
 * The public form is the only way most rentals enter the system, and whatever
 * it accepts flows onto the licence agreement, the invoice and (BRIEF-rental-
 * will-call) the unlisted listing's showings.
 */
const base = {
  event_title: 'Palouse Film Festival',
  applicant_name: 'Jordan Goins',
  email: 'jordan@example.com',
  showtimes: [] as { date: string; time: string }[],
};

const check = (over: Partial<typeof base> & Record<string, unknown>) =>
  rentalRequestSchema.safeParse({ ...base, ...over });

describe('rental request showtimes', () => {
  it('accepts no showtimes — staff often set them during follow-up', () => {
    expect(check({}).success).toBe(true);
    expect(check({ showtimes: [{ date: '', time: '' }] }).success).toBe(true);
  });

  it('accepts two shows on the same day', () => {
    expect(check({ showtimes: [{ date: '2026-12-12', time: '14:00' }, { date: '2026-12-12', time: '17:00' }] }).success).toBe(true);
  });

  it('refuses a date with no time, and a time with no date', () => {
    const a = check({ showtimes: [{ date: '2026-12-12', time: '' }] });
    expect(a.success).toBe(false);
    expect(a.error?.errors[0]?.message).toBe('Each showtime needs a start time');
    const b = check({ showtimes: [{ date: '', time: '14:00' }] });
    expect(b.error?.errors[0]?.message).toBe('Each showtime needs a date');
  });

  it('refuses a negative ticket price on a ticketed event', () => {
    expect(check({ is_ticketed: true, needs_digital_ticketing: true, ticket_price: '-5' }).success).toBe(false);
    expect(check({ is_ticketed: true, needs_digital_ticketing: true, ticket_price: '12.50' }).success).toBe(true);
    expect(check({ is_ticketed: true, ticket_price: '' }).success).toBe(true);
  });
});

describe('cleanShowtimes / readShowtimes', () => {
  it('drops blanks and duplicates and sorts', () => {
    expect(cleanShowtimes([
      { date: '2026-12-12', time: '17:00' },
      { date: '', time: '' },
      { date: '2026-12-12', time: '14:00:00' },
      { date: '2026-12-12', time: '17:00' },
    ])).toEqual([{ date: '2026-12-12', time: '14:00' }, { date: '2026-12-12', time: '17:00' }]);
  });

  it('reads anything stored without throwing', () => {
    expect(readShowtimes(null)).toEqual([]);
    expect(readShowtimes('x')).toEqual([]);
    expect(readShowtimes([{ date: '2026-12-12', time: '14:00' }])).toEqual([{ date: '2026-12-12', time: '14:00' }]);
  });
});
