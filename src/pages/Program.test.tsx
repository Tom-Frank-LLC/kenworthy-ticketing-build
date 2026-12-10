import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import ProgramPage from './Program';

/**
 * /program's wording comes from the site-copy registry (content/copy/program.ts)
 * in every state the page can be in: one SiteCopyPage wraps them all. These
 * pin that each state still renders, and that a stored edit reaches it.
 */

let programResult: { data: unknown; error: unknown } = { data: null, error: null };
let copyRows: { key: string; value: string }[] = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: () => {
          if (table === 'site_copy') return Promise.resolve({ data: copyRows, error: null });
          return { maybeSingle: () => Promise.resolve(programResult) };
        },
      }),
    }),
    storage: { from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: `https://cdn.test/${p}` } }) }) },
  },
}));

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ isAdmin: false, isSuperadmin: false, loading: false, mfa: { verifiedFactors: [] }, mfaRequired: false }),
}));

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/program']}>
        <ProgramPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('Today’s Program copy', () => {
  beforeEach(() => {
    programResult = { data: null, error: null };
    copyRows = [];
  });

  it('says so when nothing is posted', async () => {
    renderPage();
    expect(await screen.findByText('There’s no program posted right now.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Today’s Program' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See what’s on' })).toHaveAttribute('href', '/calendar');
  });

  it('keeps the weak-signal message in an alert when the program does not load', async () => {
    programResult = { data: null, error: { message: 'offline' } };
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The program didn’t load. The signal inside the theatre can be weak — try again in a moment.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows the program with the page count and the zoom hint', async () => {
    programResult = {
      data: {
        id: 'p1',
        title: 'The Nutcracker',
        pdf_path: null,
        is_live: true,
        pages: [
          { path: 'p1/1.webp', width: 800, height: 1200 },
          { path: 'p1/2.webp', width: 800, height: 1200 },
        ],
      },
      error: null,
    };
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'The Nutcracker' })).toBeInTheDocument();
    expect(screen.getByText('Today’s Program')).toBeInTheDocument();
    // The hint is its own span inside the count's, so match on the outer one's whole text.
    const count = screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === '2 pages — scroll down to read on. Pinch to zoom.');
    expect(count).toBeInTheDocument();
  });

  it('shows a stored edit in place of the original', async () => {
    copyRows = [{ key: 'empty', value: 'Nothing tonight — see you next week.' }];
    renderPage();
    expect(await screen.findByText('Nothing tonight — see you next week.')).toBeInTheDocument();
  });
});
