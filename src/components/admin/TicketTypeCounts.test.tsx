import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { TicketTypeCounts } from './ProductionShowings';

describe('TicketTypeCounts on a listing row', () => {
  it('reads as one line of types and numbers', () => {
    const { container } = render(
      <TicketTypeCounts
        counts={[
          { name: 'General Admission', order: 0, sold: 170, max: null },
          { name: 'Preferred Seating', order: 1, sold: 46, max: 56 },
          { name: null, order: 0, sold: 5, max: null },
        ]}
      />,
    );
    expect(container.textContent).toBe(
      'Tickets sold by type: General Admission 170 · Preferred Seating 46 of 56 · No type 5',
    );
  });

  it('marks a tier at or past its limit sold out', () => {
    const { container, getByText } = render(
      <TicketTypeCounts
        counts={[
          { name: 'Adult', order: 0, sold: 159, max: null },
          { name: 'Premium', order: 3, sold: 56, max: 50 },
        ]}
      />,
    );
    expect(container.textContent).toBe('Tickets sold by type: Adult 159 · Premium 56 of 50Sold out');
    expect(getByText('Sold out')).toBeTruthy();
  });

  it('renders nothing for a show with one kind of ticket', () => {
    const { container } = render(<TicketTypeCounts counts={[{ name: null, order: 0, sold: 12, max: null }]} />);
    expect(container.textContent).toBe('');
  });
});
