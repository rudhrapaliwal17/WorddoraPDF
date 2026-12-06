import { AlertCircle, CheckCircle2, Loader2, LogOut, MailCheck, Shield } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getSupabaseClient } from '../lib/supabase';

interface AuthPageProps {
  mode: 'login' | 'signup' | 'forgot-password' | 'reset-password' | 'account';
  onNavigate: (path: string) => void;
}

export function AuthPages({ mode, onNavigate }: AuthPageProps) {
  const { ready, supabaseConfigured, ownerEmail, user, isAdmin, emailVerified, signOut } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const client = await getSupabaseClient();
    if (!client) {
      setError('Supabase is not configured yet.');
      return;
    }
    setBusy(true);
    const { error: err } = await client.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    onNavigate('/account');
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const client = await getSupabaseClient();
    if (!client) {
      setError('Supabase is not configured yet.');
      return;
    }
    setBusy(true);
    const { error: err } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: { display_name: displayName.trim().slice(0, 80) },
      },
    });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setNotice('Account created. Check your inbox and click the verification link before signing in.');
  };

  const handleResend = async (targetEmail: string) => {
    setError('');
    setNotice('');
    const client = await getSupabaseClient();
    if (!client || !targetEmail) return;
    setBusy(true);
    const { error: err } = await client.auth.resend({
      type: 'signup',
      email: targetEmail.trim(),
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setNotice('Verification email resent. Please check your inbox and spam folder.');
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const client = await getSupabaseClient();
    if (!client) {
      setError('Supabase is not configured yet.');
      return;
    }
    setBusy(true);
    const { error: err } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setNotice('If an account exists for that email, a password reset link has been sent.');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const client = await getSupabaseClient();
    if (!client) {
      setError('Supabase is not configured yet.');
      return;
    }
    setBusy(true);
    const { error: err } = await client.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setNotice('Password updated. You can now use your account.');
  };

  if (!ready) {
    return (
      <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] flex items-center justify-center px-4">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-700" aria-hidden="true" />
          <span>Loading account state...</span>
        </div>
      </div>
    );
  }

  if (!supabaseConfigured) {
    return (
      <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] py-12 px-4 sm:px-6">
        <div className="max-w-xl mx-auto border border-slate-200 rounded-lg p-6 sm:p-8 bg-white space-y-4">
          <h1 className="font-display font-bold text-2xl text-[#0F172A]">Supabase Auth Configuration Needed</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            WordDora PDF uses Supabase email/password authentication with no custom session secrets. To activate accounts and admin login in this workspace:
          </p>
          <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700">
            <li>Run <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">supabase_schema.sql</code> in your Supabase SQL Editor.</li>
            <li>Enable Email provider authentication in Supabase Authentication settings.</li>
            <li>Add <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">VITE_SUPABASE_URL</code>, <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code>, and server-side <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">SUPABASE_SERVICE_ROLE_KEY</code> in AI Studio Secrets.</li>
            <li>Sign up using the verified owner email <span className="font-mono text-xs">{ownerEmail}</span> to unlock the Admin Dashboard.</li>
          </ol>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[42px]"
          >
            Continue to PDF Tools
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'account') {
    if (!user) {
      return (
        <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] py-14 px-4">
          <div className="max-w-md mx-auto border border-slate-200 rounded-lg p-6 sm:p-8 bg-white space-y-4 text-center">
            <h1 className="font-display font-bold text-xl text-[#0F172A]">Sign in required</h1>
            <p className="text-sm text-slate-600">Please log in with your email and password to view your user dashboard.</p>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[44px]"
            >
              Go to Login
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] py-12 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="border border-slate-200 rounded-lg p-6 sm:p-8 bg-white space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <h1 className="font-display font-bold text-2xl text-[#0F172A]">User Dashboard</h1>
                <p className="text-sm text-slate-600 mt-0.5">Manage your WordDora PDF account and security preferences.</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  onNavigate('/');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-800 border border-slate-300 hover:bg-slate-50 rounded-md min-h-[42px]"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Log Out</span>
              </button>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
              <div className="p-4 rounded-md bg-[#F8FAFC] border border-slate-200">
                <dt className="text-xs text-slate-500">Email address</dt>
                <dd className="font-semibold text-[#0F172A] mt-1 break-all">{user.email}</dd>
              </div>
              <div className="p-4 rounded-md bg-[#F8FAFC] border border-slate-200">
                <dt className="text-xs text-slate-500">Verification status</dt>
                <dd className="font-semibold mt-1">
                  {emailVerified ? (
                    <span className="text-emerald-700 inline-flex items-center gap-1.5">
                      <MailCheck className="w-4 h-4" aria-hidden="true" /> Verified
                    </span>
                  ) : (
                    <span className="text-amber-700">Pending verification</span>
                  )}
                </dd>
              </div>
              <div className="p-4 rounded-md bg-[#F8FAFC] border border-slate-200">
                <dt className="text-xs text-slate-500">Member since</dt>
                <dd className="font-mono text-xs text-slate-700 mt-1">
                  {user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
                </dd>
              </div>
              <div className="p-4 rounded-md bg-[#F8FAFC] border border-slate-200">
                <dt className="text-xs text-slate-500">Account role</dt>
                <dd className="font-semibold text-[#0F172A] mt-1">{isAdmin ? 'Owner Administrator' : 'Standard User'}</dd>
              </div>
            </dl>

            {!emailVerified && user.email && (
              <div className="p-4 rounded-md bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-amber-900">Your email is not verified yet.</p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleResend(user.email || '')}
                  className="px-3.5 py-2 text-xs font-semibold bg-white border border-amber-300 text-amber-950 rounded-md hover:bg-amber-100"
                >
                  Resend Verification Email
                </button>
              </div>
            )}

            {isAdmin && (
              <div className="p-4 rounded-md bg-[#F8FAFC] border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm text-[#0F172A]">
                  <Shield className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Verified owner access enabled for the Admin Dashboard.</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-md min-h-[38px]"
                >
                  Open Admin Dashboard
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[42px]"
              >
                Open PDF Tools
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/feedback')}
                className="px-4 py-2 text-sm font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md min-h-[42px]"
              >
                Send Feedback
              </button>
            </div>

            {notice && <p className="text-sm text-emerald-800">{notice}</p>}
            {error && <p className="text-sm text-red-700">{error}</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] py-12 sm:py-16 px-4 sm:px-6">
      <div className="max-w-md mx-auto border border-slate-200 rounded-lg p-6 sm:p-8 bg-white space-y-5">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#0F172A]">
            {mode === 'login' && 'Log in to WordDora PDF'}
            {mode === 'signup' && 'Create your account'}
            {mode === 'forgot-password' && 'Reset your password'}
            {mode === 'reset-password' && 'Choose a new password'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {mode === 'login' && 'Email and password authentication powered by Supabase.'}
            {mode === 'signup' && 'Sign up with email and password. Email verification is required.'}
            {mode === 'forgot-password' && 'Enter your email address to receive a recovery link.'}
            {mode === 'reset-password' && 'Enter a new password (at least 8 characters).'}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md flex items-center justify-center gap-2 min-h-[44px]"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Log In</span>
            </button>
            <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
              <button type="button" onClick={() => onNavigate('/forgot-password')} className="hover:text-[#0F172A] underline">
                Forgot password?
              </button>
              <button type="button" onClick={() => onNavigate('/signup')} className="hover:text-[#0F172A] font-semibold">
                Create account
              </button>
            </div>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Name (optional)</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Confirm password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md flex items-center justify-center gap-2 min-h-[44px]"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Sign Up</span>
            </button>
            {notice && email && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleResend(email)}
                className="w-full py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Resend Verification Email
              </button>
            )}
            <p className="text-xs text-slate-600 text-center">
              Already have an account?{' '}
              <button type="button" onClick={() => onNavigate('/login')} className="font-semibold text-[#0F172A] underline">
                Log in
              </button>
            </p>
          </form>
        )}

        {mode === 'forgot-password' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[44px]"
            >
              Send Reset Link
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="w-full text-xs text-slate-600 hover:text-[#0F172A]"
            >
              Back to login
            </button>
          </form>
        )}

        {mode === 'reset-password' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">New password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Confirm new password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[44px]"
            >
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
