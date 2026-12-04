/**
 * Confirmed tickets by ticket type (price tier), for the admin listing rows
 * and the ticket-holder list.
 *
 * The counts come from `showing_ticket_type_counts()`, one row per showing per
 * tier name. A NULL name is a confirmed ticket with no tier: bought before the
 * showing had tiers, or on a showing that never had any. Shown as "No type"
 * rather than folded into a tier it probably was, because "probably" is a
 * guess this screen should not make for staff.
 */

export interface TypeCount {
  /** The tier's name; null for tickets with no tier. */
  name: string | null;
  /** The tier's display_order, so types read in the order the sale offers them. */
  order: number;
  sold: number;
  /**
   * The tier's ticket limit for its showing (showing_price_tiers.max_tickets);
   * null for no limit, for "No type", and for counts added up across showings,
   * where a per-showing limit no longer describes the total.
   */
  max: number | null;
}

export const NO_TYPE_LABEL = 'No type';

/** Rows from the RPC, grouped by showing. */
export function groupTypeCounts(
  rows: {
    showing_id: string | null;
    tier_name: string | null;
    display_order: number | null;
    max_tickets?: number | null;
    sold: number;
  }[],
): Map<string, TypeCount[]> {
  const out = new Map<string, TypeCount[]>();
  for (const r of rows) {
    if (!r.showing_id) continue;
    const list = out.get(r.showing_id) ?? [];
    list.push({ name: r.tier_name, order: r.display_order ?? 0, sold: Number(r.sold), max: r.max_tickets ?? null });
    out.set(r.showing_id, list);
  }
  return out;
}

/**
 * Several showings' counts as one list, for a production's row: types with the
 * same name are added together (each showing has its own tier rows, so a name
 * is the only thing two showings' "Preferred Seating" share). Sorted by the
 * sale's order, then name; "No type" last.
 */
export function mergeTypeCounts(lists: TypeCount[][]): TypeCount[] {
  const byName = new Map<string | null, TypeCount>();
  for (const list of lists) {
    for (const c of list) {
      const prev = byName.get(c.name);
      // Two showings' limits do not add up to a limit on the total.
      if (prev) byName.set(c.name, { ...prev, order: Math.min(prev.order, c.order), sold: prev.sold + c.sold, max: null });
      else byName.set(c.name, { ...c });
    }
  }
  return [...byName.values()].sort((a, b) => {
    if (a.name === null) return 1;
    if (b.name === null) return -1;
    return a.order - b.order || a.name.localeCompare(b.name);
  });
}

/**
 * Whether the split says anything. A showing with no tiers sells one kind of
 * ticket, and "No type 12" beside "12 / 265" would only repeat the total.
 */
export function hasTypes(counts: TypeCount[]): boolean {
  return counts.some(c => c.name !== null && (c.sold > 0 || isTierSoldOut(c)));
}

/**
 * Whether a tier has reached its limit, so nothing more of it can be sold.
 * True past the limit too: a limit set below what had already sold (the
 * Celtic Christmas Premium tier, 56 sold, limit 50) closes the tier and
 * leaves those tickets alone.
 */
export function isTierSoldOut(c: Pick<TypeCount, 'max' | 'sold'>): boolean {
  return c.max !== null && c.sold >= c.max;
}

export const typeLabel = (name: string | null) => name ?? NO_TYPE_LABEL;
