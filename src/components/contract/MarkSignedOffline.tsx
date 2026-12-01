import { useId, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { venueDayKey } from '@/lib/datetime';

/**
 * Record a contract signed on paper (BRIEF-rental-will-call). Most contracts
 * are signed that way, which left nothing in the database to say a rental was
 * executed. Runs `mark_contract_signed_offline`: admin only, refuses a contract
 * already signed, and fires the same signing trigger as e-signing, so the
 * rental's unlisted listing is created.
 */
export function MarkSignedOffline({
  requestId,
  isMarquee,
  onDone,
  className,
}: {
  requestId: string;
  isMarquee?: boolean;
  onDone: () => void;
  className?: string;
}) {
  const ids = useId();
  const today = venueDayKey(new Date());
  const [open, setOpen] = useState(false);
  const [signer, setSigner] = useState('');
  const [title, setTitle] = useState('');
  const [on, setOn] = useState(today);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!signer.trim()) { toast.error('Who signed it?'); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc('mark_contract_signed_offline' as any, {
      p_request_id: requestId,
      p_signed_on: on,
      p_signer_name: signer.trim(),
      p_signer_title: title.trim() || null,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setOpen(false);
    if (data) toast.success('Marked signed. Its unlisted listing was created.');
    else if (isMarquee) toast.success('Marked signed.');
    else toast.warning('Marked signed, but the listing was not created. Use "Create listing now" on the request.');
    onDone();
  }

  if (!open) {
    return (
      <Button size="sm" variant="outline" className={className} onClick={() => setOpen(true)}>
        Mark signed (offline)
      </Button>
    );
  }
  return (
    <div className={`grid gap-3 sm:grid-cols-3 items-end ${className ?? ''}`}>
      <div className="space-y-1">
        <Label htmlFor={`${ids}-signer`} className="font-serif text-sm">Signed by</Label>
        <Input id={`${ids}-signer`} value={signer} onChange={(e) => setSigner(e.target.value)} autoFocus />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${ids}-title`} className="font-serif text-sm">Their title (optional)</Label>
        <Input id={`${ids}-title`} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${ids}-on`} className="font-serif text-sm">Date signed</Label>
        <Input id={`${ids}-on`} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} />
      </div>
      <div className="sm:col-span-3 flex gap-2">
        <Button size="sm" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Mark signed'}</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}
