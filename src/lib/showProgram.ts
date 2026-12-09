/**
 * Today's Program: a visiting show's program, read on a patron's phone at
 * /program by QR code. BRIEF-todays-program.md.
 *
 * A program is stored as page images (rows in `show_programs`, objects in the
 * public `show-programs` bucket). The page scrolls them top to bottom, which is
 * how a phone reads a booklet. A PDF is rendered to those images in the
 * uploader's browser with the festival's renderer (src/lib/pdfPages.ts); an
 * image is downscaled and used as it is.
 */

export const PROGRAM_BUCKET = 'show-programs';

/** The fixed public address the QR code points at. Never changes per show. */
export const PROGRAM_PATH = '/program';

/**
 * Stored page width. A phone is ~390 CSS px at 3x, so 1170 device px; 1600
 * leaves room to pinch-zoom into small print without making a thirty-page
 * booklet a 30 MB download on the theatre's mobile signal. The festival's
 * 2000 px is for an archive read at a desk.
 */
export const PROGRAM_PAGE_WIDTH = 1600;
export const PROGRAM_PAGE_QUALITY = 0.85;

/** What the upload accepts. The bucket refuses anything else too. */
export const PROGRAM_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PROGRAM_ACCEPT = ['application/pdf', ...PROGRAM_IMAGE_TYPES].join(',');

export interface ProgramPage {
  /** Object path in the show-programs bucket. */
  path: string;
  width: number;
  height: number;
}

/**
 * The `pages` column, checked. It is jsonb, so the type system cannot vouch
 * for it; a malformed entry is dropped rather than rendered as a broken image.
 */
export function parsePages(value: unknown): ProgramPage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((p) => {
    if (!p || typeof p !== 'object') return [];
    const { path, width, height } = p as Record<string, unknown>;
    if (typeof path !== 'string' || !path) return [];
    if (typeof width !== 'number' || typeof height !== 'number' || width <= 0 || height <= 0) return [];
    return [{ path, width, height }];
  });
}

/**
 * Several images make a program in file-name order: "page-2" before "page-10",
 * as a person numbering scans would expect. The browser's FileList order is
 * whatever the picker felt like.
 */
export function sortByFileName<T extends { name: string }>(files: T[]): T[] {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...files].sort((a, b) => collator.compare(a.name, b.name));
}

/** A storage-safe version of a file name, for the end of an object path. */
export function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80) || 'file';
}

/**
 * A title from a file name, so the form is never blank when someone has just
 * picked "La-Boheme-Program-FINAL.pdf": "La Boheme Program FINAL".
 */
export function titleFromFileName(name: string): string {
  return name
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * An uploaded image, downscaled to the stored page width and re-encoded as
 * JPEG. A phone photo of a program is 4–12 MB and 4000 px wide; the patron's
 * phone needs neither. Never upscaled. Transparent areas come out white, as
 * a printed page is.
 */
export async function imageToPage(
  file: Blob,
  maxWidth = PROGRAM_PAGE_WIDTH,
  quality = PROGRAM_PAGE_QUALITY,
): Promise<{ blob: Blob; width: number; height: number }> {
  // imageOrientation honours a phone photo's EXIF rotation, so a portrait
  // snapshot of a page does not arrive on its side.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, maxWidth / bitmap.width);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('The browser would not give us a drawing surface.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('The image could not be encoded.'))),
        'image/jpeg',
        quality,
      ),
    );
    return { blob, width, height };
  } finally {
    bitmap.close();
  }
}
