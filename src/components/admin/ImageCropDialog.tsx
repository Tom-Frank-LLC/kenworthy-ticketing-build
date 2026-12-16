import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Loader2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  INITIAL_CROP,
  MAX_ZOOM,
  MIN_ZOOM,
  clampCrop,
  outputSize,
  panBy,
  placement,
  sourceRect,
  type CropState,
  type Size,
} from '@/lib/imageCrop';

export interface CropSpec {
  /** Width ÷ height of the finished image, e.g. 16 / 9. With `shapes`, the shape it opens on. */
  aspect: number;
  /** The widest the finished image is saved, in pixels. */
  maxWidth: number;
  /**
   * Shapes to choose between, for a photo that has no one right shape (a page
   * header, which is wide on a desktop and tall on a phone). `'photo'` is the
   * photo's own shape: zoom and move only. The first is the one it opens on.
   */
  shapes?: { label: string; aspect: number | 'photo' }[];
}

interface Props {
  /** The photo to crop: an object URL for a new file, or the current image's URL. */
  src: string | null;
  spec: CropSpec;
  title?: string;
  /** Called with the cropped JPEG. The dialog stays open, busy, until it resolves. */
  onDone: (blob: Blob) => Promise<void> | void;
  onCancel: () => void;
  /** Offers "Use without cropping", which hands back no crop at all. */
  onSkip?: () => Promise<void> | void;
}

const JPEG_QUALITY = 0.85;

/**
 * Zoom and crop a photo to a fixed shape before it is uploaded.
 *
 * Drag (mouse, finger or pen) to move the photo, and pinch, scroll or use the
 * slider to zoom. With the frame focused, the arrow keys move it and + / −
 * zoom. The math lives in src/lib/imageCrop.ts.
 *
 * Hand-built rather than a crop library: what it needs (one fixed shape, pan,
 * zoom, a canvas export) is small, and it keeps a dependency out of the
 * admin bundle.
 *
 * The export is drawn from the photo as loaded, so cropping an image that is
 * already on the site can only keep part of what is there. To zoom out further
 * than that, upload the original again.
 */
export function ImageCropDialog({ src, spec, title = 'Crop photo', onDone, onCancel, onSkip }: Props) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={!!src} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Drag the photo to move it. Zoom with the slider, by pinching, or by scrolling. The box shows exactly what will be saved.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, and keyed on the photo, so every photo
            starts centred at the widest crop and the frame is measured once
            the dialog's content (a portal) is actually in the page. */}
        {src && (
          <CropEditor
            key={src}
            src={src}
            spec={spec}
            onDone={onDone}
            onCancel={onCancel}
            onSkip={onSkip}
            busy={busy}
            setBusy={setBusy}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CropEditor({
  src,
  spec,
  onDone,
  onCancel,
  onSkip,
  busy,
  setBusy,
}: {
  src: string;
  spec: CropSpec;
  onDone: Props['onDone'];
  onCancel: () => void;
  onSkip?: Props['onSkip'];
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const frameBoxRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [image, setImage] = useState<Size | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [frame, setFrame] = useState<Size>({ w: 0, h: 0 });
  const [crop, setCrop] = useState<CropState>(INITIAL_CROP);
  const [saveError, setSaveError] = useState<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; zoom: number } | null>(null);
  const [shape, setShape] = useState(0);
  const chosen = spec.shapes?.[shape]?.aspect;
  const aspect = chosen === 'photo' ? (image ? image.w / image.h : spec.aspect) : (chosen ?? spec.aspect);

  // The canvas can only export a photo the browser fetched with CORS. An image
  // already on the page (the preview) sits in the browser's cache from a
  // plain, non-CORS load, and an <img crossOrigin> of the same URL can be
  // served that copy and fail (seen on staging, 9 Dec 2026). So a photo that
  // is not a local file is fetched here and edited from a blob URL of our own.
  // A host that refuses CORS, or that the CSP's connect-src does not list,
  // fails here and shows the "could not be opened" message.
  const [localSrc, setLocalSrc] = useState<string | null>(src.startsWith('blob:') ? src : null);
  useEffect(() => {
    if (src.startsWith('blob:')) return;
    let url: string | null = null;
    let cancelled = false;
    fetch(src, { mode: 'cors' })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        url = URL.createObjectURL(b);
        if (cancelled) URL.revokeObjectURL(url);
        else setLocalSrc(url);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);

  // A photo can finish loading before React attaches onLoad; read its size
  // directly in that case.
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth) setImage({ w: img.naturalWidth, h: img.naturalHeight });
  }, [localSrc]);

  // The frame is as wide as the dialog allows at the crop's shape, but never
  // taller than about half the screen, so a tall ticket still fits.
  useLayoutEffect(() => {
    const box = frameBoxRef.current;
    if (!box) return;
    const measure = () => {
      const maxH = Math.min(window.innerHeight * 0.55, 560);
      const w = Math.min(box.clientWidth, maxH * aspect);
      setFrame({ w, h: w / aspect });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [aspect]);

  const ready = !!image && frame.w > 0;
  const update = useCallback(
    (next: CropState) => {
      if (image && frame.w > 0) setCrop(clampCrop(next, image, frame));
    },
    [image, frame],
  );

  // Re-clamp when the frame changes size.
  useEffect(() => {
    if (image && frame.w > 0) setCrop((c) => clampCrop(c, image, frame));
  }, [image, frame]);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: crop.zoom };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !image) return;
    const next = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, next);
    if (pointers.current.size === 2 && pinchStart.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      update({ ...crop, zoom: pinchStart.current.zoom * (dist / pinchStart.current.dist) });
    } else if (pointers.current.size === 1) {
      setCrop((c) => panBy(c, next.x - prev.x, next.y - prev.y, image, frame));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
  };

  // React's onWheel is passive, so preventDefault (to stop the dialog
  // scrolling) needs a native listener.
  useEffect(() => {
    const el = frameBoxRef.current?.querySelector<HTMLElement>('[data-crop-frame]');
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setCrop((c) => (image && frame.w > 0 ? clampCrop({ ...c, zoom: c.zoom * Math.exp(-e.deltaY / 500) }, image, frame) : c));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [image, frame, ready]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!image) return;
    const step = e.shiftKey ? 40 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      setCrop((c) => panBy(c, moves[e.key][0], moves[e.key][1], image, frame));
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      update({ ...crop, zoom: crop.zoom * 1.1 });
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      update({ ...crop, zoom: crop.zoom / 1.1 });
    }
  };

  async function save() {
    const img = imgRef.current;
    if (!img || !image) return;
    setBusy(true);
    setSaveError(null);
    try {
      const r = sourceRect(crop, image, frame);
      const out = outputSize(r.sw, aspect, spec.maxWidth);
      const canvas = document.createElement('canvas');
      canvas.width = out.w;
      canvas.height = out.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('This browser could not prepare the image.');
      // White under any transparency: JPEG has no alpha, and black is the default.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, out.w, out.h);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, out.w, out.h);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
      if (!blob) throw new Error('This browser could not save the cropped image.');
      await onDone(blob);
    } catch (err) {
      // A tainted canvas (should not happen: every photo is a blob URL by
      // now) makes toBlob throw a SecurityError.
      setSaveError(
        err instanceof DOMException && err.name === 'SecurityError'
          ? 'This image is hosted somewhere that does not allow editing. Download it and upload the file instead.'
          : err instanceof Error
            ? err.message
            : 'The image could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }

  const p = ready ? placement(crop, image!, frame) : null;

  async function skip() {
    if (!onSkip) return;
    setBusy(true);
    setSaveError(null);
    try {
      await onSkip();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The image could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {spec.shapes && spec.shapes.length > 1 && (
        <div role="group" aria-label="Shape" className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Shape:</span>
          {spec.shapes.map((sh, i) => (
            <Button
              key={sh.label}
              type="button"
              size="sm"
              variant={i === shape ? 'default' : 'outline'}
              aria-pressed={i === shape}
              onClick={() => {
                setShape(i);
                setCrop(INITIAL_CROP);
              }}
              disabled={busy}
            >
              {sh.label}
            </Button>
          ))}
        </div>
      )}
      <div ref={frameBoxRef} className="w-full flex justify-center">
        <div
          data-crop-frame
          role="application"
          aria-label="Crop area. Arrow keys move the photo; plus and minus zoom."
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="relative overflow-hidden rounded-md bg-secondary touch-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ width: frame.w || '100%', height: frame.h || 200 }}
        >
          <img
            ref={imgRef}
            src={localSrc ?? undefined}
            alt=""
            draggable={false}
            onLoad={(e) => setImage({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onError={() => setLoadError(true)}
            className="absolute max-w-none pointer-events-none"
            style={p ? { left: p.x, top: p.y, width: p.w, height: p.h } : { opacity: 0 }}
          />
          {!ready && !loadError && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Loading the photo…
            </div>
          )}
          {loadError && (
            <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm" role="alert">
              The photo could not be opened for editing. Try uploading the file again.
            </div>
          )}
          {/* Rule-of-thirds guides */}
          {ready && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="border border-white/25" />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <ZoomOut className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden />
        <Slider
          thumbLabel="Zoom"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={[crop.zoom]}
          onValueChange={([z]) => update({ ...crop, zoom: z })}
          disabled={!ready}
        />
        <ZoomIn className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden />
        <Button type="button" variant="ghost" size="sm" onClick={() => setCrop(INITIAL_CROP)} disabled={!ready}>
          <RotateCcw className="h-4 w-4 mr-1" /> Reset
        </Button>
      </div>

      {saveError && (
        <p className="text-sm rounded-md bg-destructive text-destructive-foreground px-3 py-2" role="alert">
          {saveError}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        {onSkip && (
          <Button type="button" variant="outline" onClick={() => void skip()} disabled={busy}>
            Use without cropping
          </Button>
        )}
        <Button type="button" onClick={save} disabled={!ready || busy}>
          {busy && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
          Use this crop
        </Button>
      </DialogFooter>
    </>
  );
}
