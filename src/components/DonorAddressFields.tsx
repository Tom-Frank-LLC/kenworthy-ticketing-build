import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Field } from '@/components/ui/field';
import { DONOR_ADDRESS_CAPS, type DonorAddressDraft } from '@/lib/donorAddress';

/**
 * "Add my mailing address to my donor record", and the address once ticked.
 * Used beside every public gift: the Donate page and a gift added to a ticket
 * order (BRIEF-donor-address).
 *
 * Deliberately not "Want this gift to be tax deductible?", the wording first
 * suggested: the gift is deductible either way, and the page already says so.
 * What the address does is let staff match the gift to the donor they already
 * know in Little Green Light (Tom, 6 Dec 2026).
 *
 * Ticked by default (Tom, 7 Dec 2026; see EMPTY_DONOR_ADDRESS), but always
 * optional: unticking it removes the fields and nothing is required. It is a
 * favour the donor may do us, never a step in paying.
 */
export function DonorAddressFields({
  value,
  onChange,
  showErrors = false,
  disabled = false,
}: {
  value: DonorAddressDraft;
  onChange: (next: DonorAddressDraft) => void;
  /** Mark empty fields once a submit has been refused. */
  showErrors?: boolean;
  disabled?: boolean;
}) {
  const checkId = useId();
  const hintId = `${checkId}-hint`;
  const set = (patch: Partial<DonorAddressDraft>) => onChange({ ...value, ...patch });
  const err = (v: string) => (showErrors && value.wanted && !v.trim() ? 'Required' : undefined);

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <Checkbox
          id={checkId}
          checked={value.wanted}
          disabled={disabled}
          aria-describedby={hintId}
          onCheckedChange={(v) => set({ wanted: v === true })}
          className="mt-0.5"
        />
        <div>
          <Label htmlFor={checkId} className="text-sm font-normal leading-relaxed cursor-pointer">
            Add my mailing address to my donor record
          </Label>
          <p id={hintId} className="text-sm text-muted-foreground font-serif">
            Optional. It helps us keep accurate donor records and thank the people who support the Kenworthy.
          </p>
        </div>
      </div>

      {value.wanted && (
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
          <Field label="Street address" required error={err(value.street)} className="sm:col-span-6">
            {(p) => (
              <Input {...p} autoComplete="street-address" maxLength={DONOR_ADDRESS_CAPS.street} disabled={disabled}
                value={value.street} onChange={(e) => set({ street: e.target.value })} />
            )}
          </Field>
          <Field label="City" required error={err(value.city)} className="sm:col-span-3">
            {(p) => (
              <Input {...p} autoComplete="address-level2" maxLength={DONOR_ADDRESS_CAPS.city} disabled={disabled}
                value={value.city} onChange={(e) => set({ city: e.target.value })} />
            )}
          </Field>
          <Field label="State" required error={err(value.state)} className="sm:col-span-1">
            {(p) => (
              <Input {...p} autoComplete="address-level1" maxLength={DONOR_ADDRESS_CAPS.state} disabled={disabled}
                value={value.state} onChange={(e) => set({ state: e.target.value })} />
            )}
          </Field>
          <Field label="ZIP code" required error={err(value.postalCode)} className="sm:col-span-2">
            {(p) => (
              <Input {...p} autoComplete="postal-code" inputMode="numeric" maxLength={DONOR_ADDRESS_CAPS.postalCode}
                disabled={disabled} value={value.postalCode} onChange={(e) => set({ postalCode: e.target.value })} />
            )}
          </Field>
        </div>
      )}
    </div>
  );
}
