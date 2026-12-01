import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { logAuthEvent, logFailedLogin } from '@/lib/auditClient';
import { signOutDevice } from '@/lib/signOutDevice';
import { NO_MFA, fetchMfaRequired, needsCode, readMfaState, type MfaState } from '@/lib/mfa';
import type { User, Session } from '@supabase/supabase-js';

/**
 * What sign-in has to do after the password, decided once the roles and the
 * session's factors are known:
 *   code    the account has an authenticator; ask for the code before routing
 *   enroll  no authenticator yet; send it to set one up (everyone who signs in
 *           needs one, whatever their role)
 *   done    nothing more to ask
 */
export type SignInNext = 'code' | 'enroll' | 'done';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  isStaff: boolean;
  isHost: boolean;
  /**
   * Holds `host` and no staff, admin or superadmin role. The one kind of
   * account that may use the app at aal1: it signs in by emailed link or code
   * and gets read-only access to its own production (migration 20261105025356).
   * The database decides this independently; this only spares such a session
   * the code step it does not need.
   */
  isHostOnly: boolean;
  isSuperadmin: boolean;
  loading: boolean;
  /** Where this session stands on two-step sign-in. See lib/mfa.ts. */
  mfa: MfaState;
  /**
   * The server will refuse this session without a code: the switch is on. It
   * applies to everyone who signs in except a host-only account. False until
   * known.
   */
  mfaRequired: boolean;
  /** Re-read factors and the switch, after enrolling or removing a factor. */
  refreshMfa: () => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<SignInNext>;
  /** The code step after signIn returned 'code' succeeded: record the sign-in now. */
  completeSignIn: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchRoles(userId: string): Promise<string[]> {
  const { data } = await supabase.from('user_roles').select('role').eq('user_id', userId);
  return (data || []).map(r => r.role);
}

/**
 * Log a sign-in, but only for accounts that can change something.
 *
 * The role lookup is what makes this an operations log rather than a record of
 * who bought a ticket, and it is also what the INSERT policy on
 * admin_audit_log will check — a member's browser calling this would simply be
 * refused, so the check here is about not making a pointless request.
 *
 * Not awaited by the caller: sign-in must not wait on the audit write, and a
 * failed write must not look like a failed sign-in.
 */
async function recordStaffLogin(user: User): Promise<void> {
  try {
    const roles = await fetchRoles(user.id);
    const privileged = roles.some(r => r === 'admin' || r === 'staff' || r === 'superadmin');
    if (!privileged) return;
    await logAuthEvent('auth.login', { id: user.id, email: user.email });
  } catch (e) {
    console.error('[audit] sign-in not recorded', e);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [isSuperadmin, setIsSuperadmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mfa, setMfa] = useState<MfaState>(NO_MFA);
  const [mfaRequired, setMfaRequired] = useState(false);

  // Roles come from the caller's own user_roles rows, which RLS shows them
  // whatever their assurance level (the one deliberate exception in the MFA
  // migration). That is what lets the app send a password-only staff session to
  // the code step instead of treating it as nobody.
  //
  // The switch is re-asked on every auth change, including the hourly token
  // refresh, so a switch flipped mid-shift is noticed within the hour.
  // Whose roles the flags below describe; see onAuthStateChange.
  const rolesFor = useRef<string | null>(null);
  const checkRoles = async (userId: string) => {
    const [roles, state, required] = await Promise.all([fetchRoles(userId), readMfaState(), fetchMfaRequired()]);
    rolesFor.current = userId;
    const superadmin = roles.includes('superadmin');
    setIsSuperadmin(superadmin);
    setIsAdmin(roles.includes('admin') || superadmin);
    setIsStaff(roles.includes('staff') || roles.includes('admin') || superadmin);
    setIsHost(roles.includes('host'));
    setMfa(state);
    setMfaRequired(required);
  };

  const refreshMfa = useCallback(async () => {
    const state = await readMfaState();
    setMfa(state);
    setMfaRequired(await fetchMfaRequired());
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) await checkRoles(session.user.id);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // A different user than the one whose roles are loaded (a sign-in on this
      // page, e.g. a host's emailed code): hold `loading` until their roles
      // arrive. Otherwise a guard sees the new user with the old roles (none)
      // and sends them away; /host bounced a host who had just typed a valid
      // code to the home page. A token refresh for the same user changes nothing.
      const nextId = session?.user?.id ?? null;
      if (nextId && nextId !== rolesFor.current) setLoading(true);
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        // Defer role fetch so we don't block the auth callback; still resolve loading after.
        checkRoles(session.user.id).finally(() => setLoading(false));
      } else {
        rolesFor.current = null;
        setIsAdmin(false);
        setIsStaff(false);
        setIsHost(false);
        setIsSuperadmin(false);
        setMfa(NO_MFA);
        setMfaRequired(false);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, displayName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    if (error) throw error;
  };

  // Logged here rather than from onAuthStateChange, which also fires SIGNED_IN
  // on token refresh and on returning to the tab — a listener would record
  // "signed in" several times a shift for someone who signed in once. This is
  // the only path into the admin screens: Auth.tsx offers password sign-in and
  // a password reset. The one emailed-code entry point is /host/access
  // (lib/hostSignIn.ts), and the session it makes is aal1, which the database
  // gives nothing but a host-only account's own read-only view. It is not
  // logged here: a host-only sign-in changes nothing, and recordStaffLogin
  // skips non-privileged accounts anyway.
  //
  // The password is only the first step for an account with an authenticator.
  // The session it returns is aal1, and Auth.tsx asks for the code before
  // routing anywhere. An account with no authenticator is sent to set one up:
  // while the switch is off it may skip, and once the switch is on that is the
  // only way in.
  const signIn = async (email: string, password: string): Promise<SignInNext> => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      void logFailedLogin(email);
      throw error;
    }
    if (!data.user) return 'done';
    const state = await readMfaState();
    // Not recorded yet when a code is still owed. The audit INSERT policy goes
    // through has_role, which refuses an aal1 admin once the switch is on, so
    // the row would be silently dropped once the switch is on, and "signed in"
    // isn't true until the code is in anyway. completeSignIn records it.
    if (needsCode(state)) return 'code';
    void recordStaffLogin(data.user);
    if (state.verifiedFactors.length === 0) return 'enroll';
    return 'done';
  };

  const completeSignIn = () => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) void recordStaffLogin(data.user);
    });
  };

  const signOut = async () => {
    // Before signOut, not after: the INSERT policy needs a session, and there
    // is none a moment later.
    if (user && isStaff) await logAuthEvent('auth.logout', { id: user.id, email: user.email });
    // Clears this device even when the server can't be reached, and throws
    // only if the session is still stored — so a caller that shows "signed
    // out" after this resolves is telling the truth. See signOutDevice.ts.
    await signOutDevice(supabase.auth);
  };

  return (
    <AuthContext.Provider value={{ user, session, isAdmin, isStaff, isHost, isHostOnly: isHost && !isStaff, isSuperadmin, loading, mfa, mfaRequired, refreshMfa, signUp, signIn, completeSignIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
