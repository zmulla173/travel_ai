import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bot,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Copy,
  FileJson,
  FileText,
  GripVertical,
  History,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, Reorder, useReducedMotion } from 'framer-motion';
import {
  AnimatedCollapse,
  EASE_LUXURY,
  MagneticButton,
  ScrollReveal,
  Tooltip,
} from '../motion/MotionPrimitives';
import {
  AnimatedCounter,
  ChartSegment,
  ComparisonBarItem,
  ContributionBars,
  LUXURY_CHART_PALETTE,
  resolveCoverPhotoUrl,
  SpendDonutChart,
  ToastStack,
  useKarnatakaPhotoMap,
  useToastQueue,
} from '../common/TravelOsPrimitives';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { SupportedCurrency } from '../../types/account';
import { CHAT_LANGUAGE_OPTIONS, ChatLanguage } from '../../types/chat';
import {
  ACTIVITY_SLOTS,
  ActivitySlot,
  BUDGET_CATEGORIES,
  BudgetCategory,
  CostType,
  CURRENCY_OPTIONS,
  ExchangeRatesPayload,
  ItineraryVersion,
  ShareSnapshot,
  Trip,
  TripActivity,
  TripInput,
  TripProposal,
  TripUsageSnapshot,
} from '../../types/trip';
import {
  buildTextExport,
  computeBudgetSummary,
  createClientSafeId,
  formatDuration,
  formatMoney,
  summarizeDaysDiff,
  triggerFileDownload,
} from '../../lib/budget';
import {
  fetchExchangeRates,
  fetchTripLimits,
  generateItineraryApi,
  proposeChangeApi,
  regenerateDayApi,
} from '../../features/trip/tripApi';
import {
  createShareSnapshot,
  createTrip,
  deleteTrip,
  getShareSnapshot,
  listTripVersions,
  listUserTrips,
  revokeShareSnapshot,
  saveTripVersion,
  updateTrip,
} from '../../features/trip/tripRepository';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { WeatherPanel } from '../weather/WeatherPanel';
import { InteractiveMap } from '../maps/InteractiveMap';
import { RoutePanel } from '../maps/RoutePanel';
import { RouteResult } from '../../types/route';

interface PlannerViewProps {
  initialDestination?: string;
  onConsumeInitialDestination?: () => void;
  onOpenAuth: (mode?: 'signin' | 'register') => void;
}

const GUEST_SESSION_TRIP_KEY = 'taverse_guest_active_trip';

const ASSISTANT_PROMPTS = [
  'Make Day 2 slower and more relaxed',
  'Lower food & local transport costs',
  'Add more scenic viewpoints and cafes',
  'Swap outdoor afternoon stops for indoor options',
];

function makeEmptyActivity(): TripActivity {
  return {
    id: createClientSafeId('act'),
    slot: 'morning',
    title: '',
    place: '',
    durationMinutes: 90,
    distanceKm: 2,
    estimatedCost: 0,
    category: 'activities',
    costType: 'estimated',
    source: 'Added manually — verify locally',
    tips: '',
  };
}

function slotDotColor(slot: ActivitySlot): string {
  switch (slot) {
    case 'morning':
      return 'bg-amber-400';
    case 'afternoon':
      return 'bg-[#C5A46D]';
    case 'evening':
      return 'bg-[#7A8DA3]';
    default:
      return 'bg-[#C5A46D]';
  }
}

export function PlannerView({
  initialDestination = '',
  onConsumeInitialDestination,
  onOpenAuth,
}: PlannerViewProps) {
  const { user, profile, isGuest, isVerified } = useAuth();
  const { language: globalLanguage, t } = useLanguage();
  const prefersReduced = useReducedMotion();
  const { toasts, push: pushToast, dismiss: dismissToast } = useToastQueue();
  const photoMap = useKarnatakaPhotoMap();
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const reorderPersistRef = useRef<{ dayNumber: number; activities: TripActivity[] } | null>(null);

  const canPersist = Boolean(user && !isGuest && isVerified);

  // Essential & collapsible optional inputs
  const [destination, setDestination] = useState(initialDestination);
  const [durationDays, setDurationDays] = useState(4);
  const [travellers, setTravellers] = useState(2);
  const [showOptional, setShowOptional] = useState(false);
  const [origin, setOrigin] = useState('');
  const [startDate, setStartDate] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>(profile?.currency || 'INR');
  const [language, setLanguage] = useState<ChatLanguage>(profile?.language || globalLanguage || 'en');
  const [interests, setInterests] = useState('');
  const [transport, setTransport] = useState('');
  const [stayStyle, setStayStyle] = useState('');
  const [pace, setPace] = useState('Balanced');
  const [specialNeeds, setSpecialNeeds] = useState('');

  // Trips, active itinerary, versions, shares
  const [savedTrips, setSavedTrips] = useState<Trip[]>([]);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [versions, setVersions] = useState<ItineraryVersion[]>([]);
  const [activeShare, setActiveShare] = useState<ShareSnapshot | null>(null);
  const [displayCurrency, setDisplayCurrency] = useState<SupportedCurrency>(profile?.currency || 'INR');
  const [mobilePanel, setMobilePanel] = useState<'plan' | 'budget' | 'map' | 'versions'>('plan');
  const [activeRoute, setActiveRoute] = useState<RouteResult | null>(null);
  const [selectedDayFilter, setSelectedDayFilter] = useState<number | 'all'>('all');
  const [expandedActivityIds, setExpandedActivityIds] = useState<Set<string>>(() => new Set());
  const [focusedStop, setFocusedStop] = useState<{ place: string; label: string } | null>(null);
  const [showAssumptions, setShowAssumptions] = useState(false);

  // Exchange rates & quotas
  const [rates, setRates] = useState<ExchangeRatesPayload | null>(null);
  const [ratesError, setRatesError] = useState<string | null>(null);
  const [usage, setUsage] = useState<TripUsageSnapshot | null>(null);

  // UI states
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [regeneratingDay, setRegeneratingDay] = useState<number | null>(null);
  const [regenInstructions, setRegenInstructions] = useState<Record<number, string>>({});
  const [openRegenDay, setOpenRegenDay] = useState<number | null>(null);

  // Collapsible AI Assistant Drawer (wired to existing trip proposals)
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [proposalInput, setProposalInput] = useState('');
  const [proposalHistory, setProposalHistory] = useState<Array<{ prompt: string; summary: string }>>([]);
  const [proposing, setProposing] = useState(false);
  const [proposal, setProposal] = useState<TripProposal | null>(null);

  const [editingActivity, setEditingActivity] = useState<{
    dayNumber: number;
    activity: TripActivity;
    isNew: boolean;
  } | null>(null);
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Escape closes drawer/modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingActivity) setEditingActivity(null);
        else if (assistantOpen) setAssistantOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingActivity, assistantOpen]);

  useEffect(() => {
    if (profile?.currency) {
      setCurrency(profile.currency);
      if (!activeTrip) setDisplayCurrency(profile.currency);
    }
    if (!activeTrip) {
      setLanguage(globalLanguage || profile?.language || 'en');
    }
  }, [profile?.currency, profile?.language, globalLanguage, activeTrip]);

  useEffect(() => {
    if (initialDestination.trim()) {
      setDestination(initialDestination.trim());
      onConsumeInitialDestination?.();
    }
  }, [initialDestination, onConsumeInitialDestination]);

  useEffect(() => {
    let active = true;
    fetchTripLimits().then((snap) => {
      if (active && snap) setUsage(snap);
    });
    fetchExchangeRates()
      .then((data) => {
        if (active) {
          setRates(data);
          setRatesError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setRatesError(
            err instanceof Error
              ? err.message
              : 'Live exchange rates are temporarily unavailable. Showing original amounts only.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!canPersist || !user) {
      try {
        const raw = sessionStorage.getItem(GUEST_SESSION_TRIP_KEY);
        if (raw && !activeTrip) {
          const parsed = JSON.parse(raw) as Trip;
          setActiveTrip(parsed);
          setDisplayCurrency(parsed.displayCurrency || parsed.baseCurrency);
        }
      } catch {
        // Ignore storage error
      }
      return;
    }

    let active = true;
    setLoadingTrips(true);
    listUserTrips(user.uid)
      .then((trips) => {
        if (!active) return;
        setSavedTrips(trips);
        if (!activeTrip && trips.length > 0) {
          void selectTrip(trips[0]);
        }
      })
      .catch((err) => {
        if (active) setErrorMessage(getFriendlyFirestoreMessage(err));
      })
      .finally(() => {
        if (active) setLoadingTrips(false);
      });
    return () => {
      active = false;
    };
  }, [canPersist, user?.uid]);

  useEffect(() => {
    if (!canPersist && activeTrip) {
      try {
        sessionStorage.setItem(GUEST_SESSION_TRIP_KEY, JSON.stringify(activeTrip));
      } catch {
        // Ignore session storage limit
      }
    }
  }, [canPersist, activeTrip]);

  const budget = useMemo(() => {
    if (!activeTrip) return null;
    return computeBudgetSummary(
      activeTrip.days,
      activeTrip.travellers,
      activeTrip.baseCurrency,
      displayCurrency,
      rates,
      activeTrip.budgetAmount || undefined,
    );
  }, [activeTrip, displayCurrency, rates]);

  const heroCoverUrl = useMemo(
    () => (activeTrip ? resolveCoverPhotoUrl(activeTrip.destination, photoMap) : ''),
    [activeTrip, photoMap],
  );

  const budgetDonutSegments = useMemo<ChartSegment[]>(() => {
    if (!budget) return [];
    const result: ChartSegment[] = [];
    budget.categories.forEach((cat, idx) => {
      if (cat.originalAmount <= 0) return;
      result.push({
        key: cat.key,
        label: cat.label,
        value: cat.originalAmount,
        color: LUXURY_CHART_PALETTE[idx % LUXURY_CHART_PALETTE.length],
        meta: `${cat.itemCount} ${cat.itemCount === 1 ? 'item' : 'items'}`,
      });
    });
    return result.sort((a, b) => b.value - a.value);
  }, [budget]);

  const budgetBarItems = useMemo<ComparisonBarItem[]>(() => {
    if (!budget || !activeTrip) return [];
    return budget.categories
      .filter((c) => c.originalAmount > 0)
      .sort((a, b) => b.originalAmount - a.originalAmount)
      .map((c, idx) => ({
        key: c.key,
        label: c.label,
        primaryValue: c.originalAmount,
        trailingLabel: formatMoney(c.originalAmount, activeTrip.baseCurrency),
        trailingTone: 'neutral',
        color: LUXURY_CHART_PALETTE[idx % LUXURY_CHART_PALETTE.length],
      }));
  }, [budget, activeTrip]);

  const budgetPacingRatio = useMemo(() => {
    if (!budget || !activeTrip || !activeTrip.budgetAmount || activeTrip.budgetAmount <= 0) {
      return null;
    }
    return budget.totalOriginal / activeTrip.budgetAmount;
  }, [budget, activeTrip]);

  const totalTripDurationMinutes = useMemo(() => {
    if (!activeTrip) return 0;
    return activeTrip.days.reduce(
      (sum, d) => sum + d.activities.reduce((aSum, a) => aSum + (a.durationMinutes || 0), 0),
      0,
    );
  }, [activeTrip]);

  const totalTripDistanceKm = useMemo(() => {
    if (!activeTrip) return 0;
    return (
      Math.round(
        activeTrip.days.reduce(
          (sum, d) => sum + d.activities.reduce((aSum, a) => aSum + (a.distanceKm || 0), 0),
          0,
        ) * 10,
      ) / 10
    );
  }, [activeTrip]);

  const visibleDays = useMemo(() => {
    if (!activeTrip) return [];
    if (selectedDayFilter === 'all') return activeTrip.days;
    return activeTrip.days.filter((d) => d.dayNumber === selectedDayFilter);
  }, [activeTrip, selectedDayFilter]);

  const buildCurrentTripInput = (): TripInput => ({
    origin: origin.trim() || undefined,
    destination: (destination || activeTrip?.destination || '').trim(),
    startDate: startDate || undefined,
    durationDays: Math.max(1, Math.min(14, Number(durationDays) || 1)),
    travellers: Math.max(1, Math.min(20, Number(travellers) || 1)),
    budgetAmount: budgetAmount ? Number(budgetAmount) : undefined,
    currency,
    interests: interests.trim() || undefined,
    transport: transport.trim() || undefined,
    stayStyle: stayStyle.trim() || undefined,
    pace: pace.trim() || undefined,
    specialNeeds: specialNeeds.trim() || undefined,
    language,
  });

  const inputFromTrip = (trip: Trip): TripInput => ({
    origin: trip.origin || undefined,
    destination: trip.destination,
    startDate: trip.startDate || undefined,
    durationDays: trip.durationDays,
    travellers: trip.travellers,
    budgetAmount: trip.budgetAmount || undefined,
    currency: trip.baseCurrency,
    interests: trip.interests || undefined,
    transport: trip.transport || undefined,
    stayStyle: trip.stayStyle || undefined,
    pace: trip.pace || undefined,
    specialNeeds: trip.specialNeeds || undefined,
    language: trip.language,
  });

  async function selectTrip(trip: Trip) {
    setActiveTrip(trip);
    setDisplayCurrency(trip.displayCurrency || trip.baseCurrency);
    setProposal(null);
    setProposalHistory([]);
    setFocusedStop(null);
    setSelectedDayFilter('all');
    setExpandedActivityIds(new Set());
    setErrorMessage(null);
    setStatusMessage(null);
    setActiveShare(null);

    if (canPersist && user) {
      try {
        const vers = await listTripVersions(user.uid, trip.id);
        setVersions(vers);
      } catch {
        setVersions([]);
      }
      if (trip.shareToken) {
        try {
          const share = await getShareSnapshot(trip.shareToken);
          setActiveShare(share);
        } catch {
          setActiveShare(null);
        }
      }
    } else {
      setVersions([]);
    }
  }

  async function persistTripChange(nextTrip: Trip, versionNote?: string) {
    setActiveTrip(nextTrip);
    if (!canPersist || !user) return;
    setSaving(true);
    try {
      const nextVersionNum = versionNote ? nextTrip.versionCount + 1 : nextTrip.versionCount;
      const toSave: Trip = { ...nextTrip, ownerId: user.uid, versionCount: nextVersionNum };
      await updateTrip(toSave);
      setActiveTrip(toSave);
      setSavedTrips((prev) => prev.map((item) => (item.id === toSave.id ? toSave : item)));
      if (versionNote) {
        await saveTripVersion(toSave, nextVersionNum, versionNote);
        const vers = await listTripVersions(user.uid, toSave.id);
        setVersions(vers);
      }
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setErrorMessage(msg);
      pushToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setProposal(null);
    setFocusedStop(null);
    setSelectedDayFilter('all');

    const input = buildCurrentTripInput();
    if (!input.destination) {
      setErrorMessage('Please enter a destination first.');
      return;
    }

    setGenerating(true);
    try {
      const result = await generateItineraryApi(input);
      setUsage(result.usage);

      const newTrip: Trip = {
        id: createClientSafeId('trip'),
        ownerId: user?.uid || 'guest-session',
        title: result.itinerary.title,
        summary: result.itinerary.summary,
        destination: input.destination,
        origin: input.origin || '',
        startDate: input.startDate || '',
        durationDays: result.itinerary.days.length,
        travellers: input.travellers,
        budgetAmount: input.budgetAmount || 0,
        baseCurrency: input.currency,
        displayCurrency: input.currency,
        language: input.language,
        interests: input.interests || '',
        transport: input.transport || '',
        stayStyle: input.stayStyle || '',
        pace: input.pace || 'Balanced',
        specialNeeds: input.specialNeeds || '',
        assumptions: result.itinerary.assumptions,
        days: result.itinerary.days,
        shareToken: '',
        versionCount: 1,
      };

      setActiveTrip(newTrip);
      setDisplayCurrency(newTrip.baseCurrency);
      setActiveShare(null);
      setMobilePanel('plan');

      if (canPersist && user) {
        await createTrip(newTrip);
        await saveTripVersion(newTrip, 1, 'Initial AI draft');
        const vers = await listTripVersions(user.uid, newTrip.id);
        setVersions(vers);
        setSavedTrips((prev) => [newTrip, ...prev]);
        setStatusMessage('Itinerary generated and saved to your account.');
        pushToast(`Saved "${newTrip.title}"`, 'success');
      } else {
        setVersions([]);
        setStatusMessage('Itinerary ready. Sign in with a verified account to save permanently or share.');
        pushToast(`Drafted ${newTrip.durationDays}-day plan for ${newTrip.destination}`, 'success');
      }
    } catch (err) {
      const withUsage = err as Error & { usage?: TripUsageSnapshot };
      if (withUsage.usage) setUsage(withUsage.usage);
      const msg = err instanceof Error ? err.message : 'Unable to generate itinerary.';
      setErrorMessage(msg);
      pushToast(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateDay = async (dayNumber: number) => {
    if (!activeTrip) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setRegeneratingDay(dayNumber);

    try {
      const othersSummary = activeTrip.days
        .filter((d) => d.dayNumber !== dayNumber)
        .map((d) => `Day ${d.dayNumber} (${d.title}): ${d.activities.map((a) => a.title).join(', ')}`)
        .join('\n');

      const result = await regenerateDayApi(
        inputFromTrip(activeTrip),
        dayNumber,
        othersSummary,
        regenInstructions[dayNumber]?.trim() || undefined,
      );
      setUsage(result.usage);

      const nextDays = activeTrip.days.map((d) => (d.dayNumber === dayNumber ? result.day : d));
      await persistTripChange(
        { ...activeTrip, days: nextDays },
        `Regenerated Day ${dayNumber}`,
      );
      setOpenRegenDay(null);
      setRegenInstructions((prev) => ({ ...prev, [dayNumber]: '' }));
      pushToast(`Day ${dayNumber} refreshed`, 'success');
    } catch (err) {
      const withUsage = err as Error & { usage?: TripUsageSnapshot };
      if (withUsage.usage) setUsage(withUsage.usage);
      const msg = err instanceof Error ? err.message : 'Could not regenerate that day.';
      setErrorMessage(msg);
      pushToast(msg, 'error');
    } finally {
      setRegeneratingDay(null);
    }
  };

  const submitProposal = async (promptText: string) => {
    const clean = promptText.trim();
    if (!activeTrip || !clean) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setProposing(true);
    setAssistantOpen(true);

    try {
      const result = await proposeChangeApi(
        inputFromTrip(activeTrip),
        activeTrip.days,
        clean,
      );
      setUsage(result.usage);
      setProposal(result.proposal);
      setProposalHistory((prev) => [{ prompt: clean, summary: result.proposal.summary }, ...prev].slice(0, 6));
      pushToast('Proposed changes ready to review', 'info');
    } catch (err) {
      const withUsage = err as Error & { usage?: TripUsageSnapshot };
      if (withUsage.usage) setUsage(withUsage.usage);
      const msg = err instanceof Error ? err.message : 'Could not prepare a change proposal.';
      setErrorMessage(msg);
      pushToast(msg, 'error');
    } finally {
      setProposing(false);
    }
  };

  const handleProposeChange = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitProposal(proposalInput);
  };

  const handleAcceptProposal = async () => {
    if (!activeTrip || !proposal) return;
    const summaryNote = proposal.summary.slice(0, 120) || 'Accepted AI proposal';
    await persistTripChange(
      { ...activeTrip, days: proposal.days, durationDays: proposal.days.length },
      `AI change: ${summaryNote}`,
    );
    setProposal(null);
    setProposalInput('');
    pushToast('Applied AI changes & saved snapshot', 'success');
  };

  const handleRestoreVersion = async (version: ItineraryVersion) => {
    if (!activeTrip) return;
    await persistTripChange(
      {
        ...activeTrip,
        title: version.title,
        summary: version.summary,
        days: version.days,
        durationDays: version.days.length,
      },
      `Restored from v${version.versionNumber}`,
    );
    pushToast(`Restored Version ${version.versionNumber}`, 'success');
  };

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !editingActivity) return;
    const act = editingActivity.activity;
    if (!act.title.trim()) {
      setErrorMessage('Please enter an activity title.');
      return;
    }

    const cleanAct: TripActivity = {
      ...act,
      title: act.title.trim().slice(0, 120),
      place: act.place.trim().slice(0, 120) || 'Local area',
      durationMinutes: Math.max(0, Math.min(1440, Math.round(Number(act.durationMinutes) || 0))),
      distanceKm: Math.max(0, Math.min(5000, Math.round((Number(act.distanceKm) || 0) * 10) / 10)),
      estimatedCost: Math.max(0, Math.min(50000000, Math.round(Number(act.estimatedCost) || 0))),
      source: act.source.trim().slice(0, 160),
      tips: act.tips.trim().slice(0, 300),
    };

    const nextDays = activeTrip.days.map((d) => {
      if (d.dayNumber !== editingActivity.dayNumber) return d;
      if (editingActivity.isNew) {
        return { ...d, activities: [...d.activities, cleanAct] };
      }
      return {
        ...d,
        activities: d.activities.map((a) => (a.id === cleanAct.id ? cleanAct : a)),
      };
    });

    await persistTripChange(
      { ...activeTrip, days: nextDays },
      editingActivity.isNew ? `Added "${cleanAct.title}"` : `Edited "${cleanAct.title}"`,
    );
    setEditingActivity(null);
    pushToast(editingActivity.isNew ? 'Activity added' : 'Activity updated', 'success');
  };

  const handleDeleteActivity = async (dayNumber: number, activityId: string) => {
    if (!activeTrip) return;
    const nextDays = activeTrip.days.map((d) =>
      d.dayNumber === dayNumber
        ? { ...d, activities: d.activities.filter((a) => a.id !== activityId) }
        : d,
    );
    await persistTripChange({ ...activeTrip, days: nextDays }, `Removed activity from Day ${dayNumber}`);
    pushToast('Activity removed', 'info');
  };

  const handleReorderActivity = async (dayNumber: number, idx: number, direction: -1 | 1) => {
    if (!activeTrip) return;
    const nextDays = activeTrip.days.map((d) => {
      if (d.dayNumber !== dayNumber) return d;
      const target = idx + direction;
      if (target < 0 || target >= d.activities.length) return d;
      const copy = [...d.activities];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return { ...d, activities: copy };
    });
    await persistTripChange({ ...activeTrip, days: nextDays });
  };

  const handleDragReorderLocal = (dayNumber: number, nextActivities: TripActivity[]) => {
    reorderPersistRef.current = { dayNumber, activities: nextActivities };
    setActiveTrip((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        days: prev.days.map((d) =>
          d.dayNumber === dayNumber ? { ...d, activities: nextActivities } : d,
        ),
      };
    });
  };

  const commitDragReorder = () => {
    const pending = reorderPersistRef.current;
    if (!pending || !activeTrip) return;
    reorderPersistRef.current = null;
    const nextTrip: Trip = {
      ...activeTrip,
      days: activeTrip.days.map((d) =>
        d.dayNumber === pending.dayNumber ? { ...d, activities: pending.activities } : d,
      ),
    };
    void persistTripChange(nextTrip);
  };

  const handleMoveActivityToDay = async (fromDay: number, activityId: string, toDay: number) => {
    if (!activeTrip || fromDay === toDay) return;
    const sourceDay = activeTrip.days.find((d) => d.dayNumber === fromDay);
    const act = sourceDay?.activities.find((a) => a.id === activityId);
    if (!act) return;

    const nextDays = activeTrip.days.map((d) => {
      if (d.dayNumber === fromDay) {
        return { ...d, activities: d.activities.filter((a) => a.id !== activityId) };
      }
      if (d.dayNumber === toDay) {
        return { ...d, activities: [...d.activities, act] };
      }
      return d;
    });
    await persistTripChange({ ...activeTrip, days: nextDays }, `Moved "${act.title}" to Day ${toDay}`);
    pushToast(`Moved "${act.title}" to Day ${toDay}`, 'info');
  };

  const handleDeleteTrip = async (tripId: string) => {
    if (!canPersist) {
      setActiveTrip(null);
      setConfirmDeleteTripId(null);
      try {
        sessionStorage.removeItem(GUEST_SESSION_TRIP_KEY);
      } catch {
        // Ignore
      }
      pushToast('Draft cleared', 'info');
      return;
    }
    try {
      const targetTrip =
        activeTrip?.id === tripId ? activeTrip : savedTrips.find((item) => item.id === tripId);
      await deleteTrip(tripId, user?.uid, targetTrip?.shareToken);
      const remaining = savedTrips.filter((item) => item.id !== tripId);
      setSavedTrips(remaining);
      if (activeTrip?.id === tripId) {
        setActiveTrip(remaining[0] || null);
        setVersions([]);
        setActiveShare(null);
      }
      setConfirmDeleteTripId(null);
      pushToast('Trip deleted', 'info');
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setErrorMessage(msg);
      pushToast(msg, 'error');
    }
  };

  const handleCreateShareLink = async () => {
    if (!activeTrip) return;
    if (!canPersist || !user) {
      onOpenAuth('signin');
      return;
    }
    setSharing(true);
    setErrorMessage(null);
    try {
      if (activeShare && !activeShare.revoked) {
        await revokeShareSnapshot(activeShare.token);
      }
      const created = await createShareSnapshot(activeTrip);
      setActiveShare(created);
      setActiveTrip({ ...activeTrip, shareToken: created.token });
      setSavedTrips((prev) =>
        prev.map((item) => (item.id === activeTrip.id ? { ...item, shareToken: created.token } : item)),
      );
      pushToast('Read-only share link ready (30 days)', 'success');
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setErrorMessage(msg);
      pushToast(msg, 'error');
    } finally {
      setSharing(false);
    }
  };

  const handleRevokeShareLink = async () => {
    if (!activeShare) return;
    setSharing(true);
    setErrorMessage(null);
    try {
      await revokeShareSnapshot(activeShare.token);
      setActiveShare({ ...activeShare, revoked: true });
      pushToast('Share link revoked', 'info');
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setErrorMessage(msg);
      pushToast(msg, 'error');
    } finally {
      setSharing(false);
    }
  };

  const shareUrl = activeShare
    ? `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(activeShare.token)}`
    : '';

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      pushToast('Share link copied to clipboard', 'success');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setErrorMessage('Could not copy automatically. Please copy the link manually.');
    }
  };

  const handleDisplayCurrencyChange = async (nextCurrency: SupportedCurrency) => {
    setDisplayCurrency(nextCurrency);
    if (activeTrip) {
      await persistTripChange({ ...activeTrip, displayCurrency: nextCurrency });
    }
  };

  const toggleActivityExpanded = (id: string) => {
    setExpandedActivityIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleShowStopOnMap = (act: TripActivity) => {
    const placeName = act.place?.trim() || act.title;
    setFocusedStop({ place: placeName, label: act.title });
    setMobilePanel('map');
    window.setTimeout(() => {
      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  const showConverted = Boolean(
    activeTrip && budget && displayCurrency !== activeTrip.baseCurrency && budget.totalConverted !== null,
  );

  return (
    <div className="min-h-screen bg-transparent transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10 space-y-7">
        {/* Command Header */}
        <ScrollReveal className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#D8C5A5]/60 dark:border-[#D6AD65]/18">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8A6D3B] dark:text-[#D6AD65]">
              {t.planner.eyebrow}
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#18181B] dark:text-[#F3EFE8]">
              {t.planner.title}
            </h1>
            <p className="text-xs sm:text-[13px] text-[#292722]/65 dark:text-[#F6F0E5]/60 max-w-2xl leading-relaxed">
              Design calm-paced day timelines with live weather, map pins, drag-and-drop ordering, and deterministic budgets calculated strictly by code.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {usage && (
              <div className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/65 tabular-nums">
                <span className="font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                  {usage.itinerariesRemaining}
                </span>{' '}
                / {usage.itinerariesLimit} plans left today ·{' '}
                {usage.tier === 'registered' ? 'Verified' : 'Guest'}
              </div>
            )}
            {activeTrip && (
              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl bg-[#18181B] dark:bg-[#D6AD65] text-[#F6F0E5] dark:text-[#080807] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                <span>AI Assistant</span>
              </button>
            )}
          </div>
        </ScrollReveal>

        {/* Trip Configuration Studio */}
        <form
          onSubmit={handleGenerate}
          className="no-print bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-5 sm:p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-5">
              <label
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#292722]/60 dark:text-[#F6F0E5]/55 mb-1.5"
                htmlFor="planner-destination"
              >
                Destination
              </label>
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 focus-within:border-[#C5A46D] transition-colors">
                <MapPin className="w-4 h-4 text-[#C5A46D] shrink-0" />
                <input
                  id="planner-destination"
                  type="text"
                  required
                  maxLength={120}
                  placeholder="e.g. Hampi, Coorg, Udaipur, Leh"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full bg-transparent text-sm text-[#18181B] dark:text-[#F3EFE8] focus:outline-none placeholder:text-[#292722]/40 dark:placeholder:text-[#F6F0E5]/40"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:col-span-4 gap-3.5">
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#292722]/60 dark:text-[#F6F0E5]/55 mb-1.5"
                  htmlFor="planner-days"
                >
                  Days (1–14)
                </label>
                <input
                  id="planner-days"
                  type="number"
                  min={1}
                  max={14}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-sm tabular-nums focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#292722]/60 dark:text-[#F6F0E5]/55 mb-1.5"
                  htmlFor="planner-travellers"
                >
                  Travellers
                </label>
                <input
                  id="planner-travellers"
                  type="number"
                  min={1}
                  max={20}
                  value={travellers}
                  onChange={(e) => setTravellers(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-sm tabular-nums focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={generating}
                className="w-full py-2.5 px-5 min-h-[44px] rounded-xl bg-[#C5A46D] text-[#141416] font-semibold text-xs sm:text-sm hover:bg-[#b8955d] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Drafting Plan...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate Itinerary</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              aria-expanded={showOptional}
              onClick={() => setShowOptional(!showOptional)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline cursor-pointer"
            >
              <motion.span
                animate={{ rotate: showOptional ? 180 : 0 }}
                transition={{ duration: 0.2, ease: EASE_LUXURY }}
                className="inline-flex"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </motion.span>
              <span>
                {showOptional
                  ? 'Hide trip preferences'
                  : 'Configure origin, budget, currency, pace & interests'}
              </span>
            </button>
            {!canPersist && (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="text-xs font-medium text-[#292722]/65 dark:text-[#F6F0E5]/60 underline underline-offset-2 hover:text-[#C5A46D] cursor-pointer"
              >
                Sign in to save trips & share links
              </button>
            )}
          </div>

          <AnimatedCollapse open={showOptional}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-4 border-t border-[#D8C5A5]/45 dark:border-[#D6AD65]/14">
              <div>
                <label className="block text-[11px] font-medium mb-1">Origin City</label>
                <input
                  type="text"
                  placeholder="e.g. Bengaluru"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Target Budget ({currency})</label>
                <input
                  type="number"
                  min={0}
                  placeholder="Optional total"
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs tabular-nums focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Base Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as ChatLanguage)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                >
                  {CHAT_LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label} ({opt.nativeLabel})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Interests</label>
                <input
                  type="text"
                  placeholder="Heritage, food, nature"
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Stay Style</label>
                <input
                  type="text"
                  placeholder="Boutique, heritage, budget"
                  value={stayStyle}
                  onChange={(e) => setStayStyle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Transport</label>
                <input
                  type="text"
                  placeholder="Train, flight, self-drive"
                  value={transport}
                  onChange={(e) => setTransport(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Pace</label>
                <select
                  value={pace}
                  onChange={(e) => setPace(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                >
                  <option value="Relaxed">Relaxed</option>
                  <option value="Balanced">Balanced</option>
                  <option value="Packed">Packed</option>
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-medium mb-1">Special Needs / Notes</label>
                <input
                  type="text"
                  placeholder="Vegetarian meals, senior-friendly pacing, stroller access"
                  value={specialNeeds}
                  onChange={(e) => setSpecialNeeds(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                />
              </div>
            </div>
          </AnimatedCollapse>
        </form>

        {/* Feedback Banners */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EASE_LUXURY }}
              className="no-print p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-500/30 text-xs text-rose-900 dark:text-rose-200 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {statusMessage && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EASE_LUXURY }}
              className="no-print p-3.5 rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#C5A46D]/60 text-xs text-[#18181B] dark:text-[#F3EFE8] flex items-center justify-between gap-3"
            >
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                aria-label="Dismiss notice"
                className="cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Saved Trips Switcher */}
        {canPersist && (savedTrips.length > 0 || loadingTrips) && (
          <div className="no-print flex items-center gap-2.5 overflow-x-auto pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#292722]/55 dark:text-[#F6F0E5]/50 shrink-0">
              Saved Trips
            </span>
            {loadingTrips ? (
              <div className="flex items-center gap-2">
                <div className="h-9 w-32 rounded-xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/50 dark:border-[#D6AD65]/18 taverse-skeleton-shimmer" />
                <div className="h-9 w-36 rounded-xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/50 dark:border-[#D6AD65]/18 taverse-skeleton-shimmer" />
              </div>
            ) : (
              savedTrips.map((trip) => {
                const isSelected = activeTrip?.id === trip.id;
                const thumb = resolveCoverPhotoUrl(trip.destination, photoMap);
                return (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => void selectTrip(trip)}
                    className={`inline-flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-xl text-xs whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#C5A46D] text-[#141416] border-[#C5A46D] font-semibold'
                        : 'bg-white dark:bg-[#11100E]/86 border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-[#18181B] dark:text-[#F3EFE8] hover:border-[#C5A46D]'
                    }`}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt=""
                        className="w-6 h-6 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-[#141416]/15' : 'bg-[#C5A46D]/15 text-[#8A6D3B] dark:text-[#D6AD65]'
                        }`}
                      >
                        <Compass className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <span>{trip.destination}</span>
                    <span className="opacity-65 tabular-nums">{trip.durationDays}d</span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* Generating Skeleton State */}
        {generating && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-white dark:bg-[#11100E]/86 border border-[#C5A46D]/40 p-8 space-y-4">
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 animate-spin text-[#C5A46D]" />
                <div>
                  <div className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                    Drafting your {durationDays}-day itinerary for {destination}...
                  </div>
                  <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55">
                    Sequencing daily slots, pacing travel distances, and preparing estimated costs.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
                <div className="lg:col-span-8 space-y-3">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-24 rounded-2xl bg-[#F6F0E5]/65 dark:bg-white/[0.04] taverse-skeleton-shimmer"
                    />
                  ))}
                </div>
                <div className="lg:col-span-4 space-y-3">
                  <div className="h-36 rounded-2xl bg-[#F6F0E5]/65 dark:bg-white/[0.04] taverse-skeleton-shimmer" />
                  <div className="h-44 rounded-2xl bg-[#F6F0E5]/65 dark:bg-white/[0.04] taverse-skeleton-shimmer" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!activeTrip && !generating && (
          <div className="bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-12 sm:p-16 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#C5A46D]/15 border border-[#C5A46D]/30 text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
              <Calendar className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-3xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
              Ready to build your journey
            </h2>
            <p className="text-xs sm:text-sm text-[#292722]/65 dark:text-[#F6F0E5]/60 max-w-md mx-auto leading-relaxed">
              Enter a destination, trip length, and traveller count above to generate a structured day-by-day timeline with weather, maps, and transparent cost estimates.
            </p>
          </div>
        )}

        {/* Active Trip Command Center */}
        {activeTrip && budget && !generating && (
          <div className="space-y-6">
            {/* Cinematic Itinerary Hero Header */}
            <section className="print-surface relative rounded-3xl overflow-hidden border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 bg-[#151517]">
              {heroCoverUrl ? (
                <img
                  src={heroCoverUrl}
                  alt={activeTrip.destination}
                  className="absolute inset-0 w-full h-full object-cover opacity-40"
                />
              ) : (
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(197,164,109,0.2),transparent_60%),linear-gradient(135deg,#1F1D19_0%,#111113_100%)]" />
              )}
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F]/95 via-[#0D0D0F]/75 to-[#0D0D0F]/45"
                aria-hidden="true"
              />

              <div className="relative p-6 sm:p-8 space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                  <div className="space-y-2.5 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E3C996]">
                      <span>{activeTrip.destination}</span>
                      {activeTrip.origin && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>From {activeTrip.origin}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">v{activeTrip.versionCount}</span>
                      {saving && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-white/80">Saving...</span>
                        </>
                      )}
                    </div>

                    <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#F6F0E5] tracking-tight leading-tight text-balance">
                      {activeTrip.title}
                    </h2>

                    {activeTrip.summary && (
                      <p className="text-xs sm:text-sm text-[#F6F0E5]/80 leading-relaxed max-w-2xl">
                        {activeTrip.summary}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#F6F0E5]/75 pt-1 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#C5A46D]" />
                        {activeTrip.durationDays} Days
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#C5A46D]" />
                        {activeTrip.travellers} {activeTrip.travellers === 1 ? 'Traveller' : 'Travellers'}
                      </span>
                      {totalTripDurationMinutes > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#C5A46D]" />
                          {formatDuration(totalTripDurationMinutes)} planned
                        </span>
                      )}
                      {totalTripDistanceKm > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <Navigation className="w-3.5 h-3.5 text-[#C5A46D]" />
                          {totalTripDistanceKm} km
                        </span>
                      )}
                      {activeTrip.startDate && <span>Starts {activeTrip.startDate}</span>}
                    </div>
                  </div>

                  {/* Hero Quick Metrics */}
                  <div className="shrink-0 rounded-2xl bg-black/45 backdrop-blur-md border border-white/12 px-5 py-4 min-w-[210px] space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E3C996]">
                      Estimated Total
                    </div>
                    <div className="font-serif text-3xl font-semibold text-[#F6F0E5] leading-tight">
                      <AnimatedCounter
                        value={budget.totalOriginal}
                        format={(v) => formatMoney(v, activeTrip.baseCurrency)}
                      />
                    </div>
                    <div className="text-[11px] text-[#F6F0E5]/70 tabular-nums">
                      {formatMoney(budget.perPersonOriginal, activeTrip.baseCurrency)} / person
                      {showConverted && budget.totalConverted !== null
                        ? ` · ≈ ${formatMoney(budget.totalConverted, displayCurrency)}`
                        : ''}
                    </div>
                  </div>
                </div>

                {/* Action Strip */}
                <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/12">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b8955d] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerFileDownload(
                          `${activeTrip.destination.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-itinerary.json`,
                          JSON.stringify({ trip: activeTrip, budgetSummary: budget }, null, 2),
                          'application/json',
                        );
                        pushToast('Downloaded itinerary JSON', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-[#F6F0E5] text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5" />
                      <span>JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerFileDownload(
                          `${activeTrip.destination.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-itinerary.txt`,
                          buildTextExport(activeTrip, budget),
                          'text/plain;charset=utf-8',
                        );
                        pushToast('Downloaded itinerary TXT', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-[#F6F0E5] text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Text</span>
                    </button>
                    <button
                      type="button"
                      disabled={sharing}
                      onClick={() => void handleCreateShareLink()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-[#F6F0E5] text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{activeShare && !activeShare.revoked ? 'Refresh Link' : 'Share Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssistantOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#C5A46D]/20 hover:bg-[#C5A46D]/30 border border-[#C5A46D]/45 text-[#F3DDA8] text-xs font-semibold backdrop-blur-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Refine with AI</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {activeTrip.assumptions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAssumptions((v) => !v)}
                        className="px-3 py-2 min-h-[38px] rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-[#F6F0E5]/85 text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        {showAssumptions ? 'Hide Assumptions' : `Assumptions (${activeTrip.assumptions.length})`}
                      </button>
                    )}
                    {confirmDeleteTripId === activeTrip.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteTrip(activeTrip.id)}
                          className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTripId(null)}
                          className="px-2.5 py-2 rounded-xl bg-white/10 border border-white/20 text-[#F6F0E5] text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTripId(activeTrip.id)}
                        aria-label="Delete trip"
                        className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl bg-white/8 hover:bg-rose-500/25 border border-white/15 hover:border-rose-400/50 text-[#F6F0E5]/80 hover:text-rose-200 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Collapsible Assumptions */}
                <AnimatedCollapse open={showAssumptions && activeTrip.assumptions.length > 0}>
                  <div className="p-4 rounded-2xl bg-black/45 border border-white/12 space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E3C996]">
                      Assumptions Made
                    </div>
                    <ul className="list-disc pl-5 text-xs space-y-0.5 text-[#F6F0E5]/80">
                      {activeTrip.assumptions.map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  </div>
                </AnimatedCollapse>

                {/* Active Share Link Bar */}
                {activeShare && (
                  <div className="no-print p-4 rounded-2xl bg-black/50 backdrop-blur-md border border-white/14 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#F6F0E5]">
                      <span className="font-medium">
                        {activeShare.revoked
                          ? 'Share link revoked'
                          : 'Read-only share link active (30 days · no private notes or email)'}
                      </span>
                      {!activeShare.revoked && (
                        <button
                          type="button"
                          disabled={sharing}
                          onClick={() => void handleRevokeShareLink()}
                          className="text-rose-300 font-semibold hover:underline cursor-pointer"
                        >
                          Revoke Link
                        </button>
                      )}
                    </div>
                    {!activeShare.revoked && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={shareUrl}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-[#F6F0E5] text-[11px] font-mono"
                        />
                        <Tooltip label={copiedLink ? 'Share link copied!' : 'Copy share link'}>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() => void handleCopyShareUrl()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C5A46D] text-[#141416] text-xs font-semibold shrink-0 cursor-pointer"
                          >
                            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                          </motion.button>
                        </Tooltip>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Mobile / Tablet Segmented Tabs */}
            <div className="no-print flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
              {(
                [
                  { id: 'plan', label: 'Itinerary' },
                  { id: 'budget', label: 'Budget' },
                  { id: 'map', label: 'Map & Weather' },
                  { id: 'versions', label: `Versions (${versions.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMobilePanel(tab.id)}
                  className={`px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    mobilePanel === tab.id
                      ? 'bg-[#C5A46D] text-[#141416]'
                      : 'bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-[#18181B] dark:text-[#F3EFE8]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Split Command Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              {/* LEFT: Vertical Day-by-Day Travel Timeline */}
              <div className={`lg:col-span-8 space-y-6 ${mobilePanel !== 'plan' ? 'hidden lg:block' : ''}`}>
                {/* Day Selector Rail */}
                {activeTrip.days.length > 1 && (
                  <div className="no-print flex items-center gap-2 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedDayFilter('all')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        selectedDayFilter === 'all'
                          ? 'bg-[#18181B] text-[#F6F0E5] dark:bg-[#D6AD65] dark:text-[#080807]'
                          : 'bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-[#292722]/75 dark:text-[#F6F0E5]/70 hover:border-[#C5A46D]'
                      }`}
                    >
                      All Days ({activeTrip.days.length})
                    </button>
                    {activeTrip.days.map((d) => (
                      <button
                        key={d.dayNumber}
                        type="button"
                        onClick={() => setSelectedDayFilter(d.dayNumber)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                          selectedDayFilter === d.dayNumber
                            ? 'bg-[#18181B] text-[#F6F0E5] dark:bg-[#D6AD65] dark:text-[#080807]'
                            : 'bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-[#292722]/75 dark:text-[#F6F0E5]/70 hover:border-[#C5A46D]'
                        }`}
                      >
                        Day {d.dayNumber}
                      </button>
                    ))}
                  </div>
                )}

                {/* Pending Proposal Banner (also visible inline on timeline if user closed drawer) */}
                <AnimatePresence>
                  {proposal && !assistantOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.22, ease: EASE_LUXURY }}
                      className="no-print p-5 rounded-2xl bg-[#C5A46D]/12 border border-[#C5A46D] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8A6D3B] dark:text-[#D6AD65]">
                          Pending AI Proposal
                        </div>
                        <p className="text-xs font-medium text-[#18181B] dark:text-[#F3EFE8] truncate">
                          {proposal.summary}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAssistantOpen(true)}
                          className="px-3.5 py-2 rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold cursor-pointer"
                        >
                          Review Diff
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Day Cards */}
                {visibleDays.map((day) => {
                  const dayIdx = activeTrip.days.findIndex((d) => d.dayNumber === day.dayNumber);
                  const dayBudget = budget.days[dayIdx];
                  const dayDuration = day.activities.reduce(
                    (s, a) => s + (a.durationMinutes || 0),
                    0,
                  );
                  const dayDistance =
                    Math.round(day.activities.reduce((s, a) => s + (a.distanceKm || 0), 0) * 10) / 10;

                  return (
                    <ScrollReveal key={day.dayNumber} delay={Math.min(dayIdx * 0.03, 0.15)}>
                      <section className="print-surface print-break-avoid bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-5 sm:p-7 space-y-5">
                        {/* Day Header */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#D8C5A5]/45 dark:border-[#D6AD65]/14">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8A6D3B] dark:text-[#D6AD65] tabular-nums">
                              <span>Day {day.dayNumber}</span>
                              {dayDuration > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#292722]/60 dark:text-[#F6F0E5]/55">
                                    {formatDuration(dayDuration)}
                                  </span>
                                </>
                              )}
                              {dayDistance > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#292722]/60 dark:text-[#F6F0E5]/55">
                                    {dayDistance} km
                                  </span>
                                </>
                              )}
                            </div>
                            <h3 className="font-serif text-2xl sm:text-[26px] font-semibold text-[#18181B] dark:text-[#F3EFE8] leading-snug">
                              {day.title}
                            </h3>
                            {day.summary && (
                              <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/60 max-w-2xl leading-relaxed">
                                {day.summary}
                              </p>
                            )}
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0">
                            {dayBudget && (
                              <div className="text-left sm:text-right tabular-nums">
                                <div className="font-serif text-xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                                  {formatMoney(dayBudget.originalAmount, activeTrip.baseCurrency)}
                                </div>
                                {showConverted && dayBudget.convertedAmount !== null && (
                                  <div className="text-[11px] text-[#8A6D3B] dark:text-[#D6AD65]">
                                    ≈ {formatMoney(dayBudget.convertedAmount, displayCurrency)}
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="no-print flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenRegenDay(openRegenDay === day.dayNumber ? null : day.dayNumber)
                                }
                                disabled={regeneratingDay === day.dayNumber}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 text-[11px] font-medium hover:border-[#C5A46D] transition-colors cursor-pointer"
                              >
                                {regeneratingDay === day.dayNumber ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <RefreshCw className="w-3 h-3" />
                                )}
                                <span>Regenerate</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingActivity({
                                    dayNumber: day.dayNumber,
                                    activity: makeEmptyActivity(),
                                    isNew: true,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F6F0E5] dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 text-[11px] font-semibold hover:border-[#C5A46D] transition-colors cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Inline Regenerate Accordion */}
                        <AnimatedCollapse open={openRegenDay === day.dayNumber}>
                          <div className="no-print p-3.5 rounded-2xl bg-[#F6F0E5]/70 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              placeholder={`Optional direction for Day ${day.dayNumber} (e.g. More cafes, less walking)`}
                              value={regenInstructions[day.dayNumber] || ''}
                              onChange={(e) =>
                                setRegenInstructions((prev) => ({
                                  ...prev,
                                  [day.dayNumber]: e.target.value,
                                }))
                              }
                              className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs focus:outline-none focus:border-[#C5A46D]"
                            />
                            <button
                              type="button"
                              disabled={regeneratingDay === day.dayNumber}
                              onClick={() => void handleRegenerateDay(day.dayNumber)}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              {regeneratingDay === day.dayNumber && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              <span>Replace Day {day.dayNumber}</span>
                            </button>
                          </div>
                        </AnimatedCollapse>

                        {/* Vertical Timeline with Drag-and-Drop Reorder */}
                        {day.activities.length === 0 ? (
                          <div className="py-8 text-center rounded-2xl bg-[#F6F0E5]/45 dark:bg-white/[0.02] border border-dashed border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 space-y-2">
                            <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55">
                              No activities scheduled yet for Day {day.dayNumber}.
                            </p>
                          </div>
                        ) : (
                          <div className="relative">
                            {/* Vertical timeline rail */}
                            <div
                              className="hidden sm:block absolute left-[11px] top-4 bottom-4 w-px bg-[#D8C5A5]/65 dark:bg-white/10"
                              aria-hidden="true"
                            />
                            <Reorder.Group
                              axis="y"
                              values={day.activities}
                              onReorder={(next) => handleDragReorderLocal(day.dayNumber, next)}
                              className="space-y-3"
                            >
                              {day.activities.map((act, actIdx) => {
                                const isExpanded = expandedActivityIds.has(act.id);
                                const isFocused =
                                  focusedStop?.label === act.title &&
                                  focusedStop?.place === (act.place?.trim() || act.title);
                                const catLabel =
                                  BUDGET_CATEGORIES.find((c) => c.key === act.category)?.label ||
                                  act.category;

                                return (
                                  <Reorder.Item
                                    key={act.id}
                                    value={act}
                                    onDragEnd={commitDragReorder}
                                    className="relative sm:pl-8"
                                  >
                                    {/* Timeline Node */}
                                    <span
                                      className={`hidden sm:block absolute left-[6px] top-5 w-[11px] h-[11px] rounded-full ring-4 ring-white dark:ring-[#18181B] ${slotDotColor(act.slot)}`}
                                      aria-hidden="true"
                                    />

                                    <div
                                      className={`rounded-2xl border transition-colors ${
                                        isFocused
                                          ? 'bg-[#C5A46D]/10 border-[#C5A46D]/70'
                                          : 'bg-[#FBF9F4] dark:bg-[#131316] border-[#D8C5A5]/55 dark:border-[#D6AD65]/14 hover:border-[#C5A46D]/45'
                                      }`}
                                    >
                                      <div className="p-3.5 sm:p-4 flex items-start gap-3">
                                        {/* Drag handle */}
                                        <span
                                          title="Drag to reorder"
                                          className="no-print hidden sm:inline-flex items-center justify-center pt-1 text-[#292722]/35 dark:text-[#F6F0E5]/30 hover:text-[#C5A46D] cursor-grab active:cursor-grabbing shrink-0"
                                        >
                                          <GripVertical className="w-4 h-4" />
                                        </span>

                                        {/* Main expandable summary button */}
                                        <button
                                          type="button"
                                          onClick={() => toggleActivityExpanded(act.id)}
                                          className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                                          aria-expanded={isExpanded}
                                        >
                                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] uppercase tracking-[0.14em] font-semibold">
                                            <span className="text-[#8A6D3B] dark:text-[#D6AD65]">
                                              {act.slot}
                                            </span>
                                            <span className="opacity-35">·</span>
                                            <span className="text-[#292722]/65 dark:text-[#F6F0E5]/60">
                                              {catLabel}
                                            </span>
                                            <span className="opacity-35">·</span>
                                            <span
                                              className={
                                                act.costType === 'verified'
                                                  ? 'text-emerald-700 dark:text-emerald-400'
                                                  : 'text-amber-700 dark:text-amber-300'
                                              }
                                            >
                                              {act.costType === 'verified' ? 'Verified' : 'Estimated'}
                                            </span>
                                          </div>
                                          <h4 className="font-semibold text-sm sm:text-[15px] text-[#18181B] dark:text-[#F3EFE8] leading-snug">
                                            {act.title}
                                          </h4>
                                          <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/60 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                                            <span className="truncate max-w-[220px]">{act.place}</span>
                                            <span className="opacity-40">·</span>
                                            <span className="inline-flex items-center gap-1">
                                              <Clock className="w-3 h-3" />
                                              {formatDuration(act.durationMinutes)}
                                            </span>
                                            {act.distanceKm > 0 && (
                                              <>
                                                <span className="opacity-40">·</span>
                                                <span>{act.distanceKm} km</span>
                                              </>
                                            )}
                                          </div>
                                        </button>

                                        {/* Trailing price + chevron */}
                                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                                          <div className="text-right tabular-nums">
                                            <div className="font-serif text-base sm:text-lg font-semibold text-[#18181B] dark:text-[#F3EFE8] leading-none">
                                              {formatMoney(act.estimatedCost, activeTrip.baseCurrency)}
                                            </div>
                                            {showConverted && budget.conversionRateUsed !== null && (
                                              <div className="text-[10px] text-[#8A6D3B] dark:text-[#D6AD65] mt-0.5">
                                                ≈{' '}
                                                {formatMoney(
                                                  act.estimatedCost * budget.conversionRateUsed,
                                                  displayCurrency,
                                                )}
                                              </div>
                                            )}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => toggleActivityExpanded(act.id)}
                                            aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                                            className="no-print p-1 rounded-md text-[#292722]/45 dark:text-[#F6F0E5]/45 hover:text-[#C5A46D] cursor-pointer"
                                          >
                                            <motion.span
                                              animate={{ rotate: isExpanded ? 180 : 0 }}
                                              transition={{ duration: 0.18, ease: EASE_LUXURY }}
                                              className="inline-flex"
                                            >
                                              <ChevronDown className="w-3.5 h-3.5" />
                                            </motion.span>
                                          </button>
                                        </div>
                                      </div>

                                      {/* Expanded Details & Action Bar */}
                                      <AnimatedCollapse open={isExpanded}>
                                        <div className="px-4 pb-4 pt-2 border-t border-[#D8C5A5]/40 dark:border-[#D6AD65]/12 space-y-3">
                                          {act.tips && (
                                            <p className="text-xs text-[#292722]/80 dark:text-[#F6F0E5]/75 leading-relaxed">
                                              <span className="font-semibold text-[#8A6D3B] dark:text-[#D6AD65]">
                                                Tip:{' '}
                                              </span>
                                              {act.tips}
                                            </p>
                                          )}
                                          {act.source && (
                                            <p className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/50">
                                              Source: {act.source}
                                            </p>
                                          )}

                                          <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-1">
                                            <button
                                              type="button"
                                              onClick={() => handleShowStopOnMap(act)}
                                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C5A46D]/15 hover:bg-[#C5A46D]/25 text-[#7A5E2B] dark:text-[#E3C996] text-[11px] font-semibold transition-colors cursor-pointer"
                                            >
                                              <MapPin className="w-3 h-3" />
                                              <span>Show on Map</span>
                                            </button>

                                            <div className="flex flex-wrap items-center gap-1">
                                              <button
                                                type="button"
                                                disabled={actIdx === 0}
                                                onClick={() =>
                                                  void handleReorderActivity(day.dayNumber, actIdx, -1)
                                                }
                                                aria-label="Move activity up"
                                                className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 disabled:opacity-30 hover:border-[#C5A46D] cursor-pointer"
                                              >
                                                <ArrowUp className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={actIdx === day.activities.length - 1}
                                                onClick={() =>
                                                  void handleReorderActivity(day.dayNumber, actIdx, 1)
                                                }
                                                aria-label="Move activity down"
                                                className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 disabled:opacity-30 hover:border-[#C5A46D] cursor-pointer"
                                              >
                                                <ArrowDown className="w-3 h-3" />
                                              </button>
                                              {activeTrip.days.length > 1 && (
                                                <select
                                                  aria-label="Move to another day"
                                                  value={day.dayNumber}
                                                  onChange={(e) =>
                                                    void handleMoveActivityToDay(
                                                      day.dayNumber,
                                                      act.id,
                                                      Number(e.target.value),
                                                    )
                                                  }
                                                  className="px-1.5 py-1 rounded-lg bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 text-[10px]"
                                                >
                                                  {activeTrip.days.map((d) => (
                                                    <option key={d.dayNumber} value={d.dayNumber}>
                                                      Move → D{d.dayNumber}
                                                    </option>
                                                  ))}
                                                </select>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setEditingActivity({
                                                    dayNumber: day.dayNumber,
                                                    activity: { ...act },
                                                    isNew: false,
                                                  })
                                                }
                                                aria-label="Edit activity"
                                                className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 hover:border-[#C5A46D] cursor-pointer"
                                              >
                                                <Pencil className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  void handleDeleteActivity(day.dayNumber, act.id)
                                                }
                                                aria-label="Delete activity"
                                                className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 hover:border-rose-400 hover:text-rose-500 cursor-pointer"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      </AnimatedCollapse>
                                    </div>
                                  </Reorder.Item>
                                );
                              })}
                            </Reorder.Group>
                          </div>
                        )}
                      </section>
                    </ScrollReveal>
                  );
                })}
              </div>

              {/* RIGHT: Intelligence Rail (Weather, Map, Budget Analytics, Versions) */}
              <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
                {/* Map & Weather */}
                <div
                  ref={mapSectionRef}
                  className={`space-y-6 ${
                    mobilePanel === 'map' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <WeatherPanel place={activeTrip.destination} compact />
                  <InteractiveMap
                    place={activeTrip.destination}
                    title={activeTrip.destination}
                    compact
                    route={activeRoute}
                    focusPlace={focusedStop?.place || null}
                    focusLabel={focusedStop?.label || null}
                    onClearFocus={() => setFocusedStop(null)}
                  />
                  <RoutePanel
                    key={`${activeTrip.id}-${activeTrip.origin || ''}-${activeTrip.destination}`}
                    initialFrom={activeTrip.origin || ''}
                    initialTo={activeTrip.destination}
                    compact
                    onRouteLoaded={setActiveRoute}
                  />
                </div>

                {/* Animated Budget Tracker */}
                <div
                  className={`print-surface print-break-avoid bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-6 space-y-5 ${
                    mobilePanel === 'budget' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-[#C5A46D]" />
                      <h3 className="font-serif text-xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                        Budget Tracker
                      </h3>
                    </div>
                    <select
                      aria-label="Convert display currency"
                      value={displayCurrency}
                      onChange={(e) =>
                        void handleDisplayCurrencyChange(e.target.value as SupportedCurrency)
                      }
                      className="no-print px-2.5 py-1.5 rounded-xl bg-[#F6F0E5] dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 text-xs font-semibold"
                    >
                      {CURRENCY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Animated Total + Target Pacing */}
                  <div className="space-y-3 pb-4 border-b border-[#D8C5A5]/45 dark:border-[#D6AD65]/14">
                    <div>
                      <div className="text-[11px] uppercase tracking-[0.12em] text-[#292722]/55 dark:text-[#F6F0E5]/50">
                        Total ({activeTrip.travellers}{' '}
                        {activeTrip.travellers === 1 ? 'traveller' : 'travellers'})
                      </div>
                      <div className="font-serif text-3xl font-semibold text-[#18181B] dark:text-[#F3EFE8] mt-0.5">
                        <AnimatedCounter
                          value={budget.totalOriginal}
                          format={(v) => formatMoney(v, activeTrip.baseCurrency)}
                        />
                      </div>
                      {showConverted && budget.totalConverted !== null && (
                        <div className="text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] mt-0.5 tabular-nums">
                          ≈ {formatMoney(budget.totalConverted, displayCurrency)}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-[#292722]/65 dark:text-[#F6F0E5]/60">Per person</span>
                      <span className="font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                        {formatMoney(budget.perPersonOriginal, activeTrip.baseCurrency)}
                        {showConverted && budget.perPersonConverted !== null
                          ? ` (≈ ${formatMoney(budget.perPersonConverted, displayCurrency)})`
                          : ''}
                      </span>
                    </div>

                    {budgetPacingRatio !== null && budget.targetDeltaOriginal !== null && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="text-[#292722]/65 dark:text-[#F6F0E5]/60">
                            Target: {formatMoney(activeTrip.budgetAmount, activeTrip.baseCurrency)}
                          </span>
                          <span
                            className={`font-semibold ${
                              budget.targetDeltaOriginal >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {budget.targetDeltaOriginal >= 0
                              ? `${formatMoney(budget.targetDeltaOriginal, activeTrip.baseCurrency)} under`
                              : `${formatMoney(Math.abs(budget.targetDeltaOriginal), activeTrip.baseCurrency)} over`}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#E8DFCE]/65 dark:bg-white/[0.08] overflow-hidden">
                          <motion.div
                            className={`h-full rounded-full origin-left ${
                              budgetPacingRatio <= 1 ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                            initial={prefersReduced ? false : { scaleX: 0 }}
                            animate={{ scaleX: Math.min(1, Math.max(0, budgetPacingRatio)) }}
                            transition={{ duration: prefersReduced ? 0 : 0.6, ease: EASE_LUXURY }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Donut Chart */}
                  <SpendDonutChart
                    size={164}
                    segments={budgetDonutSegments}
                    totalLabel="Trip Est."
                    formatValue={(v) => formatMoney(v, activeTrip.baseCurrency)}
                    emptyMessage="Add activity costs to visualize your budget breakdown."
                  />

                  {/* Category Bars */}
                  {budgetBarItems.length > 0 && (
                    <div className="pt-2 border-t border-[#D8C5A5]/45 dark:border-[#D6AD65]/14">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#292722]/55 dark:text-[#F6F0E5]/50 mb-3">
                        App-Calculated Categories
                      </div>
                      <ContributionBars
                        items={budgetBarItems}
                        formatValue={(v) => formatMoney(v, activeTrip.baseCurrency)}
                      />
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#D8C5A5]/45 dark:border-[#D6AD65]/14 space-y-1 text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/55 tabular-nums">
                    <div>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {budget.verifiedCount}
                      </span>{' '}
                      verified ·{' '}
                      <span className="font-semibold text-amber-700 dark:text-amber-300">
                        {budget.estimatedCount}
                      </span>{' '}
                      estimated items
                    </div>
                    {ratesError && displayCurrency !== activeTrip.baseCurrency ? (
                      <div className="text-amber-700 dark:text-amber-300">{ratesError}</div>
                    ) : rates ? (
                      <div>
                        Rates: {rates.source} · {rates.date}
                      </div>
                    ) : null}
                    <div>Sums and conversions are computed by code — confirm prices locally.</div>
                  </div>
                </div>

                {/* Version History */}
                <div
                  className={`no-print bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-6 space-y-4 ${
                    mobilePanel === 'versions' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-[#C5A46D]" />
                    <h3 className="font-serif text-xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                      Version History
                    </h3>
                  </div>

                  {!canPersist ? (
                    <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/60">
                      Sign in with a verified account to keep up to 20 version snapshots and restore past edits.
                    </p>
                  ) : versions.length === 0 ? (
                    <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55">
                      Saved snapshots appear here as you refine this itinerary.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {versions.map((ver, idx) => (
                        <div
                          key={ver.id}
                          className="p-3 rounded-xl bg-[#F6F0E5]/55 dark:bg-[#0B0A08] border border-[#D8C5A5]/50 dark:border-[#D6AD65]/14 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                                v{ver.versionNumber} · {ver.note}
                              </div>
                              <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/55">
                                {idx === 0
                                  ? 'Latest saved'
                                  : summarizeDaysDiff(ver.days, activeTrip.days)}
                              </div>
                            </div>
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleRestoreVersion(ver)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8C5A5]/70 dark:border-[#D6AD65]/28 text-[10px] font-semibold hover:border-[#C5A46D] shrink-0 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Restore</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible AI Travel Assistant Slide-In Drawer */}
      <AnimatePresence>
        {assistantOpen && activeTrip && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.08 : 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setAssistantOpen(false);
            }}
            className="no-print fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
          >
            <motion.aside
              initial={prefersReduced ? false : { x: '100%' }}
              animate={{ x: 0 }}
              exit={prefersReduced ? undefined : { x: '100%' }}
              transition={{ duration: prefersReduced ? 0 : 0.28, ease: EASE_LUXURY }}
              className="w-full max-w-md h-full bg-white dark:bg-[#161619] border-l border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 shadow-2xl flex flex-col"
              aria-label="AI Travel Assistant"
            >
              <div className="p-5 border-b border-[#D8C5A5]/55 dark:border-[#D6AD65]/18 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#C5A46D]/18 border border-[#C5A46D]/35 text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-serif text-xl font-semibold text-[#18181B] dark:text-[#F3EFE8] leading-tight">
                      AI Trip Assistant
                    </h3>
                    <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/55 truncate">
                      Proposals for {activeTrip.destination} · Review before saving
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAssistantOpen(false)}
                  aria-label="Close AI assistant"
                  className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* Quick suggestion buttons */}
                <div className="space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#292722]/55 dark:text-[#F6F0E5]/50">
                    Quick Adjustments
                  </div>
                  <div className="flex flex-col gap-2">
                    {ASSISTANT_PROMPTS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={proposing}
                        onClick={() => {
                          setProposalInput(chip);
                          void submitProposal(chip);
                        }}
                        className="text-left px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/55 dark:border-[#D6AD65]/14 hover:border-[#C5A46D]/60 text-xs text-[#18181B] dark:text-[#F3EFE8] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Loading indicator */}
                {proposing && (
                  <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#C5A46D]/40 flex items-center gap-2.5 text-xs">
                    <Loader2 className="w-4 h-4 animate-spin text-[#C5A46D] shrink-0" />
                    <span>Preparing a proposed update and diff...</span>
                  </div>
                )}

                {/* Active Proposal Diff */}
                {proposal && !proposing && (
                  <motion.div
                    initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: EASE_LUXURY }}
                    className="p-4 rounded-2xl bg-[#C5A46D]/12 border border-[#C5A46D] space-y-3"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8A6D3B] dark:text-[#D6AD65]">
                      Proposed Change — Review Before Applying
                    </div>
                    <p className="text-xs text-[#18181B] dark:text-[#F3EFE8] leading-relaxed">
                      {proposal.summary}
                    </p>
                    <p className="text-[11px] text-[#292722]/70 dark:text-[#F6F0E5]/65 pt-1 border-t border-[#C5A46D]/30">
                      {summarizeDaysDiff(activeTrip.days, proposal.days)}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <MagneticButton
                        type="button"
                        onClick={() => void handleAcceptProposal()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b8955d] cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Accept & Save</span>
                      </MagneticButton>
                      <button
                        type="button"
                        onClick={() => setProposal(null)}
                        className="px-4 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/28 text-xs font-medium cursor-pointer"
                      >
                        Discard
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* Session Proposal History */}
                {proposalHistory.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#292722]/55 dark:text-[#F6F0E5]/50">
                      Session Prompts
                    </div>
                    <ul className="space-y-2">
                      {proposalHistory.map((item, idx) => (
                        <li
                          key={`${item.prompt}-${idx}`}
                          className="p-3 rounded-xl bg-[#F6F0E5]/50 dark:bg-[#0B0A08] border border-[#D8C5A5]/45 dark:border-[#D6AD65]/12 space-y-1 text-xs"
                        >
                          <div className="font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                            {item.prompt}
                          </div>
                          <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/60 line-clamp-2">
                            {item.summary}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => void handleProposeChange(e)}
                className="p-4 border-t border-[#D8C5A5]/55 dark:border-[#D6AD65]/18 flex gap-2"
              >
                <input
                  type="text"
                  maxLength={600}
                  value={proposalInput}
                  onChange={(e) => setProposalInput(e.target.value)}
                  placeholder="Describe the change you want..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:border-[#C5A46D]"
                />
                <button
                  type="submit"
                  disabled={proposing || !proposalInput.trim()}
                  aria-label="Send proposal request"
                  className="px-3.5 py-2.5 rounded-xl bg-[#C5A46D] text-[#141416] hover:bg-[#b8955d] disabled:opacity-50 inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  {proposing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Activity Add / Edit Modal */}
      <AnimatePresence>
        {editingActivity && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.08 : 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditingActivity(null);
            }}
            className="no-print fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.form
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: prefersReduced ? 0 : 0.22, ease: EASE_LUXURY }}
              onSubmit={handleSaveActivity}
              className="w-full max-w-lg bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8A6D3B] dark:text-[#D6AD65]">
                    Day {editingActivity.dayNumber}
                  </div>
                  <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                    {editingActivity.isNew ? 'Add Activity' : 'Edit Activity'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingActivity(null)}
                  aria-label="Close modal"
                  className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={editingActivity.activity.title}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: { ...editingActivity.activity, title: e.target.value },
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:border-[#C5A46D]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Place / Area</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={editingActivity.activity.place}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: { ...editingActivity.activity, place: e.target.value },
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:border-[#C5A46D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Time Slot</label>
                  <select
                    value={editingActivity.activity.slot}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: {
                          ...editingActivity.activity,
                          slot: e.target.value as ActivitySlot,
                        },
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs"
                  >
                    {ACTIVITY_SLOTS.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Budget Category</label>
                  <select
                    value={editingActivity.activity.category}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: {
                          ...editingActivity.activity,
                          category: e.target.value as BudgetCategory,
                        },
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs"
                  >
                    {BUDGET_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    Cost ({activeTrip?.baseCurrency || currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingActivity.activity.estimatedCost}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: {
                          ...editingActivity.activity,
                          estimatedCost: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Cost Label</label>
                  <select
                    value={editingActivity.activity.costType}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: {
                          ...editingActivity.activity,
                          costType: e.target.value as CostType,
                        },
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs"
                  >
                    <option value="estimated">Estimated</option>
                    <option value="verified">Verified (confirmed locally)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Duration (minutes)</label>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={editingActivity.activity.durationMinutes}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: {
                          ...editingActivity.activity,
                          durationMinutes: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Distance (km)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={editingActivity.activity.distanceKm}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: {
                          ...editingActivity.activity,
                          distanceKm: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Source Note</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={editingActivity.activity.source}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: { ...editingActivity.activity, source: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Tips</label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={editingActivity.activity.tips}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        activity: { ...editingActivity.activity, tips: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#0B0A08] border border-[#D8C5A5]/75 dark:border-[#D6AD65]/22 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingActivity(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/28 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b8955d] cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Save Activity</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
