import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ChevronLeft, Copy, ExternalLink, Printer, Radio, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { SITE_URL } from '@/lib/site';
import { renderPdfPages } from '@/lib/pdfPages';
import {
  PROGRAM_ACCEPT,
  PROGRAM_BUCKET,
  PROGRAM_IMAGE_TYPES,
  PROGRAM_PAGE_QUALITY,
  PROGRAM_PAGE_WIDTH,
  PROGRAM_PATH,
  imageToPage,
  parsePages,
  safeFileName,
  sortByFileName,
  titleFromFileName,
  type ProgramPage,
} from '@/lib/showProgram';
import { ProgramQrSign } from '@/components/staff/ProgramQrSign';

interface ProgramRow {
  id: string;
  title: string;
  pdf_path: string | null;
  pages: ProgramPage[];
  is_live: boolean;
  last_live_at: string | null;
  created_at: string;
}

/**
 * The printed sign's address. SITE_URL, not the tab's own origin: a sign is
 * laminated and kept, so it must carry the canonical address whatever host
 * the staff member happened to open this on (kenworthy.org in production,
 * the staging Worker on staging).
 */
const PROGRAM_URL = `${SITE_URL}${PROGRAM_PATH}`;

/** One PDF, or one or more images. Anything else is refused with a reason. */
function checkFiles(files: File[]): string | null {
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

const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/**
 * Today's Program, from the staff side. BRIEF-todays-program.md.
 *
 * Upload a visiting show's program (one PDF, or photos or scans of its pages),
 * and choose which program /program shows. One program is live at a time;
 * earlier ones stay in the list so a returning show can be put back up.
 *
 * Under /staff rather than the admin dashboard because the people putting a
 * program up on show day are house staff. RLS (has_role 'staff', which admits
 * admins too) is the real boundary.
 */
export default function TodaysProgram() {
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState('');
  const [goLive, setGoLive] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ProgramRow | null>(null);
  const [showSign, setShowSign] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('show_programs')
      .select('id, title, pdf_path, pages, is_live, last_live_at, created_at')
      .order('is_live', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    setPrograms((data ?? []).map((r) => ({ ...r, pages: parsePages(r.pages) })));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const live = programs.find((p) => p.is_live) ?? null;
  const publicUrl = (path: string) => supabase.storage.from(PROGRAM_BUCKET).getPublicUrl(path).data.publicUrl;

  const pickFiles = (list: FileList | null) => {
    const picked = sortByFileName(Array.from(list ?? []));
    setFiles(picked);
    if (picked.length && !title.trim()) setTitle(titleFromFileName(picked[0].name));
  };

  const setLive = async (id: string | null) => {
    const { error } = await supabase.rpc('set_live_program', { p_id: id });
    if (error) throw error;
  };

  /**
   * Render, upload, record, and (if asked) put live — in that order, so a
   * failure at any step leaves the live program exactly as it was. Objects
   * uploaded before a failure are removed again rather than left unlisted in
   * the bucket.
   */
  const handleUpload = async () => {
    const problem = checkFiles(files);
    if (problem) {
      toast.error(problem);
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error('Give the program a title, e.g. the name of the show.');
      return;
    }

    setUploading(true);
    const uploaded: string[] = [];
    try {
      const { data: userData } = await supabase.auth.getUser();
      // Timestamp-prefixed: the bucket is public, so a program that is not
      // live is only unlisted, and its address must not be guessable.
      const folder = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
      const pdf = files.find((f) => f.type === 'application/pdf') ?? null;

      // 1. Page images, made before anything is uploaded.
      let rendered: Array<{ blob: Blob; width: number; height: number }>;
      if (pdf) {
        setProgress('Reading the PDF…');
        rendered = await renderPdfPages(pdf, {
          width: PROGRAM_PAGE_WIDTH,
          quality: PROGRAM_PAGE_QUALITY,
          onProgress: (done, total) => setProgress(`Preparing page ${done} of ${total}…`),
        });
      } else {
        rendered = [];
        for (const [i, f] of files.entries()) {
          setProgress(`Preparing image ${i + 1} of ${files.length}…`);
          rendered.push(await imageToPage(f));
        }
      }
      if (rendered.length === 0) throw new Error('That file has no pages.');

      // 2. Upload them.
      const pages: ProgramPage[] = [];
      for (const [i, page] of rendered.entries()) {
        setProgress(`Uploading page ${i + 1} of ${rendered.length}…`);
        const path = `${folder}/page-${String(i + 1).padStart(3, '0')}.jpg`;
        const { error } = await supabase.storage
          .from(PROGRAM_BUCKET)
          .upload(path, page.blob, { contentType: 'image/jpeg', upsert: false });
        if (error) throw error;
        uploaded.push(path);
        pages.push({ path, width: page.width, height: page.height });
      }

      let pdfPath: string | null = null;
      if (pdf) {
        setProgress('Uploading the PDF…');
        const path = `${folder}/${safeFileName(pdf.name)}`;
        const { error } = await supabase.storage
          .from(PROGRAM_BUCKET)
          .upload(path, pdf, { contentType: 'application/pdf', upsert: false });
        if (error) throw error;
        uploaded.push(path);
        pdfPath = path;
      }

      // 3. The row. A blocked insert returns no error and no row, so the
      // returned row is the proof.
      setProgress('Saving…');
      const { data: inserted, error: insErr } = await supabase
        .from('show_programs')
        .insert({
          title: cleanTitle,
          pdf_path: pdfPath,
          pages: pages as unknown as Json,
          uploaded_by: userData.user?.id ?? null,
        })
        .select('id');
      if (insErr) throw insErr;
      const id = inserted?.[0]?.id;
      if (!id) throw new Error('Nothing was saved — your account may not have staff access.');

      // 4. Live. The program is saved either way; a failure here says so.
      if (goLive) {
        try {
          await setLive(id);
          toast.success(`"${cleanTitle}" is live at ${PROGRAM_PATH}`);
        } catch (e) {
          toast.warning(`Saved, but not put live: ${e instanceof Error ? e.message : 'unknown error'}. Use "Make live" below.`);
        }
      } else {
        toast.success(`"${cleanTitle}" saved. It is not live yet.`);
      }

      setFiles([]);
      setTitle('');
      if (fileInput.current) fileInput.current.value = '';
      await load();
    } catch (e) {
      if (uploaded.length) await supabase.storage.from(PROGRAM_BUCKET).remove(uploaded);
      toast.error(e instanceof Error ? e.message : 'The upload failed.');
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const changeLive = async (program: ProgramRow, makeLive: boolean) => {
    setBusyId(program.id);
    try {
      await setLive(makeLive ? program.id : null);
      toast.success(makeLive ? `"${program.title}" is live` : 'Taken down. /program now says there is no program.');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not change the live program.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (program: ProgramRow) => {
    setBusyId(program.id);
    try {
      const { data, error } = await supabase.from('show_programs').delete().eq('id', program.id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Nothing was deleted — your account may not have staff access.');
      // The row is gone, so the page can no longer show these. A failed
      // storage clean-up leaves unlisted files, not a broken page.
      const paths = [...program.pages.map((p) => p.path), ...(program.pdf_path ? [program.pdf_path] : [])];
      const { error: rmErr } = await supabase.storage.from(PROGRAM_BUCKET).remove(paths);
      if (rmErr) console.warn('show program files not removed', rmErr);
      toast.success(`Deleted "${program.title}"`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete that program.');
    } finally {
      setBusyId(null);
      setConfirmDelete(null);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(PROGRAM_URL);
      toast.success('Link copied');
    } catch {
      toast.error(`Could not copy. The link is ${PROGRAM_URL}`);
    }
  };

  return (
    <div className="container py-8 px-4 max-w-3xl space-y-6">
      {showSign && <ProgramQrSign url={PROGRAM_URL} onDone={() => setShowSign(false)} />}

      <div>
        <Button variant="ghost" size="sm" asChild className="mb-4 -ml-2">
          <Link to="/staff">
            <ChevronLeft className="h-4 w-4 mr-1" /> Staff
          </Link>
        </Button>
        <h1 className="font-display text-3xl font-bold">Today&rsquo;s Program</h1>
        <p className="text-muted-foreground mt-2">
          Patrons scan the QR code in the house and read the program on their phone. The code always opens the
          same page; this screen chooses what that page shows. The page isn&rsquo;t linked anywhere on the site.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Showing now</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : live ? (
            <div className="flex flex-wrap items-center gap-3">
              <Badge className="bg-success text-success-foreground">Live</Badge>
              <span className="font-semibold">{live.title}</span>
              <span className="text-sm text-muted-foreground">
                {live.pages.length} {live.pages.length === 1 ? 'page' : 'pages'}
              </span>
              <div className="flex gap-2 ml-auto">
                <Button variant="outline" size="sm" asChild>
                  <a href={PROGRAM_PATH} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4 mr-1" aria-hidden /> View page
                  </a>
                </Button>
                <Button variant="outline" size="sm" disabled={busyId === live.id} onClick={() => changeLive(live, false)}>
                  Take down
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">
              Nothing is live. Anyone who scans the code sees &ldquo;There&rsquo;s no program posted right now.&rdquo;
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4 border-t border-border pt-4">
            <div className="rounded-md bg-white p-2">
              <QRCodeSVG value={PROGRAM_URL} size={112} level="M" marginSize={1} title={`QR code for ${PROGRAM_URL}`} />
            </div>
            <div className="space-y-2 min-w-0">
              <p className="font-mono text-sm break-all">{PROGRAM_URL}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowSign(true)}>
                  <Printer className="h-4 w-4 mr-1" aria-hidden /> Print QR sign
                </Button>
                <Button variant="outline" size="sm" onClick={copyLink}>
                  <Copy className="h-4 w-4 mr-1" aria-hidden /> Copy link
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                The code never changes, so a sign printed once works for every show.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Upload a program</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="program-files">PDF or images</Label>
            <Input
              id="program-files"
              ref={fileInput}
              type="file"
              accept={PROGRAM_ACCEPT}
              multiple
              disabled={uploading}
              onChange={(e) => pickFiles(e.target.files)}
            />
            <p className="text-sm text-muted-foreground">
              One PDF (any number of pages), or one or more images. Several images are shown in file-name order,
              so name them page-1, page-2…
            </p>
            {files.length > 1 && (
              <p className="text-sm">{files.length} images: {files.map((f) => f.name).join(', ')}</p>
            )}
          </div>

          <div className="space-y-1">
            <Label htmlFor="program-title">Title</Label>
            <Input
              id="program-title"
              value={title}
              maxLength={200}
              disabled={uploading}
              placeholder="e.g. La Bohème — Opera Idaho"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="program-live"
              checked={goLive}
              disabled={uploading}
              onCheckedChange={(v) => setGoLive(v === true)}
            />
            <Label htmlFor="program-live" className="font-normal">
              Put it live as soon as it&rsquo;s uploaded{live ? ` (replaces "${live.title}")` : ''}
            </Label>
          </div>

          <Button onClick={handleUpload} disabled={uploading || files.length === 0}>
            <Upload className="h-4 w-4 mr-1" aria-hidden />
            {uploading ? progress ?? 'Uploading…' : 'Upload'}
          </Button>
          {uploading && (
            <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
              {progress} Keep this page open until it finishes.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">All programs</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : programs.length === 0 ? (
            <p className="text-muted-foreground">No programs uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {programs.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                  {p.pages[0] && (
                    <img
                      src={publicUrl(p.pages[0].path)}
                      alt=""
                      className="h-16 w-12 rounded border border-border bg-white object-cover object-top shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold truncate">{p.title}</span>
                      {p.is_live && <Badge className="bg-success text-success-foreground">Live</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {p.pages.length} {p.pages.length === 1 ? 'page' : 'pages'}
                      {p.pdf_path ? ' · PDF' : ' · images'} · uploaded {when(p.created_at)}
                      {p.last_live_at && !p.is_live ? ` · last live ${when(p.last_live_at)}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" asChild>
                      <a
                        href={p.is_live ? PROGRAM_PATH : `${PROGRAM_PATH}?preview=${p.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {p.is_live ? 'View' : 'Preview'}
                      </a>
                    </Button>
                    {!p.is_live && (
                      <Button variant="outline" size="sm" disabled={busyId === p.id} onClick={() => changeLive(p, true)}>
                        <Radio className="h-4 w-4 mr-1" aria-hidden /> Make live
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === p.id}
                      onClick={() => setConfirmDelete(p)}
                      aria-label={`Delete ${p.title}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{confirmDelete?.title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete?.is_live
                ? 'This program is live. Deleting it takes it off /program straight away, and the files are removed. '
                : 'The files are removed. '}
              This can&rsquo;t be undone; you would need to upload it again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && remove(confirmDelete)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
