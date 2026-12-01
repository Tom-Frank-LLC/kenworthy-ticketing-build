import { useCallback, useState } from 'react';

/**
 * An image URL that turns into `null` once the browser fails to load it, so a
 * dead poster renders as "no poster" instead of a broken-image icon.
 *
 * Keyed by URL: the failure is remembered for the URL that failed, so when the
 * row gets a new URL (a staff upload, a refetch) it is tried again.
 *
 * Why: 609 listings pointed at WordPress files that answer 410 Gone (cleared
 * 30 Nov 2026, docs/FINDINGS-archive-posters-commons.md). Clearing the data
 * fixed those; this keeps the next dead URL from showing broken anywhere.
 */
export function useLoadableImage(src: string | null | undefined): {
  src: string | null;
  onError: () => void;
} {
  const [failed, setFailed] = useState<string | null>(null);
  const usable = src && src !== failed ? src : null;
  const onError = useCallback(() => setFailed(src ?? null), [src]);
  return { src: usable, onError };
}
