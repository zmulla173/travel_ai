import React, { useEffect, useState } from 'react';
import { X, Loader2, Mail, Lock, User as UserIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { EASE_LUXURY, MagneticButton } from '../motion/MotionPrimitives';
import {
  getFriendlyAuthError,
  registerWithEmail,
  sendResetEmail,
  signInAsGuest,
  signInWithEmail,
  signInWithGoogle,
} from '../../features/auth/authService';
import {
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../../lib/validation';

type AuthMode = 'signin' | 'register' | 'reset';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated?: () => void;
  initialMode?: AuthMode;
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  initialMode = 'signin',
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const resetMessages = () => {
    setError(null);
    setNotice(null);
  };

  const switchMode = (next: AuthMode) => {
    resetMessages();
    setMode(next);
  };

  const finishAuth = () => {
    onAuthenticated?.();
    onClose();
  };

  const handleGoogle = async () => {
    resetMessages();
    setLoadingAction('google');
    try {
      await signInWithGoogle();
      finishAuth();
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const handleGuest = async () => {
    resetMessages();
    setLoadingAction('guest');
    try {
      await signInAsGuest();
      finishAuth();
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    resetMessages();

    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    if (mode === 'reset') {
      setLoadingAction('submit');
      try {
        await sendResetEmail(email);
        setNotice('Password reset link sent. Please check your inbox and spam folder.');
      } catch (err) {
        setError(getFriendlyAuthError(err));
      } finally {
        setLoadingAction(null);
      }
      return;
    }

    const passwordErr = validatePassword(password);
    if (passwordErr) {
      setError(passwordErr);
      return;
    }

    if (mode === 'register') {
      const nameErr = validateDisplayName(displayName);
      if (nameErr) {
        setError(nameErr);
        return;
      }
      setLoadingAction('submit');
      try {
        await registerWithEmail(displayName, email, password);
        setNotice(
          'Account created. We sent a verification link to your email — please verify it before saving travel memory or favorites.',
        );
        onAuthenticated?.();
      } catch (err) {
        setError(getFriendlyAuthError(err));
      } finally {
        setLoadingAction(null);
      }
      return;
    }

    setLoadingAction('submit');
    try {
      await signInWithEmail(email, password);
      finishAuth();
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="auth-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: EASE_LUXURY }}
            className="relative bg-white dark:bg-[#11100E]/92 backdrop-blur-xl text-[#18181B] dark:text-[#F3EFE8] rounded-3xl p-6 sm:p-8 max-w-md w-full border border-[#18181B]/10 dark:border-[#D6AD65]/30 shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)] dark:shadow-[0_28px_80px_-28px_rgba(214,173,101,0.22)] space-y-6 max-h-[92vh] overflow-y-auto"
          >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="font-serif text-3xl font-bold leading-tight text-[#18181B] dark:text-[#F3EFE8]">
              {mode === 'signin' && 'Sign in to Taverse AI'}
              {mode === 'register' && 'Create your account'}
              {mode === 'reset' && 'Reset your password'}
            </h2>
            <p className="text-xs text-[#292722]/70 dark:text-[#A6A19A] mt-1">
              {mode === 'reset'
                ? 'We will email you a secure password reset link.'
                : 'Save your language, currency, preferences, and trips securely.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="p-2 rounded-full border border-[#D8C5A5] dark:border-[#D6AD65]/25 hover:bg-[#F6F0E5] dark:hover:bg-[#161411] hover:dark:border-[#D6AD65]/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Google & Guest quick options */}
        {mode !== 'reset' && (
          <div className="space-y-3">
            <button
              type="button"
              disabled={loadingAction !== null}
              onClick={handleGoogle}
              className="w-full py-3 px-4 bg-[#D6AD65] hover:bg-[#F6D18A] text-[#080807] font-semibold text-sm rounded-full shadow-[0_0_24px_-10px_rgba(246,209,138,0.55)] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D18A]"
            >
              {loadingAction === 'google' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Continue with Google</span>
            </button>

            <button
              type="button"
              disabled={loadingAction !== null}
              onClick={handleGuest}
              className="w-full py-2.5 px-4 bg-[#F6F0E5] dark:bg-[#161411]/85 text-[#292722] dark:text-[#F3EFE8] font-medium text-sm rounded-full border border-[#D8C5A5] dark:border-[#D6AD65]/24 hover:border-[#D6AD65]/60 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
            >
              {loadingAction === 'guest' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Continue as Guest</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t border-[#D8C5A5]/70 dark:border-[#D6AD65]/18" />
              <span className="px-3 text-xs text-[#292722]/60 dark:text-[#A6A19A]">
                Or use email
              </span>
              <div className="flex-1 border-t border-[#D8C5A5]/70 dark:border-[#D6AD65]/18" />
            </div>
          </div>
        )}

        <AnimatePresence>
          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="p-3.5 rounded-lg bg-[#292722]/5 dark:bg-red-950/30 border border-red-700/30 dark:border-red-400/30 text-xs text-red-900 dark:text-red-200 leading-relaxed"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {notice && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="p-3.5 rounded-lg bg-[#D8C5A5]/25 dark:bg-[#11100E]/86 border border-[#C5A46D] text-xs text-[#292722] dark:text-[#F3EFE8] leading-relaxed"
            >
              {notice}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium mb-1.5">
                Full name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#292722]/50 dark:text-[#F6F0E5]/50" />
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ananya Sharma"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium mb-1.5">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#292722]/50 dark:text-[#F6F0E5]/50" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="auth-password" className="text-xs font-medium">
                  Password
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs underline underline-offset-2 text-[#292722]/75 dark:text-[#F6F0E5]/75 hover:text-[#292722] dark:hover:text-[#F3EFE8]"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#292722]/50 dark:text-[#F6F0E5]/50" />
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                />
              </div>
            </div>
          )}

          <MagneticButton
            type="submit"
            disabled={loadingAction !== null}
            className="w-full py-2.5 px-4 bg-[#292722] dark:bg-[#F3EFE8] text-[#F6F0E5] dark:text-[#080807] font-semibold text-sm rounded-lg hover:opacity-90 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D]"
          >
            {loadingAction === 'submit' && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {mode === 'signin' && 'Sign In'}
              {mode === 'register' && 'Create Account'}
              {mode === 'reset' && 'Send Reset Link'}
            </span>
          </MagneticButton>
        </form>

        <div className="pt-2 border-t border-[#D8C5A5]/60 dark:border-[#D6AD65]/22 text-center text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75">
          {mode === 'signin' && (
            <span>
              New to Taverse AI?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="font-semibold underline underline-offset-2 text-[#292722] dark:text-[#F3EFE8]"
              >
                Create an account
              </button>
            </span>
          )}
          {mode === 'register' && (
            <span>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="font-semibold underline underline-offset-2 text-[#292722] dark:text-[#F3EFE8]"
              >
                Sign in
              </button>
            </span>
          )}
          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="font-semibold underline underline-offset-2 text-[#292722] dark:text-[#F3EFE8]"
            >
              Back to sign in
            </button>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
