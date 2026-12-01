import type { ImgHTMLAttributes, ReactNode } from 'react';
import { useLoadableImage } from '@/hooks/useLoadableImage';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> & {
  src: string | null | undefined;
  /** Rendered when there is no URL, or the URL fails to load. */
  fallback?: ReactNode;
};

/**
 * An `<img>` for a poster that may be dead. With no URL, or once the image
 * fails to load, it renders `fallback` (the surface's usual no-poster
 * placeholder) instead of a broken-image icon. A component, not just the hook,
 * so it works inside a `.map` over listings.
 */
export function PosterImage({ src, fallback = null, alt = '', ...img }: Props) {
  const { src: usable, onError } = useLoadableImage(src);
  if (!usable) return <>{fallback}</>;
  return <img src={usable} alt={alt} onError={onError} {...img} />;
}
