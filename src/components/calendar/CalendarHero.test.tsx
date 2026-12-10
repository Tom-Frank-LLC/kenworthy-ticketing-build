import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CalendarHero } from './CalendarHero';
import { SiteCopyStatic } from '@/components/siteCopy/context';
import { CALENDAR_COPY } from '@/content/copy/calendar';

// The hero's words are site copy now (src/content/copy/calendar.ts). With no
// edits stored, it renders exactly the wording it had in code.
describe('CalendarHero', () => {
  it('renders the original eyebrow, heading and intro', () => {
    render(
      <SiteCopyStatic page={CALENDAR_COPY}>
        <CalendarHero />
      </SiteCopyStatic>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toBeTruthy();
    expect(screen.getByText("What's on the")).toBeTruthy();
    expect(screen.getByText("Search for a title, or use the calendar view to see what's playing.")).toBeTruthy();
  });
});
