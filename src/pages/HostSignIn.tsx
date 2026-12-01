import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { SEO } from '@/components/SEO';
import { KenworthyMark } from '@/components/brand/KenworthyLogo';
import {
  LINK_SENT_MESSAGE,
  isSignInCode,
  requestHostSignInLink,
  verifyHostSignInCode,
} from '@/lib/hostSignIn';

/**
 * Event Host Access (/host/access): an emailed one-time code, no password.
 * A host who already has a code from an email (an invite, or one staff sent)
 * types it straight in; asking for another would replace it.
 * See src/lib/hostSignIn.ts for what the session can and cannot do.
 *
 * Not linked from anywhere a patron would look. A host reaches it from the link
 * staff send, or from /host when signed out.
 */
export default function HostSignIn() {
  const { user, isHost, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  // Whether this visit asked for a code, or the host came with one already.
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already in (the link was clicked in this browser, or the code just went
  // through): straight to the dashboard.
  useEffect(() => {
    if (!authLoading && user && isHost) navigate('/host', { replace: true });
  }, [authLoading, user, isHost, navigate]);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const failure = await requestHostSignInLink(email);
    setBusy(false);
    if (failure) setError(failure);
    else { setCodeSent(true); setStep('code'); }
  }

  /** Straight to the code: the address is needed to check it, nothing is sent. */
  function haveCode() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter your email address first: the code is checked against it.');
      return;
    }
    setError(null);
    setCodeSent(false);
    setStep('code');
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    if (!isSignInCode(code)) {
      setError('Enter the code from the email: six digits.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyHostSignInCode(email, code);
      navigate('/host', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <SEO
        title="Event Host Access — Kenworthy"
        description="For people hosting an event at the Kenworthy, to follow their ticket sales."
      />
      <h1 className="sr-only">Event Host Access</h1>
      <Card className="w-full max-w-md glass glow-primary">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-2">
            <KenworthyMark treatment="white" className="h-12 sm:h-14" />
          </div>
          <CardDescription>Event Host Access — follow your event's ticket sales</CardDescription>
        </CardHeader>
        <CardContent>
          {step === 'email' ? (
            <form onSubmit={sendLink} className="space-y-4 mt-2">
              <div className="space-y-2">
                <Label htmlFor="host-email">Email</Label>
                <Input
                  id="host-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
                <p className="text-sm text-muted-foreground">
                  The address the Kenworthy has on file for your event. We'll email you a one-time access code; no password needed.
                </p>
              </div>
              {error && <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm">{error}</p>}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? 'Sending…' : 'Email me an access code'}
              </Button>
              <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={haveCode}>
                I already have a code
              </Button>
            </form>
          ) : (
            <form onSubmit={submitCode} className="space-y-4 mt-2">
              {codeSent && <p className="text-sm" role="status">{LINK_SENT_MESSAGE}</p>}
              <p className="text-sm text-muted-foreground">
                Type the access code from the email for {email.trim()}. It works once, and expires after a while.
              </p>
              <div className="space-y-2">
                <Label htmlFor="host-code">Code</Label>
                <Input
                  id="host-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={e => setCode(e.target.value)}
                />
              </div>
              {error && <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm">{error}</p>}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? 'Opening…' : 'Access event dashboard'}
              </Button>
              <button
                type="button"
                className="w-full text-sm text-muted-foreground hover:text-primary underline"
                onClick={() => { setStep('email'); setCode(''); setError(null); }}
              >
                Use a different address, or send a new code
              </button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
