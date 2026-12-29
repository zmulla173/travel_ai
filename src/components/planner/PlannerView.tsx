import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  FileJson,
  FileText,
  History,
  Link2,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AnimatedCollapse,
  EASE_LUXURY,
  MagneticButton,
  ScrollReveal,
  Tooltip,
} from '../motion/MotionPrimitives';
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

export function PlannerView({
  initialDestination = '',
  onConsumeInitialDestination,
  onOpenAuth,
}: PlannerViewProps) {
  const { user, profile, isGuest, isVerified } = useAuth();
  const { language: globalLanguage, t } = useLanguage();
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
  const [mobilePanel, setMobilePanel] = useState<'plan' | 'budget' | 'versions'>('plan');
  const [activeRoute, setActiveRoute] = useState<RouteResult | null>(null);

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

  const [proposalInput, setProposalInput] = useState('');
  const [proposing, setProposing] = useState(false);
  const [proposal, setProposal] = useState<TripProposal | null>(null);

  const [editingActivity, setEditingActivity] = useState<{ dayNumber: number; activity: TripActivity; isNew: boolean } | null>(null);
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
      // Load temporary guest trip if present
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
      setSavedTrips((prev) => prev.map((t) => (t.id === toSave.id ? toSave : t)));
      if (versionNote) {
        await saveTripVersion(toSave, nextVersionNum, versionNote);
        const vers = await listTripVersions(user.uid, toSave.id);
        setVersions(vers);
      }
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setProposal(null);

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
      } else {
        setVersions([]);
        setStatusMessage('Itinerary ready. Sign in with a verified account to save permanently or create a share link.');
      }
    } catch (err) {
      const withUsage = err as Error & { usage?: TripUsageSnapshot };
      if (withUsage.usage) setUsage(withUsage.usage);
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate itinerary.');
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
      setStatusMessage(`Day ${dayNumber} updated without changing other days.`);
    } catch (err) {
      const withUsage = err as Error & { usage?: TripUsageSnapshot };
      if (withUsage.usage) setUsage(withUsage.usage);
      setErrorMessage(err instanceof Error ? err.message : 'Could not regenerate that day.');
    } finally {
      setRegeneratingDay(null);
    }
  };

  const handleProposeChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !proposalInput.trim()) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setProposing(true);

    try {
      const result = await proposeChangeApi(
        inputFromTrip(activeTrip),
        activeTrip.days,
        proposalInput.trim(),
      );
      setUsage(result.usage);
      setProposal(result.proposal);
    } catch (err) {
      const withUsage = err as Error & { usage?: TripUsageSnapshot };
      if (withUsage.usage) setUsage(withUsage.usage);
      setErrorMessage(err instanceof Error ? err.message : 'Could not prepare a change proposal.');
    } finally {
      setProposing(false);
    }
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
    setStatusMessage('Applied proposed changes and saved a version snapshot.');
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
    setStatusMessage(`Restored itinerary to Version ${version.versionNumber}.`);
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
    setStatusMessage(editingActivity.isNew ? 'Activity added.' : 'Activity updated.');
  };

  const handleDeleteActivity = async (dayNumber: number, activityId: string) => {
    if (!activeTrip) return;
    const nextDays = activeTrip.days.map((d) =>
      d.dayNumber === dayNumber
        ? { ...d, activities: d.activities.filter((a) => a.id !== activityId) }
        : d,
    );
    await persistTripChange({ ...activeTrip, days: nextDays }, `Removed activity from Day ${dayNumber}`);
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
      return;
    }
    try {
      const targetTrip = activeTrip?.id === tripId ? activeTrip : savedTrips.find((t) => t.id === tripId);
      await deleteTrip(tripId, user?.uid, targetTrip?.shareToken);
      const remaining = savedTrips.filter((t) => t.id !== tripId);
      setSavedTrips(remaining);
      if (activeTrip?.id === tripId) {
        setActiveTrip(remaining[0] || null);
        setVersions([]);
        setActiveShare(null);
      }
      setConfirmDeleteTripId(null);
      setStatusMessage('Trip deleted.');
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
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
        prev.map((t) => (t.id === activeTrip.id ? { ...t, shareToken: created.token } : t)),
      );
      setStatusMessage('Created a read-only share link valid for 30 days.');
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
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
      setStatusMessage('Share link revoked. Anyone opening it will see an unavailable notice.');
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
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

  const showConverted = Boolean(
    activeTrip && budget && displayCurrency !== activeTrip.baseCurrency && budget.totalConverted !== null,
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
      {/* Header */}
      <ScrollReveal className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#C5A46D] mb-2">
            {t.planner.eyebrow}
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">
            {t.planner.title}
          </h1>
          <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 mt-2 max-w-2xl">
            Generate a calm-paced itinerary, edit activities freely, and view exact totals calculated by the app — never by AI.
          </p>
        </div>

        {usage && (
          <div className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 shrink-0">
            <span className="font-semibold">{usage.itinerariesRemaining}</span> of {usage.itinerariesLimit} itineraries left today
            {' · '}
            <span>{usage.tier === 'registered' ? 'Verified Account' : 'Guest Tier'}</span>
          </div>
        )}
      </ScrollReveal>

      {/* Trip Creation Form */}
      <form
        onSubmit={handleGenerate}
        className="no-print bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] p-6 sm:p-8 space-y-5 shadow-sm"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold mb-1.5" htmlFor="planner-destination">
              Destination *
            </label>
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24]">
              <MapPin className="w-4 h-4 text-[#C5A46D] shrink-0" />
              <input
                id="planner-destination"
                type="text"
                required
                maxLength={120}
                placeholder="e.g. Udaipur, Munnar, Leh, Kyoto"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none placeholder:text-[#292722]/45 dark:placeholder:text-[#F6F0E5]/45"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1.5" htmlFor="planner-days">
              Days (1–14)
            </label>
            <input
              id="planner-days"
              type="number"
              min={1}
              max={14}
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-sm focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1.5" htmlFor="planner-travellers">
              Travellers
            </label>
            <input
              id="planner-travellers"
              type="number"
              min={1}
              max={20}
              value={travellers}
              onChange={(e) => setTravellers(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-sm focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={generating}
              className="w-full py-2.5 px-5 rounded-xl bg-[#C5A46D] text-[#171612] font-semibold text-sm hover:bg-[#b08f5a] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2"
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

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            aria-expanded={showOptional}
            onClick={() => setShowOptional(!showOptional)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A6D3B] dark:text-[#C5A46D] hover:underline"
          >
            <motion.span
              animate={{ rotate: showOptional ? 180 : 0 }}
              transition={{ duration: 0.2, ease: EASE_LUXURY }}
              className="inline-flex"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </motion.span>
            <span>{showOptional ? 'Hide optional preferences' : 'Add origin, budget, currency, pace & interests'}</span>
          </button>
          {!canPersist && (
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="text-xs font-medium text-[#292722]/70 dark:text-[#F6F0E5]/70 underline underline-offset-2 hover:text-[#C5A46D]"
            >
              Sign in to save trips & share links
            </button>
          )}
        </div>

        <AnimatedCollapse open={showOptional}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-[#D8C5A5]/50 dark:border-[#2f2b24]">
            <div>
              <label className="block text-xs font-medium mb-1">Origin City</label>
              <input
                type="text"
                placeholder="e.g. Mumbai"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Budget ({currency})</label>
              <input
                type="number"
                min={0}
                placeholder="Optional total"
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Base Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as ChatLanguage)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              >
                {CHAT_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label} ({opt.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Interests</label>
              <input
                type="text"
                placeholder="Heritage, food, nature"
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Stay Style</label>
              <input
                type="text"
                placeholder="Boutique, heritage, budget"
                value={stayStyle}
                onChange={(e) => setStayStyle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Transport</label>
              <input
                type="text"
                placeholder="Train, flight, self-drive"
                value={transport}
                onChange={(e) => setTransport(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Pace</label>
              <select
                value={pace}
                onChange={(e) => setPace(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              >
                <option value="Relaxed">Relaxed</option>
                <option value="Balanced">Balanced</option>
                <option value="Packed">Packed</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium mb-1">Special Needs / Notes</label>
              <input
                type="text"
                placeholder="Vegetarian meals, senior-friendly pacing, stroller access"
                value={specialNeeds}
                onChange={(e) => setSpecialNeeds(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
              />
            </div>
          </div>
        </AnimatedCollapse>
      </form>

      {/* Inline Status / Error Feedback */}
      <AnimatePresence>
        {errorMessage && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: EASE_LUXURY }}
            className="no-print p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            <button type="button" onClick={() => setErrorMessage(null)} aria-label="Dismiss error">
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
            className="no-print p-3.5 rounded-2xl bg-white dark:bg-[#24221D] border border-[#C5A46D] text-xs flex items-center justify-between gap-3"
          >
            <span>{statusMessage}</span>
            <button type="button" onClick={() => setStatusMessage(null)} aria-label="Dismiss notice">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Saved Trips Selector (verified users) */}
      {canPersist && (savedTrips.length > 0 || loadingTrips) && (
        <div className="no-print flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs font-semibold text-[#292722]/60 dark:text-[#F6F0E5]/60 shrink-0 mr-1">
            Saved Trips:
          </span>
          {loadingTrips ? (
            <div className="flex items-center gap-2">
              <div className="h-7 w-24 rounded-xl bg-[#F4F3EF] dark:bg-[#24221D] taverse-skeleton-shimmer" />
              <div className="h-7 w-28 rounded-xl bg-[#F4F3EF] dark:bg-[#24221D] taverse-skeleton-shimmer" />
            </div>
          ) : (
            savedTrips.map((trip) => (
              <button
                key={trip.id}
                type="button"
                onClick={() => void selectTrip(trip)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  activeTrip?.id === trip.id
                    ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D] font-semibold'
                    : 'bg-white dark:bg-[#24221D] border-[#D8C5A5] dark:border-[#2f2b24] hover:border-[#C5A46D]'
                }`}
              >
                {trip.destination} ({trip.durationDays}d)
              </button>
            ))
          )}
        </div>
      )}

      {/* Empty State */}
      {!activeTrip && !generating && (
        <div className="bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#C5A46D]/15 text-[#8A6D3B] dark:text-[#C5A46D] flex items-center justify-center mx-auto">
            <Calendar className="w-6 h-6" />
          </div>
          <h2 className="font-serif text-2xl font-bold">No itinerary yet</h2>
          <p className="text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-md mx-auto">
            Enter a destination, number of days, and travellers above to draft a structured day-wise plan with transparent budget estimates.
          </p>
        </div>
      )}

      {/* Active Trip Workspace */}
      {activeTrip && budget && (
        <div className="space-y-6">
          {/* Mobile View Switcher */}
          <div className="no-print flex lg:hidden items-center gap-2 border-b border-[#D8C5A5] dark:border-[#2f2b24] pb-3">
            {(['plan', 'budget', 'versions'] as const).map((panel) => (
              <button
                key={panel}
                type="button"
                onClick={() => setMobilePanel(panel)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize ${
                  mobilePanel === panel
                    ? 'bg-[#C5A46D] text-[#171612]'
                    : 'bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#2f2b24]'
                }`}
              >
                {panel === 'plan' ? 'Itinerary' : panel === 'budget' ? 'Budget' : `Versions (${versions.length})`}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT: Itinerary & Controls */}
            <div className={`lg:col-span-8 space-y-6 ${mobilePanel !== 'plan' ? 'hidden lg:block' : ''}`}>
              {/* Trip Summary Card */}
              <div className="print-surface bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-[220px]">
                    <div className="text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#C5A46D]">
                      {activeTrip.destination}
                      {activeTrip.origin ? ` · From ${activeTrip.origin}` : ''}
                    </div>
                    <h2 className="font-serif text-3xl font-bold">{activeTrip.title}</h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
                      <span>{activeTrip.durationDays} Days</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {activeTrip.travellers} {activeTrip.travellers === 1 ? 'Traveller' : 'Travellers'}
                      </span>
                      {activeTrip.startDate && (
                        <>
                          <span>·</span>
                          <span>Starts {activeTrip.startDate}</span>
                        </>
                      )}
                      {saving && (
                        <>
                          <span>·</span>
                          <span className="text-[#8A6D3B] dark:text-[#C5A46D]">Saving...</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Delete Trip control */}
                  <div className="no-print">
                    {confirmDeleteTripId === activeTrip.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeleteTrip(activeTrip.id)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTripId(null)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#D8C5A5] text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTripId(activeTrip.id)}
                        className="p-2 rounded-xl border border-[#D8C5A5] dark:border-[#2f2b24] text-[#292722]/65 dark:text-[#F6F0E5]/65 hover:text-red-600 hover:border-red-300"
                        aria-label="Delete trip"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {activeTrip.summary && (
                  <p className="text-sm text-[#292722]/85 dark:text-[#F6F0E5]/85 leading-relaxed">
                    {activeTrip.summary}
                  </p>
                )}

                {activeTrip.assumptions.length > 0 && (
                  <div className="p-4 rounded-2xl bg-[#F6F0E5]/50 dark:bg-[#171612] border border-[#D8C5A5]/60 dark:border-[#2f2b24] space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#C5A46D]">
                      Assumptions Made
                    </div>
                    <ul className="list-disc pl-5 text-xs space-y-0.5 text-[#292722]/80 dark:text-[#F6F0E5]/80">
                      {activeTrip.assumptions.map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Export & Share Bar */}
                <div className="no-print flex flex-wrap items-center gap-2 pt-3 border-t border-[#D8C5A5]/60 dark:border-[#2f2b24]">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `${activeTrip.destination.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-itinerary.txt`,
                        buildTextExport(activeTrip, budget),
                        'text/plain;charset=utf-8',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F6F0E5] dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs font-medium hover:border-[#C5A46D]"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `${activeTrip.destination.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-itinerary.json`,
                        JSON.stringify({ trip: activeTrip, budgetSummary: budget }, null, 2),
                        'application/json',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F6F0E5] dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs font-medium hover:border-[#C5A46D]"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>
                  <button
                    type="button"
                    disabled={sharing}
                    onClick={() => void handleCreateShareLink()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F6F0E5] dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs font-medium hover:border-[#C5A46D] disabled:opacity-60"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{activeShare && !activeShare.revoked ? 'Refresh Share Link' : 'Create Share Link'}</span>
                  </button>
                </div>

                {/* Active Share Link Box */}
                {activeShare && (
                  <div className="no-print p-4 rounded-2xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold">
                        {activeShare.revoked
                          ? 'Share link revoked'
                          : 'Read-only share link active (30 days · no email or private notes included)'}
                      </span>
                      {!activeShare.revoked && (
                        <button
                          type="button"
                          disabled={sharing}
                          onClick={() => void handleRevokeShareLink()}
                          className="text-red-700 dark:text-red-400 font-semibold hover:underline"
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
                          className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#2f2b24] text-[11px] font-mono"
                        />
                        <Tooltip label={copiedLink ? 'Share link copied!' : 'Copy share link'}>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.94 }}
                            onClick={() => void handleCopyShareUrl()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#292722] dark:bg-[#F6F0E5] text-[#F6F0E5] dark:text-[#171612] text-xs font-semibold shrink-0"
                          >
                            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                          </motion.button>
                        </Tooltip>
                      </div>
                    )}
                  </div>
                )}

                {/* Ask AI to Propose Change */}
                <form
                  onSubmit={handleProposeChange}
                  className="no-print flex flex-col sm:flex-row gap-2 pt-3 border-t border-[#D8C5A5]/60 dark:border-[#2f2b24]"
                >
                  <input
                    type="text"
                    maxLength={600}
                    placeholder="Ask AI to adjust this plan (e.g. Make Day 2 slower and lower food spend)..."
                    value={proposalInput}
                    onChange={(e) => setProposalInput(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={proposing || !proposalInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[#292722] dark:bg-[#F6F0E5] text-[#F6F0E5] dark:text-[#171612] text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    {proposing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Propose Change</span>
                  </button>
                </form>

                {/* Proposal Preview Banner */}
                <AnimatePresence>
                  {proposal && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.24, ease: EASE_LUXURY }}
                      className="no-print p-5 rounded-2xl bg-[#C5A46D]/12 border border-[#C5A46D] space-y-3"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#C5A46D]">
                          Proposed AI Change — Review Before Applying
                        </div>
                        <p className="text-sm">{proposal.summary}</p>
                        <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
                          {summarizeDaysDiff(activeTrip.days, proposal.days)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <MagneticButton
                          type="button"
                          onClick={() => void handleAcceptProposal()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Accept & Save Version</span>
                        </MagneticButton>
                        <button
                          type="button"
                          onClick={() => setProposal(null)}
                          className="px-4 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#2f2b24] text-xs font-medium"
                        >
                          Reject
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Day-by-Day Cards */}
              {activeTrip.days.map((day, dayIdx) => {
                const dayBudget = budget.days[dayIdx];
                return (
                  <ScrollReveal key={day.dayNumber} delay={Math.min(dayIdx * 0.04, 0.2)}>
                  <section
                    className="print-surface print-break-avoid bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] p-6 sm:p-8 space-y-4 hover:border-[#C5A46D]/60 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D8C5A5]/60 dark:border-[#2f2b24] pb-4">
                      <div className="space-y-1">
                        <span className="text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#C5A46D]">
                          Day {day.dayNumber}
                        </span>
                        <h3 className="font-serif text-2xl font-bold">{day.title}</h3>
                        {day.summary && (
                          <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75">{day.summary}</p>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        {dayBudget && (
                          <div className="text-right">
                            <div className="text-sm font-bold">
                              {formatMoney(dayBudget.originalAmount, activeTrip.baseCurrency)}
                            </div>
                            {showConverted && dayBudget.convertedAmount !== null && (
                              <div className="text-[11px] text-[#8A6D3B] dark:text-[#C5A46D]">
                                ≈ {formatMoney(dayBudget.convertedAmount, displayCurrency)}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="no-print flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenRegenDay(openRegenDay === day.dayNumber ? null : day.dayNumber)
                            }
                            disabled={regeneratingDay === day.dayNumber}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D8C5A5] dark:border-[#2f2b24] text-[11px] font-medium hover:border-[#C5A46D]"
                          >
                            {regeneratingDay === day.dayNumber ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            <span>Regenerate Day</span>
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
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F6F0E5] dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-[11px] font-semibold hover:border-[#C5A46D]"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Activity</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <AnimatedCollapse open={openRegenDay === day.dayNumber}>
                      <div className="no-print p-3.5 rounded-2xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder={`Optional note for Day ${day.dayNumber} (e.g. More cafes, less walking)`}
                          value={regenInstructions[day.dayNumber] || ''}
                          onChange={(e) =>
                            setRegenInstructions((prev) => ({
                              ...prev,
                              [day.dayNumber]: e.target.value,
                            }))
                          }
                          className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={regeneratingDay === day.dayNumber}
                          onClick={() => void handleRegenerateDay(day.dayNumber)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#C5A46D] text-[#171612] text-xs font-semibold shrink-0"
                        >
                          Replace Day {day.dayNumber}
                        </button>
                      </div>
                    </AnimatedCollapse>

                    {/* Activities List */}
                    <div className="divide-y divide-[#D8C5A5]/45 dark:divide-[#2f2b24]">
                      {day.activities.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#292722]/60 dark:text-[#F6F0E5]/60">
                          No activities scheduled yet for Day {day.dayNumber}.
                        </p>
                      ) : (
                        day.activities.map((act, actIdx) => (
                          <div key={act.id} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="space-y-1 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] uppercase tracking-wider font-semibold">
                                <span className="text-[#8A6D3B] dark:text-[#C5A46D]">{act.slot}</span>
                                <span className="text-[#292722]/40 dark:text-[#F6F0E5]/40">·</span>
                                <span className="text-[#292722]/70 dark:text-[#F6F0E5]/70">
                                  {BUDGET_CATEGORIES.find((c) => c.key === act.category)?.label || act.category}
                                </span>
                                <span className="text-[#292722]/40 dark:text-[#F6F0E5]/40">·</span>
                                <span
                                  className={
                                    act.costType === 'verified'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-amber-800 dark:text-amber-300'
                                  }
                                >
                                  {act.costType === 'verified' ? 'Verified' : 'Estimated'}
                                </span>
                              </div>
                              <h4 className="font-semibold text-base">{act.title}</h4>
                              <div className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <span>{act.place}</span>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {formatDuration(act.durationMinutes)}
                                </span>
                                {act.distanceKm > 0 && (
                                  <>
                                    <span>·</span>
                                    <span>{act.distanceKm} km</span>
                                  </>
                                )}
                              </div>
                              {act.tips && (
                                <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 pt-0.5">
                                  Tip: {act.tips}
                                </p>
                              )}
                              {act.source && (
                                <p className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                                  Source: {act.source}
                                </p>
                              )}
                            </div>

                            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                              <div className="text-right">
                                <div className="text-sm font-bold">
                                  {formatMoney(act.estimatedCost, activeTrip.baseCurrency)}
                                </div>
                                {showConverted && budget.conversionRateUsed !== null && (
                                  <div className="text-[11px] text-[#8A6D3B] dark:text-[#C5A46D]">
                                    ≈ {formatMoney(act.estimatedCost * budget.conversionRateUsed, displayCurrency)}
                                  </div>
                                )}
                              </div>

                              <div className="no-print flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={actIdx === 0}
                                  onClick={() => void handleReorderActivity(day.dayNumber, actIdx, -1)}
                                  aria-label="Move activity up"
                                  className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#2f2b24] disabled:opacity-30 hover:border-[#C5A46D]"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={actIdx === day.activities.length - 1}
                                  onClick={() => void handleReorderActivity(day.dayNumber, actIdx, 1)}
                                  aria-label="Move activity down"
                                  className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#2f2b24] disabled:opacity-30 hover:border-[#C5A46D]"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                {activeTrip.days.length > 1 && (
                                  <select
                                    aria-label="Move to another day"
                                    value={day.dayNumber}
                                    onChange={(e) =>
                                      void handleMoveActivityToDay(day.dayNumber, act.id, Number(e.target.value))
                                    }
                                    className="px-1.5 py-1 rounded-lg bg-[#F6F0E5] dark:bg-[#171612] border border-[#D8C5A5]/70 dark:border-[#2f2b24] text-[10px]"
                                  >
                                    {activeTrip.days.map((d) => (
                                      <option key={d.dayNumber} value={d.dayNumber}>
                                        D{d.dayNumber}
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
                                  className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#2f2b24] hover:border-[#C5A46D]"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteActivity(day.dayNumber, act.id)}
                                  aria-label="Delete activity"
                                  className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#2f2b24] hover:border-red-400 hover:text-red-600"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </section>
                  </ScrollReveal>
                );
              })}
            </div>

            {/* RIGHT: Live Weather, Map, Routes, Deterministic Budget & Version History */}
            <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
              {mobilePanel === 'plan' && (
                <div className="space-y-6 lg:block">
                  <WeatherPanel place={activeTrip.destination} compact />
                  <InteractiveMap
                    place={activeTrip.destination}
                    title={activeTrip.destination}
                    compact
                    route={activeRoute}
                  />
                  <RoutePanel
                    key={`${activeTrip.id}-${activeTrip.origin || ''}-${activeTrip.destination}`}
                    initialFrom={activeTrip.origin || ''}
                    initialTo={activeTrip.destination}
                    compact
                    onRouteLoaded={setActiveRoute}
                  />
                </div>
              )}
              {mobilePanel !== 'plan' && (
                <div className="hidden lg:block space-y-6">
                  <WeatherPanel place={activeTrip.destination} compact />
                  <InteractiveMap
                    place={activeTrip.destination}
                    title={activeTrip.destination}
                    compact
                    route={activeRoute}
                  />
                  <RoutePanel
                    key={`${activeTrip.id}-${activeTrip.origin || ''}-${activeTrip.destination}`}
                    initialFrom={activeTrip.origin || ''}
                    initialTo={activeTrip.destination}
                    compact
                    onRouteLoaded={setActiveRoute}
                  />
                </div>
              )}

              {/* Budget Breakdown */}
              <div
                className={`print-surface print-break-avoid bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] p-6 space-y-5 ${
                  mobilePanel === 'versions' ? 'hidden lg:block' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-[#C5A46D]" />
                    <h3 className="font-serif text-xl font-bold">Budget Estimate</h3>
                  </div>
                  <select
                    aria-label="Convert display currency"
                    value={displayCurrency}
                    onChange={(e) => void handleDisplayCurrencyChange(e.target.value as SupportedCurrency)}
                    className="no-print px-2.5 py-1.5 rounded-xl bg-[#F6F0E5] dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs font-semibold"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2 pb-4 border-b border-[#D8C5A5]/60 dark:border-[#2f2b24]">
                  <div>
                    <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                      Total ({activeTrip.travellers} {activeTrip.travellers === 1 ? 'traveller' : 'travellers'})
                    </div>
                    <div className="font-serif text-3xl font-bold mt-0.5">
                      {formatMoney(budget.totalOriginal, activeTrip.baseCurrency)}
                    </div>
                    {showConverted && budget.totalConverted !== null && (
                      <div className="text-xs font-semibold text-[#8A6D3B] dark:text-[#C5A46D] mt-0.5">
                        ≈ {formatMoney(budget.totalConverted, displayCurrency)}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-[#292722]/70 dark:text-[#F6F0E5]/70">Per person</span>
                    <span className="font-semibold">
                      {formatMoney(budget.perPersonOriginal, activeTrip.baseCurrency)}
                      {showConverted && budget.perPersonConverted !== null
                        ? ` (≈ ${formatMoney(budget.perPersonConverted, displayCurrency)})`
                        : ''}
                    </span>
                  </div>

                  {budget.targetDeltaOriginal !== null && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#292722]/70 dark:text-[#F6F0E5]/70">
                        vs. target ({formatMoney(activeTrip.budgetAmount, activeTrip.baseCurrency)})
                      </span>
                      <span
                        className={`font-semibold ${
                          budget.targetDeltaOriginal >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {budget.targetDeltaOriginal >= 0
                          ? `${formatMoney(budget.targetDeltaOriginal, activeTrip.baseCurrency)} under`
                          : `${formatMoney(Math.abs(budget.targetDeltaOriginal), activeTrip.baseCurrency)} over`}
                      </span>
                    </div>
                  )}
                </div>

                {/* 8-Category Breakdown */}
                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                    8 Categories (App-Calculated)
                  </div>
                  {budget.categories.map((cat) => (
                    <div key={cat.key} className="flex items-baseline justify-between text-xs gap-2">
                      <span className="text-[#292722]/80 dark:text-[#F6F0E5]/80">
                        {cat.label}
                        {cat.itemCount > 0 ? ` (${cat.itemCount})` : ''}
                      </span>
                      <span className="text-right font-medium shrink-0">
                        {formatMoney(cat.originalAmount, activeTrip.baseCurrency)}
                        {showConverted && cat.convertedAmount !== null && cat.originalAmount > 0 && (
                          <span className="block text-[10px] text-[#8A6D3B] dark:text-[#C5A46D]">
                            ≈ {formatMoney(cat.convertedAmount, displayCurrency)}
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#D8C5A5]/60 dark:border-[#2f2b24] space-y-1.5 text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65">
                  <div>
                    <span className="font-semibold">{budget.verifiedCount}</span> verified ·{' '}
                    <span className="font-semibold">{budget.estimatedCount}</span> estimated items
                  </div>
                  {ratesError && displayCurrency !== activeTrip.baseCurrency ? (
                    <div className="text-amber-800 dark:text-amber-300">{ratesError}</div>
                  ) : rates ? (
                    <div>
                      Rates: {rates.source} · Date {rates.date}
                    </div>
                  ) : null}
                  <div>
                    All sums, splits, and conversions are computed by Taverse AI code — confirm final prices locally.
                  </div>
                </div>
              </div>

              {/* Version History (latest 20) */}
              <div
                className={`no-print bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] p-6 space-y-4 ${
                  mobilePanel === 'budget' ? 'hidden lg:block' : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#C5A46D]" />
                  <h3 className="font-serif text-xl font-bold">Version History</h3>
                </div>

                {!canPersist ? (
                  <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
                    Sign in with a verified account to automatically keep up to 20 version snapshots and restore past edits.
                  </p>
                ) : versions.length === 0 ? (
                  <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                    Saved snapshots will appear here as you edit this itinerary.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {versions.map((ver, idx) => (
                      <div
                        key={ver.id}
                        className="p-3 rounded-xl bg-[#F6F0E5]/55 dark:bg-[#171612] border border-[#D8C5A5]/60 dark:border-[#2f2b24] space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">
                              v{ver.versionNumber} · {ver.note}
                            </div>
                            <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                              {idx === 0 ? 'Latest saved' : summarizeDaysDiff(ver.days, activeTrip.days)}
                            </div>
                          </div>
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleRestoreVersion(ver)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#D8C5A5] dark:border-[#2f2b24] text-[10px] font-semibold hover:border-[#C5A46D] shrink-0"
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

      {/* Activity Add / Edit Modal */}
      {editingActivity && (
        <div className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveActivity}
            className="w-full max-w-lg bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold">
                {editingActivity.isNew
                  ? `Add Activity — Day ${editingActivity.dayNumber}`
                  : `Edit Activity — Day ${editingActivity.dayNumber}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingActivity(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg hover:bg-[#D8C5A5]/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Title *</label>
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Place / Area</label>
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Time Slot</label>
                <select
                  value={editingActivity.activity.slot}
                  onChange={(e) =>
                    setEditingActivity({
                      ...editingActivity,
                      activity: { ...editingActivity.activity, slot: e.target.value as ActivitySlot },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs"
                >
                  {ACTIVITY_SLOTS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Budget Category</label>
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs"
                >
                  {BUDGET_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Cost Label</label>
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs"
                >
                  <option value="estimated">Estimated</option>
                  <option value="verified">Verified (confirmed locally)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Duration (minutes)</label>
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Distance (km)</label>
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Source Note</label>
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Tips</label>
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
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#2f2b24] text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingActivity(null)}
                className="px-4 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#2f2b24] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>Save Activity</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
