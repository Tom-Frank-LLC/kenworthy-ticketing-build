import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * Pages > Donate: staff edit the wording on /donate. It must load the live
 * row before allowing a save, and must not report success for a save RLS
 * refused (204, no rows).
 */

let loadResult: { data: unknown; error: unknown } = { data: null, error: null };
let saveResult: { data: unknown; error: unknown } = { data: [{ id: true }], error: null };
const update = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ maybeSingle: () => Promise.resolve(loadResult) }),
      update: (values: unknown) => {
        update(values);
        return { eq: () => ({ select: () => Promise.resolve(saveResult) }) };
      },
    }),
  },
}));
vi.mock('@/components/ui/rich-text-editor', () => ({
  RichTextEditor: ({ id, value, onChange, 'aria-label': label }: any) => (
    <textarea id={id} aria-label={label} value={value} onChange={e => onChange(e.target.value)} />
  ),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import DonatePageTab from './DonatePageTab';

const ROW = {
  intro_html: '<p>Intro</p>',
  mail_html: '<p>PO Box 8126</p>',
  ways_html: '<p><strong>QCD</strong></p>',
  closing_html: '<p>Closing</p>',
};

beforeEach(() => {
  update.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  loadResult = { data: { ...ROW }, error: null };
  saveResult = { data: [{ id: true }], error: null };
  localStorage.clear();
});

describe('DonatePageTab', () => {
  it('loads each block and saves the edited text', async () => {
    render(<DonatePageTab />);
    const intro = await screen.findByLabelText('Intro', { selector: 'textarea' }) as HTMLTextAreaElement;
    expect(intro.value).toBe('<p>Intro</p>');
    expect((screen.getByLabelText('Closing line', { selector: 'textarea' }) as HTMLTextAreaElement).value)
      .toBe('<p>Closing</p>');

    fireEvent.change(intro, { target: { value: '<p>New intro</p>' } });
    fireEvent.click(screen.getByRole('button', { name: /save donate page/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Donate page updated'));
    expect(update).toHaveBeenCalledWith({ ...ROW, intro_html: '<p>New intro</p>' });
  });

  it('says nothing was saved when the database refused the write', async () => {
    saveResult = { data: [], error: null };
    render(<DonatePageTab />);
    await screen.findByLabelText('Intro', { selector: 'textarea' });
    fireEvent.click(screen.getByRole('button', { name: /save donate page/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/nothing was saved/i)));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('offers no save when the text could not be loaded', async () => {
    loadResult = { data: null, error: { message: 'boom' } };
    render(<DonatePageTab />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /save donate page/i })).toBeNull();
  });
});
