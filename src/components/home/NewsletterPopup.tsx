import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  NEWSLETTER_BUCKET,
  NEWSLETTER_PATH,
  NEWSLETTER_PUBLIC_COLUMNS,
  popupDescription,
  popupDue,
  popupHeading,
  popupMemory,
} from '@/lib/newsletter';
import { parsePages, type ProgramPage } from '@/lib/showProgram';

export interface PopupNewsletter {
  id: string;
  /** The small line above the heading; empty hides it. */
  eyebrow: string;
  /** The popup's heading (popup_heading, or the title). */
  heading: string;
  /** The line under the heading, {pages} already filled; empty hides it. */
  description: string;
  readLabel: string;
  pages: ProgramPage[];
}

const publicUrl = (path: string) => supabase.storage.from(NEWSLETTER_BUCKET).getPublicUrl(path).data.publicUrl;

/**
 * The newsletter offered on the home page: its first page, a way in to the
 * whole letter, and "Don't show this again". BRIEF-newsletter-popup.md.
 *
 * Presentational, so the admin screen can preview exactly what visitors see.
 * `onClose(forever)` is called once however it is closed — the button, the
 * X, Escape, a click outside, or "Read the letter" — with the checkbox's state.
 */
export function NewsletterDialog({
  newsletter,
  open,
  onClose,
}: {
  newsletter: PopupNewsletter;
  open: boolean;
  onClose: (forever: boolean) => void;
}) {
  const [forever, setForever] = useState(false);
  const first = newsletter.pages[0];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose(forever)}>
      {/* Every line here is the newsletter's own wording, edited under
          Admin › Site › Newsletters › Edit. An emptied line is not shown. */}
      <DialogContent
        // With no description line, tell Radix there is none; with one, let it
        // link the description itself (an explicit undefined would unlink it).
        {...(newsletter.description ? {} : { 'aria-describedby': undefined })}
        className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-md grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden rounded-lg p-4 sm:p-5"
      >
        <div className="space-y-1 pr-10">
          {newsletter.eyebrow && (
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">{newsletter.eyebrow}</p>
          )}
          <DialogTitle className="font-display text-2xl leading-tight">{newsletter.heading}</DialogTitle>
          {newsletter.description && (
            <DialogDescription className="text-foreground">{newsletter.description}</DialogDescription>
          )}
        </div>

        {/* The first page, cropped to what fits: it is an invitation to read,
            not the reading. The whole letter is one click away, with the PDF
            for zooming, printing and screen readers. */}
        <Link
          to={NEWSLETTER_PATH}
          onClick={() => onClose(forever)}
          className="block min-h-0 overflow-hidden rounded-md border border-border bg-white focus:outline-none focus:ring-2 focus:ring-ring"
          tabIndex={-1}
          aria-hidden
        >
          {first && (
            <img
              src={publicUrl(first.path)}
              width={first.width}
              height={first.height}
              alt=""
              decoding="async"
              className="h-full w-full object-cover object-top"
            />
          )}
        </Link>

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Checkbox id="newsletter-forever" checked={forever} onCheckedChange={(v) => setForever(v === true)} />
            <Label htmlFor="newsletter-forever" className="font-normal">
              Don&rsquo;t show this again
            </Label>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => onClose(forever)}>
              Close
            </Button>
            <Button asChild>
              <Link to={NEWSLETTER_PATH} onClick={() => onClose(forever)}>
                {newsletter.readLabel}
              </Link>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The home page's popup: offers the live newsletter once per visit until the
 * visitor ticks "Don't show this again", the end date passes, or an admin
 * switches it off. Renders nothing otherwise, including while it loads, so the
 * home page never waits on it.
 */
export function NewsletterPopup() {
  const [newsletter, setNewsletter] = useState<PopupNewsletter | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('newsletters')
        .select(NEWSLETTER_PUBLIC_COLUMNS)
        .eq('is_live', true)
        .maybeSingle();
      if (cancelled || error || !data) return;
      const pages = parsePages(data.pages);
      const due = popupDue(
        { id: data.id, is_live: data.is_live, popup: data.popup, popup_until: data.popup_until, pageCount: pages.length },
        { dismissedId: popupMemory.dismissedId(), seenId: popupMemory.seenId() },
      );
      if (!due) return;
      setNewsletter({
        id: data.id,
        eyebrow: data.popup_eyebrow.trim(),
        heading: popupHeading(data),
        description: popupDescription(data.popup_description, pages.length),
        readLabel: data.read_label,
        pages,
      });
      setOpen(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!newsletter) return null;
  return (
    <NewsletterDialog
      newsletter={newsletter}
      open={open}
      onClose={(forever) => {
        popupMemory.remember(newsletter.id, forever);
        setOpen(false);
      }}
    />
  );
}
