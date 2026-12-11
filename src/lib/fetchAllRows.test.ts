import { describe, expect, it } from 'vitest';
import { fetchAllRowsProgressively } from './fetchAllRows';

const rowsFor = (total: number) => Array.from({ length: total }, (_, i) => i);

/** A fake PostgREST: pages resolve after `delay(pageIndex)` ms, so they can arrive out of order. */
function fakeTable(rows: number[], opts: { delay?: (p: number) => number; count?: number | null; failPage?: number } = {}) {
  const calls: { from: number; withCount: boolean }[] = [];
  const stats = { inFlight: 0, maxInFlight: 0 };
  const page = (from: number, to: number, withCount: boolean) => {
    calls.push({ from, withCount });
    stats.maxInFlight = Math.max(stats.maxInFlight, ++stats.inFlight);
    const p = from / 1000;
    return new Promise<{ data: number[] | null; error: string | null; count?: number | null }>((resolve) =>
      setTimeout(
        () => {
          stats.inFlight--;
          resolve(
            p === opts.failPage
              ? { data: null, error: 'boom' }
              : { data: rows.slice(from, to + 1), error: null, count: withCount ? (opts.count === undefined ? rows.length : opts.count) : null },
            );
        },
        opts.delay?.(p) ?? 0,
      ),
    );
  };
  return { page, calls, stats };
}

describe('fetchAllRowsProgressively', () => {
  it('returns every row in order when later pages arrive first, and reports only gap-free prefixes', async () => {
    const rows = rowsFor(4500);
    // Page 1 is slowest, so pages 2–4 arrive before it.
    const { page, calls } = fakeTable(rows, { delay: (p) => (p === 1 ? 30 : 5) });
    const seen: number[] = [];
    const { data, error } = await fetchAllRowsProgressively(page, (soFar) => {
      expect(soFar).toEqual(rows.slice(0, soFar.length));
      seen.push(soFar.length);
    });
    expect(error).toBeNull();
    expect(data).toEqual(rows);
    // First page alone, then everything once page 1 closes the gap.
    expect(seen).toEqual([1000, 4500]);
    expect(calls.filter((c) => c.withCount).map((c) => c.from)).toEqual([0]);
  });

  it('asks for the remaining pages all at once', async () => {
    const { page, calls, stats } = fakeTable(rowsFor(10028), { delay: () => 5 });
    let inFlightAfterFirst = 0;
    await fetchAllRowsProgressively(page, (soFar) => {
      if (soFar.length === 1000) inFlightAfterFirst = calls.length;
    });
    // Page 0 is reported before the others are sent; they then go out together.
    expect(inFlightAfterFirst).toBe(1);
    expect(calls.map((c) => c.from)).toEqual(Array.from({ length: 11 }, (_, i) => i * 1000));
    expect(stats.maxInFlight).toBe(10);
  });

  it('fetches a tail added after the count', async () => {
    const rows = rowsFor(3200);
    const { page } = fakeTable(rows, { count: 3000 });
    const { data } = await fetchAllRowsProgressively(page, () => {});
    expect(data).toEqual(rows);
  });

  it('falls back to one page at a time with no count', async () => {
    const rows = rowsFor(2500);
    const { page } = fakeTable(rows, { count: null });
    const { data } = await fetchAllRowsProgressively(page, () => {});
    expect(data).toEqual(rows);
  });

  it('a small table is one request and no progress call', async () => {
    const { page, calls } = fakeTable(rowsFor(40));
    let progress = 0;
    const { data } = await fetchAllRowsProgressively(page, () => progress++);
    expect(data).toHaveLength(40);
    expect(calls).toHaveLength(1);
    expect(progress).toBe(0);
  });

  it('on an error, returns the rows before the failed page', async () => {
    const { page } = fakeTable(rowsFor(4500), { failPage: 2 });
    const { data, error } = await fetchAllRowsProgressively(page, () => {});
    expect(error).toBe('boom');
    expect(data).toEqual(rowsFor(2000));
  });
});
