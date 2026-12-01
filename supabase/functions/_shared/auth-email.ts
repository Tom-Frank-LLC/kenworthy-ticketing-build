// Copy and markup for Supabase auth emails, sent by us through Resend.
//
// Supabase's Send Email Hook hands us the token and the action type instead of
// mailing the user itself, so every auth email — password resets, signup
// confirmations, magic links, email changes — goes out over Resend's API. No
// SMTP is configured anywhere, and Supabase's rate-limited built-in mailer is
// never used.

import { brand, serif, sans, mono } from './brand.ts';
import {
  emailLayout,
  esc,
  heading,
  paragraph,
  primaryButton,
  row,
  textFooter,
} from './email-layout.ts';

// The shell, palette and venue name come from email-layout.ts / brand.ts, so
// these emails are visually identical to the ticket, receipt and film-pass
// ones. Re-exported because auth_email_test.ts imports `esc` from here.
export { esc };

/** Shown in both the HTML footer and the plain-text sign-off. */
const NOT_YOU = 'If you did not request this, you can ignore this email — nothing will change.';

/** The action types Supabase's Send Email Hook can deliver. */
export type AuthAction =
  | 'signup'
  | 'recovery'
  | 'magiclink'
  | 'invite'
  | 'email_change'
  | 'email_change_current'
  | 'email_change_new'
  | 'reauthentication';

interface Copy {
  subject: string;
  heading: string;
  body: string;
  cta: string;
}

const COPY: Record<AuthAction, Copy> = {
  recovery: {
    subject: 'Reset your Kenworthy password',
    heading: 'Reset your password',
    body: 'Use the button below to choose a new password. The link is single-use and expires shortly.',
    cta: 'Reset password',
  },
  signup: {
    subject: 'Confirm your email address',
    heading: 'Confirm your email',
    body: 'Confirm this address to finish setting up your Kenworthy account.',
    cta: 'Confirm email',
  },
  magiclink: {
    subject: 'Your Kenworthy sign-in link',
    heading: 'Sign in',
    body: 'Use the button below to sign in, or type the code shown under it. Each works once and expires shortly.',
    cta: 'Sign in',
  },
  invite: {
    subject: "You've been invited to the Kenworthy Performing Arts Centre",
    heading: "You've been invited",
    body: 'Accept the invitation to set up your Kenworthy account.',
    cta: 'Accept invitation',
  },
  email_change: {
    subject: 'Confirm your new email address',
    heading: 'Confirm your new email',
    body: 'Confirm this address to finish changing the email on your Kenworthy account.',
    cta: 'Confirm email change',
  },
  email_change_current: {
    subject: 'Confirm the change to your email address',
    heading: 'Confirm your email change',
    body: 'Confirm this change from your current address to finish updating your Kenworthy account.',
    cta: 'Confirm email change',
  },
  email_change_new: {
    subject: 'Confirm your new email address',
    heading: 'Confirm your new email',
    body: 'Confirm this address to finish changing the email on your Kenworthy account.',
    cta: 'Confirm email change',
  },
  reauthentication: {
    subject: 'Your Kenworthy verification code',
    heading: 'Verification code',
    body: 'Enter this code to confirm it is you.',
    cta: '',
  },
};

/**
 * A host's email (its redirect is /host, so hostAccessUrl() is set) carries a
 * code and a button to the access page, not a one-click link: Tom's design,
 * 2026-11-30. Any other magic link keeps the plain sign-in copy.
 */
const HOST_MAGICLINK: Copy = {
  subject: 'Access your Kenworthy event dashboard',
  heading: 'Your event dashboard access',
  body: 'Use your one-time access code, or request a new one, at the link below to review your event details and ticket sales.',
  cta: 'Access event dashboard',
};

export function copyFor(action: string, opts: { host?: boolean } = {}): Copy {
  if (action === 'magiclink' && opts.host) return HOST_MAGICLINK;
  return COPY[action as AuthAction] ?? COPY.magiclink;
}

/**
 * The link the user clicks.
 *
 * Points at the Supabase auth server's verify endpoint — that is what
 * exchanges the token hash for a session and then bounces the browser to
 * redirect_to. Building it ourselves is the part the hook makes us responsible
 * for.
 */
export function buildVerifyUrl(
  supabaseUrl: string,
  tokenHash: string,
  action: string,
  redirectTo: string,
): string {
  const base = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/verify`;
  const params = new URLSearchParams({ token: tokenHash, type: action });
  if (redirectTo) params.set('redirect_to', redirectTo);
  return `${base}?${params.toString()}`;
}

/**
 * The host access page (/host/access) for a host's email, or null for any
 * other email.
 *
 * A host's code request redirects to /host (hostSignIn.ts and invite-staff
 * both ask for that), and GoTrue only passes a redirect_to that is on the
 * project's allow list, so the origin is this site's own. That redirect is
 * also how this hook tells a host's email from anyone else's.
 */
export function hostAccessUrl(redirectTo: string | undefined | null): string | null {
  if (!redirectTo) return null;
  let url: URL;
  try {
    url = new URL(redirectTo);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.pathname !== '/host' && !url.pathname.startsWith('/host/')) return null;
  return `${url.origin}/host/access`;
}

interface HostEmail {
  /** hostAccessUrl(): where the button and the link go. */
  accessUrl: string;
  /** The productions this host is assigned, by title; may be empty. */
  eventNames: string[];
  token: string;
}

/*
 * The host's email: heading, the event, the code, one sentence, a button to
 * /host/access and that address written out. No one-click link and no
 * token URL to paste: the code is typed on the access page, where a new one
 * can also be requested.
 */
function buildHostEmailHtml(h: HostEmail): string {
  const c = HOST_MAGICLINK;
  const events = h.eventNames.map(n =>
    `<div style="font:700 18px/1.4 ${serif};color:${brand.ink};">${esc(n)}</div>`).join('');
  const content = `
          <tr>
            <td align="center" style="padding:32px 28px 32px;">
              <div style="padding-bottom:10px;">${heading(c.heading)}</div>
              ${events ? `<div style="padding-bottom:16px;">${events}</div>` : ''}
              <div style="font:400 14px/1.6 ${sans};color:${brand.ink};">Access code</div>
              <div style="font:700 30px/1.2 ${mono};letter-spacing:.18em;color:${brand.ink};padding:4px 0 18px;">
                ${esc(h.token)}
              </div>
              <div style="padding-bottom:22px;">${paragraph(esc(c.body))}</div>
              ${primaryButton(h.accessUrl, c.cta)}
              <div style="font:400 14px/1.6 ${sans};padding-top:16px;">
                <a href="${esc(h.accessUrl)}" style="color:${brand.ink};font-weight:700;">${esc(h.accessUrl)}</a>
              </div>
            </td>
          </tr>`;
  return emailLayout({
    title: c.subject,
    preheader: c.body,
    contentHtml: content,
    footerNote: NOT_YOU,
    width: 520,
  });
}

function buildHostEmailText(h: HostEmail): string {
  const c = HOST_MAGICLINK;
  return [
    c.heading,
    ...h.eventNames,
    '',
    `Access code: ${h.token}`,
    '',
    c.body,
    '',
    `${c.cta}: ${h.accessUrl}`,
    '',
    ...textFooter(NOT_YOU),
  ].join('\n');
}

const isHostEmail = (o: { action: string; hostAccessUrl?: string | null; token?: string }) =>
  o.action === 'magiclink' && !!o.hostAccessUrl && !!o.token;


export function buildAuthEmailHtml(opts: {
  action: string;
  verifyUrl: string;
  /** Numeric code, shown as the fallback and as the whole point for reauthentication. */
  token?: string;
  /** hostAccessUrl(): set for a host's email, which then takes its own shape. */
  hostAccessUrl?: string | null;
  eventNames?: string[];
}): string {
  if (isHostEmail(opts)) {
    return buildHostEmailHtml({ accessUrl: opts.hostAccessUrl!, eventNames: opts.eventNames ?? [], token: opts.token! });
  }
  const c = copyFor(opts.action);
  const isCodeOnly = opts.action === 'reauthentication';
  // A magic link also carries the same sign-in as a code, for someone who opens
  // the email on their phone but signs in on a laptop.
  const codeToo = opts.action === 'magiclink' && !!opts.token;

  const action = isCodeOnly
    ? `
      <div style="font:700 34px/1.2 ${mono};letter-spacing:.18em;color:${brand.ink};padding:8px 0 4px;">
        ${esc(opts.token ?? '')}
      </div>`
    : `
      ${primaryButton(opts.verifyUrl, c.cta)}${codeToo ? `
      <div style="font:400 14px/1.6 ${sans};color:${brand.ink};padding-top:20px;">Or enter this code:</div>
      <div style="font:700 30px/1.2 ${mono};letter-spacing:.18em;color:${brand.ink};padding:4px 0 2px;">
        ${esc(opts.token ?? '')}
      </div>` : ''}
      <div style="font:400 12px/1.6 ${sans};color:${brand.faint};padding-top:14px;word-break:break-all;">
        Or paste this into your browser:<br />${esc(opts.verifyUrl)}
      </div>`;

  const content = `
          <tr>
            <td align="center" style="padding:32px 28px 32px;">
              <div style="padding-bottom:10px;">${heading(c.heading)}</div>
              <div style="padding-bottom:22px;">${paragraph(esc(c.body))}</div>
              ${action}
            </td>
          </tr>`;

  return emailLayout({
    title: c.subject,
    preheader: c.body,
    contentHtml: content,
    footerNote: NOT_YOU,
    // Narrower than the ticket email: this is one heading, one sentence and one
    // button, and a 560px card leaves it stranded in white space.
    width: 520,
  });
}

export function buildAuthEmailText(opts: {
  action: string;
  verifyUrl: string;
  token?: string;
  hostAccessUrl?: string | null;
  eventNames?: string[];
}): string {
  if (isHostEmail(opts)) {
    return buildHostEmailText({ accessUrl: opts.hostAccessUrl!, eventNames: opts.eventNames ?? [], token: opts.token! });
  }
  const c = copyFor(opts.action);
  const lines = [c.heading, '', c.body, ''];
  if (opts.action === 'reauthentication') lines.push(`Code: ${opts.token ?? ''}`);
  else {
    lines.push(opts.verifyUrl);
    if (opts.action === 'magiclink' && opts.token) lines.push('', `Or enter this code: ${opts.token}`);
  }
  lines.push('', ...textFooter(NOT_YOU));
  return lines.join('\n');
}

export { COPY as AUTH_EMAIL_COPY };

// ---------------------------------------------------------------------------
// Who may be sent a way in.
//
// Tom's decision, 2026-10-06 (security audit H1): an account holding no staff,
// host, admin or superadmin role must not be able to sign in. Checkout makes a
// confirmed account for every guest buyer, and before this the hook mailed any
// of them a recovery or magic link on request — a real session for anyone who
// had ever bought a ticket.
//
// So for a role-less account the hook delivers only what cannot sign anybody
// in. Everything else is dropped *and answered exactly as if sent*, because
// GoTrue answers a request for an unknown address with the same 200: a refusal
// the requester could see would tell them which addresses hold accounts.
// ---------------------------------------------------------------------------

/** The roles that may sign in. `regular_user` (every buyer) is not one. */
export const SIGN_IN_ROLES = ['staff', 'host', 'admin', 'superadmin'] as const;

/**
 * Whether an email of this action type may go to an account with no sign-in
 * role.
 *
 *   invite         yes. invite-staff calls inviteUserByEmail first and grants
 *                  the role a moment later, so at hook time a real invitee has
 *                  no role yet. An invite only ever goes to an address an admin
 *                  just typed, to an account inviteUserByEmail just created.
 *   *_notification yes. Supabase's security notices ("your password changed")
 *                  carry no token and sign nobody in.
 *   anything else  no: recovery, magiclink, signup, email_change*,
 *                  reauthentication, and any type added later — unknown types
 *                  are refused, not waved through.
 */
export function deliverableWithoutRole(action: string): boolean {
  return action === 'invite' || /_notification$/.test(action);
}

/**
 * Whether the user holds a sign-in role, read as service_role through
 * PostgREST (this hook has no supabase-js client, like _shared/audit.ts).
 * Returns null if the lookup failed, so the caller can fail closed with a
 * retryable error rather than guess.
 */
export async function holdsSignInRole(
  userId: string,
  env: { url: string; serviceKey: string },
  fetchImpl: typeof fetch = fetch,
): Promise<boolean | null> {
  if (!userId || !env.url || !env.serviceKey) return null;
  const qs = new URLSearchParams({
    select: 'role',
    user_id: `eq.${userId}`,
    role: `in.(${SIGN_IN_ROLES.join(',')})`,
    limit: '1',
  });
  try {
    const res = await fetchImpl(`${env.url.replace(/\/+$/, '')}/rest/v1/user_roles?${qs}`, {
      headers: { apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}` },
    });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) ? rows.length > 0 : null;
  } catch {
    return null;
  }
}

/**
 * The titles of the productions a host is assigned, for their email. Read as
 * service_role through PostgREST, like holdsSignInRole. Best effort: on any
 * failure the email goes without them, since the code is what matters.
 */
export async function hostEventNames(
  userId: string,
  env: { url: string; serviceKey: string },
  fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  if (!userId || !env.url || !env.serviceKey) return [];
  const qs = new URLSearchParams({
    select: 'event:events(title),live_performance:live_performances(title),movie:movies(title)',
    user_id: `eq.${userId}`,
    order: 'created_at',
  });
  try {
    const res = await fetchImpl(`${env.url.replace(/\/+$/, '')}/rest/v1/host_event_assignments?${qs}`, {
      headers: { apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}` },
    });
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    type T = { title?: string | null } | null;
    const titles = rows
      .map((r: { event?: T; live_performance?: T; movie?: T }) =>
        (r.event?.title ?? r.live_performance?.title ?? r.movie?.title ?? '').trim())
      .filter((t: string) => t !== '');
    return [...new Set(titles)];
  } catch {
    return [];
  }
}
