/**
 * Upload a paged document — one PDF, or one or more images — as page images
 * plus (for a PDF) the PDF itself.
 *
 * Today's Program (BRIEF-todays-program.md) and the newsletter
 * (BRIEF-newsletter-popup.md) store the same shape, so the render-and-upload
 * step lives here once. The caller owns the database row; this owns the files.
 */
import { supabase } from '@/integrations/supabase/client';
import { renderPdfPages } from '@/lib/pdfPages';
import {
  PROGRAM_IMAGE_TYPES,
  PROGRAM_PAGE_QUALITY,
  PROGRAM_PAGE_WIDTH,
  imageToPage,
  safeFileName,
  type ProgramPage,
} from '@/lib/showProgram';

/** One PDF, or one or more images. Anything else is refused with a reason. */
export function checkPagedFiles(files: File[]): string | null {
  if (files.length === 0) return 'Choose a PDF or an image.';
  const pdfs = files.filter((f) => f.type === 'application/pdf');
  const images = files.filter((f) => PROGRAM_IMAGE_TYPES.includes(f.type));
  if (pdfs.length + images.length < files.length) {
    return 'Only PDF, JPEG, PNG or WebP files can be shown. (An iPhone HEIC photo: export it as JPEG first.)';
  }
  if (pdfs.length > 1) return 'Choose one PDF at a time.';
  if (pdfs.length === 1 && images.length > 0) return 'Choose either one PDF or images, not both.';
  return null;
}

export interface PagedUpload {
  pages: ProgramPage[];
  pdfPath: string | null;
  /** Every object written, so the caller can remove them if its insert fails. */
  uploaded: string[];
}

/**
 * Render, then upload. Pages are rendered before anything is uploaded, so a
 * PDF the browser cannot read costs nothing. On any failure the objects this
 * call already uploaded are removed before it throws; on success the caller
 * gets their paths, to remove if its own insert then fails.
 *
 * The folder is timestamped and random: the buckets are public, so a document
 * that is not live is only unlisted, and its address must not be guessable.
 */
export async function uploadPagedDocument(
  bucket: string,
  files: File[],
  onProgress: (message: string) => void,
): Promise<PagedUpload> {
  const uploaded: string[] = [];
  try {
    const folder = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const pdf = files.find((f) => f.type === 'application/pdf') ?? null;

    let rendered: Array<{ blob: Blob; width: number; height: number }>;
    if (pdf) {
      onProgress('Reading the PDF…');
      rendered = await renderPdfPages(pdf, {
        width: PROGRAM_PAGE_WIDTH,
        quality: PROGRAM_PAGE_QUALITY,
        onProgress: (done, total) => onProgress(`Preparing page ${done} of ${total}…`),
      });
    } else {
      rendered = [];
      for (const [i, f] of files.entries()) {
        onProgress(`Preparing image ${i + 1} of ${files.length}…`);
        rendered.push(await imageToPage(f));
      }
    }
    if (rendered.length === 0) throw new Error('That file has no pages.');

    const pages: ProgramPage[] = [];
    for (const [i, page] of rendered.entries()) {
      onProgress(`Uploading page ${i + 1} of ${rendered.length}…`);
      const path = `${folder}/page-${String(i + 1).padStart(3, '0')}.jpg`;
      const { error } = await supabase.storage
        .from(bucket)
        .upload(path, page.blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error;
      uploaded.push(path);
      pages.push({ path, width: page.width, height: page.height });
    }

    let pdfPath: string | null = null;
    if (pdf) {
      onProgress('Uploading the PDF…');
      const path = `${folder}/${safeFileName(pdf.name)}`;
      const { error } = await supabase.storage
        .from(bucket)
        .upload(path, pdf, { contentType: 'application/pdf', upsert: false });
      if (error) throw error;
      uploaded.push(path);
      pdfPath = path;
    }

    return { pages, pdfPath, uploaded };
  } catch (e) {
    if (uploaded.length) await supabase.storage.from(bucket).remove(uploaded);
    throw e;
  }
}
