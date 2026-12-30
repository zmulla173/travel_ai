import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowRight,
  Compass,
  Loader2,
  Map,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  Sun,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion, useScroll, useTransform } from 'framer-motion';
import { useAuth } from './context/AuthContext';
import { useLanguage } from './context/LanguageContext';
import { AuthModal } from './components/auth/AuthModal';
import { AssistantView } from './components/assistant/AssistantView';
import { NotificationBell } from './components/notifications/NotificationBell';
import { IntroAnimation } from './components/motion/IntroAnimation';
import { HeroLiquidGoldBackdrop } from './components/motion/HeroLiquidGoldBackdrop';
import { FeaturedDestinationCarousel } from './components/hero/FeaturedDestinationCarousel';
import { HeroHeadline } from './components/hero/HeroHeadline';
import {
  AnimatedAiInputFrame,
  EASE_LUXURY,
  MagneticButton,
  useTypingPlaceholder,
} from './components/motion/MotionPrimitives';
import { deleteChatSession, listChatSessions } from './features/chat/chatRepository';
import { getFriendlyFirestoreMessage } from './lib/firebase';
import { ChatSession } from './types/chat';
import type { AdminStudioSection } from './components/admin/AdminOverviewView';

const AccountView = lazy(() =>
  import('./components/account/AccountView').then((m) => ({ default: m.AccountView })),
);
const ExploreView = lazy(() =>
  import('./components/discovery/ExploreView').then((m) => ({ default: m.ExploreView })),
);
const PlannerView = lazy(() =>
  import('./components/planner/PlannerView').then((m) => ({ default: m.PlannerView })),
);
const SharedTripView = lazy(() =>
  import('./components/planner/SharedTripView').then((m) => ({ default: m.SharedTripView })),
);
const GroupsView = lazy(() =>
  import('./components/groups/GroupsView').then((m) => ({ default: m.GroupsView })),
);
const SafetyView = lazy(() =>
  import('./components/safety/SafetyView').then((m) => ({ default: m.SafetyView })),
);
const AdminOverviewView = lazy(() =>
  import('./components/admin/AdminOverviewView').then((m) => ({ default: m.AdminOverviewView })),
);
const AdminDestinationsView = lazy(() =>
  import('./components/admin/AdminDestinationsView').then((m) => ({
    default: m.AdminDestinationsView,
  })),
);
const AdminKnowledgeView = lazy(() =>
  import('./components/admin/AdminKnowledgeView').then((m) => ({ default: m.AdminKnowledgeView })),
);
const AdminFaqsView = lazy(() =>
  import('./components/admin/AdminFaqsView').then((m) => ({ default: m.AdminFaqsView })),
);
const AdminUsersView = lazy(() =>
  import('./components/admin/AdminUsersView').then((m) => ({ default: m.AdminUsersView })),
);
const AdminNotificationsView = lazy(() =>
  import('./components/admin/AdminNotificationsView').then((m) => ({
    default: m.AdminNotificationsView,
  })),
);

type WorkspaceTab =
  | 'chat'
  | 'explore'
  | 'planner'
  | 'groups'
  | 'safety'
  | 'about'
  | 'contact'
  | 'account'
  | 'admin';

const INFO_DIALOG_COPY: Record<string, string> = {
  Privacy:
    'Your saved chats, trips, and personal travel notes remain private to your account. Nothing uploaded to personal documents enters the global assistant knowledge base.',
  Terms:
    'Taverse AI provides informational travel planning. Budget estimates and timings must be verified against official providers before booking.',
};

function ViewFallback() {
  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-12 py-10 max-w-6xl w-full mx-auto space-y-6">
      <div className="space-y-2.5 max-w-md">
        <div className="h-3 w-28 rounded bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
        <div className="h-8 w-64 rounded-lg bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 overflow-hidden"
          >
            <div className="aspect-[4/3] bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
            <div className="p-5 space-y-2.5">
              <div className="h-3 w-24 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
              <div className="h-5 w-40 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
              <div className="h-3 w-full rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const { user, profile, isGuest, isVerified, isAdmin } = useAuth();
  const { t } = useLanguage();
  const canPersist = Boolean(user && isVerified && profile);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('taverse-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });
  const [themeWave, setThemeWave] = useState<{
    x: number;
    y: number;
    maxRadius: number;
    targetDark: boolean;
    mode: 'view-transition' | 'fallback';
  } | null>(null);
  const themeTransitionLockRef = useRef(false);
  const themeTransitionTimerRef = useRef<number | null>(null);

  const [viewMode, setViewMode] = useState<'hero' | 'workspace'>('hero');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [adminSection, setAdminSection] = useState<AdminStudioSection>('overview');
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [heroInput, setHeroInput] = useState('');
  const [heroInputFocused, setHeroInputFocused] = useState(false);
  const [heroScrolled, setHeroScrolled] = useState(false);
  const [queuedChatPrompt, setQueuedChatPrompt] = useState('');
  const [autoSubmitHeroPrompt, setAutoSubmitHeroPrompt] = useState(false);
  const [plannerDestination, setPlannerDestination] = useState('');

  const { scrollY } = useScroll();
  const heroImageY = useTransform(scrollY, [0, 420], [0, -24]);
  const heroPhrases = React.useMemo(
    () => [t.hero.askPlaceholder, ...t.chat.suggestionChips.map((c) => c.label)],
    [t.hero.askPlaceholder, t.chat.suggestionChips],
  );
  const heroTypingPlaceholder = useTypingPlaceholder(
    heroPhrases,
    viewMode === 'hero' && !heroInput && !heroInputFocused,
  );

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [newChatNonce, setNewChatNonce] = useState(0);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'register'>('signin');
  const [infoDialogTopic, setInfoDialogTopic] = useState<string | null>(null);
  const [contactSubmitted, setContactSubmitted] = useState(false);

  const [shareToken, setShareToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('share');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (viewMode !== 'hero') {
      setHeroScrolled(false);
      return;
    }
    const onScroll = () => {
      setHeroScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [viewMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('taverse-theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  useEffect(() => {
    return () => {
      if (themeTransitionTimerRef.current !== null) {
        window.clearTimeout(themeTransitionTimerRef.current);
      }
      document.documentElement.classList.remove('taverse-theme-switching');
    };
  }, []);

  const handleToggleTheme = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (themeTransitionLockRef.current) return;

      const nextDark = !darkMode;
      const rect = event.currentTarget.getBoundingClientRect();
      const hasPointerCoords =
        event.detail > 0 && (event.clientX > 0 || event.clientY > 0);
      const x = hasPointerCoords ? event.clientX : rect.left + rect.width / 2;
      const y = hasPointerCoords ? event.clientY : rect.top + rect.height / 2;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      const prefersReducedMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      if (prefersReducedMotion) {
        document.documentElement.classList.toggle('dark', nextDark);
        setDarkMode(nextDark);
        return;
      }

      const DURATION_MS = 1600;
      const EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';

      type ViewTransitionDoc = Document & {
        startViewTransition?: (update: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      };
      const startViewTransition = (
        document as ViewTransitionDoc
      ).startViewTransition?.bind(document);

      const cleanupTransition = () => {
        if (themeTransitionTimerRef.current !== null) {
          window.clearTimeout(themeTransitionTimerRef.current);
          themeTransitionTimerRef.current = null;
        }
        document.documentElement.classList.remove('taverse-theme-switching');
        setThemeWave(null);
        themeTransitionLockRef.current = false;
      };

      if (startViewTransition) {
        themeTransitionLockRef.current = true;
        document.documentElement.classList.add('taverse-theme-switching');
        themeTransitionTimerRef.current = window.setTimeout(
          cleanupTransition,
          DURATION_MS + 250,
        );

        try {
          const transition = startViewTransition(() => {
            flushSync(() => {
              document.documentElement.classList.toggle('dark', nextDark);
              setDarkMode(nextDark);
              setThemeWave({
                x,
                y,
                maxRadius,
                targetDark: nextDark,
                mode: 'view-transition',
              });
            });
          });

          transition.ready
            .then(() => {
              document.documentElement.animate(
                {
                  clipPath: [
                    `circle(0px at ${x}px ${y}px)`,
                    `circle(${maxRadius}px at ${x}px ${y}px)`,
                  ],
                },
                {
                  duration: DURATION_MS,
                  easing: EASING,
                  pseudoElement: '::view-transition-new(root)',
                  fill: 'forwards',
                },
              );
            })
            .catch(() => {
              // Ignore aborted transitions
            });

          transition.finished.finally(cleanupTransition);
        } catch {
          document.documentElement.classList.toggle('dark', nextDark);
          setDarkMode(nextDark);
          cleanupTransition();
        }
        return;
      }

      themeTransitionLockRef.current = true;
      document.documentElement.classList.toggle('dark', nextDark);
      setDarkMode(nextDark);
      setThemeWave({
        x,
        y,
        maxRadius,
        targetDark: nextDark,
        mode: 'fallback',
      });
      themeTransitionTimerRef.current = window.setTimeout(
        cleanupTransition,
        DURATION_MS,
      );
    },
    [darkMode],
  );

  useEffect(() => {
    if (!mobileDrawerOpen && !infoDialogTopic) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileDrawerOpen(false);
        setInfoDialogTopic(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen, infoDialogTopic]);

  useEffect(() => {
    if (!canPersist || !user) {
      setSessions([]);
      setActiveChatId(null);
      setSessionsError(null);
      return;
    }
    let active = true;
    setLoadingSessions(true);
    setSessionsError(null);
    listChatSessions(user.uid)
      .then((list) => {
        if (active) setSessions(list);
      })
      .catch((error) => {
        if (active) setSessionsError(getFriendlyFirestoreMessage(error));
      })
      .finally(() => {
        if (active) setLoadingSessions(false);
      });
    return () => {
      active = false;
    };
  }, [canPersist, user]);

  const openAuth = useCallback((mode: 'signin' | 'register' = 'signin') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const enterWorkspaceTab = useCallback((tab: WorkspaceTab) => {
    setActiveTab(tab);
    setViewMode('workspace');
    setMobileDrawerOpen(false);
  }, []);

  const openChatWithPrompt = useCallback((prompt: string, autoSubmit = false) => {
    const clean = prompt.trim();
    if (clean) {
      setActiveChatId(null);
      setNewChatNonce((n) => n + 1);
      setQueuedChatPrompt(clean);
      setAutoSubmitHeroPrompt(autoSubmit);
    }
    setActiveTab('chat');
    setViewMode('workspace');
    setMobileDrawerOpen(false);
  }, []);

  const openPlannerWithDestination = useCallback((dest: string) => {
    setPlannerDestination(dest);
    setActiveTab('planner');
    setViewMode('workspace');
    setMobileDrawerOpen(false);
  }, []);

  const handleStartNewChat = useCallback(() => {
    setActiveChatId(null);
    setNewChatNonce((n) => n + 1);
    setActiveTab('chat');
    setViewMode('workspace');
    setMobileDrawerOpen(false);
  }, []);

  const handleSelectSession = useCallback((sessionId: string) => {
    setActiveChatId(sessionId);
    setActiveTab('chat');
    setViewMode('workspace');
    setMobileDrawerOpen(false);
  }, []);

  const handleDeleteSession = useCallback(
    async (chatId: string) => {
      if (!user) return;
      setSessionsError(null);
      try {
        await deleteChatSession(user.uid, chatId);
        setSessions((prev) => prev.filter((s) => s.id !== chatId));
        if (activeChatId === chatId) {
          handleStartNewChat();
        }
      } catch (error) {
        setSessionsError(getFriendlyFirestoreMessage(error));
      }
    },
    [activeChatId, handleStartNewChat, user],
  );

  const handleExitShare = () => {
    setShareToken(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('share');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors
    }
    setViewMode('hero');
  };

  if (shareToken) {
    return (
      <div className="min-h-screen bg-[#FCFCFA] dark:bg-[#080807] text-[#18181B] dark:text-[#F3EFE8] flex flex-col font-sans">
        <Suspense fallback={<ViewFallback />}>
          <SharedTripView token={shareToken} onExitShare={handleExitShare} />
        </Suspense>
      </div>
    );
  }

  const localizedTabLabels: Record<WorkspaceTab, string> = {
    chat: t.nav.chat,
    explore: t.nav.explore,
    planner: t.nav.planner,
    groups: t.nav.groups,
    safety: t.nav.safety,
    about: t.nav.about,
    contact: t.nav.contact,
    account: t.nav.account,
    admin: t.nav.admin,
  };

  const toolItems: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'chat', label: t.nav.chat, icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'explore', label: t.nav.explore, icon: <Compass className="w-4 h-4" /> },
    { id: 'planner', label: t.nav.planner, icon: <Map className="w-4 h-4" /> },
    { id: 'groups', label: t.nav.groups, icon: <Users className="w-4 h-4" /> },
    { id: 'safety', label: t.nav.safety, icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full">
      <div className="h-14 px-3 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => {
            setViewMode('hero');
            setMobileDrawerOpen(false);
          }}
          className="inline-flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/8 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
        >
          <span className="w-7 h-7 rounded-lg bg-[#18181B] dark:bg-[#D6AD65] text-white dark:text-[#080807] inline-flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </span>
          <span className="font-semibold text-sm tracking-tight text-[#18181B] dark:text-[#F3EFE8] whitespace-nowrap">
            Taverse AI
          </span>
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-[#52525B] dark:text-[#A6A19A] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setDesktopSidebarOpen(false)}
            aria-label="Collapse sidebar"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#52525B] dark:text-[#A6A19A] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="px-3 pb-3">
        <MagneticButton
          type="button"
          onClick={handleStartNewChat}
          className="w-full h-10 px-3 rounded-full bg-[#18181B] dark:bg-[#F3EFE8] hover:dark:bg-[#F6D18A] text-white dark:text-[#080807] text-xs font-semibold inline-flex items-center justify-between shadow-xs dark:shadow-[0_0_20px_-10px_rgba(246,209,138,0.5)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
        >
          <span>{t.common.newChat}</span>
          <SquarePen className="w-3.5 h-3.5" />
        </MagneticButton>
      </div>

      <nav aria-label="Travel tools" className="px-2 space-y-0.5">
        {toolItems.map((item) => {
          const isCurrent = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => enterWorkspaceTab(item.id)}
              className={`group/nav relative w-full h-9 px-2.5 rounded-xl text-xs font-medium flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65] ${
                isCurrent
                  ? 'text-[#18181B] dark:text-[#F3EFE8]'
                  : 'text-[#52525B] dark:text-[#A6A19A] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/8 hover:text-[#18181B] dark:hover:text-[#F6D18A]'
              }`}
            >
              {isCurrent && (
                <motion.span
                  layoutId={isMobile ? 'sidebar-active-pill-mobile' : 'sidebar-active-pill'}
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-white dark:bg-[#161411]/90 border border-[#18181B]/10 dark:border-[#D6AD65]/35 shadow-2xs"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                <span className="shrink-0 transition-transform duration-200 group-hover/nav:scale-110 group-hover/nav:text-[#9A6D2E] dark:group-hover/nav:text-[#D6AD65]">
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </span>
              {isCurrent && (
                <span
                  aria-hidden="true"
                  className="relative z-10 w-1.5 h-1.5 rounded-full bg-[#C5A46D] shrink-0"
                />
              )}
            </button>
          );
        })}

        {isVerified && isAdmin && (
          <button
            type="button"
            aria-current={activeTab === 'admin' ? 'page' : undefined}
            onClick={() => {
              setAdminSection('overview');
              enterWorkspaceTab('admin');
            }}
            className={`group/nav relative w-full h-9 px-2.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] ${
              activeTab === 'admin'
                ? 'text-[#18181B] dark:text-[#F3EFE8]'
                : 'text-[#52525B] dark:text-[#A6A19A] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/8 hover:text-[#18181B] dark:hover:text-[#F3EFE8]'
            }`}
          >
            {activeTab === 'admin' && (
              <motion.span
                layoutId={isMobile ? 'sidebar-active-pill-mobile' : 'sidebar-active-pill'}
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-white dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 shadow-2xs"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
              <SlidersHorizontal className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover/nav:scale-110 group-hover/nav:text-[#9A6D2E] dark:group-hover/nav:text-[#C5A46D]" />
              <span className="truncate">Admin studio</span>
            </span>
            {activeTab === 'admin' && (
              <span
                aria-hidden="true"
                className="relative z-10 w-1.5 h-1.5 rounded-full bg-[#C5A46D] shrink-0"
              />
            )}
          </button>
        )}
      </nav>

      {/* Saved Chat History */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 mt-5 space-y-1">
        <div className="px-2.5 pb-1 text-xs font-medium text-[#71717A]">{t.common.recentChats}</div>

        {!canPersist ? (
          <div className="mx-1 p-3 rounded-lg bg-white/70 dark:bg-[#11100E]/72 border border-[#18181B]/8 dark:border-[#D6AD65]/14 text-xs text-[#52525B] dark:text-[#A6A19A] space-y-2 leading-relaxed">
            <p>
              {isGuest
                ? 'Guest chats stay only for this browser session.'
                : 'Sign in with a verified account to save conversation history.'}
            </p>
            <button
              type="button"
              onClick={() => openAuth(user ? 'register' : 'signin')}
              className="font-medium text-[#9A6D2E] dark:text-[#D6AD65] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
            >
              {user ? 'Create verified account' : t.common.signIn}
            </button>
          </div>
        ) : loadingSessions ? (
          <div className="flex items-center gap-2 px-2.5 py-2 text-xs text-[#71717A]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{t.common.loading}</span>
          </div>
        ) : sessions.length === 0 ? (
          <p className="px-2.5 py-1.5 text-xs text-[#71717A]">{t.common.noSavedChats}</p>
        ) : (
          sessions.map((session) => {
            const isSelected = activeTab === 'chat' && activeChatId === session.id;
            return (
              <div
                key={session.id}
                className={`group h-9 flex items-center gap-1 rounded-lg px-2.5 transition-colors ${
                  isSelected
                    ? 'bg-white dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 text-[#18181B] dark:text-[#F3EFE8]'
                    : 'text-[#52525B] dark:text-[#A6A19A] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/8 border border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectSession(session.id)}
                  className="flex-1 text-left text-xs truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded py-1"
                >
                  {session.title}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSession(session.id)}
                  aria-label={`Delete conversation ${session.title}`}
                  className="p-1 text-[#71717A] hover:text-red-700 dark:hover:text-red-400 opacity-70 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}

        {sessionsError && (
          <p role="alert" className="px-2.5 pt-1 text-xs text-red-700 dark:text-red-400">
            {sessionsError}
          </p>
        )}
      </div>

      {/* Rail Footer */}
      <div className="p-2.5 border-t border-[#18181B]/8 dark:border-[#D6AD65]/14 space-y-1 shrink-0">
        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label={darkMode ? t.common.lightMode : t.common.darkMode}
          className="w-full h-10 px-2.5 rounded-lg text-xs font-medium text-[#52525B] dark:text-[#A6A19A] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/8 hover:text-[#18181B] dark:hover:text-[#F3EFE8] flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{darkMode ? t.common.lightMode : t.common.darkMode}</span>
        </button>

        <button
          type="button"
          onClick={() => (user ? enterWorkspaceTab('account') : openAuth('signin'))}
          className="w-full h-10 px-2.5 rounded-lg text-xs font-medium text-[#18181B] dark:text-[#F3EFE8] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/8 flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
        >
          <UserIcon className="w-4 h-4 shrink-0 text-[#52525B] dark:text-[#A6A19A]" />
          <span className="truncate">
            {user ? profile?.displayName || (isGuest ? t.common.guestSession : t.nav.account) : t.common.signIn}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <IntroAnimation />
      <div className="min-h-screen bg-[#FCFCFA] dark:bg-[#080807] text-[#18181B] dark:text-[#F3EFE8] font-sans selection:bg-[#D6AD65] selection:text-[#080807]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#18181B] focus:text-white focus:text-xs focus:font-medium"
        >
          Skip to main content
        </a>

        <AnimatePresence mode="wait">
          {viewMode === 'hero' ? (
            <motion.div
              key="hero-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: EASE_LUXURY }}
              className="relative min-h-screen flex flex-col bg-[#FCFCFA] dark:bg-[#080807] overflow-x-clip"
            >
              <HeroLiquidGoldBackdrop />

              {/* Top Bar Contract: Wordmark — 5 nav links — 1 primary action */}
              <header
                className={`sticky top-0 z-30 w-full transition-all duration-300 ${
                  heroScrolled
                    ? 'bg-[#FCFCFA]/78 dark:bg-[#080807]/68 backdrop-blur-md border-b border-[#18181B]/10 dark:border-[#D6AD65]/22 shadow-[0_6px_28px_-18px_rgba(8,8,7,0.55)]'
                    : 'bg-transparent border-b border-[#18181B]/8 dark:border-[#D6AD65]/16'
                }`}
              >
                <div className="px-6 lg:px-10 h-16 flex items-center justify-between gap-8 max-w-7xl w-full mx-auto">
                  <button
                    type="button"
                    onClick={() => setViewMode('hero')}
                    className="group inline-flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65] rounded-lg"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[#18181B] dark:bg-[#D6AD65] text-white dark:text-[#080807] inline-flex items-center justify-center transition-transform duration-300 group-hover:rotate-12 group-hover:scale-105 shadow-xs">
                      <Compass className="w-4 h-4" />
                    </span>
                    <span className="font-semibold text-base tracking-tight whitespace-nowrap text-[#18181B] dark:text-[#F3EFE8]">
                      Taverse AI
                    </span>
                  </button>

                  <nav
                    aria-label="Primary navigation"
                    className="hidden md:flex items-center gap-1.5 text-sm text-[#52525B] dark:text-[#A6A19A]"
                  >
                    {[
                      { id: 'chat' as const, label: t.nav.chat },
                      { id: 'explore' as const, label: t.nav.explore },
                      { id: 'planner' as const, label: t.nav.planner },
                      { id: 'groups' as const, label: t.nav.groups },
                      { id: 'safety' as const, label: t.nav.safety },
                    ].map((navItem) => {
                      const isCurrent = activeTab === navItem.id;
                      return (
                        <button
                          key={navItem.id}
                          type="button"
                          onClick={() => enterWorkspaceTab(navItem.id)}
                          className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65] ${
                            isCurrent
                              ? 'text-[#18181B] dark:text-[#F3EFE8]'
                              : 'hover:text-[#9A6D2E] dark:hover:text-[#F6D18A]'
                          }`}
                        >
                          {isCurrent && (
                            <motion.span
                              layoutId="top-nav-active-pill"
                              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-full bg-[#18181B]/6 dark:bg-[#11100E]/75 border border-[#18181B]/12 dark:border-[#D6AD65]/35"
                            />
                          )}
                          <span className="relative z-10">{navItem.label}</span>
                        </button>
                      );
                    })}
                  </nav>

                  <div className="flex items-center gap-2 shrink-0">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      whileHover={{ rotate: 12 }}
                      transition={{ duration: 0.2, ease: EASE_LUXURY }}
                      onClick={handleToggleTheme}
                      aria-label={darkMode ? t.common.lightMode : t.common.darkMode}
                      className="w-10 h-10 rounded-full border border-[#18181B]/12 dark:border-[#D6AD65]/22 bg-transparent dark:bg-[#11100E]/60 inline-flex items-center justify-center text-[#52525B] dark:text-[#A6A19A] hover:text-[#9A6D2E] dark:hover:text-[#F6D18A] hover:border-[#9A6D2E]/50 dark:hover:border-[#D6AD65]/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                    >
                      {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    </motion.button>

                    <MagneticButton
                      type="button"
                      onClick={() => (user ? enterWorkspaceTab('account') : openAuth('signin'))}
                      className="px-4 h-10 rounded-full bg-[#18181B] dark:bg-[#F3EFE8] text-white dark:text-[#080807] text-xs font-medium hover:opacity-95 shadow-xs transition-opacity whitespace-nowrap shrink-0 inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                    >
                      <UserIcon className="w-3.5 h-3.5" />
                      <span className="max-w-[110px] truncate">
                        {user ? profile?.displayName || (isGuest ? t.common.guest : t.nav.account) : t.common.signIn}
                      </span>
                    </MagneticButton>
                  </div>
                </div>
              </header>

              {/* Short Welcome Hero */}
              <main
                id="main-content"
                tabIndex={-1}
                className="relative z-10 flex-1 flex flex-col justify-center max-w-7xl w-full mx-auto px-6 lg:px-10 py-10 lg:py-14 focus:outline-none"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center w-full">
                  <div className="lg:col-span-6 space-y-6">
                    <motion.p
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.42, ease: EASE_LUXURY }}
                      className="text-xs font-medium text-[#9A6D2E] dark:text-[#D6AD65] inline-flex items-center gap-2 tracking-wide"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#D6AD65] shadow-[0_0_8px_rgba(214,173,101,0.65)]"
                        aria-hidden="true"
                      />
                      <span>{t.hero.badge}</span>
                    </motion.p>

                    <HeroHeadline
                      text={t.hero.headline}
                      className="font-serif font-semibold text-4xl sm:text-5xl lg:text-[58px] tracking-[-0.02em] leading-[1.06] text-balance text-[#18181B] dark:text-[#F3EFE8]"
                    />

                    <motion.p
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.48, delay: 0.14, ease: EASE_LUXURY }}
                      className="text-[15px] sm:text-base text-[#52525B] dark:text-[#A6A19A] leading-relaxed max-w-lg"
                    >
                      {t.hero.subtitle}
                    </motion.p>

                    <motion.div
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.48, delay: 0.22, ease: EASE_LUXURY }}
                      className="pt-1"
                    >
                      <AnimatedAiInputFrame
                        focused={heroInputFocused}
                        className="rounded-2xl max-w-xl"
                        surfaceClassName="bg-white/95 dark:bg-[#11100E]/82 backdrop-blur-md border border-[#18181B]/10 dark:border-[#D6AD65]/25"
                        haloClassName="from-[#D6AD65]/18 via-[#9A6D2E]/10 to-[#F6D18A]/18"
                      >
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (heroInput.trim()) {
                              openChatWithPrompt(heroInput, true);
                            } else {
                              enterWorkspaceTab('chat');
                            }
                          }}
                          className="rounded-2xl p-2 pl-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                        >
                          <div className="flex items-center flex-1 gap-2 min-w-0">
                            <Sparkles
                              className="w-4 h-4 text-[#9A6D2E] dark:text-[#D6AD65] shrink-0"
                              aria-hidden="true"
                            />
                            <label htmlFor="hero-trip-prompt" className="sr-only">
                              {t.hero.askPlaceholder}
                            </label>
                            <input
                              id="hero-trip-prompt"
                              type="text"
                              maxLength={500}
                              value={heroInput}
                              onFocus={() => setHeroInputFocused(true)}
                              onBlur={() => setHeroInputFocused(false)}
                              onChange={(e) => setHeroInput(e.target.value)}
                              placeholder={heroTypingPlaceholder || t.hero.askPlaceholder}
                              className="flex-1 min-w-0 bg-transparent px-1 py-2.5 text-sm text-[#18181B] dark:text-[#F3EFE8] placeholder:text-[#71717A] dark:placeholder:text-[#A6A19A]/70 focus:outline-none"
                            />
                          </div>
                          <MagneticButton
                            type="submit"
                            className="group/send min-h-[44px] px-5 py-2.5 rounded-full bg-[#18181B] dark:bg-[#F3EFE8] hover:dark:bg-[#F6D18A] text-white dark:text-[#080807] text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-xs dark:shadow-[0_0_22px_-8px_rgba(246,209,138,0.55)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                          >
                            <span>{t.hero.askCta}</span>
                            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover/send:translate-x-0.5" />
                          </MagneticButton>
                        </form>
                      </AnimatedAiInputFrame>
                    </motion.div>

                    <motion.div
                      initial="hidden"
                      animate="visible"
                      variants={{
                        hidden: {},
                        visible: { transition: { staggerChildren: 0.06, delayChildren: 0.28 } },
                      }}
                      className="flex flex-wrap items-center gap-2.5"
                    >
                      {t.chat.suggestionChips.slice(0, 3).map((item) => (
                        <motion.button
                          key={item.label}
                          type="button"
                          variants={{
                            hidden: { opacity: 0, y: 8 },
                            visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_LUXURY } },
                          }}
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() => openChatWithPrompt(item.prompt, true)}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#F4F3EF]/85 dark:bg-[#11100E]/70 backdrop-blur-sm border border-[#18181B]/10 dark:border-[#D6AD65]/24 text-xs text-[#52525B] dark:text-[#C8C2B8] hover:text-[#18181B] dark:hover:text-[#F6D18A] hover:border-[#9A6D2E]/65 dark:hover:border-[#D6AD65]/65 dark:hover:shadow-[0_0_16px_-8px_rgba(214,173,101,0.5)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                        >
                          {item.label}
                        </motion.button>
                      ))}
                    </motion.div>

                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.45, delay: 0.36 }}
                      className="flex flex-wrap items-center gap-3.5 pt-2 text-xs text-[#71717A] dark:text-[#A6A19A]"
                    >
                      <button
                        type="button"
                        onClick={() => enterWorkspaceTab('chat')}
                        className="px-3.5 py-1.5 rounded-full bg-[#18181B]/5 dark:bg-[#11100E]/70 border border-[#18181B]/10 dark:border-[#D6AD65]/22 font-medium text-[#18181B] dark:text-[#F3EFE8] hover:border-[#9A6D2E]/60 dark:hover:border-[#D6AD65]/55 hover:text-[#9A6D2E] dark:hover:text-[#F6D18A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                      >
                        {t.hero.openWorkspace}
                      </button>
                      <span
                        className="w-1 h-1 rounded-full bg-[#9A6D2E]/60 dark:bg-[#D6AD65]/70"
                        aria-hidden="true"
                      />
                      <span>{t.hero.footerNote}</span>
                    </motion.div>
                  </div>

                  <motion.div
                    initial={{ opacity: 0, y: 18, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.56, delay: 0.16, ease: EASE_LUXURY }}
                    style={{ y: heroImageY }}
                    className="lg:col-span-6"
                  >
                    <FeaturedDestinationCarousel
                      defaultRegionLabel={t.hero.featuredRegion}
                      defaultTitle={t.hero.featuredTitle}
                      draftItineraryLabel={t.hero.draftItinerary}
                      onDraftItinerary={openPlannerWithDestination}
                    />
                  </motion.div>
                </div>

                {/* Minimal Scroll-to-Explore Indicator */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, delay: 0.55 }}
                  aria-hidden="true"
                  className="hidden lg:flex items-center gap-3 mt-10 text-[11px] text-[#71717A] dark:text-[#A6A19A]/75 select-none"
                >
                  <span className="relative w-4 h-7 rounded-full border border-[#71717A]/45 dark:border-[#D6AD65]/40 inline-flex justify-center pt-1.5">
                    <span className="w-1 h-1 rounded-full bg-[#9A6D2E] dark:bg-[#D6AD65] taverse-scroll-dot" />
                  </span>
                  <span className="tracking-wide">Scroll to explore</span>
                </motion.div>
              </main>

          {/* Quiet Footer */}
          <footer className="relative z-10 border-t border-[#18181B]/8 dark:border-[#D6AD65]/12 px-6 lg:px-10 py-5 max-w-7xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#71717A] dark:text-[#A6A19A]">
            <div>© 2026 Taverse AI</div>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => enterWorkspaceTab('about')}
                className="hover:text-[#18181B] dark:hover:text-[#F3EFE8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
              >
                About
              </button>
              <button
                type="button"
                onClick={() => enterWorkspaceTab('contact')}
                className="hover:text-[#18181B] dark:hover:text-[#F3EFE8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
              >
                Contact
              </button>
              <button
                type="button"
                onClick={() => setInfoDialogTopic('Privacy')}
                className="hover:text-[#18181B] dark:hover:text-[#F3EFE8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => setInfoDialogTopic('Terms')}
                className="hover:text-[#18181B] dark:hover:text-[#F3EFE8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
              >
                Terms
              </button>
              {isVerified && isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setAdminSection('overview');
                    enterWorkspaceTab('admin');
                  }}
                  className="font-medium text-[#9A6D2E] dark:text-[#D6AD65] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
                >
                  Admin studio
                </button>
              )}
            </div>
          </footer>
            </motion.div>
          ) : (
            /* Full-Viewport ChatGPT Workspace Shell */
            <motion.div
              key="workspace-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE_LUXURY }}
              className="relative h-dvh flex overflow-hidden bg-[#FCFCFA] dark:bg-[#080807]"
            >
              <HeroLiquidGoldBackdrop variant="workspace" />

              <AnimatePresence initial={false}>
                {desktopSidebarOpen && (
                  <motion.aside
                    key="desktop-sidebar"
                    aria-label="Workspace sidebar"
                    initial={{ width: 0, opacity: 0 }}
                    animate={{ width: 260, opacity: 1 }}
                    exit={{ width: 0, opacity: 0 }}
                    transition={{ duration: 0.24, ease: EASE_LUXURY }}
                    className="relative z-10 hidden lg:flex shrink-0 flex-col overflow-hidden bg-[#F4F3EF]/72 dark:bg-[#0B0A08]/64 backdrop-blur-xl border-r border-[#18181B]/8 dark:border-[#D6AD65]/18"
                  >
                    <div className="w-[260px] h-full flex flex-col">
                      {renderSidebarContent(false)}
                    </div>
                  </motion.aside>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {mobileDrawerOpen && (
                  <div className="lg:hidden fixed inset-0 z-50 flex">
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      onClick={() => setMobileDrawerOpen(false)}
                      aria-hidden="true"
                      className="fixed inset-0 bg-black/60 backdrop-blur-xs"
                    />
                    <motion.aside
                      id="mobile-workspace-drawer"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Workspace navigation"
                      initial={{ x: '-100%' }}
                      animate={{ x: 0 }}
                      exit={{ x: '-100%' }}
                      transition={{ duration: 0.26, ease: EASE_LUXURY }}
                      className="relative z-10 w-[280px] max-w-[85vw] h-full bg-[#F4F3EF] dark:bg-[#0B0A08]/95 backdrop-blur-xl border-r border-[#18181B]/10 dark:border-[#D6AD65]/22 flex flex-col shadow-2xl"
                    >
                      {renderSidebarContent(true)}
                    </motion.aside>
                  </div>
                )}
              </AnimatePresence>

          {/* Main Column */}
          <div className="relative z-10 flex-1 flex flex-col min-w-0 h-full">
            <header className="h-14 shrink-0 px-4 sm:px-6 border-b border-[#18181B]/8 dark:border-[#D6AD65]/18 bg-[#FCFCFA]/74 dark:bg-[#080807]/60 backdrop-blur-xl flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  aria-label="Open menu"
                  aria-expanded={mobileDrawerOpen}
                  aria-controls="mobile-workspace-drawer"
                  className="lg:hidden w-11 h-11 -ml-2 rounded-lg inline-flex items-center justify-center text-[#52525B] dark:text-[#A6A19A] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                >
                  <Menu className="w-5 h-5" />
                </button>

                {!desktopSidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setDesktopSidebarOpen(true)}
                    aria-label="Expand sidebar"
                    className="hidden lg:inline-flex w-9 h-9 rounded-lg items-center justify-center text-[#52525B] dark:text-[#A6A19A] hover:bg-[#18181B]/5 dark:hover:bg-[#D6AD65]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                  >
                    <PanelLeftOpen className="w-4 h-4" />
                  </button>
                )}

                <span className="text-sm font-medium text-[#18181B] dark:text-[#F3EFE8] truncate">
                  {localizedTabLabels[activeTab]}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <NotificationBell onOpenAccount={() => enterWorkspaceTab('account')} />

                <button
                  type="button"
                  onClick={() => setViewMode('hero')}
                  className="hidden sm:inline-flex px-3.5 h-9 rounded-full border border-[#18181B]/10 dark:border-[#D6AD65]/22 bg-transparent dark:bg-[#11100E]/60 text-xs font-medium text-[#52525B] dark:text-[#C8C2B8] hover:text-[#18181B] dark:hover:text-[#F6D18A] hover:border-[#9A6D2E]/60 dark:hover:border-[#D6AD65]/55 items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                >
                  {t.nav.overview}
                </button>

                <button
                  type="button"
                  onClick={() => (user ? enterWorkspaceTab('account') : openAuth('signin'))}
                  className="px-4 h-9 rounded-full bg-[#18181B] dark:bg-[#F3EFE8] hover:dark:bg-[#F6D18A] text-white dark:text-[#080807] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span className="max-w-[96px] truncate">
                    {user ? profile?.displayName || (isGuest ? t.common.guest : t.nav.account) : t.common.signIn}
                  </span>
                </button>
              </div>
            </header>

            <main
              id="main-content"
              tabIndex={-1}
              className="flex-1 min-h-0 flex flex-col overflow-y-auto focus:outline-none"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_LUXURY }}
                  className="flex-1 min-h-0 flex flex-col"
                >
                  {activeTab === 'chat' && (
                    <AssistantView
                      activeChatId={activeChatId}
                      newChatNonce={newChatNonce}
                      sessions={sessions}
                      initialPrompt={queuedChatPrompt}
                      autoSubmitInitialPrompt={autoSubmitHeroPrompt}
                      onConsumeInitialPrompt={() => {
                        setQueuedChatPrompt('');
                        setAutoSubmitHeroPrompt(false);
                      }}
                      onSelectChatId={setActiveChatId}
                      onSessionCreated={(created) => setSessions((prev) => [created, ...prev])}
                      onOpenPlanner={(dest) => openPlannerWithDestination(dest)}
                      onOpenAuth={openAuth}
                    />
                  )}

                  {activeTab !== 'chat' && (
                    <Suspense fallback={<ViewFallback />}>
                  {activeTab === 'explore' && (
                    <ExploreView
                      onPlanTrip={openPlannerWithDestination}
                      onOpenAuth={openAuth}
                      onOpenAdminDestinations={() => {
                        setAdminSection('destinations');
                        enterWorkspaceTab('admin');
                      }}
                    />
                  )}

                  {activeTab === 'planner' && (
                    <PlannerView
                      initialDestination={plannerDestination}
                      onConsumeInitialDestination={() => setPlannerDestination('')}
                      onOpenAuth={openAuth}
                    />
                  )}

                  {activeTab === 'groups' && <GroupsView onOpenAuth={openAuth} />}

                  {activeTab === 'safety' && (
                    <SafetyView
                      onOpenAuth={openAuth}
                      onOpenAccount={() => enterWorkspaceTab('account')}
                    />
                  )}

                  {activeTab === 'account' && (
                    <AccountView
                      onOpenAuth={openAuth}
                      onOpenAdmin={() => {
                        setAdminSection('overview');
                        enterWorkspaceTab('admin');
                      }}
                    />
                  )}

                  {activeTab === 'admin' && (
                    <div>
                      {isVerified && isAdmin && (
                        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-8 flex flex-wrap items-center gap-2 border-b border-[#18181B]/10 dark:border-[#D6AD65]/18 pb-4">
                          {(
                            [
                              { id: 'overview', label: 'Overview' },
                              { id: 'destinations', label: 'Destinations' },
                              { id: 'knowledge', label: 'Knowledge base' },
                              { id: 'faqs', label: 'FAQs' },
                              { id: 'users', label: 'Users' },
                              { id: 'notifications', label: 'Notifications' },
                            ] as Array<{ id: AdminStudioSection; label: string }>
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setAdminSection(tab.id)}
                              className={`relative px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] ${
                                adminSection === tab.id
                                  ? 'text-white dark:text-[#080807] border-transparent'
                                  : 'bg-white dark:bg-[#11100E]/86 text-[#52525B] dark:text-[#A6A19A] border-[#18181B]/10 dark:border-[#D6AD65]/18 hover:border-[#9A6D2E]'
                              }`}
                            >
                              {adminSection === tab.id && (
                                <motion.span
                                  layoutId="admin-studio-tab-pill"
                                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                                  aria-hidden="true"
                                  className="absolute inset-0 rounded-lg bg-[#18181B] dark:bg-[#F3EFE8]"
                                />
                              )}
                              <span className="relative z-10">{tab.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {adminSection === 'overview' ? (
                        <AdminOverviewView onNavigateSection={setAdminSection} />
                      ) : adminSection === 'destinations' ? (
                        <AdminDestinationsView />
                      ) : adminSection === 'knowledge' ? (
                        <AdminKnowledgeView />
                      ) : adminSection === 'faqs' ? (
                        <AdminFaqsView />
                      ) : adminSection === 'users' ? (
                        <AdminUsersView
                          onOpenNotifications={() => setAdminSection('notifications')}
                        />
                      ) : (
                        <AdminNotificationsView />
                      )}
                    </div>
                  )}

                  {activeTab === 'about' && (
                    <div className="px-6 lg:px-10 py-12 max-w-3xl mx-auto space-y-6">
                      <div className="space-y-2">
                        <h1 className="font-serif text-3xl sm:text-4xl font-semibold">
                          About Taverse AI
                        </h1>
                        <p className="text-sm text-[#52525B] dark:text-[#A6A19A]">
                          Empowering travellers with honest estimates and conversational trip curation.
                        </p>
                      </div>

                      <div className="bg-white dark:bg-[#11100E]/86 rounded-2xl border border-[#18181B]/10 dark:border-[#D6AD65]/18 p-6 sm:p-8 space-y-5">
                        <p className="text-sm text-[#52525B] dark:text-[#A6A19A] leading-relaxed">
                          Taverse AI separates creative itinerary drafting from financial arithmetic. Calculations run deterministically in the application, prices stay clearly labelled as estimated or verified, and personal notes or documents remain private to your account.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="p-4 rounded-xl bg-[#F4F3EF] dark:bg-[#080807] border border-[#18181B]/8 dark:border-[#D6AD65]/14">
                            <h2 className="font-semibold text-sm mb-1">India first and worldwide</h2>
                            <p className="text-xs text-[#52525B] dark:text-[#A6A19A]">
                              Regional depth across seven Indian languages alongside international routes.
                            </p>
                          </div>
                          <div className="p-4 rounded-xl bg-[#F4F3EF] dark:bg-[#080807] border border-[#18181B]/8 dark:border-[#D6AD65]/14">
                            <h2 className="font-semibold text-sm mb-1">Private by default</h2>
                            <p className="text-xs text-[#52525B] dark:text-[#A6A19A]">
                              Personal documents and itineraries stay scoped to your account and never feed public search.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === 'contact' && (
                    <div className="px-6 lg:px-10 py-12 max-w-2xl mx-auto space-y-6">
                      <div className="space-y-2">
                        <h1 className="font-serif text-3xl sm:text-4xl font-semibold">
                          Contact and support
                        </h1>
                        <p className="text-sm text-[#52525B] dark:text-[#A6A19A]">
                          Share product feedback or destination suggestions.
                        </p>
                      </div>

                      <div className="bg-white dark:bg-[#11100E]/86 rounded-2xl border border-[#18181B]/10 dark:border-[#D6AD65]/18 p-6 sm:p-8 space-y-4">
                        <div>
                          <label htmlFor="contact-name" className="block text-xs font-medium mb-1.5">
                            Your name
                          </label>
                          <input
                            id="contact-name"
                            type="text"
                            placeholder="Ananya Sharma"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FCFCFA] dark:bg-[#080807] border border-[#18181B]/12 dark:border-[#D6AD65]/22 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                          />
                        </div>
                        <div>
                          <label htmlFor="contact-email" className="block text-xs font-medium mb-1.5">
                            Email address
                          </label>
                          <input
                            id="contact-email"
                            type="email"
                            placeholder="ananya@example.com"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FCFCFA] dark:bg-[#080807] border border-[#18181B]/12 dark:border-[#D6AD65]/22 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                          />
                        </div>
                        <div>
                          <label htmlFor="contact-msg" className="block text-xs font-medium mb-1.5">
                            Message
                          </label>
                          <textarea
                            id="contact-msg"
                            rows={4}
                            placeholder="Tell us how we can improve"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FCFCFA] dark:bg-[#080807] border border-[#18181B]/12 dark:border-[#D6AD65]/22 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setContactSubmitted(true)}
                          className="w-full py-2.5 rounded-lg bg-[#18181B] dark:bg-[#F3EFE8] text-white dark:text-[#080807] text-sm font-medium hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                        >
                          Send message
                        </button>
                        {contactSubmitted && (
                          <p role="status" className="text-xs text-[#52525B] dark:text-[#A6A19A] text-center">
                            Thank you. Contact email delivery is currently a local preview without server dispatch.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                    </Suspense>
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Privacy & Terms Dialog */}
      <AnimatePresence>
        {infoDialogTopic && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-dialog-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setInfoDialogTopic(null)}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.22, ease: EASE_LUXURY }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#11100E]/86 rounded-2xl p-6 sm:p-8 max-w-md w-full border border-[#18181B]/10 dark:border-[#D6AD65]/18 shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 id="info-dialog-title" className="text-xl font-semibold">
                  {infoDialogTopic}
                </h2>
                <button
                  type="button"
                  onClick={() => setInfoDialogTopic(null)}
                  aria-label="Close dialog"
                  className="p-1.5 rounded-lg text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F3EFE8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-[#52525B] dark:text-[#A6A19A] leading-relaxed">
                {INFO_DIALOG_COPY[infoDialogTopic] || ''}
              </p>
              <MagneticButton
                type="button"
                onClick={() => setInfoDialogTopic(null)}
                className="w-full py-2.5 rounded-lg bg-[#18181B] dark:bg-[#F3EFE8] text-white dark:text-[#080807] text-xs font-medium hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
              >
                Close
              </MagneticButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => enterWorkspaceTab('account')}
      />

      {themeWave && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none fixed z-[9999]"
          style={{
            left: themeWave.x - themeWave.maxRadius * 1.6,
            top: themeWave.y - themeWave.maxRadius * 1.6,
            width: themeWave.maxRadius * 3.2,
            height: themeWave.maxRadius * 3.2,
          }}
          initial={{ scale: 0, opacity: 1 }}
          animate={{ scale: 1, opacity: [1, 1, 0.96, 0] }}
          transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <svg
            viewBox="-200 -200 400 400"
            className="w-full h-full overflow-visible"
          >
            <defs>
              <radialGradient id="taverseOceanGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={themeWave.targetDark ? '#080807' : '#FCFCFA'} stopOpacity="1" />
                <stop offset="60%" stopColor={themeWave.targetDark ? '#11100E' : '#F4F3EF'} stopOpacity="0.98" />
                <stop offset="85%" stopColor="#D6AD65" stopOpacity="0.45" />
                <stop offset="100%" stopColor="transparent" stopOpacity="0" />
              </radialGradient>
            </defs>
            {/* Layer 1: Primary asymmetric organic ocean wave */}
            <motion.path
              fill="url(#taverseOceanGrad)"
              initial={{ scale: 0.05, rotate: 0 }}
              animate={{ scale: [0.05, 0.65, 1.45], rotate: [0, 50, 100] }}
              transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
              d="M 0,-130 C 50,-130 95,-100 115,-55 C 135,-10 140,45 115,85 C 90,125 45,145 0,140 C -45,135 -95,110 -115,65 C -135,20 -125,-35 -100,-80 C -75,-125 -50,-130 0,-130 Z"
            />
            {/* Layer 2: Subtly offset flowing secondary wave crest (sine-wave inspired) */}
            <motion.path
              fill="none"
              stroke="#C5A46D"
              strokeWidth="3"
              strokeOpacity="0.75"
              initial={{ scale: 0.02, rotate: 30 }}
              animate={{ scale: [0.02, 0.7, 1.55], rotate: [30, -30, -90] }}
              transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
              d="M 0,-150 C 65,-150 110,-120 130,-65 C 150,-10 155,55 130,105 C 105,155 60,170 0,165 C -60,160 -110,135 -130,85 C -150,35 -135,-35 -110,-95 C -85,-150 -65,-150 0,-150 Z"
            />
          </svg>
        </motion.div>
      )}
    </div>
    </MotionConfig>
  );
}
