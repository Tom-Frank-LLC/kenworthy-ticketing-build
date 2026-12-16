import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Crop, ImageUp, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ImageCropDialog, type CropSpec } from '@/components/admin/ImageCropDialog';
import { CENTRE, focusCss, parseImage, stringifyImage, type CopyField, type CopyPage, type ImageFocus } from '@/lib/siteCopy';
import { SITE_IMAGE_TYPES, siteImageUrl, uploadSiteImage } from '@/lib/siteCopyStore';

/**
 * Shapes a page photo can be cropped to. A header band is wide on a desktop
 * and taller than wide on a phone, so no one shape is right; the photo's own
 * shape (zoom and move only) comes first, and the focus point does the rest.
 * 2400 wide: the site serves up to 1920, with room for a sharp crop of it.
 */
const PAGE_PHOTO_CROP: CropSpec = {
  aspect: 3 / 2,
  maxWidth: 2400,
  shapes: [
    { label: 'As the photo is', aspect: 'photo' },
    { label: '3:2', aspect: 3 / 2 },
    { label: '16:9', aspect: 16 / 9 },
  ],
};

/**
 * The controls for an `image` copy field (Tom, 16 Dec 2026): upload a
 * replacement (cropping it first if wanted), describe it, click the spot that
 * must stay in view, or go back to the original. Used in the "Change photo"
 * popover on the photograph itself (CopyImage) and in the page's "Also on this
 * page" panel.
 *
 * The photo uploads as soon as it is cropped (or chosen, without cropping),
 * so the page can show it at once; the page only points at it once the page
 * is saved.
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
  /** The bundled original at its largest, for the preview and for "Crop this photo". */
  originalSrc?: string;
}) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  /** What the crop dialog is open on: a newly chosen file, or the photo already shown. */
  const [cropping, setCropping] = useState<{ src: string; file?: File } | null>(null);
  const img = parseImage(value);
  const [unresized, setUnresized] = useState<string | null>(null);
  const preview = img ? siteImageUrl(img.path, unresized === img.path ? undefined : 768) : originalSrc;
  const full = img ? siteImageUrl(img.path) : originalSrc;

  // A chosen file is shown in the dialog from an object URL; let it go after.
  useEffect(() => {
    const src = cropping?.src;
    return () => {
      if (src?.startsWith('blob:')) URL.revokeObjectURL(src);
    };
  }, [cropping?.src]);

  /** Upload from the crop dialog. Throws, so the dialog shows the problem and stays open. */
  async function upload(file: File | Blob, name: string) {
    const asFile = file instanceof File ? file : new File([file], name, { type: file.type || 'image/jpeg' });
    const path = await uploadSiteImage(page, k, asFile);
    // A new photo starts centred: the old focus point was for the old photo.
    onChange(stringifyImage({ path, alt: img?.alt ?? '', focus: CENTRE }));
    setCropping(null);
  }

  function choose(file: File | undefined) {
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    if (!(SITE_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      setError('Use a JPEG, PNG, WebP or AVIF photo.');
      return;
    }
    setError(null);
    setCropping({ src: URL.createObjectURL(file), file });
  }

  const setFocus = (f: ImageFocus) => img && onChange(stringifyImage({ ...img, focus: f }));

  return (
    <div className="space-y-3 text-left font-sans text-sm">
      <p className="text-xs uppercase tracking-wider text-accent">{field.label}</p>

      {img ? (
        <FocusPicker src={preview!} focus={img.focus} onFocus={setFocus} onError={() => setUnresized(img.path)} />
      ) : (
        preview && <img src={preview} alt="" className="aspect-video w-full rounded border border-border bg-muted object-cover" />
      )}
      <p className="text-muted-foreground">
        {img ? 'A replacement photo. Click the spot that must always stay in view.' : 'The original photo.'}
      </p>

      {img && preview && (
        <div className="flex items-end gap-2" aria-hidden="true">
          <figure className="flex-1 space-y-1">
            <div className="aspect-[3/1] overflow-hidden rounded border border-border bg-muted">
              <img src={preview} alt="" className="h-full w-full object-cover" style={{ objectPosition: focusCss(img.focus) }} />
            </div>
            <figcaption className="text-xs text-muted-foreground">Desktop</figcaption>
          </figure>
          <figure className="w-1/4 space-y-1">
            <div className="aspect-[3/4] overflow-hidden rounded border border-border bg-muted">
              <img src={preview} alt="" className="h-full w-full object-cover" style={{ objectPosition: focusCss(img.focus) }} />
            </div>
            <figcaption className="text-xs text-muted-foreground">Phone</figcaption>
          </figure>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={SITE_IMAGE_TYPES.join(',')}
          className="sr-only"
          id={`${id}-file`}
          onChange={(e) => choose(e.target.files?.[0])}
        />
        <Button type="button" size="sm" onClick={() => fileRef.current?.click()}>
          <ImageUp className="mr-1 h-4 w-4" />
          {img ? 'Choose another photo' : 'Upload a photo'}
        </Button>
        {full && (
          <Button type="button" size="sm" variant="outline" onClick={() => setCropping({ src: full })}>
            <Crop className="mr-1 h-4 w-4" /> Crop this photo
          </Button>
        )}
        {img && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(field.default)}>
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

      <ImageCropDialog
        src={cropping?.src ?? null}
        spec={PAGE_PHOTO_CROP}
        title={`Crop: ${field.label}`}
        onCancel={() => setCropping(null)}
        onDone={(blob) => upload(blob, 'cropped.jpg')}
        onSkip={cropping?.file ? () => upload(cropping.file!, cropping.file!.name) : undefined}
      />
    </div>
  );
}

/**
 * The whole photo, uncropped, with a marker at the focus point. Click (or tap)
 * to move it; with the photo focused, the arrow keys move it 5% at a time.
 */
function FocusPicker({
  src,
  focus,
  onFocus,
  onError,
}: {
  src: string;
  focus: ImageFocus;
  onFocus: (f: ImageFocus) => void;
  onError: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pick = (e: MouseEvent<HTMLDivElement>) => {
    const r = ref.current?.querySelector('img')?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    onFocus({
      x: Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))),
      y: Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))),
    });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 20 : 5;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    onFocus({ x: Math.min(100, Math.max(0, focus.x + m[0])), y: Math.min(100, Math.max(0, focus.y + m[1])) });
  };
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="Spot to keep in view. Arrow keys move it."
      aria-valuetext={`${focus.x}% across, ${focus.y}% down`}
      aria-valuenow={focus.x}
      aria-valuemin={0}
      aria-valuemax={100}
      onClick={pick}
      onKeyDown={onKeyDown}
      className="relative cursor-crosshair overflow-hidden rounded border border-border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <img src={src} alt="" onError={onError} className="block h-auto w-full select-none" draggable={false} />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(0,0,0,0.6)]"
        style={{ left: `${focus.x}%`, top: `${focus.y}%` }}
      />
    </div>
  );
}
