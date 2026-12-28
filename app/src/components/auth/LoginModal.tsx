import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { setOverlayEnvironment } from '../../lib/overlayEnvironment';
import { IconButton } from '../ui';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LoginModal({ isOpen, onClose }: LoginModalProps) {
  const { signInWithEmail, signUpWithEmail, signInWithGoogle, isConfigured } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');

  const dialogRef = useDialogFocus<HTMLDivElement>(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    setOverlayEnvironment(true);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      setOverlayEnvironment(false);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen, onClose]);

  const reset = () => {
    setEmail('');
    setPassword('');
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!email.trim() || !password) {
      setError('Email and password are required');
      return;
    }
    setLoading(true);
    try {
      const { error: err } = mode === 'signin'
        ? await signInWithEmail(email.trim(), password)
        : await signUpWithEmail(email.trim(), password);
      if (err) {
        setError(err.message);
      } else if (mode === 'signup') {
        setSuccess('Check your email to confirm your account.');
      } else {
        onClose();
        reset();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const { error: err } = await signInWithGoogle();
      if (err) setError(err.message);
      else onClose();
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;
  if (!isConfigured) {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-[var(--surface-overlay)]" onClick={onClose} />
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Sign in" tabIndex={-1} className="relative max-h-full w-full max-w-sm p-6 overflow-y-auto rounded-[2rem] bg-[var(--surface-raised)] text-[var(--ink)] shadow-[var(--shadow-elevated)] outline-none">
          <p className={`text-sm text-[var(--ink-muted)] `}>
            Sign-in is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local. See SUPABASE_SETUP.md.
          </p>
          <button onClick={onClose} className="mt-4 btn-primary px-4 py-2 rounded-full text-sm">Close</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[var(--surface-overlay)]" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Sign in" tabIndex={-1} className="relative max-h-full w-full max-w-sm overflow-y-auto rounded-[2rem] bg-[var(--surface-raised)] text-[var(--ink)] shadow-[var(--shadow-elevated)] outline-none">
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <h2 className="text-3xl">{mode === 'signin' ? 'Sign in' : 'Sign up'}</h2>
            <p className="mt-2 text-[var(--ink-muted)]">Keep everything in sync on all your devices.</p>
          </div>
          <IconButton
            icon={X}
            label="Close sign in"
            size="lg"
            onClick={onClose}
          />
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="segmented option-pills !bg-[var(--surface-subtle)]" role="group" aria-label="Account">
            {([['signin', 'Sign in'], ['signup', 'Sign up']] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => { setMode(value); setError(''); setSuccess(''); }}
                className={`px-3 text-sm ${mode === value ? 'bg-[var(--surface-inset)] text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="auth-email" className="mb-2 block text-sm font-semibold text-[var(--ink-secondary)]">Email</label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="ui-field-control block w-full px-4 text-base text-[var(--ink)]"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-2 block text-sm font-semibold text-[var(--ink-secondary)]">Password</label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              className="ui-field-control block w-full px-4 text-base text-[var(--ink)]"
            />
          </div>

          {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
          {success && <p role="status" className="text-sm text-[var(--success)]">{success}</p>}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary min-h-12 w-full rounded-full font-semibold disabled:opacity-50"
          >
            {loading ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--surface-inset)] font-semibold text-[var(--ink)] disabled:opacity-50"
          >
            <svg className="w-5 h-5" aria-hidden="true" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Sign in with Google
          </button>
        </form>
      </div>
    </div>
  );
}
