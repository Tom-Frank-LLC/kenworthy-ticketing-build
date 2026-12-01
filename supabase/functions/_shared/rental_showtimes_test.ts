import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { parseShowtimes, parseTicketPrice } from './rental_showtimes.ts';

Deno.test('two shows on one day, sorted, duplicates and blank rows dropped', () => {
  assertEquals(parseShowtimes([
    { date: '2026-12-12', time: '17:00' },
    { date: '', time: '' },
    { date: '2026-12-12', time: '14:00' },
    { date: '2026-12-12', time: '17:00' },
  ]), { showtimes: [{ date: '2026-12-12', time: '14:00' }, { date: '2026-12-12', time: '17:00' }] });
});

Deno.test('seconds from a time input are trimmed', () => {
  assertEquals(parseShowtimes([{ date: '2026-12-12', time: '14:00:00' }]), { showtimes: [{ date: '2026-12-12', time: '14:00' }] });
});

Deno.test('a half-filled row is an error, not silently dropped', () => {
  assertEquals('error' in parseShowtimes([{ date: '2026-12-12', time: '' }]), true);
  assertEquals('error' in parseShowtimes([{ date: '', time: '14:00' }]), true);
  assertEquals('error' in parseShowtimes([{ date: '2026-13-45', time: '14:00' }]), true);
  assertEquals('error' in parseShowtimes('2026-12-12'), true);
});

Deno.test('too many showtimes', () => {
  const many = Array.from({ length: 31 }, (_, i) => ({ date: '2026-12-12', time: `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}` }));
  assertEquals('error' in parseShowtimes(many), true);
});

Deno.test('ticket price', () => {
  assertEquals(parseTicketPrice(''), { price: null });
  assertEquals(parseTicketPrice('12.505'), { price: 12.51 });
  assertEquals(parseTicketPrice(0), { price: 0 });
  assertEquals('error' in parseTicketPrice(-1), true);
  assertEquals('error' in parseTicketPrice('ten'), true);
});
