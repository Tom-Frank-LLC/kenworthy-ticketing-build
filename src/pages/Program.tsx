import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { PROGRAM_BUCKET, parsePages, type ProgramPage } from '@/lib/showProgram';
import { Copy } from '@/components/siteCopy/Copy';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { PROGRAM_COPY } from '@/content/copy/program';

interface LoadedProgram {
  id: string;
  title: string;
  pdfPath: string | null;
  pages: ProgramPage[];
  isLive: boolean;
}

type State =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'none' }
  | { kind: 'program'; program: LoadedProgram };

const publicUrl = (path: string) => supabase.storage.from(PROGRAM_BUCKET).getPublicUrl(path).data.publicUrl;

/**
 * Today's Program — the visiting show's program, read on a phone in the seat.
 * BRIEF-todays-program.md.
 *
 * UNLISTED, not private: nothing in the site links here and the head says
 * `noindex`; the way in is the QR code in the house. The address never
 * changes, and staff choose what it shows from /staff/program.
 *
 * The pages are images stacked top to bottom, because scrolling is how a phone
 * reads; the browser's own pinch-zoom handles small print. Each image carries
 * its stored size so the column holds its shape while the pages load, and
 * only the first loads eagerly — a thirty-page booklet on the theatre's mobile
 * signal should show page one at once, not after page thirty.
 *
 * `?preview=<id>` shows a program that is not live. The row policy lets only
 * staff read a program that is not live, so for anyone else the preview finds
 * nothing and the page falls back to whatever is live.
 */
export default function ProgramPage() {
  const [params] = useSearchParams();
  const previewId = params.get('preview');
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    const columns = 'id, title, pdf_path, pages, is_live';
    let row: { id: string; title: string; pdf_path: string | null; pages: unknown; is_live: boolean } | null = null;

    if (previewId) {
      const { data } = await supabase.from('show_programs').select(columns).eq('id', previewId).maybeSingle();
      row = data;
    }
    if (!row) {
      const { data, error } = await supabase.from('show_programs').select(columns).eq('is_live', true).maybeSingle();
      if (error) {
        setState({ kind: 'error' });
        return;
      }
      row = data;
    }

    const pages = row ? parsePages(row.pages) : [];
    if (!row || pages.length === 0) {
      setState({ kind: 'none' });
      return;
    }
    setState({
      kind: 'program',
      program: { id: row.id, title: row.title, pdfPath: row.pdf_path, pages, isLive: row.is_live },
    });
  }, [previewId]);

  useEffect(() => {
    load();
  }, [load]);

  const seo = (
    <SEO
      title={state.kind === 'program' ? `${state.program.title} — Today's Program` : "Today's Program — Kenworthy"}
      description="Tonight's program at the Kenworthy Performing Arts Centre."
      noindex
    />
  );

  // One copy wrapper around every state (src/content/copy/program.ts), so the
  // wording is editable whichever state the page is in.
  return (
    <>
      {seo}
      <SiteCopyPage page={PROGRAM_COPY}>
        <ProgramBody state={state} onRetry={load} />
      </SiteCopyPage>
    </>
  );
}

function ProgramBody({ state, onRetry }: { state: State; onRetry: () => void }) {
  if (state.kind === 'loading') {
    return (
      <div className="container py-16 text-center text-muted-foreground" role="status">
        <Copy k="loading" />
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="container max-w-xl py-16 text-center space-y-4">
        <Copy k="heading" as="h1" className="font-display text-3xl font-bold" />
        <p className="text-muted-foreground" role="alert">
          <Copy k="error" />
        </p>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    );
  }

  if (state.kind === 'none') {
    return (
      <div className="container max-w-xl py-16 text-center space-y-4">
        <Copy k="heading" as="h1" className="font-display text-3xl font-bold" />
        <Copy k="empty" as="p" className="text-muted-foreground" />
        <Button variant="outline" asChild>
          <Link to="/calendar">See what&rsquo;s on</Link>
        </Button>
      </div>
    );
  }

  const { program } = state;
  const total = program.pages.length;

  return (
    <div className="container max-w-3xl px-4 py-8 space-y-6">
      {!program.isLive && (
        <p className="rounded-md border border-primary bg-card px-4 py-3 text-sm" role="note">
          Preview — this program is not live. Patrons at /program see the live one.
        </p>
      )}
      <header className="space-y-2">
        <Copy k="heading" as="p" className="text-sm font-semibold uppercase tracking-wider text-primary" />
        <h1 className="font-display text-3xl sm:text-4xl font-bold">{program.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <span>
            {total} {total === 1 ? 'page' : 'pages'}
            {total > 1 ? ' — scroll down to read on.' : '.'} <Copy k="zoom_hint" />
          </span>
          {program.pdfPath && (
            <Button variant="outline" size="sm" asChild>
              <a href={publicUrl(program.pdfPath)} target="_blank" rel="noopener noreferrer">
                <Download className="h-4 w-4 mr-1" aria-hidden />
                PDF
              </a>
            </Button>
          )}
        </div>
      </header>

      <ol className="space-y-4" aria-label={`${program.title}, ${total} ${total === 1 ? 'page' : 'pages'}`}>
        {program.pages.map((page, i) => (
          <li key={page.path}>
            <img
              src={publicUrl(page.path)}
              width={page.width}
              height={page.height}
              alt={total === 1 ? program.title : `${program.title}, page ${i + 1} of ${total}`}
              loading={i === 0 ? 'eager' : 'lazy'}
              decoding="async"
              className="w-full h-auto rounded-md bg-white shadow-lg"
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
