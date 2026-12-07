/**
 * The optional mailing address a donor can add to their donor record, on both
 * public checkouts that take a gift (BRIEF-donor-address).
 *
 * Staff asked for it because online gifts reach Little Green Light with a name
 * and an email only, which is not enough to merge them into a donor LGL already
 * knows. The server (`readDonorAddress` in supabase/functions/_shared/
 * donations.ts) applies the same rule as here: unticked or blank is no address;
 * ticked means all four fields.
 */

export interface DonorAddressDraft {
  wanted: boolean;
  street: string;
  city: string;
  state: string;
  postalCode: string;
}

/**
 * The starting state on both forms. Ticked (Tom, 7 Dec 2026): the Donate page
 * opens with the address fields showing, and so does a gift added to a ticket
 * order. A donor who would rather not give it unticks the box. Ticket checkout
 * reads and checks the address only while a gift is on the order, so a ticked
 * box never holds up tickets alone.
 */
export const EMPTY_DONOR_ADDRESS: DonorAddressDraft = {
  wanted: true,
  street: '',
  city: '',
  state: '',
  postalCode: '',
};

/** Caps, matching the server and the CHECK on donations. */
export const DONOR_ADDRESS_CAPS = { street: 200, city: 100, state: 50, postalCode: 20 } as const;

const LABELS = { street: 'street address', city: 'city', state: 'state', postalCode: 'ZIP code' } as const;

/** The fields still missing from a ticked address, by name; [] when complete or unticked. */
export function donorAddressMissing(d: DonorAddressDraft): string[] {
  if (!d.wanted) return [];
  return (Object.keys(LABELS) as Array<keyof typeof LABELS>).filter((k) => !d[k].trim()).map((k) => LABELS[k]);
}

/** The sentence shown when a ticked address is incomplete, or null. */
export function donorAddressError(d: DonorAddressDraft): string | null {
  const missing = donorAddressMissing(d);
  return missing.length ? `Please add your ${missing.join(', ')}, or untick "Add my mailing address".` : null;
}

/** What to send: the address, or null when the box is unticked. */
export function donorAddressPayload(
  d: DonorAddressDraft,
): { street: string; city: string; state: string; postalCode: string } | null {
  if (!d.wanted) return null;
  return { street: d.street.trim(), city: d.city.trim(), state: d.state.trim(), postalCode: d.postalCode.trim() };
}
