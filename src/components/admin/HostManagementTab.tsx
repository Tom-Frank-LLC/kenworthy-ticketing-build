import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { CollapsibleSection } from './CollapsibleSection';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Trash2, UserPlus, Search, Users, Mail, FileText, Send } from 'lucide-react';
import { toast } from 'sonner';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { invokeFunction } from '@/lib/functions';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/lib/auth';
import { formatPlainDate } from '@/lib/datetime';

interface Assignment {
  id: string;
  user_id: string;
  event_id: string | null;
  live_performance_id: string | null;
  movie_id: string | null;
  created_at: string;
  profile?: { display_name: string | null; email?: string | null };
  event?: { title: string } | null;
  live_performance?: { title: string } | null;
  movie?: { title: string } | null;
}

/** A rental request as the contract picker needs it. */
interface RentalContract {
  id: string;
  event_title: string | null;
  applicant_name: string;
  proposed_date: string | null;
  signed_pdf_sha256: string | null;
  linked_event_id: string | null;
  linked_live_performance_id: string | null;
  linked_movie_id: string | null;
}

const NO_CONTRACT = '__none__';

/** The Hosts tab's production key ("movie::<id>") of the production a request is linked to. */
function linkedProductionKey(r: RentalContract): string | null {
  if (r.linked_event_id) return `event::${r.linked_event_id}`;
  if (r.linked_live_performance_id) return `live_performance::${r.linked_live_performance_id}`;
  if (r.linked_movie_id) return `movie::${r.linked_movie_id}`;
  return null;
}

function assignmentProductionKey(a: { event_id: string | null; live_performance_id: string | null; movie_id: string | null }): string | null {
  if (a.event_id) return `event::${a.event_id}`;
  if (a.live_performance_id) return `live_performance::${a.live_performance_id}`;
  if (a.movie_id) return `movie::${a.movie_id}`;
  return null;
}

/**
 * Link a production to its rental request, so its hosts see the signed
 * contract on /host. One request per production; set_production_contract moves
 * the link and refuses anyone but an admin (20261105073034).
 */
async function linkContract(productionKey: string, requestId: string | null): Promise<void> {
  const [kind, id] = productionKey.split('::');
  const { error } = await supabase.rpc('set_production_contract', {
    p_kind: kind,
    p_production_id: id,
    p_request_id: requestId,
  });
  if (error) throw new Error(error.message);
}

interface Production {
  id: string;
  title: string;
  type: 'event' | 'live_performance' | 'movie';
}

export default function HostManagementTab() {
  const { isAdmin } = useAuth();
  const [rentals, setRentals] = useState<RentalContract[]>([]);
  const [inviteContractId, setInviteContractId] = useState(NO_CONTRACT);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [productions, setProductions] = useState<Production[]>([]);
  const [profiles, setProfiles] = useState<{ id: string; display_name: string | null }[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedProductionKey, setSelectedProductionKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteProductionKey, setInviteProductionKey] = useState('');
  const [inviteSendLink, setInviteSendLink] = useState(true);
  const [inviting, setInviting] = useState(false);
  const [assignSendLink, setAssignSendLink] = useState(true);
  // Account ids with a sign-in email on its way, so the row's button can't be
  // pressed twice into Supabase's per-address rate limit.
  const [sendingTo, setSendingTo] = useState<Set<string>>(new Set());

  /*
   * One flat, searchable list rather than three scrollable groups.
   *
   * There are ~1,290 productions here — the movies alone are 1,088, and they
   * are paged in with `fetchAllRows` precisely so none are missing. Every one
   * of them was a row in a dropdown, which is the case `SearchableSelect` was
   * built for: finding "Casablanca" meant scrolling past a thousand titles.
   *
   * The Events / Live Performances / Movies headings are gone, but the kind is
   * not: it moves into `hint`, which the picker searches alongside the title.
   * So typing "movie" still narrows to films, and unlike a heading it composes
   * — "movie dune" gets there in one go.
   */
  const productionOptions = useMemo(
    () =>
      productions.map(p => ({
        value: `${p.type}::${p.id}`,
        label: p.title,
        hint:
          p.type === 'movie' ? 'Movie' : p.type === 'event' ? 'Event' : 'Live performance',
      })),
    [productions],
  );

  // Signed first: the dashboard shows a host the executed contract, so that is
  // nearly always the one being picked.
  const contractOptions = useMemo(
    () => [
      { value: NO_CONTRACT, label: 'No contract', hint: '' },
      ...[...rentals]
        .sort((x, y) => Number(!!y.signed_pdf_sha256) - Number(!!x.signed_pdf_sha256)
          || (y.proposed_date ?? '').localeCompare(x.proposed_date ?? ''))
        .map(r => ({
          value: r.id,
          label: `${r.event_title || 'Untitled rental'}${r.proposed_date ? ` — ${formatPlainDate(r.proposed_date)}` : ''}`,
          hint: `${r.applicant_name} · ${r.signed_pdf_sha256 ? 'Signed' : 'Not signed'}`,
        })),
    ],
    [rentals],
  );

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const [assignmentsRes, eventsRes, performancesRes, moviesRes, profilesRes] = await Promise.all([
      supabase.from('host_event_assignments').select('*'),
      supabase.from('events').select('id, title'),
      supabase.from('live_performances').select('id, title'),
      // Paged, and ordered so the paging is deterministic: unordered and
      // unpaged this returned an arbitrary 1,000 of the 1,088 titles, so the
      // films a host could be assigned to were a silently truncated set.
      fetchAllRows<{ id: string; title: string }>((from, to) =>
        supabase.from('movies').select('id, title').eq('is_archival', false).order('title').order('id').range(from, to)
      ),
      supabase.from('profiles').select('id, display_name'),
    ]);

    // Paged and ordered, like the films: every rental is a candidate contract.
    const rentalsRes = await fetchAllRows<RentalContract>((from, to) =>
      supabase
        .from('rental_requests')
        .select('id, event_title, applicant_name, proposed_date, signed_pdf_sha256, linked_event_id, linked_live_performance_id, linked_movie_id')
        .order('submitted_at', { ascending: false })
        .order('id')
        .range(from, to)
    );
    if (rentalsRes.error) toast.error(`Couldn't load rental contracts: ${rentalsRes.error.message}`);
    setRentals(rentalsRes.data);

    // Build productions list
    const prods: Production[] = [
      ...(eventsRes.data || []).map(e => ({ id: e.id, title: e.title, type: 'event' as const })),
      ...(performancesRes.data || []).map(p => ({ id: p.id, title: p.title, type: 'live_performance' as const })),
      ...(moviesRes.data || []).map(m => ({ id: m.id, title: m.title, type: 'movie' as const })),
    ];
    setProductions(prods);
    setProfiles(profilesRes.data || []);

    // Enrich assignments with names. Read for the assigned accounts by id: the
    // full profiles list above is the picker's, and every guest buyer has a
    // profile, so it is cut off at PostgREST's 1,000 rows and a host invited by
    // email (a new profile) would show as "Unknown User".
    const rawAssignments = assignmentsRes.data || [];
    const assignedIds = [...new Set(rawAssignments.map(a => a.user_id))];
    const { data: assignedProfiles } = assignedIds.length
      ? await supabase.from('profiles').select('id, display_name, email').in('id', assignedIds)
      : { data: [] as { id: string; display_name: string | null; email: string | null }[] };
    const enriched = rawAssignments.map(a => {
      const profile = (assignedProfiles || []).find(p => p.id === a.user_id);
      const event = a.event_id ? (eventsRes.data || []).find(e => e.id === a.event_id) : null;
      const lp = a.live_performance_id ? (performancesRes.data || []).find(p => p.id === a.live_performance_id) : null;
      const movie = a.movie_id ? (moviesRes.data || []).find(m => m.id === a.movie_id) : null;
      return {
        ...a,
        profile: profile || { display_name: 'Unknown User' },
        event: event ? { title: event.title } : null,
        live_performance: lp ? { title: lp.title } : null,
        movie: movie ? { title: movie.title } : null,
      };
    });
    setAssignments(enriched);
    setLoading(false);
  }

  const filteredProfiles = profiles.filter(p =>
    (p.display_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  async function assignHost() {
    if (!selectedUserId || !selectedProductionKey) {
      toast.error('Select a user and a production');
      return;
    }

    const [type, prodId] = selectedProductionKey.split('::');
    const insertData: any = { user_id: selectedUserId };
    if (type === 'event') insertData.event_id = prodId;
    else if (type === 'live_performance') insertData.live_performance_id = prodId;
    else if (type === 'movie') insertData.movie_id = prodId;

    // Also ensure user has the host role
    const { error: roleError } = await supabase
      .from('user_roles')
      .upsert({ user_id: selectedUserId, role: 'host' as any }, { onConflict: 'user_id,role' });

    if (roleError) {
      toast.error('Failed to assign host role: ' + roleError.message);
      return;
    }

    const { error } = await supabase.from('host_event_assignments').insert(insertData);
    if (error) {
      if (error.message.includes('duplicate')) toast.error('This assignment already exists');
      else toast.error(error.message);
      return;
    }

    toast.success('Host assigned!');
    if (assignSendLink) await sendSignInLink(selectedUserId);
    setSelectedUserId('');
    setSelectedProductionKey('');
    setSearchTerm('');
    loadData();
  }

  /**
   * A one-off renter who has no account: create it with no password, make it a
   * host of this production, and email the first sign-in link, all server-side
   * in invite-staff. They sign in at /host/login from then on.
   */
  async function inviteHost(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteProductionKey) {
      toast.error('Enter an email address and choose a production');
      return;
    }
    const [kind, id] = inviteProductionKey.split('::');
    setInviting(true);
    try {
      const res = await invokeFunction<{
        created: boolean;
        email: string;
        assignment_created: boolean;
        sign_in_link_sent: boolean;
        sign_in_url: string;
        notice?: string;
      }>('invite-staff', {
        email: inviteEmail,
        display_name: inviteName,
        role: 'host',
        host_assignment: { kind, id },
        send_sign_in_link: inviteSendLink,
      });
      const what = res.assignment_created ? 'is now a host of that production' : 'was already a host of that production';
      toast.success(`${res.email} ${what}.`, {
        description: res.notice
          ?? (res.sign_in_link_sent
            ? `A sign-in email is on its way. Later visits: ${res.sign_in_url}`
            : `They sign in at ${res.sign_in_url} — no password needed.`),
        duration: 20000,
      });
      if (inviteContractId !== NO_CONTRACT) {
        try {
          await linkContract(inviteProductionKey, inviteContractId);
        } catch (err) {
          toast.error(`The host was invited, but the contract was not linked: ${err instanceof Error ? err.message : err}`);
        }
      }
      setInviteEmail('');
      setInviteName('');
      setInviteProductionKey('');
      setInviteContractId(NO_CONTRACT);
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not invite that host');
    } finally {
      setInviting(false);
    }
  }

  /**
   * A fresh sign-in email for a host: the old link worked once and has
   * expired. The account is named by id; invite-staff reads its address from
   * auth and refuses a staff account (they use the staff sign-in) and an
   * account that hosts nothing.
   */
  async function sendSignInLink(userId: string) {
    setSendingTo(prev => new Set(prev).add(userId));
    try {
      const res = await invokeFunction<{ email: string; sign_in_url: string }>('invite-staff', {
        resend_host_link_for: userId,
      });
      toast.success(`Sign-in email sent to ${res.email}`, {
        description: `The link and code work once. Later visits: ${res.sign_in_url}`,
        duration: 12000,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the sign-in email');
    } finally {
      setSendingTo(prev => { const next = new Set(prev); next.delete(userId); return next; });
    }
  }

  async function changeContract(productionKey: string, value: string) {
    try {
      await linkContract(productionKey, value === NO_CONTRACT ? null : value);
      toast.success(value === NO_CONTRACT ? 'Contract unlinked' : 'Contract linked — its hosts can see it on their dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not link that contract');
    }
    loadData();
  }

  const contractFor = (productionKey: string | null) =>
    productionKey ? rentals.find(r => linkedProductionKey(r) === productionKey) ?? null : null;

  async function removeAssignment(id: string) {
    if (!confirm('Remove this host assignment?')) return;
    const { error } = await supabase.from('host_event_assignments').delete().eq('id', id);
    if (error) toast.error(error.message);
    else { toast.success('Assignment removed'); loadData(); }
  }

  const getAssignmentLabel = (a: Assignment) => {
    if (a.event) return { name: a.event.title, type: 'Event' };
    if (a.live_performance) return { name: a.live_performance.title, type: 'Live Performance' };
    if (a.movie) return { name: a.movie.title, type: 'Movie' };
    return { name: 'Unknown', type: '' };
  };

  if (loading) return <div className="text-center text-muted-foreground py-8">Loading...</div>;

  return (
    <div className="space-y-6">
      <CollapsibleSection id="rentals.hosts.invite" title="Invite a Host by Email" icon={Mail} defaultOpen>
        <form onSubmit={inviteHost} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            For a renter who has no account. They get a read-only view of this production's ticket sales,
            sign in with an emailed link or code, and never set a password. They can't change showings,
            issue comps or see patrons' contact details.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="invite-host-email">Email</Label>
              <Input id="invite-host-email" type="email" required value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-host-name">Name (optional)</Label>
              <Input id="invite-host-name" value={inviteName} onChange={e => setInviteName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-host-production">Production</Label>
              <SearchableSelect
                id="invite-host-production"
                options={productionOptions}
                value={inviteProductionKey}
                onChange={setInviteProductionKey}
                placeholder="Select production…"
                searchPlaceholder="Search films, events, performances…"
                emptyText="No production matches that search."
              />
            </div>
            {isAdmin && (
              <div className="space-y-2">
                <Label htmlFor="invite-host-contract">Rental contract (optional)</Label>
                <SearchableSelect
                  id="invite-host-contract"
                  options={contractOptions}
                  value={inviteContractId}
                  onChange={setInviteContractId}
                  placeholder="No contract"
                  searchPlaceholder="Search rentals or renters…"
                  emptyText="No rental matches that search."
                />
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Checkbox
                id="invite-host-send"
                checked={inviteSendLink}
                onCheckedChange={v => setInviteSendLink(v === true)}
              />
              <Label htmlFor="invite-host-send" className="font-normal">Email them a sign-in link now</Label>
            </div>
            <Button type="submit" disabled={inviting}>
              <Mail className="h-4 w-4 mr-1" /> {inviting ? 'Inviting…' : 'Invite Host'}
            </Button>
          </div>
        </form>
      </CollapsibleSection>

      {/* Assign new host */}
      <CollapsibleSection id="rentals.hosts.assign" title="Assign a Host" icon={UserPlus}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* User search */}
          <div className="space-y-2">
            <label className="text-sm font-medium">User</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search users..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setSelectedUserId(''); }}
                className="pl-9"
              />
            </div>
            {searchTerm && !selectedUserId && (
              <div className="border rounded-md max-h-40 overflow-y-auto bg-popover">
                {filteredProfiles.length === 0 ? (
                  <p className="p-2 text-sm text-muted-foreground">No users found</p>
                ) : (
                  filteredProfiles.slice(0, 10).map(p => (
                    <button
                      key={p.id}
                      className="w-full text-left px-3 py-2 hover:bg-accent text-sm"
                      onClick={() => { setSelectedUserId(p.id); setSearchTerm(p.display_name || p.id); }}
                    >
                      {p.display_name || p.id.slice(0, 8)}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Production select */}
          <div className="space-y-2">
            <label htmlFor="host-production" className="text-sm font-medium">Production</label>
            <SearchableSelect
              id="host-production"
              options={productionOptions}
              value={selectedProductionKey}
              onChange={setSelectedProductionKey}
              placeholder="Select production…"
              searchPlaceholder="Search films, events, performances…"
              emptyText="No production matches that search."
            />
          </div>

          <div className="flex items-end">
            <Button onClick={assignHost} className="w-full">
              <UserPlus className="h-4 w-4 mr-1" /> Assign Host
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-4">
          <Checkbox
            id="assign-host-send"
            checked={assignSendLink}
            onCheckedChange={v => setAssignSendLink(v === true)}
          />
          <Label htmlFor="assign-host-send" className="font-normal">
            Email them a sign-in link now (hosts only; staff accounts use the staff sign-in)
          </Label>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        id="rentals.hosts.assignments"
        title="Current Host Assignments"
        icon={Users}
        count={assignments.length}
        defaultOpen
      >
          {assignments.length === 0 ? (
            <Card className="glass p-8 text-center">
              <p className="text-muted-foreground">No host assignments yet.</p>
            </Card>
          ) : (
            <div className="space-y-3">
              {assignments.map(a => {
                const { name, type } = getAssignmentLabel(a);
                const productionKey = assignmentProductionKey(a);
                const contract = contractFor(productionKey);
                return (
                  <Card key={a.id} className="glass">
                    <CardContent className="p-4 flex items-center justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-3">
                        <Users className="h-5 w-5 text-primary" />
                        <div>
                          <p className="font-medium">{a.profile?.display_name || a.profile?.email || 'Unknown'}</p>
                          <div className="flex gap-2 mt-1">
                            <Badge variant="outline" className="text-xs">{type}</Badge>
                            <Badge variant="secondary" className="text-xs">{name}</Badge>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* The contract belongs to the production, so every host
                            of it shows, and changes, the same one. */}
                        {isAdmin && productionKey ? (
                          <div className="w-72 max-w-full">
                            <Label htmlFor={`host-contract-${a.id}`} className="sr-only">
                              Rental contract for {name}
                            </Label>
                            <SearchableSelect
                              id={`host-contract-${a.id}`}
                              options={contractOptions}
                              value={contract?.id ?? NO_CONTRACT}
                              onChange={v => changeContract(productionKey, v)}
                              placeholder="No contract"
                              searchPlaceholder="Search rentals or renters…"
                              emptyText="No rental matches that search."
                            />
                          </div>
                        ) : contract ? (
                          <Badge variant="outline" className="text-xs">
                            <FileText className="h-3 w-3 mr-1" aria-hidden="true" />
                            {contract.signed_pdf_sha256 ? 'Contract signed' : 'Contract not signed'}
                          </Badge>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => sendSignInLink(a.user_id)}
                          disabled={sendingTo.has(a.user_id)}
                        >
                          <Send className="h-4 w-4 mr-1" aria-hidden="true" />
                          {sendingTo.has(a.user_id) ? 'Sending…' : 'Email a sign-in link'}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => removeAssignment(a.id)} aria-label="Remove this host assignment">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
      </CollapsibleSection>
    </div>
  );
}
