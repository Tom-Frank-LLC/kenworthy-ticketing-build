import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { TicketTypeCounts } from './ProductionShowings';

describe('TicketTypeCounts on a listing row', () => {
  it('reads as one line of types and numbers', () => {
    const { container } = render(
      <TicketTypeCounts
        counts={[
          { name: 'General Admission', order: 0, sold: 170 },
          { name: 'Preferred Seating', order: 1, sold: 46 },
          { name: null, order: 0, sold: 5 },
        ]}
      />,
    );
    expect(container.textContent).toBe(
      'Tickets sold by type: General Admission 170 · Preferred Seating 46 · No type 5',
    );
  });

  it('renders nothing for a show with one kind of ticket', () => {
    const { container } = render(<TicketTypeCounts counts={[{ name: null, order: 0, sold: 12 }]} />);
    expect(container.textContent).toBe('');
  });
});
