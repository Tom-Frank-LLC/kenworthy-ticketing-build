import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { NEWSLETTER_BUCKET, NEWSLETTER_PUBLIC_COLUMNS } from '@/lib/newsletter';
import { parsePages, type ProgramPage } from '@/lib/showProgram';
import { Copy } from '@/components/siteCopy/Copy';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { NEWSLETTER_COPY } from '@/content/copy/newsletter';

interface LoadedNewsletter {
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
  | { kind: 'newsletter'; newsletter: LoadedNewsletter };

const publicUrl = (path: string) => supabase.storage.from(NEWSLETTER_BUCKET).getPublicUrl(path).data.publicUrl;

/**
 * The live newsletter, page by page. BRIEF-newsletter-popup.md.
 *
 * Where the home page's popup leads. The pages are images stacked top to
 * bottom, as /program shows a program, because scrolling is how a phone reads;
 * the PDF is offered beside them for zooming, printing, and screen readers,
 * since text inside an image is invisible to them.
 *
 * The page's own words are site copy (src/content/copy/newsletter.ts), edited
 * with "Edit page" like every public page; the newsletter's title is its row's.
 *
 * `?preview=<id>` shows a newsletter that is not live, to admins only (the row
 * policy hides it from anyone else, who get the live one).
 */
export default function NewsletterPage() {
  const [params] = useSearchParams();
  const previewId = params.get('preview');
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    type Row = { id: string; title: string; pdf_path: string | null; pages: unknown; is_live: boolean };
    let row: Row | null = null;

    if (previewId) {
      const { data } = await supabase.from('newsletters').select(NEWSLETTER_PUBLIC_COLUMNS).eq('id', previewId).maybeSingle();
      row = data;
    }
    if (!row) {
      const { data, error } = await supabase
        .from('newsletters')
        .select(NEWSLETTER_PUBLIC_COLUMNS)
        .eq('is_live', true)
        .maybeSingle();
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
      kind: 'newsletter',
      newsletter: { id: row.id, title: row.title, pdfPath: row.pdf_path, pages, isLive: row.is_live },
    });
  }, [previewId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <SEO
        title={state.kind === 'newsletter' ? `${state.newsletter.title} — Kenworthy` : 'Newsletter — Kenworthy'}
        description="The Kenworthy Performing Arts Centre's letter to the community."
        path="/newsletter"
        noindex
      />
      <SiteCopyPage page={NEWSLETTER_COPY}>
        <NewsletterBody state={state} onRetry={load} />
      </SiteCopyPage>
    </>
  );
}

function NewsletterBody({ state, onRetry }: { state: State; onRetry: () => void }) {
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
          <Link to="/calendar">
            <Copy k="calendar_link" />
          </Link>
        </Button>
      </div>
    );
  }

  const { newsletter } = state;
  const total = newsletter.pages.length;

  return (
    <div className="container max-w-3xl px-4 py-8 space-y-6">
      {!newsletter.isLive && (
        <p className="rounded-md border border-primary bg-card px-4 py-3 text-sm" role="note">
          Preview — this newsletter is not live. Visitors see the live one.
        </p>
      )}
      <header className="space-y-2">
        <Copy k="eyebrow" as="p" className="text-sm font-semibold uppercase tracking-wider text-primary" />
        <h1 className="font-display text-3xl sm:text-4xl font-bold">{newsletter.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <Copy k="reading_hint" vars={{ pages: String(total) }} />
          {newsletter.pdfPath && (
            <Button variant="outline" size="sm" asChild>
              <a href={publicUrl(newsletter.pdfPath)} target="_blank" rel="noopener noreferrer">
                <Download className="h-4 w-4 mr-1" aria-hidden />
                <Copy k="pdf_label" />
              </a>
            </Button>
          )}
        </div>
      </header>

      <ol className="space-y-4" aria-label={`${newsletter.title}, ${total} ${total === 1 ? 'page' : 'pages'}`}>
        {newsletter.pages.map((page, i) => (
          <li key={page.path}>
            <img
              src={publicUrl(page.path)}
              width={page.width}
              height={page.height}
              alt={total === 1 ? newsletter.title : `${newsletter.title}, page ${i + 1} of ${total}`}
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
