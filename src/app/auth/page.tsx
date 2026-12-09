'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { isValidPlan, planLabel } from '@/lib/plans';
import { track } from '@vercel/analytics';
import { isManagedBrand, managedSignupOpen } from '@/lib/brand';
import { AGENT_SELF_SERVE_PUBLIC } from '@/lib/agentSelfServe';
import PublicHeader from '@/components/PublicHeader';

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planParam = searchParams.get('plan');
  const plan = planParam && isValidPlan(planParam) ? planParam : null;

  const signupOpen = !isManagedBrand || managedSignupOpen;
  const [isSignUp, setIsSignUp] = useState(signupOpen && (searchParams.get('mode') === 'signup' || !!plan));
  const [fullName, setFullName] = useState('');
  const [accountType, setAccountType] = useState<'agent' | 'tc' | 'brokerage'>(isManagedBrand ? (searchParams.get('as') === 'tc' ? 'tc' : searchParams.get('as') === 'brokerage' ? 'brokerage' : 'agent') : AGENT_SELF_SERVE_PUBLIC && searchParams.get('as') === 'agent' ? 'agent' : 'tc');
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  // Set when the account has two-step sign-in on: holds the password-level
  // session in memory (never localStorage) until the authenticator code is checked.
  const [mfa, setMfa] = useState<{ accessToken: string; factorId: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmationSentTo, setConfirmationSentTo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isSignUp ? '/api/auth/signup' : '/api/auth/signin';
      const redirectTo = isSignUp
        ? `${window.location.origin}/auth/confirm${plan ? `?plan=${plan}` : ''}`
        : undefined;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          ...(redirectTo ? { redirectTo } : {}),
          ...(isSignUp && fullName.trim() ? { fullName: fullName.trim() } : {}),
          ...(isSignUp ? { acceptedTerms, accountType } : {}),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Authentication failed');
        return;
      }

      if (data.mfaRequired && data.session?.access_token) {
        setMfa({ accessToken: data.session.access_token, factorId: data.factorId });
        setMfaCode('');
        return;
      }

      // Store auth token (and refresh token, so the app can silently
      // refresh instead of forcing a re-login every time it expires)
      if (data.session?.access_token) {
        localStorage.setItem('auth_token', data.session.access_token);
        if (data.session?.refresh_token) {
          localStorage.setItem('refresh_token', data.session.refresh_token);
        }
        if (data.user?.id) {
          localStorage.setItem('user_id', data.user.id);
        }

        if (isSignUp) {
          // New accounts go through onboarding to pick/confirm a plan and
          // get set up, carrying along whatever plan they arrived with from
          // the pricing page.
          track('signup_completed', { plan: plan || 'none' });
          router.push(isManagedBrand ? managedLanding('/dashboard/managed?welcome=1') : relayLanding(plan ? `/onboarding?plan=${plan}` : '/onboarding'));
        } else {
          router.push(isManagedBrand ? managedLanding('/dashboard/managed') : relayLanding('/dashboard'));
        }
      } else if (isSignUp) {
        // Signup succeeded but Supabase requires email confirmation before
        // issuing a session (no session comes back yet). Tell the person
        // clearly instead of leaving the button looking like it did nothing.
        track('signup_completed', { plan: plan || 'none' });
        setConfirmationSentTo(email);
      } else {
        setError('Sign in failed. Please try again.');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfa) return;
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mfa.accessToken}` },
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.session?.access_token) {
        setError(data.error || 'That code didn\'t work. Please try again.');
        return;
      }
      localStorage.setItem('auth_token', data.session.access_token);
      if (data.session.refresh_token) localStorage.setItem('refresh_token', data.session.refresh_token);
      if (data.session.user?.id) localStorage.setItem('user_id', data.session.user.id);
      router.push(isManagedBrand ? managedLanding('/dashboard/managed') : relayLanding('/dashboard'));
    } catch {
      setError('An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col">
      <PublicHeader />

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-6">
            <span className="w-14 h-14 bg-white rounded-xl flex items-center justify-center p-2 shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/relay-icon.png" alt={isManagedBrand ? 'RelayManaged' : 'Relay'} className="w-full h-full object-contain" />
            </span>
          </div>

          {/* Card */}
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 shadow-xl min-h-[26rem] flex flex-col justify-center">
            {confirmationSentTo ? (
              <>
                <h2 className="text-2xl font-display font-semibold text-slate-100 mb-3">Check your email</h2>
                <p className="text-slate-300 text-sm mb-2">
                  We sent a confirmation link to <span className="text-slate-100 font-medium">{confirmationSentTo}</span>.
                </p>
                <p className="text-slate-400 text-sm mb-6">
                  Click the link to activate your account{plan ? ` and finish setting up your ${planLabel(plan)} plan` : ''}. You can close this tab.
                </p>
                <button
                  onClick={() => {
                    setConfirmationSentTo('');
                    setIsSignUp(false);
                  }}
                  className="text-blue-400 hover:text-blue-300 font-medium text-sm"
                >
                  Back to sign in
                </button>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-display font-semibold text-slate-100 mb-1">
                  {isSignUp ? 'Create Account' : 'Sign In'}
                </h2>
                {isSignUp && plan && (
                  <p className="text-sm text-blue-400 mb-5">Signing up for the {planLabel(plan)} plan</p>
                )}
                {!isSignUp && <p className="text-sm text-slate-400 mb-6">{isManagedBrand ? 'Sign in to your RelayManaged account. Accounts are created by invitation.' : 'One sign-in for TCs, agents and brokerages. Invited to a deal by a TC or agent? Use Portal Login above.'}</p>}
                {isSignUp && !plan && <div className="mb-6" />}

                {error && (
                  <div className="mb-6 p-4 bg-red-900/30 border border-red-700 rounded-lg text-red-200 text-sm">
                    {error}
                  </div>
                )}

                {mfa ? (
                  <form onSubmit={handleMfaSubmit} className="space-y-4">
                    <p className="text-slate-300 text-sm">
                      Enter the 6-digit code from your authenticator app to finish signing in.
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-3 text-center text-xl tracking-[0.4em] text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                      autoFocus
                      required
                    />
                    <button
                      type="submit"
                      disabled={loading || mfaCode.length !== 6}
                      className="w-full px-4 py-3 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg transition disabled:opacity-50"
                    >
                      {loading ? 'Verifying...' : 'Verify and sign in'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMfa(null);
                        setMfaCode('');
                        setError('');
                      }}
                      className="w-full text-sm text-slate-400 hover:text-slate-200"
                    >
                      Back
                    </button>
                  </form>
                ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {isSignUp && (AGENT_SELF_SERVE_PUBLIC || isManagedBrand) && (
                    <div>
                      <span className="text-sm text-slate-400 block mb-2">I am a</span>
                      <div className={`grid gap-2 ${isManagedBrand ? 'grid-cols-3' : 'grid-cols-2'}`} role="radiogroup" aria-label="Account type">
                        {([
                          { id: 'agent', label: isManagedBrand ? 'Agent' : 'Real estate agent' },
                          ...(isManagedBrand ? [{ id: 'brokerage', label: 'Brokerage' } as const] : []),
                          { id: 'tc', label: isManagedBrand ? 'Coordinator' : 'Transaction coordinator' },
                        ] as const).map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            role="radio"
                            aria-checked={accountType === o.id}
                            onClick={() => setAccountType(o.id)}
                            className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                              accountType === o.id
                                ? 'border-blue-400 bg-blue-500/15 text-blue-100'
                                : 'border-white/10 bg-slate-800/70 text-slate-300 hover:border-white/20'
                            }`}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                      {isManagedBrand && (
                        <p className="mt-2 text-xs text-slate-400">{accountType === 'agent' ? 'You hand files to vetted coordinators and pay only when a file closes.' : accountType === 'brokerage' ? 'You invite your agents to your roster, and your brokerage covers the fee on their files when they close.' : 'You apply, we review you by hand, and approved coordinators receive files and are paid per close.'}</p>
                      )}
                    </div>
                  )}

                  {isSignUp && (
                    <div>
                      <label className="text-sm text-slate-400 block mb-2">Full Name</label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Jane Smith"
                        className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                        required
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-sm text-slate-400 block mb-2">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm text-slate-400">Password</label>
                      {!isSignUp && (
                        <Link href="/auth/forgot-password" className="text-xs text-blue-400 hover:text-blue-300">
                          Forgot password?
                        </Link>
                      )}
                    </div>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                      required
                      minLength={isSignUp ? 10 : undefined}
                      autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    />
                    {isSignUp && <p className="text-xs text-slate-500 mt-1.5">At least 10 characters.</p>}
                  </div>

                  {isSignUp && (
                    <label className="flex items-start gap-3 text-sm text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-blue-500"
                        required
                      />
                      <span>
                        I agree to the{' '}
                        <Link href="/terms" target="_blank" className="text-blue-400 hover:text-blue-300">Terms of Service</Link>{' '}
                        and{' '}
                        <Link href="/privacy" target="_blank" className="text-blue-400 hover:text-blue-300">Privacy Policy</Link>.
                      </span>
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full px-4 py-3 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg transition disabled:opacity-50 mt-6"
                  >
                    {loading ? 'Processing...' : isSignUp ? 'Create Account' : 'Sign In'}
                  </button>
                </form>
                )}

                {!mfa && signupOpen && (
                <div className="mt-6 pt-6 border-t border-slate-600 text-center">
                  <p className="text-slate-400 text-sm mb-3">
                    {isSignUp ? 'Already have an account?' : "Don't have an account?"}
                  </p>
                  <button
                    onClick={() => {
                      setIsSignUp(!isSignUp);
                      setError('');
                    }}
                    className="text-blue-400 hover:text-blue-300 font-medium text-sm"
                  >
                    {isSignUp ? 'Sign In' : 'Create Account'}
                  </button>
                </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// A hand-off that started on relaytc.com waits in this browser; after signing in, carry on with it.
// On relaytc.com, someone linking their RelayManaged account is taken back to finish the link after signing in.
const relayLanding = (dflt: string) => { try { return localStorage.getItem('rmr-link-token') ? '/link-managed' : dflt; } catch { return dflt; } };
const managedLanding = (dflt: string) => { try { return localStorage.getItem('rm-link-token') ? '/link' : dflt; } catch { return dflt; } };

export default function AuthPage() {
  return (
    <Suspense fallback={null}>
      <AuthContent />
    </Suspense>
  );
}
