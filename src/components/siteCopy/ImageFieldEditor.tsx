import { useId, useRef, useState } from 'react';
import { ImageUp, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { IMAGE_POSITIONS, parseImage, stringifyImage, type CopyField, type CopyPage, type ImagePosition } from '@/lib/siteCopy';
import { SITE_IMAGE_TYPES, siteImageUrl, uploadSiteImage } from '@/lib/siteCopyStore';

/**
 * The controls for an `image` copy field: upload a replacement, describe it,
 * choose which part stays in view, or go back to the original. Used in the
 * "Change photo" popover on the photograph itself (CopyImage) and in the
 * page's "Also on this page" panel.
 *
 * The photo uploads as soon as it is chosen, so the page can show it at once;
 * the page only points at it once the page is saved.
 */
export function ImageFieldEditor({
  page,
  k,
  field,
  value,
  onChange,
  originalSrc,
}: {
  page: CopyPage;
  k: string;
  field: CopyField;
  value: string;
  onChange: (v: string) => void;
  /** The bundled original, for the preview when nothing has replaced it. */
  originalSrc?: string;
}) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const img = parseImage(value);
  const [unresized, setUnresized] = useState<string | null>(null);
  const preview = img ? siteImageUrl(img.path, unresized === img.path ? undefined : 768) : originalSrc;

  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const path = await uploadSiteImage(page, k, file);
      onChange(stringifyImage({ path, alt: img?.alt ?? '', position: img?.position ?? 'center' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The photo didn’t upload. Try again.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="space-y-3 text-left font-sans text-sm">
      <p className="text-xs uppercase tracking-wider text-accent">{field.label}</p>
      {preview && (
        <img
          src={preview}
          alt=""
          onError={() => img && setUnresized(img.path)}
          className="aspect-video w-full rounded border border-border bg-muted object-cover" />
      )}
      <p className="text-muted-foreground">{img ? 'A replacement photo.' : 'The original photo.'}</p>
      <div className="flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={SITE_IMAGE_TYPES.join(',')}
          className="sr-only"
          id={`${id}-file`}
          onChange={(e) => void choose(e.target.files?.[0])}
          disabled={busy}
        />
        <Button type="button" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <ImageUp className="mr-1 h-4 w-4" />}
          {busy ? 'Uploading…' : img ? 'Choose another photo' : 'Upload a photo'}
        </Button>
        {img && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(field.default)} disabled={busy}>
            <RotateCcw className="mr-1 h-4 w-4" /> Restore original
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      {img && !field.decorative && (
        <div className="space-y-1">
          <Label htmlFor={`${id}-alt`}>Describe the photo</Label>
          <Textarea
            id={`${id}-alt`}
            rows={2}
            value={img.alt}
            placeholder="What it shows, for people using a screen reader"
            onChange={(e) => onChange(stringifyImage({ ...img, alt: e.target.value.replace(/[\r\n]+/g, ' ') }))}
          />
        </div>
      )}
      {img && (
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Keep in view when cropped</legend>
          <div className="flex gap-1">
            {(Object.keys(IMAGE_POSITIONS) as ImagePosition[]).map((p) => (
              <Button
                key={p}
                type="button"
                size="sm"
                variant={img.position === p ? 'default' : 'outline'}
                aria-pressed={img.position === p}
                onClick={() => onChange(stringifyImage({ ...img, position: p }))}
              >
                {IMAGE_POSITIONS[p].label}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
