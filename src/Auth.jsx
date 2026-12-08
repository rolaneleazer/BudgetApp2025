import { useState } from 'react';
import { Wallet, Moon, Sun, AlertTriangle, CheckCircle2, ArrowRight, Loader2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { useTheme } from '@/context/ThemeContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Separator } from '@/components/ui/primitives';

export default function Auth({ onContinueDemo }) {
  const { isDark, toggleTheme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [honeyBotField, setHoneyBotField] = useState('');
  const [message, setMessage] = useState({ text: '', type: '' });

  const recordPreAuthHoneypotEvent = async (trapType, severity, attemptedAction) => {
    let ip = 'Local / Browser Client';
    let location = 'Philippines (Local)';
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown Client';
    try {
      const res = await fetch('/api/honeypot?action=telemetry');
      if (res.ok) {
        const data = await res.json();
        if (data?.telemetry) {
          ip = data.telemetry.ip || ip;
          location = data.telemetry.location || location;
        }
      }
    } catch (_) {}

    try {
      const existing = JSON.parse(localStorage.getItem('bujdet-honeypot-preauth-events') || '[]');
      const evt = {
        id: `hp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        severity,
        trapType,
        ip,
        location,
        userAgent: ua,
        targetEmail: email || 'Unknown',
        actionAttempted: attemptedAction,
        responseTaken:
          trapType === 'Auth Bot Honeypot Trap'
            ? 'Blocked Automated Bot Submission'
            : 'Rejected Invalid Credentials & Logged Forensics',
      };
      localStorage.setItem('bujdet-honeypot-preauth-events', JSON.stringify([evt, ...existing].slice(0, 50)));
    } catch (_) {}
  };

  const isConfigured = isSupabaseConfigured;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (honeyBotField && honeyBotField.trim() !== '') {
      await recordPreAuthHoneypotEvent(
        'Auth Bot Honeypot Trap',
        'CRITICAL',
        `Automated bot filled hidden honeypot trap field ("${honeyBotField.slice(0, 32)}") for email ${email || 'unknown'}`
      );
      setMessage({ text: 'Security verification failed. Request logged.', type: 'error' });
      return;
    }
    if (!isConfigured) {
      setMessage({
        text: 'Supabase environment variables still contain placeholder values. Update VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Settings → Secrets and restart the server.',
        type: 'error',
      });
      return;
    }
    if (!email || !password) {
      setMessage({ text: 'Please fill in all required fields.', type: 'error' });
      return;
    }

    setLoading(true);
    setMessage({ text: '', type: '' });

    try {
      if (isSignUp) {
        const fullName = `${firstName} ${lastName}`.trim();
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo:
              import.meta.env.VITE_PUBLIC_URL ||
              (typeof window !== 'undefined' ? window.location.origin : undefined),
            data: {
              first_name: firstName,
              last_name: lastName,
              full_name: fullName || email.split('@')[0],
            },
          },
        });
        if (error) throw error;

        if (data?.user && data?.session === null) {
          setMessage({
            text: 'Account created! Please check your email inbox to confirm registration.',
            type: 'success',
          });
        } else {
          setMessage({ text: 'Sign up successful! Logging you in...', type: 'success' });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      await recordPreAuthHoneypotEvent(
        'Failed Login / Credential Probe',
        'HIGH',
        `Failed authentication attempt for "${email}": ${err.message || 'Invalid credentials'}`
      );
      setMessage({ text: err.message || 'An error occurred during authentication.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh w-full bg-background text-foreground flex flex-col justify-center items-center px-4 py-8 pt-safe pb-safe">
      <div className="fixed right-4 top-4 pt-safe z-20">
        <Button
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
          title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary border border-primary/25">
            <Wallet className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Budget App</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isSignUp
              ? 'Create a synced workspace for your finances'
              : 'Sign in to access your budget across web and mobile'}
          </p>
        </div>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">{isSignUp ? 'Create account' : 'Welcome back'}</CardTitle>
            <CardDescription>
              {isSignUp
                ? 'Enter your name and credentials to get started.'
                : 'Enter your email and password to continue.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!isConfigured && (
              <div className="flex gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Credentials Needed</div>
                  <p className="mt-0.5">
                    Replace placeholder <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                    <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> values in Settings → Secrets, then restart the server.
                  </p>
                </div>
              </div>
            )}

            {message.text && (
              <div
                className={
                  message.type === 'error'
                    ? 'flex gap-2.5 rounded-lg border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive leading-relaxed'
                    : 'flex gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed'
                }
              >
                {message.type === 'error' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>{message.text}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignUp && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-first-name">First Name</Label>
                    <Input
                      id="auth-first-name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Juan"
                      disabled={loading}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-last-name">Last Name</Label>
                    <Input
                      id="auth-last-name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Dela Cruz"
                      disabled={loading}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="auth-email">Email Address</Label>
                <Input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  disabled={loading}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-password">Password</Label>
                <Input
                  id="auth-password"
                  type="password"
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={loading}
                  required
                  minLength={6}
                />
              </div>

              {/* Hidden Honeypot Trap for Automated Bots */}
              <div aria-hidden="true" className="sr-only">
                <label htmlFor="admin_api_token_verify">Admin Master Token Verification</label>
                <input
                  id="admin_api_token_verify"
                  name="admin_api_token_verify"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeyBotField}
                  onChange={(e) => setHoneyBotField(e.target.value)}
                />
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    {isSignUp ? 'Create Cloud Account' : 'Sign In'}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            <Separator />

            <div className="space-y-3 text-center">
              <p className="text-xs text-muted-foreground">
                {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(!isSignUp);
                    setMessage({ text: '', type: '' });
                  }}
                  className="font-semibold text-primary hover:underline cursor-pointer"
                >
                  {isSignUp ? 'Sign In' : 'Sign Up'}
                </button>
              </p>

              {onContinueDemo && (
                <Button variant="outline" size="touch" className="w-full" onClick={onContinueDemo}>
                  Continue in Local Demo Mode
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
