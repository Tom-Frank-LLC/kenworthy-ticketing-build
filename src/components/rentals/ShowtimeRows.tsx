import { useId } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EMPTY_SHOWTIME, type ShowtimeRow } from '@/lib/rentalShowtimes';

/**
 * Showtimes as rows of date + start time. Two rows may share a date: that is
 * a matinee and an evening show. Used by the public request form and by
 * staff on the request.
 */
export function ShowtimeRows({
  rows,
  onChange,
  disabled,
}: {
  rows: ShowtimeRow[];
  onChange: (rows: ShowtimeRow[]) => void;
  disabled?: boolean;
}) {
  const base = useId();
  const list = rows.length ? rows : [EMPTY_SHOWTIME];
  const setRow = (i: number, k: keyof ShowtimeRow, v: string) =>
    onChange(list.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const add = () => {
    // A new row starts on the last row's date: the common case is a second
    // show the same day.
    const last = list[list.length - 1];
    onChange([...list, { date: last?.date ?? '', time: '' }]);
  };
  const remove = (i: number) => onChange(list.filter((_, j) => j !== i));

  return (
    <div className="space-y-3">
      {list.map((r, i) => (
        <fieldset key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
          <legend className="sr-only">Showtime {i + 1}</legend>
          <div className="space-y-1">
            <Label htmlFor={`${base}-d${i}`} className="font-serif text-sm">Date</Label>
            <Input id={`${base}-d${i}`} type="date" value={r.date} disabled={disabled}
              onChange={(e) => setRow(i, 'date', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${base}-t${i}`} className="font-serif text-sm">Starts</Label>
            <Input id={`${base}-t${i}`} type="time" value={r.time} disabled={disabled}
              onChange={(e) => setRow(i, 'time', e.target.value)} />
          </div>
          <Button type="button" variant="ghost" size="icon" disabled={disabled || list.length === 1}
            onClick={() => remove(i)} aria-label={`Remove showtime ${i + 1}`}>
            <X className="h-4 w-4" />
          </Button>
        </fieldset>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={add} disabled={disabled}>
        <Plus className="h-4 w-4 mr-1" /> Add another showtime
      </Button>
    </div>
  );
}
