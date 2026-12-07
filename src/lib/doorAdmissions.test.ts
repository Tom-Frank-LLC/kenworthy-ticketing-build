import { describe, expect, it } from 'vitest';
import {
  admissionPeriods,
  admissionsByItem,
  normaliseAdmissionCount,
  normaliseAdmissionLine,
  shortAdmissionName,
  summariseAdmissions,
} from './doorAdmissions';

const line = (how: string | null, admitted: number | string) =>
  normaliseAdmissionLine({ order_id: 'o', line_uid: 'u', rung_at: '2026-11-01T03:00:00Z', item_name: 'Free Film Redeemed', admitted, how });

describe('door admissions', () => {
  it('reads numbers sent as strings, and an unknown how as needing a show', () => {
    expect(line('window', '3').admitted).toBe(3);
    expect(line('something', 1).how).toBeNull();
    expect(line(null, 1).how).toBeNull();
  });

  it('summarises people, not lines, and keeps set-aside lines out of placed', () => {
    const s = summariseAdmissions([line('exact', 2), line('window', 5), line('staff', 1), line(null, 95), line('dismissed', 4)]);
    expect(s).toEqual({ exact: 2, window: 5, staff: 1, needsShow: 95, dismissed: 4, placed: 8 });
  });

  it('totals a showing by pass, without the word Redeemed, largest first', () => {
    const rows = [
      { showing_id: 'a', item_name: 'Free Film Redeemed', admitted: '2' },
      { showing_id: 'a', item_name: 'Kenworthy Film Pass Redeemed', admitted: 7 },
      { showing_id: 'b', item_name: 'Free Film Redeemed', admitted: 1 },
      { showing_id: 'b', item_name: 'PFFF Student Redeem', admitted: 0 },
    ].map(normaliseAdmissionCount);
    expect(admissionsByItem(rows)).toEqual({
      total: 10,
      items: [{ name: 'Kenworthy Film Pass', admitted: 7 }, { name: 'Free Film', admitted: 3 }],
    });
    expect(shortAdmissionName('PFFF Student Redeem')).toBe('PFFF Student');
  });

  it('offers the last twelve months, then each year back to 2022', () => {
    const p = admissionPeriods('2026-12-07');
    expect(p[0]).toEqual({ value: '2026-12', label: 'December 2026', from: '2026-12-01', to: '2026-12-31' });
    expect(p[1].value).toBe('2026-11');
    expect(p[11]).toMatchObject({ value: '2026-01', to: '2026-01-31' });
    expect(admissionPeriods('2026-03-15')[1]).toMatchObject({ value: '2026-02', to: '2026-02-28' });
    expect(admissionPeriods('2026-01-10')[1]).toMatchObject({ value: '2025-12', from: '2025-12-01' });
    expect(p.slice(12).map((x) => x.value)).toEqual(['2026', '2025', '2024', '2023', '2022']);
  });
});
