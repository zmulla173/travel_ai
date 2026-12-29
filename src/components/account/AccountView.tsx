import React, { useCallback, useEffect, useState } from 'react';
import { deleteUser } from 'firebase/auth';
import {
  Bell,
  Check,
  Heart,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { EASE_LUXURY, MagneticButton } from '../motion/MotionPrimitives';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  addUserMemory,
  deleteUserFirestoreData,
  deleteUserMemory,
  listUserFavorites,
  listUserMemory,
  removeUserFavorite,
  updateUserActivity,
  updateUserPreferences,
} from '../../features/account/profileRepository';
import {
  readGuestActivity,
  writeGuestActivity,
} from '../../features/account/activityHistory';
import {
  deleteUserNotification,
  listNotifications,
  markAllNotificationsRead,
  markOneNotificationRead,
} from '../../features/account/notificationsRepository';
import {
  getFriendlyAuthError,
  reauthenticateUser,
  resendVerificationEmail,
} from '../../features/auth/authService';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { LIMITS } from '../../lib/validation';
import {
  CURRENCY_OPTIONS,
  LANGUAGE_OPTIONS,
  MEMORY_CATEGORY_OPTIONS,
  MemoryCategory,
  SupportedCurrency,
  SupportedLanguage,
  UserFavorite,
  UserMemory,
  UserNotification,
} from '../../types/account';
import { TravelNotesSection } from './TravelNotesSection';
import { InterestPicker } from './InterestPicker';

interface AccountViewProps {
  onOpenAuth: (mode?: 'signin' | 'register') => void;
  onOpenAdmin?: () => void;
}

export function AccountView({ onOpenAuth, onOpenAdmin }: AccountViewProps) {
  const {
    authReady,
    user,
    profile,
    profileLoading,
    profileError,
    isGuest,
    isVerified,
    isAdmin,
    refreshProfile,
    refreshAuthAndProfile,
    signOut,
  } = useAuth();
  const { language: globalLanguage, setLanguage: setGlobalLanguage, t } = useLanguage();

  // Preferences form
  const [displayName, setDisplayName] = useState('');
  const [language, setLanguage] = useState<SupportedLanguage>(globalLanguage);
  const [currency, setCurrency] = useState<SupportedCurrency>('INR');
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Email verification actions
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  // Subcollections (registered verified users only)
  const [memories, setMemories] = useState<UserMemory[]>([]);
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  // Add memory form
  const [memCategory, setMemCategory] = useState<MemoryCategory>('interests');
  const [memKey, setMemKey] = useState('');
  const [memValue, setMemValue] = useState('');
  const [memBusy, setMemBusy] = useState(false);
  const [memError, setMemError] = useState<string | null>(null);

  // Delete account confirmation
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Stage E: Interests & in-app activity history (no GPS)
  const [interests, setInterests] = useState<string[]>([]);
  const [historyEnabled, setHistoryEnabled] = useState(true);
  const [viewedPlaces, setViewedPlaces] = useState<string[]>([]);
  const [visitedPlaces, setVisitedPlaces] = useState<string[]>([]);
  const [activityBusy, setActivityBusy] = useState(false);
  const [activityFeedback, setActivityFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (profile && isVerified) {
      setDisplayName(profile.displayName);
      setLanguage(profile.language);
      setCurrency(profile.currency);
      setMemoryEnabled(profile.memoryEnabled);
      setInterests(Array.isArray(profile.interests) ? profile.interests : []);
      setHistoryEnabled(profile.historyEnabled !== false);
      setViewedPlaces(Array.isArray(profile.viewedPlaces) ? profile.viewedPlaces : []);
      setVisitedPlaces(Array.isArray(profile.visitedPlaces) ? profile.visitedPlaces : []);
    } else if (profile) {
      setDisplayName(profile.displayName);
      setLanguage(profile.language);
      setCurrency(profile.currency);
      setMemoryEnabled(profile.memoryEnabled);
      const guest = readGuestActivity();
      setInterests(guest.interests);
      setHistoryEnabled(guest.historyEnabled);
      setViewedPlaces(guest.viewedPlaces);
      setVisitedPlaces(guest.visitedPlaces);
    } else if (user) {
      setDisplayName(user.displayName || (user.isAnonymous ? 'Guest Traveller' : ''));
      const guest = readGuestActivity();
      setInterests(guest.interests);
      setHistoryEnabled(guest.historyEnabled);
      setViewedPlaces(guest.viewedPlaces);
      setVisitedPlaces(guest.visitedPlaces);
    }
  }, [profile, user, isVerified]);

  const persistActivityUpdate = async (
    next: {
      interests: string[];
      historyEnabled: boolean;
      viewedPlaces: string[];
      visitedPlaces: string[];
    },
    message: string,
  ) => {
    setActivityFeedback(null);
    setInterests(next.interests);
    setHistoryEnabled(next.historyEnabled);
    setViewedPlaces(next.viewedPlaces);
    setVisitedPlaces(next.visitedPlaces);

    if (user && isVerified && profile) {
      setActivityBusy(true);
      try {
        await updateUserActivity(user.uid, next);
        await refreshProfile();
        setActivityFeedback(message);
      } catch (error) {
        setActivityFeedback(getFriendlyFirestoreMessage(error));
      } finally {
        setActivityBusy(false);
      }
    } else {
      writeGuestActivity(next);
      setActivityFeedback(`${message} (Saved for this session only.)`);
    }
  };

  const handleToggleInterest = (key: string) => {
    const nextInterests = interests.includes(key)
      ? interests.filter((k) => k !== key)
      : [...interests, key].slice(0, 12);
    void persistActivityUpdate(
      { interests: nextInterests, historyEnabled, viewedPlaces, visitedPlaces },
      'Interests updated.',
    );
  };

  const handleToggleHistory = () => {
    const nextEnabled = !historyEnabled;
    void persistActivityUpdate(
      { interests, historyEnabled: nextEnabled, viewedPlaces, visitedPlaces },
      nextEnabled ? 'Activity history turned on.' : 'Activity history turned off.',
    );
  };

  const handleRemoveVisited = (slug: string) => {
    const nextVisited = visitedPlaces.filter((s) => s !== slug);
    void persistActivityUpdate(
      { interests, historyEnabled, viewedPlaces, visitedPlaces: nextVisited },
      'Removed from visited places.',
    );
  };

  const handleClearActivityHistory = () => {
    void persistActivityUpdate(
      { interests, historyEnabled, viewedPlaces: [], visitedPlaces: [] },
      'Viewed and visited history cleared.',
    );
  };

  const loadAccountLists = useCallback(async () => {
    if (!user || !isVerified || !profile) {
      setMemories([]);
      setFavorites([]);
      setNotifications([]);
      return;
    }
    setDataLoading(true);
    setDataError(null);
    try {
      const [memList, favList, notifList] = await Promise.all([
        listUserMemory(user.uid),
        listUserFavorites(user.uid),
        listNotifications(user.uid),
      ]);
      setMemories(memList);
      setFavorites(favList);
      setNotifications(notifList);
    } catch (error) {
      setDataError(getFriendlyFirestoreMessage(error));
    } finally {
      setDataLoading(false);
    }
  }, [user, isVerified, profile]);

  useEffect(() => {
    void loadAccountLists();
  }, [loadAccountLists]);

  const handleSavePreferences = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !profile) return;
    setSavingPrefs(true);
    setPrefsFeedback(null);
    try {
      await updateUserPreferences(user.uid, {
        displayName,
        language,
        currency,
        memoryEnabled,
      });
      setGlobalLanguage(language);
      await refreshProfile();
      setPrefsFeedback({ type: 'ok', text: 'Preferences saved.' });
    } catch (error) {
      setPrefsFeedback({ type: 'err', text: getFriendlyFirestoreMessage(error) });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleResendVerification = async () => {
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      await resendVerificationEmail();
      setVerifyFeedback('Verification email sent. Check your inbox, then click Refresh Status.');
    } catch (error) {
      setVerifyFeedback(getFriendlyAuthError(error));
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      await refreshAuthAndProfile();
      setVerifyFeedback('Account status refreshed.');
    } catch (error) {
      setVerifyFeedback(getFriendlyAuthError(error));
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleAddMemory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setMemBusy(true);
    setMemError(null);
    try {
      const created = await addUserMemory(user.uid, {
        category: memCategory,
        key: memKey,
        value: memValue,
      });
      setMemories((prev) => [created, ...prev]);
      setMemKey('');
      setMemValue('');
    } catch (error) {
      setMemError(getFriendlyFirestoreMessage(error));
    } finally {
      setMemBusy(false);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    if (!user) return;
    setDataError(null);
    try {
      await deleteUserMemory(user.uid, id);
      setMemories((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      setDataError(getFriendlyFirestoreMessage(error));
    }
  };

  const handleRemoveFavorite = async (id: string) => {
    if (!user) return;
    setDataError(null);
    try {
      await removeUserFavorite(user.uid, id);
      setFavorites((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      setDataError(getFriendlyFirestoreMessage(error));
    }
  };

  const handleMarkRead = async (id: string) => {
    if (!user) return;
    setDataError(null);
    try {
      await markOneNotificationRead(user.uid, id);
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, read: true } : item)),
      );
    } catch (error) {
      setDataError(getFriendlyFirestoreMessage(error));
    }
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setDataError(null);
    try {
      await markAllNotificationsRead(user.uid, unreadIds);
      setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    } catch (error) {
      setDataError(getFriendlyFirestoreMessage(error));
    }
  };

  const handleDeleteNotification = async (id: string) => {
    if (!user) return;
    setDataError(null);
    try {
      await deleteUserNotification(user.uid, id);
      setNotifications((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      setDataError(getFriendlyFirestoreMessage(error));
    }
  };

  const usesPasswordProvider = Boolean(
    user && !user.isAnonymous && user.providerData.some((p) => p.providerId === 'password'),
  );
  const lastSignInMs = user?.metadata.lastSignInTime ? Date.parse(user.metadata.lastSignInTime) : 0;
  const needsRecentReauth = Boolean(
    user && !user.isAnonymous && (!lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000),
  );

  const handleDeleteAccount = async () => {
    if (!user) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (needsRecentReauth || (usesPasswordProvider && deletePassword.length > 0)) {
        await reauthenticateUser(user, deletePassword);
      }
      if (profile) {
        await deleteUserFirestoreData(user.uid, { isRegistered: isVerified && !isGuest });
      }
      await deleteUser(user);
      try {
        window.sessionStorage.removeItem('taverse_guest_active_trip');
        window.localStorage.removeItem('taverse_safety_checklist_v1');
      } catch {
        // Ignore storage cleanup failure
      }
      setConfirmDeleteOpen(false);
      setDeletePassword('');
    } catch (error) {
      setDeleteError(getFriendlyAuthError(error));
    } finally {
      setDeleteBusy(false);
    }
  };

  // Loading state
  if (!authReady) {
    return (
      <div className="px-6 lg:px-12 py-24 max-w-4xl mx-auto flex items-center justify-center gap-3 text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Checking account session...</span>
      </div>
    );
  }

  // Signed-out empty state
  if (!user) {
    return (
      <div className="px-6 lg:px-12 py-20 max-w-3xl mx-auto">
        <div className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-8 sm:p-12 text-center space-y-5">
          <h1 className="font-serif text-4xl font-bold">Your Account</h1>
          <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 max-w-md mx-auto leading-relaxed">
            Sign in with Google or email to save your language, currency, travel preferences, and destination bookmarks across devices. You can also continue as a guest.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="px-6 py-2.5 bg-[#C5A46D] text-[#292722] font-semibold text-sm rounded-lg hover:bg-[#b5935c] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#292722]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-6 py-2.5 bg-[#F6F0E5] dark:bg-[#11100E]/86 text-[#292722] dark:text-[#F3EFE8] font-medium text-sm rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D]"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const roleLabel = isAdmin ? 'Admin' : isGuest ? 'Guest' : 'Registered';

  return (
    <div className="px-6 lg:px-12 py-14 max-w-5xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D8C5A5] dark:border-[#D6AD65]/22 pb-6">
        <div className="space-y-1">
          <h1 className="font-serif text-4xl font-bold">
            {profile?.displayName || user.displayName || 'Travel Account'}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
            <span>{roleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{user.isAnonymous ? 'Temporary session' : user.email}</span>
            {!user.isAnonymous && (
              <>
                <span aria-hidden="true">·</span>
                <span>{user.emailVerified ? 'Email verified' : 'Verification pending'}</span>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] transition-colors self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D]"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Email verification gate */}
      {!isGuest && !isVerified && (
        <div className="p-6 rounded-2xl bg-white dark:bg-[#161411] border border-[#C5A46D] space-y-3">
          <h2 className="font-serif text-2xl font-bold">Verify your email to finish setup</h2>
          <p className="text-sm text-[#292722]/80 dark:text-[#F6F0E5]/80 leading-relaxed">
            For account security, database writes for your profile, travel memory, and saved destinations stay locked until your email address is verified.
          </p>
          {verifyFeedback && (
            <p className="text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80">{verifyFeedback}</p>
          )}
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              disabled={verifyBusy}
              onClick={handleResendVerification}
              className="px-4 py-2 bg-[#C5A46D] text-[#292722] text-xs font-semibold rounded-lg hover:bg-[#b5935c] disabled:opacity-60 transition-colors"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              disabled={verifyBusy}
              onClick={handleRefreshVerification}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F6F0E5] dark:bg-[#11100E]/86 text-xs font-medium rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] disabled:opacity-60 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Status</span>
            </button>
          </div>
        </div>
      )}

      {/* Profile loading or error */}
      {profileLoading && (
        <div className="flex items-center gap-2 text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading your saved profile...</span>
        </div>
      )}

      {profileError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-white dark:bg-[#161411] border border-red-700/30 dark:border-red-400/30 text-sm text-red-900 dark:text-red-200 space-y-2"
        >
          <p>{profileError}</p>
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className="text-xs font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      {/* Admin indicator */}
      {isAdmin && (
        <div className="p-5 rounded-2xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#292722] dark:text-[#D6AD65] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-semibold text-sm">Verified Admin Access</h2>
              <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 leading-relaxed">
                Your account is recognized as an administrator by Firestore security rules. Manage overview telemetry, destinations, knowledge base guides, users, and alerts inside Admin · Studio.
              </p>
            </div>
          </div>
          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-4 py-2 bg-[#C5A46D] text-[#292722] text-xs font-semibold rounded-lg hover:bg-[#b08f5a] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Open Admin · Studio
            </button>
          )}
        </div>
      )}

      {/* Account Preferences */}
      {profile && (
        <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-serif text-2xl font-bold">Profile & Preferences</h2>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-1">
              Changes are validated both in your browser and by Firestore security rules.
            </p>
          </div>

          <form onSubmit={handleSavePreferences} className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2">
              <label htmlFor="pref-name" className="block text-xs font-medium mb-1.5">
                Display name
              </label>
              <input
                id="pref-name"
                type="text"
                maxLength={LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full max-w-md px-4 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              />
            </div>

            <div>
              <label htmlFor="pref-lang" className="block text-xs font-medium mb-1.5">
                {t.account.preferredLanguage}
              </label>
              <select
                id="pref-lang"
                value={language}
                onChange={(e) => {
                  const next = e.target.value as SupportedLanguage;
                  setLanguage(next);
                  setGlobalLanguage(next);
                }}
                className="w-full px-4 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel} {opt.label !== opt.nativeLabel ? `(${opt.label})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pref-curr" className="block text-xs font-medium mb-1.5">
                Preferred currency
              </label>
              <select
                id="pref-curr"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="w-full px-4 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.code} ({opt.symbol}) — {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-3 pt-1">
              <button
                id="pref-memory"
                type="button"
                role="switch"
                aria-checked={memoryEnabled}
                aria-labelledby="pref-memory-label"
                disabled={isGuest}
                onClick={() => setMemoryEnabled((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D] disabled:opacity-50 ${
                  memoryEnabled
                    ? 'bg-[#C5A46D] border-[#C5A46D]'
                    : 'bg-[#F6F0E5] dark:bg-[#11100E]/86 border-[#D8C5A5] dark:border-[#D6AD65]/22'
                }`}
              >
                <motion.span
                  layout
                  transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                  className={`inline-block h-4 w-4 rounded-full bg-[#171612] dark:bg-[#F3EFE8] shadow-xs ${
                    memoryEnabled ? 'translate-x-6 dark:bg-[#11100E]/86' : 'translate-x-1'
                  }`}
                />
              </button>
              <label
                id="pref-memory-label"
                htmlFor="pref-memory"
                onClick={() => {
                  if (!isGuest) setMemoryEnabled((prev) => !prev);
                }}
                className="text-sm cursor-pointer select-none"
              >
                Allow Taverse AI to remember my saved travel preferences
              </label>
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center gap-4 pt-2">
              <MagneticButton
                type="submit"
                disabled={savingPrefs}
                className="px-6 py-2.5 bg-[#C5A46D] text-[#292722] font-semibold text-sm rounded-lg hover:bg-[#b5935c] disabled:opacity-60 transition-colors inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#292722]"
              >
                {savingPrefs && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Preferences</span>
              </MagneticButton>
              <AnimatePresence>
                {prefsFeedback && (
                  <motion.span
                    key={prefsFeedback.text}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -4 }}
                    transition={{ duration: 0.2, ease: EASE_LUXURY }}
                    role={prefsFeedback.type === 'err' ? 'alert' : 'status'}
                    className={`text-xs ${
                      prefsFeedback.type === 'err'
                        ? 'text-red-800 dark:text-red-300'
                        : 'text-emerald-800 dark:text-emerald-300 font-medium'
                    }`}
                  >
                    {prefsFeedback.text}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          </form>
        </section>
      )}

      {/* Stage E: Travel Interests & In-App Activity History */}
      <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-bold">Your Travel Interests & History</h2>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-1">
              Pick what you enjoy to personalize &ldquo;Recommended For You&rdquo; in Explore. Only in-app activity is stored — never GPS or device location.
              {!isVerified && ' For guests, choices last for this browser session only.'}
            </p>
          </div>
          {activityBusy && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#8A6D3B] dark:text-[#D6AD65] shrink-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Saving...
            </span>
          )}
        </div>

        <InterestPicker
          selected={interests}
          onToggle={handleToggleInterest}
          disabled={activityBusy}
        />

        <div className="pt-4 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/22 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                id="pref-history"
                type="button"
                role="switch"
                aria-checked={historyEnabled}
                aria-labelledby="pref-history-label"
                disabled={activityBusy}
                onClick={handleToggleHistory}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D] disabled:opacity-50 ${
                  historyEnabled
                    ? 'bg-[#C5A46D] border-[#C5A46D]'
                    : 'bg-[#F6F0E5] dark:bg-[#11100E]/86 border-[#D8C5A5] dark:border-[#D6AD65]/22'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-[#171612] dark:bg-[#F3EFE8] transition-transform ${
                    historyEnabled ? 'translate-x-6 dark:bg-[#11100E]/86' : 'translate-x-1'
                  }`}
                />
              </button>
              <label
                id="pref-history-label"
                htmlFor="pref-history"
                onClick={() => {
                  if (!activityBusy) handleToggleHistory();
                }}
                className="text-sm cursor-pointer select-none"
              >
                Record viewed places to improve recommendations
              </label>
            </div>

            {(viewedPlaces.length > 0 || visitedPlaces.length > 0) && (
              <button
                type="button"
                disabled={activityBusy}
                onClick={handleClearActivityHistory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold hover:border-red-400 hover:text-red-700 dark:hover:text-red-300 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset history</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22 space-y-2">
              <div className="font-semibold">Recently Viewed ({viewedPlaces.length})</div>
              {viewedPlaces.length === 0 ? (
                <p className="text-[#292722]/60 dark:text-[#F6F0E5]/60">
                  No places viewed yet. Open a destination guide in Explore to see it here.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {viewedPlaces.map((slug) => (
                    <span
                      key={slug}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#161411] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 capitalize"
                    >
                      {slug.replace(/-/g, ' ')}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22 space-y-2">
              <div className="font-semibold">Marked as Visited ({visitedPlaces.length})</div>
              <p className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                Visited places are excluded from &ldquo;Recommended For You&rdquo; so you discover new ones.
              </p>
              {visitedPlaces.length === 0 ? (
                <p className="text-[#292722]/60 dark:text-[#F6F0E5]/60">
                  None yet. Tap &ldquo;Mark as Visited&rdquo; on any place guide.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {visitedPlaces.map((slug) => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => handleRemoveVisited(slug)}
                      title="Remove from visited"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#161411] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 hover:border-red-400 capitalize"
                    >
                      <span>{slug.replace(/-/g, ' ')}</span>
                      <span aria-hidden="true" className="text-[#292722]/50 dark:text-[#F6F0E5]/50">×</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {activityFeedback && (
            <p role="status" className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
              {activityFeedback}
            </p>
          )}
        </div>
      </section>

      {/* Guest notice for registered-only features */}
      {isGuest && (
        <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-bold">You are browsing as a Guest</h2>
            <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
              Travel memory, saved destinations, and notifications are restricted to verified registered accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth('register')}
            className="px-5 py-2.5 bg-[#292722] dark:bg-[#F3EFE8] text-[#F6F0E5] dark:text-[#080807] text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            Create Account
          </button>
        </section>
      )}

      {/* Registered-user sections */}
      {isVerified && profile && (
        <>
          {dataError && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-white dark:bg-[#161411] border border-red-700/30 dark:border-red-400/30 text-xs text-red-900 dark:text-red-200"
            >
              {dataError}
            </div>
          )}

          {/* Travel Memory */}
          <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-serif text-2xl font-bold">Travel Memory</h2>
              <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-1">
                Private to your account. Do not store ID numbers, passports, or payment details.
              </p>
            </div>

            <form onSubmit={handleAddMemory} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <select
                aria-label="Preference category"
                value={memCategory}
                onChange={(e) => setMemCategory(e.target.value as MemoryCategory)}
                className="sm:col-span-3 px-3 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              >
                {MEMORY_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Label (e.g. Diet)"
                maxLength={LIMITS.memoryKeyMax}
                value={memKey}
                onChange={(e) => setMemKey(e.target.value)}
                className="sm:col-span-3 px-3 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              />
              <input
                type="text"
                placeholder="Preference (e.g. Vegetarian food)"
                maxLength={LIMITS.memoryValueMax}
                value={memValue}
                onChange={(e) => setMemValue(e.target.value)}
                className="sm:col-span-4 px-3 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              />
              <button
                type="submit"
                disabled={memBusy}
                className="sm:col-span-2 px-4 py-2.5 bg-[#292722] dark:bg-[#F3EFE8] text-[#F6F0E5] dark:text-[#080807] text-xs font-semibold rounded-lg hover:opacity-90 disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
              >
                {memBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Add</span>
              </button>
            </form>

            {memError && (
              <p role="alert" className="text-xs text-red-800 dark:text-red-300">
                {memError}
              </p>
            )}

            {dataLoading ? (
              <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/60">Loading memory entries...</p>
            ) : memories.length === 0 ? (
              <p className="text-sm text-[#292722]/65 dark:text-[#F6F0E5]/65">
                No saved preferences yet. Add one above so future trip plans reflect your style.
              </p>
            ) : (
              <ul className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
                {memories.map((item) => (
                  <li key={item.id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/60">
                        {item.category} · {item.key}
                      </div>
                      <div className="text-sm mt-0.5">{item.value}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMemory(item.id)}
                      aria-label={`Delete ${item.key}`}
                      className="p-2 rounded-lg text-[#292722]/60 dark:text-[#F6F0E5]/60 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Saved Destinations & Notifications */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 text-[#9A6D2E] dark:text-[#D6AD65]" />
                <h2 className="font-serif text-2xl font-bold">{t.account.savedDestinations}</h2>
              </div>
              {dataLoading ? (
                <div className="space-y-2.5">
                  <div className="h-10 w-full rounded-xl bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
                  <div className="h-10 w-4/5 rounded-xl bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
                </div>
              ) : favorites.length === 0 ? (
                <p className="text-sm text-[#292722]/65 dark:text-[#F6F0E5]/65">
                  {t.account.noSavedDestinations}
                </p>
              ) : (
                <ul className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
                  {favorites.map((fav) => (
                    <li key={fav.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">{fav.destinationName}</div>
                        <div className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/60">{fav.region}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveFavorite(fav.id)}
                        aria-label={`Remove ${fav.destinationName}`}
                        className="p-2 rounded-lg text-[#292722]/60 dark:text-[#F6F0E5]/60 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#292722] dark:text-[#D6AD65]" />
                  <h2 className="font-serif text-2xl font-bold">Notifications</h2>
                </div>
                {notifications.some((n) => !n.read) && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              {dataLoading ? (
                <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/60">Loading alerts...</p>
              ) : notifications.length === 0 ? (
                <p className="text-sm text-[#292722]/65 dark:text-[#F6F0E5]/65">
                  No notifications right now.
                </p>
              ) : (
                <ul className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
                  {notifications.map((notif) => (
                    <li key={notif.id} className="py-3 flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65]">
                          <span>{notif.type}</span>
                          {notif.read && (
                            <span className="normal-case tracking-normal text-[#292722]/50 dark:text-[#F6F0E5]/50">
                              · Read
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-medium mt-0.5">{notif.title}</div>
                        <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-0.5">
                          {notif.message}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!notif.read && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(notif.id)}
                            aria-label={`Mark ${notif.title} as read`}
                            className="p-2 rounded-lg text-[#292722]/65 dark:text-[#F6F0E5]/65 hover:text-[#292722] dark:hover:text-[#F6D18A]"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteNotification(notif.id)}
                          aria-label={`Delete ${notif.title}`}
                          className="p-2 rounded-lg text-[#292722]/55 dark:text-[#F6F0E5]/55 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <TravelNotesSection userId={user.uid} />
        </>
      )}

      {/* Account Deletion */}
      <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 sm:p-8 space-y-4">
        <h2 className="font-serif text-2xl font-bold">Delete Account & Data</h2>
        <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 leading-relaxed max-w-xl">
          Permanently removes your profile, saved chats, saved itineraries, share links, groups, travel memory, destination bookmarks, travel notes, checklists, notifications, and login account. This cannot be undone.
        </p>

        {deleteError && (
          <p role="alert" className="text-xs text-red-800 dark:text-red-300">
            {deleteError}
          </p>
        )}

        {!confirmDeleteOpen ? (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="px-4 py-2 text-xs font-semibold text-red-800 dark:text-red-300 border border-red-700/40 dark:border-red-400/40 rounded-lg hover:bg-red-700/5 transition-colors"
          >
            Delete My Account
          </button>
        ) : (
          <div className="space-y-3 pt-1 max-w-md">
            {usesPasswordProvider && needsRecentReauth && (
              <div>
                <label htmlFor="delete-confirm-password" className="block text-xs font-medium mb-1">
                  Enter your current password to confirm deletion
                </label>
                <input
                  id="delete-confirm-password"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full px-3 py-2 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-red-700"
                />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={deleteBusy || (usesPasswordProvider && needsRecentReauth && !deletePassword.trim())}
                onClick={handleDeleteAccount}
                className="px-4 py-2 bg-red-800 text-white text-xs font-semibold rounded-lg hover:bg-red-900 disabled:opacity-60 inline-flex items-center gap-2"
              >
                {deleteBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {needsRecentReauth && !usesPasswordProvider
                    ? 'Verify & Permanently Delete'
                    : 'Confirm Permanent Deletion'}
                </span>
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setDeletePassword('');
                  setDeleteError(null);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/22"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
