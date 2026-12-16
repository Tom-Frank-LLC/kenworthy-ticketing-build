import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { ImageUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useField } from '@/components/siteCopy/Copy';
import { focusCss, parseImage, type CopyPage } from '@/lib/siteCopy';

// Only admins ever open it, and it brings the Supabase client (to upload), so
// it is loaded when the popover first opens rather than with the page.
const ImageFieldEditor = lazy(() =>
  import('@/components/siteCopy/ImageFieldEditor').then((m) => ({ default: m.ImageFieldEditor })),
);

/** The photograph bundled with the site, as the page drew it before it became swappable. */
export interface OriginalImage {
  src: string;
  /** jpeg (or whatever `src` is) widths, e.g. "a.jpg 768w, b.jpg 1280w". */
  srcSet?: string;
  /** webp widths, served through <picture> ahead of srcSet. */
  webpSrcSet?: string;
  alt: string;
  width?: number;
  height?: number;
  /** Classes for the original only: its tuned crop (object-position) and the like. */
  className?: string;
  /** Style for the original only, e.g. its derived objectPosition. */
  style?: CSSProperties;
}

/** The widest file in a srcset ("a.jpg 768w, b.jpg 1920w"), else `src`: what "Crop this photo" starts from. */
function largest(original: OriginalImage): string {
  let best = { url: original.src, w: 0 };
  for (const part of (original.srcSet ?? '').split(',')) {
    const [url, size] = part.trim().split(/\s+/);
    const w = parseInt(size ?? '', 10);
    if (url && w > best.w) best = { url, w };
  }
  return best.url;
}

/**
 * A page's photograph, swappable by admins (Tom, 16 Dec 2026). Draws the
 * original exactly as the page did, or the replacement stored in the page's
 * `image` copy field. While editing, a "Change photo" button sits on it.
 *
 * `className` is shared by both (size, object-cover, opacity). The original's
 * crop was derived for that photograph (see each hero's comments), so it is
 * passed as `original.className`/`style` and a replacement uses the focus
 * point the admin clicked instead.
 *
 * Nothing is drawn until the page knows whether the photo was replaced, so a
 * replaced hero does not flash the old photograph first. The band behind it
 * keeps its background colour meanwhile.
 */
export function CopyImage({
  k,
  from,
  original,
  className,
  sizes = '100vw',
  loading,
  fetchPriority,
}: {
  k: string;
  from?: CopyPage;
  original: OriginalImage;
  className?: string;
  sizes?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
}) {
  const { ctx, field, nsKey, value } = useField(k, from);
  if (field.kind !== 'image') throw new Error(`Copy field "${k}" is not an image.`);
  const page = from ?? ctx.page;
  const img = parseImage(value);
  // The resized copies come from the render endpoint. If it refuses (staging
  // has none), show the uploaded file itself rather than a broken image.
  const [unresized, setUnresized] = useState<string | null>(null);
  const plain = img !== null && unresized === img.path;

  let picture = null;
  if (img) {
    picture = (
      <img
        key={img.path}
        src={plain ? ctx.imageSrc(img.path) : ctx.imageSrc(img.path, 1280)}
        srcSet={plain ? undefined : ctx.imageSrcSet(img.path)}
        onError={() => setUnresized(img.path)}
        sizes={sizes}
        alt={field.decorative ? '' : img.alt}
        className={className}
        style={{ objectPosition: focusCss(img.focus) }}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
      />
    );
  } else if (ctx.ready) {
    const tag = (
      <img
        src={original.src}
        srcSet={original.srcSet}
        sizes={original.srcSet ? sizes : undefined}
        alt={original.alt}
        width={original.width}
        height={original.height}
        className={[className, original.className].filter(Boolean).join(' ')}
        style={original.style}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
      />
    );
    picture = original.webpSrcSet ? (
      <picture>
        <source type="image/webp" srcSet={original.webpSrcSet} sizes={sizes} />
        {tag}
      </picture>
    ) : (
      tag
    );
  }

  if (!ctx.editing) return picture;
  return (
    <>
      {picture}
      {/* z-30: above the page's own copy, which sits in a later sibling. */}
      <div className="absolute right-3 top-3 z-30" data-copy-key={nsKey}>
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant="secondary" className="shadow-lg">
              <ImageUp className="mr-1 h-4 w-4" /> Change photo
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-80"
            // The crop dialog opens from inside this popover, in its own
            // portal. Working in it counts as outside the popover, which
            // would close the popover and the dialog with it.
            onInteractOutside={(e) => {
              if ((e.target as Element | null)?.closest?.('[role="dialog"], [role="alertdialog"]')) e.preventDefault();
            }}
          >
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
              <ImageFieldEditor
                page={page}
                k={k}
                field={field}
                value={value}
                onChange={(v) => ctx.set(nsKey, v)}
                originalSrc={largest(original)}
              />
            </Suspense>
          </PopoverContent>
        </Popover>
      </div>
    </>
  );
}
