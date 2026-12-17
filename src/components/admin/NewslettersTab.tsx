import { useCallback, useEffect, useRef, useState } from 'react';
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
import { ExternalLink, Eye, Pencil, Radio, Trash2, Upload } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { checkPagedFiles, uploadPagedDocument } from '@/lib/pagedUpload';
import { PROGRAM_ACCEPT, parsePages, sortByFileName, titleFromFileName, type ProgramPage } from '@/lib/showProgram';
import {
  DEFAULT_POPUP_DESCRIPTION,
  DEFAULT_POPUP_EYEBROW,
  DEFAULT_READ_LABEL,
  NEWSLETTER_BUCKET,
  NEWSLETTER_PATH,
  popupDescription,
  popupHeading,
} from '@/lib/newsletter';
import { venueDayKey, formatPlainDate } from '@/lib/datetime';
import { NewsletterDialog } from '@/components/home/NewsletterPopup';

interface NewsletterRow {
  id: string;
  title: string;
  pdf_path: string | null;
  pages: ProgramPage[];
  is_live: boolean;
  popup: boolean;
  popup_until: string | null;
  popup_eyebrow: string;
  popup_heading: string | null;
  popup_description: string;
  read_label: string;
  last_live_at: string | null;
  created_at: string;
}

const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

const publicUrl = (path: string) => supabase.storage.from(NEWSLETTER_BUCKET).getPublicUrl(path).data.publicUrl;

/**
 * Admin › Site › Newsletters. BRIEF-newsletter-popup.md.
 *
 * Upload a newsletter (a PDF, or images of its pages), choose which one is
 * live at /newsletter, and whether — and until when — the home page offers it
 * in a popup. One is live at a time; earlier ones stay listed.
 *
 * The upload is Today's Program's (src/lib/pagedUpload.ts); RLS (admin) is the
 * real boundary.
 */
export default function NewslettersTab() {
  const [rows, setRows] = useState<NewsletterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState('');
  const [heading, setHeading] = useState('');
  const [goLive, setGoLive] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<NewsletterRow | null>(null);
  const [previewing, setPreviewing] = useState<NewsletterRow | null>(null);
  const [editing, setEditing] = useState<NewsletterRow | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('newsletters')
      .select('id, title, pdf_path, pages, is_live, popup, popup_until, popup_eyebrow, popup_heading, popup_description, read_label, last_live_at, created_at')
      .order('is_live', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    setRows((data ?? []).map((r) => ({ ...r, pages: parsePages(r.pages) })));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const live = rows.find((r) => r.is_live) ?? null;

  const pickFiles = (list: FileList | null) => {
    const picked = sortByFileName(Array.from(list ?? []));
    setFiles(picked);
    if (picked.length && !title.trim()) setTitle(titleFromFileName(picked[0].name));
  };

  const setLive = async (id: string | null) => {
    const { error } = await supabase.rpc('set_live_newsletter', { p_id: id });
    if (error) throw error;
  };

  /** Render, upload, record, then (if asked) put live; a failure leaves the live one as it was. */
  const handleUpload = async () => {
    const problem = checkPagedFiles(files);
    if (problem) {
      toast.error(problem);
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error('Give the newsletter a title.');
      return;
    }

    setUploading(true);
    let uploaded: string[] = [];
    try {
      const { data: userData } = await supabase.auth.getUser();
      const doc = await uploadPagedDocument(NEWSLETTER_BUCKET, files, setProgress);
      uploaded = doc.uploaded;

      setProgress('Saving…');
      // A blocked insert returns no error and no row, so the row is the proof.
      const { data: inserted, error: insErr } = await supabase
        .from('newsletters')
        .insert({
          title: cleanTitle,
          popup_heading: heading.trim() || null,
          pdf_path: doc.pdfPath,
          pages: doc.pages as unknown as Json,
          uploaded_by: userData.user?.id ?? null,
        })
        .select('id');
      if (insErr) throw insErr;
      const id = inserted?.[0]?.id;
      if (!id) throw new Error('Nothing was saved — your account may not have admin access.');
      uploaded = [];

      if (goLive) {
        try {
          await setLive(id);
          toast.success(`"${cleanTitle}" is live, and the home page will offer it.`);
        } catch (e) {
          toast.warning(`Saved, but not put live: ${e instanceof Error ? e.message : 'unknown error'}. Use "Make live" below.`);
        }
      } else {
        toast.success(`"${cleanTitle}" saved. It is not live yet.`);
      }

      setFiles([]);
      setTitle('');
      setHeading('');
      if (fileInput.current) fileInput.current.value = '';
      await load();
    } catch (e) {
      if (uploaded.length) await supabase.storage.from(NEWSLETTER_BUCKET).remove(uploaded);
      toast.error(e instanceof Error ? e.message : 'The upload failed.');
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const changeLive = async (row: NewsletterRow, makeLive: boolean) => {
    setBusyId(row.id);
    try {
      await setLive(makeLive ? row.id : null);
      toast.success(makeLive ? `"${row.title}" is live` : 'Taken down. The popup stops and /newsletter is empty.');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not change the live newsletter.');
    } finally {
      setBusyId(null);
    }
  };

  const savePopup = async (row: NewsletterRow, popup: boolean, popupUntil: string | null) => {
    setBusyId(row.id);
    try {
      const { data, error } = await supabase
        .from('newsletters')
        .update({ popup, popup_until: popupUntil })
        .eq('id', row.id)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Nothing was saved — your account may not have admin access.');
      toast.success(popup ? 'Popup settings saved' : 'Popup switched off');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save the popup settings.');
    } finally {
      setBusyId(null);
    }
  };

  /** Title, popup heading and button label, edited after upload. */
  const saveWording = async (row: NewsletterRow, next: Wording) => {
    setBusyId(row.id);
    try {
      const { data, error } = await supabase.from('newsletters').update(next).eq('id', row.id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Nothing was saved — your account may not have admin access.');
      toast.success('Saved');
      setEditing(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (row: NewsletterRow) => {
    setBusyId(row.id);
    try {
      const { data, error } = await supabase.from('newsletters').delete().eq('id', row.id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Nothing was deleted — your account may not have admin access.');
      const paths = [...row.pages.map((p) => p.path), ...(row.pdf_path ? [row.pdf_path] : [])];
      const { error: rmErr } = await supabase.storage.from(NEWSLETTER_BUCKET).remove(paths);
      if (rmErr) console.warn('newsletter files not removed', rmErr);
      toast.success(`Deleted "${row.title}"`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete that newsletter.');
    } finally {
      setBusyId(null);
      setConfirmDelete(null);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* No heading: the dashboard's marquee already names the section. */}
      <div>
        <p className="text-muted-foreground">
          The live newsletter is at{' '}
          <a href={NEWSLETTER_PATH} target="_blank" rel="noopener noreferrer" className="underline">
            {NEWSLETTER_PATH}
          </a>
          , and the home page offers it in a popup. Visitors can tick &ldquo;Don&rsquo;t show this again&rdquo;;
          otherwise it appears once per visit. A newly uploaded newsletter is offered again to everyone.
          A newsletter&rsquo;s title and popup wording are under Edit; the rest of /newsletter&rsquo;s words are
          edited on that page with &ldquo;Edit page&rdquo;.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Live now</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : live ? (
            <LiveNewsletter
              key={`${live.id}:${live.popup}:${live.popup_until}`}
              row={live}
              busy={busyId === live.id}
              onPreview={() => setPreviewing(live)}
              onEdit={() => setEditing(live)}
              onTakeDown={() => changeLive(live, false)}
              onSavePopup={(popup, until) => savePopup(live, popup, until)}
            />
          ) : (
            <p className="text-muted-foreground">Nothing is live. The home page shows no popup.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Upload a newsletter</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="newsletter-files">PDF or images</Label>
            <Input
              id="newsletter-files"
              ref={fileInput}
              type="file"
              accept={PROGRAM_ACCEPT}
              multiple
              disabled={uploading}
              onChange={(e) => pickFiles(e.target.files)}
            />
            <p className="text-sm text-muted-foreground">
              A PDF is best: visitors read the pages as pictures, and the PDF is offered beside them for printing
              and for screen readers. Page 1 is the popup&rsquo;s picture.
            </p>
          </div>

          <div className="space-y-1">
            <Label htmlFor="newsletter-title">Title</Label>
            <Input
              id="newsletter-title"
              value={title}
              maxLength={200}
              disabled={uploading}
              placeholder="e.g. 100 Year Anniversary Letter"
              onChange={(e) => setTitle(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">Shown at the top of {NEWSLETTER_PATH}.</p>
          </div>

          <div className="space-y-1">
            <Label htmlFor="newsletter-heading">Popup heading</Label>
            <Input
              id="newsletter-heading"
              value={heading}
              maxLength={200}
              disabled={uploading}
              placeholder="e.g. Our End of Year letter"
              onChange={(e) => setHeading(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              The popup&rsquo;s main heading. Left blank, the title is used. Every line of the popup can be
              changed afterwards with Edit.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="newsletter-live"
              checked={goLive}
              disabled={uploading}
              onCheckedChange={(v) => setGoLive(v === true)}
            />
            <Label htmlFor="newsletter-live" className="font-normal">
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
          <CardTitle className="text-xl">All newsletters</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground">No newsletters uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                  {r.pages[0] && (
                    <img
                      src={publicUrl(r.pages[0].path)}
                      alt=""
                      className="h-16 w-12 rounded border border-border bg-white object-cover object-top shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold truncate">{r.title}</span>
                      {r.is_live && <Badge className="bg-success text-success-foreground">Live</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {r.pages.length} {r.pages.length === 1 ? 'page' : 'pages'}
                      {r.pdf_path ? ' · PDF' : ' · images'} · uploaded {when(r.created_at)}
                      {r.last_live_at && !r.is_live ? ` · last live ${when(r.last_live_at)}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" asChild>
                      <a
                        href={r.is_live ? NEWSLETTER_PATH : `${NEWSLETTER_PATH}?preview=${r.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {r.is_live ? 'View' : 'Preview'}
                      </a>
                    </Button>
                    <Button variant="ghost" size="sm" disabled={busyId === r.id} onClick={() => setEditing(r)}>
                      <Pencil className="h-4 w-4 mr-1" aria-hidden /> Edit
                    </Button>
                    {!r.is_live && (
                      <Button variant="outline" size="sm" disabled={busyId === r.id} onClick={() => changeLive(r, true)}>
                        <Radio className="h-4 w-4 mr-1" aria-hidden /> Make live
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === r.id}
                      onClick={() => setConfirmDelete(r)}
                      aria-label={`Delete ${r.title}`}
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

      {previewing && (
        <NewsletterDialog
          newsletter={{
            id: previewing.id,
            eyebrow: previewing.popup_eyebrow.trim(),
            heading: popupHeading(previewing),
            description: popupDescription(previewing.popup_description, previewing.pages.length),
            readLabel: previewing.read_label,
            pages: previewing.pages,
          }}
          open
          onClose={() => setPreviewing(null)}
        />
      )}

      {editing && (
        <EditWording
          key={editing.id}
          row={editing}
          busy={busyId === editing.id}
          onCancel={() => setEditing(null)}
          onSave={(next) => saveWording(editing, next)}
        />
      )}

      <AlertDialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{confirmDelete?.title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete?.is_live
                ? 'This newsletter is live. Deleting it removes the popup and empties /newsletter straight away, and the files are removed. '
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

function LiveNewsletter({
  row,
  busy,
  onPreview,
  onEdit,
  onTakeDown,
  onSavePopup,
}: {
  row: NewsletterRow;
  busy: boolean;
  onPreview: () => void;
  onEdit: () => void;
  onTakeDown: () => void;
  onSavePopup: (popup: boolean, until: string | null) => void;
}) {
  const [popup, setPopup] = useState(row.popup);
  const [until, setUntil] = useState(row.popup_until ?? '');
  const dirty = popup !== row.popup || (until || null) !== row.popup_until;
  const today = venueDayKey(new Date());
  const ended = row.popup && row.popup_until !== null && row.popup_until < today;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Badge className="bg-success text-success-foreground">Live</Badge>
        <span className="font-semibold">{row.title}</span>
        <span className="text-sm text-muted-foreground">
          {row.pages.length} {row.pages.length === 1 ? 'page' : 'pages'} · popup reads &ldquo;{popupHeading(row)}&rdquo;
        </span>
        <div className="flex flex-wrap gap-2 ml-auto">
          <Button variant="outline" size="sm" onClick={onPreview}>
            <Eye className="h-4 w-4 mr-1" aria-hidden /> Preview popup
          </Button>
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Pencil className="h-4 w-4 mr-1" aria-hidden /> Edit wording
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={NEWSLETTER_PATH} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 mr-1" aria-hidden /> View page
            </a>
          </Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={onTakeDown}>
            Take down
          </Button>
        </div>
      </div>

      <fieldset className="space-y-3 border-t border-border pt-4">
        <legend className="sr-only">Home page popup</legend>
        <div className="flex items-center gap-2">
          <Checkbox id="newsletter-popup" checked={popup} disabled={busy} onCheckedChange={(v) => setPopup(v === true)} />
          <Label htmlFor="newsletter-popup" className="font-normal">
            Offer it in a popup on the home page
          </Label>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="newsletter-until">Last day of the popup (optional)</Label>
            <Input
              id="newsletter-until"
              type="date"
              value={until}
              min={today}
              disabled={busy || !popup}
              onChange={(e) => setUntil(e.target.value)}
              className="w-auto"
            />
          </div>
          {until && popup && (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setUntil('')}>
              No end date
            </Button>
          )}
          <Button size="sm" disabled={busy || !dirty} onClick={() => onSavePopup(popup, until || null)}>
            Save
          </Button>
        </div>
        <p className="text-sm text-muted-foreground" role="status">
          {!row.popup
            ? 'The popup is off. The newsletter is still at /newsletter.'
            : ended
              ? `The popup ended on ${formatPlainDate(row.popup_until!)}. The newsletter is still at /newsletter.`
              : row.popup_until
                ? `The popup shows through ${formatPlainDate(row.popup_until)}, then stops on its own.`
                : 'The popup shows until you switch it off or take the newsletter down.'}
        </p>
      </fieldset>
    </div>
  );
}

interface Wording {
  title: string;
  popup_eyebrow: string;
  popup_heading: string | null;
  popup_description: string;
  read_label: string;
}

/**
 * Everything a newsletter says, in one place: its title (the /newsletter
 * page's heading) and each line of the home page popup. The rest of the
 * /newsletter page's words are site copy, edited there with "Edit page".
 */
function EditWording({
  row,
  busy,
  onCancel,
  onSave,
}: {
  row: NewsletterRow;
  busy: boolean;
  onCancel: () => void;
  onSave: (next: Wording) => void;
}) {
  const [title, setTitle] = useState(row.title);
  const [eyebrow, setEyebrow] = useState(row.popup_eyebrow);
  const [heading, setHeading] = useState(row.popup_heading ?? '');
  const [description, setDescription] = useState(row.popup_description);
  const [label, setLabel] = useState(row.read_label);

  const submit = () => {
    if (!title.trim()) {
      toast.error('The title can\u2019t be empty.');
      return;
    }
    onSave({
      title: title.trim(),
      popup_eyebrow: eyebrow.trim(),
      popup_heading: heading.trim() || null,
      popup_description: description.trim(),
      read_label: label.trim() || DEFAULT_READ_LABEL,
    });
  };

  const restore = (set: (v: string) => void, value: string) => (
    <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => set(value)}>
      Put the original back
    </Button>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent aria-describedby={undefined} className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit wording</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="edit-newsletter-title">Title</Label>
            <Input id="edit-newsletter-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
            <p className="text-sm text-muted-foreground">
              The heading of {NEWSLETTER_PATH}, and its name in this list. The page&rsquo;s other words are edited
              on the page itself, with &ldquo;Edit page&rdquo;.
            </p>
          </div>

          <fieldset className="space-y-4 border-t border-border pt-4">
            <legend className="pt-4 font-semibold">Home page popup, top to bottom</legend>
            <div className="space-y-1">
              <Label htmlFor="edit-newsletter-eyebrow">Small heading</Label>
              <Input
                id="edit-newsletter-eyebrow"
                value={eyebrow}
                maxLength={80}
                onChange={(e) => setEyebrow(e.target.value)}
              />
              <p className="text-sm text-muted-foreground">
                Leave empty to hide it.{' '}
                {eyebrow !== DEFAULT_POPUP_EYEBROW && restore(setEyebrow, DEFAULT_POPUP_EYEBROW)}
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-newsletter-heading">Heading</Label>
              <Input
                id="edit-newsletter-heading"
                value={heading}
                maxLength={200}
                placeholder={title || 'e.g. Our End of Year letter'}
                onChange={(e) => setHeading(e.target.value)}
              />
              <p className="text-sm text-muted-foreground">Left empty, the popup shows the title.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-newsletter-description">Line under the heading</Label>
              <Input
                id="edit-newsletter-description"
                value={description}
                maxLength={300}
                onChange={(e) => setDescription(e.target.value)}
              />
              <p className="text-sm text-muted-foreground">
                {'{pages}'} becomes the number of pages ({row.pages.length}). Leave empty to hide it.{' '}
                {description !== DEFAULT_POPUP_DESCRIPTION && restore(setDescription, DEFAULT_POPUP_DESCRIPTION)}
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-newsletter-label">Button</Label>
              <Input
                id="edit-newsletter-label"
                value={label}
                maxLength={60}
                placeholder={DEFAULT_READ_LABEL}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
          </fieldset>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
