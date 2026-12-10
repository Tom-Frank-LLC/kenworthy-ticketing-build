import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Accessibility from './Accessibility';
import NotFound from './NotFound';

/**
 * The accessibility statement's wording moved into the site-copy registry
 * (content/copy/accessibility.ts) as formatted blocks. These pin that the
 * originals still render as the same structure (lists, links, bold), and that
 * stored edits reach the strings LegalDoc takes as props. NotFound rides along.
 */

let copyRows: { key: string; value: string }[] = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: copyRows, error: null }) }) }),
  },
}));

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ isAdmin: false, isSuperadmin: false, loading: false, mfa: { verifiedFactors: [] }, mfaRequired: false }),
}));

const renderAt = (ui: JSX.Element) =>
  render(
    <HelmetProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </HelmetProvider>,
  );

describe('Accessibility copy', () => {
  beforeEach(() => {
    copyRows = [];
  });

  it('renders the original statement', () => {
    renderAt(<Accessibility />);
    expect(screen.getByRole('heading', { level: 1, name: 'Accessibility' })).toBeInTheDocument();
    expect(screen.getByText('Everyone at the Kenworthy')).toBeInTheDocument();
    expect(screen.getByText(/September 4, 2026/)).toBeInTheDocument();
    for (const h of ['In the building', 'On this website', 'What is not there yet', 'Telling us about a problem']) {
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeInTheDocument();
    }
    expect(screen.getByText('One ADA restroom.').tagName).toBe('STRONG');
    expect(screen.getAllByRole('list')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'our festival page' })).toHaveAttribute('href', '/silent-film-festival');
    // Once in the intro, once in the closing address block.
    expect(screen.getAllByRole('link', { name: '208-882-4127' })[0]).toHaveAttribute('href', 'tel:+12088824127');
  });

  it('applies stored edits, including to the title LegalDoc takes as a string', async () => {
    copyRows = [
      { key: 'hero.title', value: 'Access for Everyone' },
      { key: 'report.body', value: '<p>Call us any time.</p>' },
    ];
    renderAt(<Accessibility />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Access for Everyone' })).toBeInTheDocument();
    expect(screen.getByText('Call us any time.')).toBeInTheDocument();
    expect(screen.queryByText(/We aim to reply within two business days/)).not.toBeInTheDocument();
  });
});

describe('Not found copy', () => {
  it('renders the original heading and message', () => {
    renderAt(<NotFound />);
    expect(screen.getByRole('heading', { level: 1, name: '404' })).toBeInTheDocument();
    expect(screen.getByText('Oops! Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to Home' })).toHaveAttribute('href', '/');
  });
});
