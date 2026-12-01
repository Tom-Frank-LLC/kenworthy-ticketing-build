import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PosterImage } from './PosterImage';

const fallback = <span>no poster</span>;

describe('PosterImage', () => {
  it('renders the fallback when there is no URL', () => {
    render(<PosterImage src={null} alt="Film" fallback={fallback} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('no poster')).toBeTruthy();
  });

  it('swaps a poster that fails to load for the fallback', () => {
    render(<PosterImage src="https://gone.example/p.jpg" alt="Film" fallback={fallback} />);
    fireEvent.error(screen.getByRole('img', { name: 'Film' }));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('no poster')).toBeTruthy();
  });

  it('renders nothing for a dead poster with no fallback', () => {
    const { container } = render(<PosterImage src="https://gone.example/p.jpg" alt="" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
  });

  it('tries a new URL after the old one failed', () => {
    const { rerender } = render(<PosterImage src="https://gone.example/p.jpg" alt="Film" fallback={fallback} />);
    fireEvent.error(screen.getByRole('img', { name: 'Film' }));
    rerender(<PosterImage src="https://ok.example/p.jpg" alt="Film" fallback={fallback} />);
    expect(screen.getByRole('img', { name: 'Film' }).getAttribute('src')).toBe('https://ok.example/p.jpg');
  });
});
