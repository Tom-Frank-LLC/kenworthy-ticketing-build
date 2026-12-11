import type { PostgrestError } from '@supabase/supabase-js';

const PAGE_SIZE = 1000;

/**
 * PostgREST caps a single response at 1,000 rows and gives no error when it truncates —
 * the tail just silently disappears. Any select over a table that can exceed that (the DVD
 * library is ~1,550 titles) has to be paged.
 *
 * Takes a factory rather than a query because a supabase-js query builder can only be
 * awaited once, so each page needs a fresh one:
 *
 *   const { data, error } = await fetchAllRows((from, to) =>
 *     supabase.from('dvds').select('*').order('title').range(from, to));
 */
export async function fetchAllRows<T, E = PostgrestError>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: E | null }>,
): Promise<{ data: T[]; error: E | null }> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: all, error };
    if (!data?.length) break;
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return { data: all, error: null };
}

/**
 * fetchAllRows for a page that should show the start of a long list before the end has
 * arrived. The first page is fetched alone, with an exact count; the remaining pages are
 * then fetched together rather than one after another. `onProgress` is called with every
 * row received so far each time the unbroken run from the start grows, so rows always
 * arrive in query order and never with a gap.
 *
 * The factory's third argument says whether to ask for the count — pass it to
 * `.select(columns, { count: withCount ? 'exact' : undefined })`.
 *
 * If rows are added between the count and the last page, the tail is still fetched (one
 * page at a time, as fetchAllRows does). On an error, the rows before the failed page are
 * returned with the error.
 */
export async function fetchAllRowsProgressively<T, E = PostgrestError>(
  page: (
    from: number,
    to: number,
    withCount: boolean,
  ) => PromiseLike<{ data: T[] | null; error: E | null; count?: number | null }>,
  onProgress: (rowsSoFar: T[]) => void,
): Promise<{ data: T[]; error: E | null }> {
  const first = await page(0, PAGE_SIZE - 1, true);
  if (first.error) return { data: [], error: first.error };
  const all: T[] = [...(first.data ?? [])];
  if (all.length < PAGE_SIZE) return { data: all, error: null };
  onProgress(all.slice());

  // Pages 1..n-1 in parallel, appended strictly in order as each gap closes.
  const n = first.count != null ? Math.ceil(first.count / PAGE_SIZE) : 1;
  const arrived = new Map<number, T[]>();
  let next = 1;
  let lastLength = PAGE_SIZE;
  let error: E | null = null;
  await Promise.all(
    Array.from({ length: Math.max(n - 1, 0) }, (_, i) => i + 1).map(async (p) => {
      const r = await page(p * PAGE_SIZE, (p + 1) * PAGE_SIZE - 1, false);
      if (error) return;
      if (r.error) {
        error = r.error;
        return;
      }
      arrived.set(p, r.data ?? []);
      let grew = false;
      while (arrived.has(next)) {
        const rows = arrived.get(next)!;
        arrived.delete(next);
        all.push(...rows);
        lastLength = rows.length;
        next++;
        grew = true;
      }
      if (grew) onProgress(all.slice());
    }),
  );
  if (error) return { data: all, error };

  // Rows added since the count (or no count at all): carry on one page at a time.
  for (let from = next * PAGE_SIZE; lastLength === PAGE_SIZE; from += PAGE_SIZE) {
    const { data, error: e } = await page(from, from + PAGE_SIZE - 1, false);
    if (e) return { data: all, error: e };
    lastLength = data?.length ?? 0;
    if (!lastLength) break;
    all.push(...data!);
    onProgress(all.slice());
  }
  return { data: all, error: null };
}
