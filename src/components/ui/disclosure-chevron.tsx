import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * The arrow on anything that expands and collapses in place: points right when
 * collapsed, down when expanded. The site's one rule for it (Tom, 16 Dec 2026),
 * after a mix of arrows that pointed down when closed and up when open.
 *
 * Pass `open` when the caller holds the state. Inside a Radix trigger that
 * carries `data-state` and the `group` class, leave `open` out and the arrow
 * turns by the trigger's state instead.
 *
 * Not for menus, selects or pagers: a dropdown's static down arrow says "opens
 * a list below", and left/right arrows page. `src/components/ui/disclosure-
 * chevron.test.ts` keeps the old up/down-flip patterns out of the source.
 */
export function DisclosureChevron({ open, className }: { open?: boolean; className?: string }) {
  return (
    <ChevronRight
      aria-hidden="true"
      className={cn(
        'h-4 w-4 shrink-0 transition-transform duration-200',
        open === undefined ? 'group-data-[state=open]:rotate-90' : open && 'rotate-90',
        className,
      )}
    />
  );
}
