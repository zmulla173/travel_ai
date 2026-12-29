import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Compass,
  GitCompareArrows,
  Globe,
  Heart,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { UserFavorite, UserMemory } from '../../types/account';
import {
  BUDGET_LEVEL_OPTIONS,
  BudgetLevel,
  DESTINATION_CATEGORY_OPTIONS,
  Destination,
  DestinationCategory,
  MONTHS_SHORT,
} from '../../types/destination';
import { loadPublishedDestinations } from '../../features/discovery/destinationRepository';
import { computeRecommendations } from '../../features/discovery/recommendations';
import {
  listUserFavorites,
  listUserMemory,
  removeUserFavorite,
  saveUserFavorite,
  updateUserActivity,
} from '../../features/account/profileRepository';
import {
  addViewedSlugToList,
  readGuestActivity,
  readGuestInterestsPrompted,
  toggleSlugInList,
  writeGuestActivity,
  writeGuestInterestsPrompted,
} from '../../features/account/activityHistory';
import { formatMoney } from '../../lib/budget';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import {
  ApiDestinationPhotoItem,
  fetchKarnatakaDestinationPhotos,
  readCachedKarnatakaDestinationPhotos,
  resolveDestinationImage,
} from '../../data/destinationImageMap';
import {
  EASE_LUXURY,
  MagneticButton,
  ScrollReveal,
  StaggerGrid,
  StaggerItem,
  TiltGlowCard,
  Tooltip,
  WordRevealHeading,
} from '../motion/MotionPrimitives';
import { DestinationDetailView } from './DestinationDetailView';
import { DestinationImage } from './DestinationImage';
import { CountryExplorerPanel } from './CountryExplorerPanel';
import { PlaceDiscoveryPanel } from './PlaceDiscoveryPanel';
import { PhotoCredit } from './PhotoCredit';
import { InterestPicker } from '../account/InterestPicker';
import {
  ExploreInterestQuiz,
  VibePhotoCreditItem,
} from './ExploreInterestQuiz';

interface ExploreViewProps {
  onPlanTrip: (destinationName: string) => void;
  onOpenAuth: (mode?: 'signin' | 'register') => void;
  onOpenAdminDestinations?: () => void;
}

export function ExploreView({
  onPlanTrip,
  onOpenAuth,
  onOpenAdminDestinations,
}: ExploreViewProps) {
  const { authReady, profileLoading, user, profile, isGuest, isVerified, isAdmin, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const canSave = Boolean(user && !isGuest && isVerified);
  const matchesSectionRef = useRef<HTMLDivElement | null>(null);

  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [dataSource, setDataSource] = useState<'firestore' | 'editorial_preview'>('editorial_preview');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [memoryNotes, setMemoryNotes] = useState<UserMemory[]>([]);

  // Stage E & Image MCQ: Interests & in-app activity history (no GPS)
  const [interests, setInterests] = useState<string[]>([]);
  const [historyEnabled, setHistoryEnabled] = useState(true);
  const [viewedPlaces, setViewedPlaces] = useState<string[]>([]);
  const [visitedPlaces, setVisitedPlaces] = useState<string[]>([]);
  const [interestModalOpen, setInterestModalOpen] = useState(false);

  const [vibePhotos, setVibePhotos] = useState<Record<string, VibePhotoCreditItem | null>>({});
  const [vibePhotosLoading, setVibePhotosLoading] = useState(true);
  const [vibePhotosError, setVibePhotosError] = useState<string | null>(null);
  const [destPhotoMap, setDestPhotoMap] = useState<Record<string, ApiDestinationPhotoItem | null>>(
    () => readCachedKarnatakaDestinationPhotos(),
  );
  const [destPhotosLoading, setDestPhotosLoading] = useState<boolean>(
    () => Object.keys(readCachedKarnatakaDestinationPhotos()).length === 0,
  );
  const [quizCompleted, setQuizCompleted] = useState(true);
  const [quizInitKey, setQuizInitKey] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<DestinationCategory | 'all'>('all');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('all');
  const [selectedInterestTag, setSelectedInterestTag] = useState<string>('all');
  const [selectedBudget, setSelectedBudget] = useState<BudgetLevel | 'all'>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [savedOnly, setSavedOnly] = useState(false);

  const [exploreMode, setExploreMode] = useState<'guides' | 'countries' | 'places'>('guides');
  const [placeDiscoveryQuery, setPlaceDiscoveryQuery] = useState('');

  const [selectedDetail, setSelectedDetail] = useState<Destination | null>(null);
  const [compareList, setCompareList] = useState<Destination[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!compareOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCompareOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [compareOpen]);

  const fetchDestinations = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await loadPublishedDestinations();
    setDestinations(res.destinations);
    setDataSource(res.source);
    if (res.error) setLoadError(res.error);
    setLoading(false);
  }, []);

  const fetchVibePhotos = useCallback(async () => {
    setVibePhotosLoading(true);
    setVibePhotosError(null);
    try {
      const resp = await fetch('/api/explore/vibe-photos');
      const data = (await resp.json().catch(() => ({}))) as {
        photos?: Record<string, VibePhotoCreditItem | null>;
        error?: string;
      };
      if (!resp.ok) {
        setVibePhotosError(data.error || 'Could not load travel-vibe photos right now.');
        return;
      }
      setVibePhotos(data.photos || {});
    } catch {
      setVibePhotosError('Could not reach the photo service right now.');
    } finally {
      setVibePhotosLoading(false);
    }
  }, []);

  const loadDestinationPhotoMap = useCallback(async () => {
    const cached = readCachedKarnatakaDestinationPhotos();
    if (Object.keys(cached).length > 0) {
      setDestPhotoMap(cached);
      setDestPhotosLoading(false);
      return;
    }
    setDestPhotosLoading(true);
    try {
      const photos = await fetchKarnatakaDestinationPhotos();
      if (Object.keys(photos).length > 0) {
        setDestPhotoMap(photos);
      }
    } finally {
      setDestPhotosLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDestinations();
    void fetchVibePhotos();
    void loadDestinationPhotoMap();
  }, [fetchDestinations, fetchVibePhotos, loadDestinationPhotoMap]);

  useEffect(() => {
    if (!canSave || !user) {
      setFavorites([]);
      setMemoryNotes([]);
      return;
    }
    let active = true;
    listUserFavorites(user.uid)
      .then((list) => {
        if (active) setFavorites(list);
      })
      .catch(() => {
        if (active) setFavorites([]);
      });
    if (profile?.memoryEnabled) {
      listUserMemory(user.uid)
        .then((notes) => {
          if (active) setMemoryNotes(notes);
        })
        .catch(() => {
          if (active) setMemoryNotes([]);
        });
    } else {
      setMemoryNotes([]);
    }
    return () => {
      active = false;
    };
  }, [canSave, user?.uid, profile?.memoryEnabled]);

  const identityKey = canSave && user ? user.uid : 'guest';

  useEffect(() => {
    // Wait for auth & profile to finish loading so returning users never see the quiz flash open
    if (!authReady) return;
    if (canSave && profileLoading) return;

    let loadedInterests: string[] = [];
    let alreadyPrompted = false;

    if (canSave && profile) {
      loadedInterests = Array.isArray(profile.interests) ? profile.interests : [];
      alreadyPrompted = profile.interestsPrompted === true;
      setInterests(loadedInterests);
      setHistoryEnabled(profile.historyEnabled !== false);
      setViewedPlaces(Array.isArray(profile.viewedPlaces) ? profile.viewedPlaces : []);
      setVisitedPlaces(Array.isArray(profile.visitedPlaces) ? profile.visitedPlaces : []);
    } else if (!canSave) {
      const guest = readGuestActivity();
      loadedInterests = guest.interests;
      alreadyPrompted = readGuestInterestsPrompted();
      setInterests(guest.interests);
      setHistoryEnabled(guest.historyEnabled);
      setViewedPlaces(guest.viewedPlaces);
      setVisitedPlaces(guest.visitedPlaces);
    } else {
      // Signed-in verified user whose profile could not be loaded yet: stay quiet (do not pop quiz)
      alreadyPrompted = true;
    }

    if (quizInitKey !== identityKey) {
      setQuizCompleted(alreadyPrompted || loadedInterests.length > 0);
      setQuizInitKey(identityKey);
    }
  }, [
    authReady,
    profileLoading,
    canSave,
    identityKey,
    profile?.interests,
    profile?.interestsPrompted,
    profile?.historyEnabled,
    profile?.viewedPlaces,
    profile?.visitedPlaces,
    quizInitKey,
  ]);

  const persistActivity = async (next: {
    interests: string[];
    historyEnabled: boolean;
    viewedPlaces: string[];
    visitedPlaces: string[];
    interestsPrompted?: boolean;
  }) => {
    setInterests(next.interests);
    setHistoryEnabled(next.historyEnabled);
    setViewedPlaces(next.viewedPlaces);
    setVisitedPlaces(next.visitedPlaces);
    if (next.interestsPrompted) {
      writeGuestInterestsPrompted(true);
    }
    if (canSave && user) {
      try {
        await updateUserActivity(user.uid, next);
        await refreshProfile();
      } catch {
        // Non-blocking UI feedback stays calm
      }
    } else {
      writeGuestActivity({
        interests: next.interests,
        historyEnabled: next.historyEnabled,
        viewedPlaces: next.viewedPlaces,
        visitedPlaces: next.visitedPlaces,
      });
    }
  };

  const handleCompleteQuiz = () => {
    setQuizCompleted(true);
    if (canSave && user) {
      if (profile?.interestsPrompted !== true) {
        void persistActivity({
          interests,
          historyEnabled,
          viewedPlaces,
          visitedPlaces,
          interestsPrompted: true,
        });
      }
    } else {
      writeGuestInterestsPrompted(true);
    }
    window.setTimeout(() => {
      matchesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const openDestinationDetail = (dest: Destination) => {
    setSelectedDetail(dest);
    if (!historyEnabled) return;
    const nextViewed = addViewedSlugToList(viewedPlaces, dest.slug);
    if (nextViewed[0] === viewedPlaces[0] && nextViewed.length === viewedPlaces.length) return;
    void persistActivity({
      interests,
      historyEnabled,
      viewedPlaces: nextViewed,
      visitedPlaces,
    });
  };

  const handleToggleVisited = (dest: Destination) => {
    const already = visitedPlaces.includes(dest.slug);
    const nextVisited = toggleSlugInList(visitedPlaces, dest.slug, 50);
    setFeedback(
      already
        ? `Removed ${dest.name} from visited places.`
        : `Marked ${dest.name} as visited — we'll hide it from recommendations so you discover new places.`,
    );
    void persistActivity({
      interests,
      historyEnabled,
      viewedPlaces,
      visitedPlaces: nextVisited,
    });
  };

  const handleToggleInterest = (key: string) => {
    const nextInterests = interests.includes(key)
      ? interests.filter((k) => k !== key)
      : [...interests, key].slice(0, 12);
    void persistActivity({
      interests: nextInterests,
      historyEnabled,
      viewedPlaces,
      visitedPlaces,
    });
  };

  const savedSlugs = useMemo(
    () => new Set(favorites.map((f) => f.destinationSlug)),
    [favorites],
  );

  const isDestinationSaved = (dest: Destination): boolean =>
    savedSlugs.has(dest.slug) ||
    favorites.some((f) => f.destinationName.toLowerCase().includes(dest.name.toLowerCase()));

  const handleToggleSave = async (dest: Destination) => {
    setFeedback(null);
    if (!user) {
      onOpenAuth('signin');
      return;
    }
    if (!canSave) {
      setFeedback('Sign in with a verified registered account to save destinations.');
      return;
    }
    try {
      const existingFav = favorites.find(
        (f) =>
          f.destinationSlug === dest.slug ||
          f.destinationName.toLowerCase().includes(dest.name.toLowerCase()),
      );
      if (existingFav) {
        await removeUserFavorite(user.uid, existingFav.id);
        setFavorites((prev) => prev.filter((f) => f.id !== existingFav.id));
        setFeedback(`Removed ${dest.name} from saved destinations.`);
      } else {
        const created = await saveUserFavorite(user.uid, {
          name: `${dest.name}, ${dest.stateOrRegion}`,
          region: `${dest.stateOrRegion}, ${dest.country}`,
        });
        setFavorites((prev) => [created, ...prev]);
        setFeedback(`Saved ${dest.name} to your account.`);
      }
    } catch (err) {
      setFeedback(getFriendlyFirestoreMessage(err));
    }
  };

  const handleToggleCompare = (dest: Destination) => {
    setFeedback(null);
    setCompareList((prev) => {
      if (prev.some((d) => d.slug === dest.slug)) {
        return prev.filter((d) => d.slug !== dest.slug);
      }
      if (prev.length >= 2) {
        setFeedback('You can compare 2 destinations at a time. Remove one to pick another.');
        return prev;
      }
      const next = [...prev, dest];
      if (next.length === 2) {
        setCompareOpen(true);
      }
      return next;
    });
  };

  const districtOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of destinations) {
      const dist = (d.district || '').trim();
      if (dist) set.add(dist);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [destinations]);

  const interestTagOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of destinations) {
      for (const tag of d.interestTags || []) {
        const clean = tag.trim();
        if (clean) set.add(clean);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [destinations]);

  const recommendations = useMemo(
    () =>
      computeRecommendations(
        destinations,
        favorites,
        memoryNotes,
        Boolean(profile?.memoryEnabled),
        {
          interests,
          viewedSlugs: viewedPlaces,
          visitedSlugs: visitedPlaces,
          historyEnabled,
        },
      ),
    [destinations, favorites, memoryNotes, profile?.memoryEnabled, interests, viewedPlaces, visitedPlaces, historyEnabled],
  );

  const filteredDestinations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return destinations.filter((dest) => {
      if (savedOnly && !isDestinationSaved(dest)) return false;
      if (selectedCategory !== 'all' && !dest.categories.includes(selectedCategory)) return false;
      if (selectedDistrict !== 'all' && (dest.district || '').trim() !== selectedDistrict) return false;
      if (
        selectedInterestTag !== 'all' &&
        !(dest.interestTags || []).some(
          (t) => t.trim().toLowerCase() === selectedInterestTag.toLowerCase(),
        )
      ) {
        return false;
      }
      if (selectedBudget !== 'all' && dest.budgetLevel !== selectedBudget) return false;
      if (selectedMonth !== 'all' && !dest.bestMonths.includes(selectedMonth)) return false;
      if (q) {
        const haystack = [
          dest.name,
          dest.district || '',
          dest.category || '',
          dest.stateOrRegion,
          dest.country,
          dest.tagline,
          dest.overview,
          ...(dest.interestTags || []),
          ...dest.highlights,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    destinations,
    searchQuery,
    selectedCategory,
    selectedDistrict,
    selectedInterestTag,
    selectedBudget,
    selectedMonth,
    savedOnly,
    savedSlugs,
    favorites,
  ]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'all' ||
    selectedDistrict !== 'all' ||
    selectedInterestTag !== 'all' ||
    selectedBudget !== 'all' ||
    selectedMonth !== 'all' ||
    savedOnly;

  if (selectedDetail) {
    return (
      <DestinationDetailView
        destination={selectedDetail}
        apiPhotoMap={destPhotoMap}
        isSaved={isDestinationSaved(selectedDetail)}
        isVisited={visitedPlaces.includes(selectedDetail.slug)}
        onToggleSave={(d) => void handleToggleSave(d)}
        onToggleVisited={handleToggleVisited}
        onBack={() => setSelectedDetail(null)}
        onPlanTrip={onPlanTrip}
        onCompare={(d) => {
          setSelectedDetail(null);
          handleToggleCompare(d);
        }}
      />
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-12 py-12 max-w-7xl mx-auto space-y-10">
      {/* Header */}
      <ScrollReveal>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65]">
              {t.explore.eyebrow}
            </div>
            <WordRevealHeading text={t.explore.title} className="font-serif text-4xl font-bold" />
            <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 max-w-2xl">
              {t.explore.subtitle}
            </p>
          </div>

          <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 shrink-0">
            {dataSource === 'firestore'
              ? `${destinations.length} approved guide${destinations.length === 1 ? '' : 's'}`
              : `${destinations.length} guide${destinations.length === 1 ? '' : 's'} shown`}
          </div>
        </div>
      </ScrollReveal>

      {/* Discovery Mode Switcher */}
      <div
        role="tablist"
        aria-label="Explore sections"
        className="flex flex-wrap items-center gap-2 border-b border-[#D8C5A5]/60 dark:border-[#D6AD65]/22 pb-4"
      >
        <button
          type="button"
          role="tab"
          aria-selected={exploreMode === 'guides'}
          onClick={() => setExploreMode('guides')}
          className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
            exploreMode === 'guides'
              ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D]'
              : 'bg-white dark:bg-[#161411] border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Curated Guides</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={exploreMode === 'countries'}
          onClick={() => setExploreMode('countries')}
          className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
            exploreMode === 'countries'
              ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D]'
              : 'bg-white dark:bg-[#161411] border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Explore Countries</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={exploreMode === 'places'}
          onClick={() => setExploreMode('places')}
          className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
            exploreMode === 'places'
              ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D]'
              : 'bg-white dark:bg-[#161411] border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Discover Places &amp; Attractions</span>
        </button>
      </div>

      {exploreMode === 'countries' ? (
        <CountryExplorerPanel
          onPlanTrip={onPlanTrip}
          onDiscoverPlace={(placeQuery) => {
            setPlaceDiscoveryQuery(placeQuery);
            setExploreMode('places');
          }}
        />
      ) : exploreMode === 'places' ? (
        <PlaceDiscoveryPanel
          initialQuery={placeDiscoveryQuery}
          onPlanTrip={onPlanTrip}
        />
      ) : (
        <>

      {/* Multi-Step Wikimedia Commons Image MCQ Quiz (Auto-opens once only; quiet Edit Vibes bar afterward) */}
      {quizInitKey === null ? (
        <div
          aria-label="Loading travel vibe preferences"
          className="bg-white dark:bg-[#161411] rounded-2xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 p-5 sm:p-6 flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1">
            <div className="h-3 w-32 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
            <div className="h-5 w-56 max-w-full rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
          </div>
          <div className="h-10 w-28 rounded-xl bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer shrink-0" />
        </div>
      ) : (
        <ExploreInterestQuiz
          selected={interests}
          onToggle={handleToggleInterest}
          vibePhotos={vibePhotos}
          photosLoading={vibePhotosLoading}
          photosError={vibePhotosError}
          onRetryPhotos={() => void fetchVibePhotos()}
          completed={quizCompleted}
          onComplete={handleCompleteQuiz}
          onRetake={() => setQuizCompleted(false)}
          canSave={canSave}
          matchCount={recommendations.length}
        />
      )}

      {/* Load Error Banner with Retry */}
      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Unable to load approved destinations: {loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchDestinations()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#161411] border border-red-200 dark:border-red-800 font-semibold hover:opacity-90"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Photo-Backed Matched Places / Recommendations Strip */}
      <div ref={matchesSectionRef} className="scroll-mt-20">
        {!loading && recommendations.length > 0 && !hasActiveFilters && (
          <ScrollReveal>
            <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C5A46D]" />
                    <h2 className="font-serif text-2xl font-bold">
                      {interests.length > 0 ? t.explore.yourMatches : t.explore.recommendedForYou}
                    </h2>
                  </div>
                  <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                    {interests.length > 0
                      ? 'Ranked from your selected travel vibes, skipping saved and visited places.'
                      : 'Take the quick photo quiz above to personalize these picks.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInterestModalOpen(true)}
                  className="px-3.5 py-2 min-h-[40px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 text-xs font-semibold hover:border-[#C5A46D] transition-colors whitespace-nowrap"
                >
                  {interests.length > 0 ? `Edit Vibes (${interests.length})` : 'Quick Pick Vibes'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {recommendations.map((rec) => {
                  const dest = rec.destination;
                  const resolvedMedia = resolveDestinationImage(dest, destPhotoMap);
                  return (
                    <TiltGlowCard
                      key={dest.slug}
                      tiltMaxDeg={2.5}
                      className="rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 overflow-hidden"
                    >
                      <article className="flex flex-col h-full">
                        <button
                          type="button"
                          onClick={() => openDestinationDetail(dest)}
                          aria-label={`Open guide for ${dest.name}`}
                          className="relative aspect-[4/3] w-full overflow-hidden block text-left bg-[#EFE6D5] dark:bg-[#161411] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C5A46D]"
                        >
                          {resolvedMedia.imageUrl ? (
                            <DestinationImage
                              src={resolvedMedia.imageUrl}
                              fallbackUrls={resolvedMedia.fallbackUrls}
                              alt={`${dest.name}${dest.district ? `, ${dest.district}` : ''}`}
                              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                              placeholderTitle={dest.name}
                              useDefaultFallback={false}
                            />
                          ) : destPhotosLoading ? (
                            <div
                              aria-hidden="true"
                              className="w-full h-full bg-[#EFE6D5] dark:bg-[#161411] taverse-skeleton-shimmer"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#8A6D3B] dark:text-[#D6AD65] px-4 text-center">
                              <Compass className="w-6 h-6 opacity-75" />
                              <span className="font-serif text-base font-semibold text-[#292722] dark:text-[#F3EFE8]">
                                {dest.name}
                              </span>
                              <span className="text-[11px] uppercase tracking-wider opacity-70">
                                Photo coming soon
                              </span>
                            </div>
                          )}
                          {(dest.district || dest.stateOrRegion) && (
                            <div className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#141416]/65 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white">
                              <MapPin className="w-3 h-3 text-[#C5A46D] shrink-0" />
                              <span>{dest.district || dest.stateOrRegion}</span>
                            </div>
                          )}
                        </button>

                        <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1.5">
                            <PhotoCredit destination={resolvedMedia.credit} variant="subtle" />
                            <div className="text-xs font-medium text-[#8A6D3B] dark:text-[#D6AD65]">
                              {[dest.category, dest.daysNeeded || (dest.idealDays > 0 ? `${dest.idealDays} days` : '')]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                            <h3 className="font-serif text-xl font-bold">
                              <button
                                type="button"
                                onClick={() => openDestinationDetail(dest)}
                                className="text-left hover:text-[#8A6D3B] dark:hover:text-[#F6D18A] transition-colors"
                              >
                                {dest.name}
                              </button>
                            </h3>
                            {(dest.tagline || dest.overview) && (
                              <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 line-clamp-2">
                                {dest.tagline || dest.overview}
                              </p>
                            )}
                          </div>
                          <div className="text-[11px] font-medium text-[#292722]/85 dark:text-[#F6F0E5]/85 pt-2 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/22">
                            Why: {rec.reason}
                          </div>
                        </div>
                      </article>
                    </TiltGlowCard>
                  );
                })}
              </div>
            </section>
          </ScrollReveal>
        )}
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white dark:bg-[#161411] rounded-2xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16">
            <Search className="w-4 h-4 text-[#C5A46D] shrink-0" />
            <input
              type="text"
              placeholder={t.explore.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-sm focus:outline-none placeholder:text-[#292722]/45 dark:placeholder:text-[#F6F0E5]/45"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as DestinationCategory | 'all')}
            className="lg:col-span-3 px-3 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
          >
            <option value="all">All Interests</option>
            {DESTINATION_CATEGORY_OPTIONS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by district"
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
            className="lg:col-span-2 px-3 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
          >
            <option value="all">All Districts</option>
            {districtOptions.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by interest tag"
            value={selectedInterestTag}
            onChange={(e) => setSelectedInterestTag(e.target.value)}
            className="lg:col-span-2 px-3 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
          >
            <option value="all">All Interest Tags</option>
            {interestTagOptions.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              aria-label="Filter by budget level"
              value={selectedBudget}
              onChange={(e) => setSelectedBudget(e.target.value as BudgetLevel | 'all')}
              className="px-3 py-1.5 rounded-lg bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
            >
              <option value="all">Any Budget</option>
              {BUDGET_LEVEL_OPTIONS.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by best month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
            >
              <option value="all">Any Month</option>
              {MONTHS_SHORT.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSavedOnly(!savedOnly)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                savedOnly
                  ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D] font-semibold'
                  : 'bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${savedOnly ? 'fill-current' : ''}`} />
              <span>{t.explore.savedOnly} ({favorites.length})</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedDistrict('all');
                  setSelectedInterestTag('all');
                  setSelectedBudget('all');
                  setSelectedMonth('all');
                  setSavedOnly(false);
                }}
                className="text-[#8A6D3B] dark:text-[#D6AD65] font-semibold hover:underline"
              >
                {t.explore.clearFilters}
              </button>
            )}
          </div>

          {compareList.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#292722]/75 dark:text-[#F6F0E5]/75">
                Compare: {compareList.map((d) => d.name).join(' vs ')}
              </span>
              {compareList.length === 2 && (
                <button
                  type="button"
                  onClick={() => setCompareOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#292722] dark:bg-[#F3EFE8] text-[#F6F0E5] dark:text-[#080807] font-semibold"
                >
                  View Comparison
                </button>
              )}
              <button
                type="button"
                onClick={() => setCompareList([])}
                className="text-[#292722]/60 dark:text-[#F6F0E5]/60 hover:underline"
              >
                Reset
              </button>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {feedback && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_LUXURY }}
            className="p-3.5 rounded-2xl bg-white dark:bg-[#161411] border border-[#C5A46D] text-xs flex items-center justify-between gap-3 shadow-xs"
          >
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss notice">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Results Grid */}
      {loading ? (
        <div
          aria-label="Loading destinations"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-[#11100E]/86 rounded-2xl overflow-hidden border border-[#18181B]/10 dark:border-[#D6AD65]/18 flex flex-col"
            >
              <div className="aspect-[4/3] bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
              <div className="p-6 space-y-3">
                <div className="h-3 w-28 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                <div className="h-5 w-44 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                <div className="h-3 w-full rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                <div className="h-3 w-3/4 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                <div className="flex gap-2 pt-3 border-t border-[#18181B]/8 dark:border-[#D6AD65]/14">
                  <div className="h-8 flex-1 rounded-xl bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                  <div className="h-8 flex-1 rounded-xl bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filteredDestinations.length === 0 ? (
        <ScrollReveal>
          <div className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 p-10 sm:p-12 text-center space-y-4">
            <Compass className="w-8 h-8 text-[#C5A46D] mx-auto" />
            {destinations.length === 0 && !loadError ? (
              <>
                <h3 className="font-serif text-2xl font-bold">
                  {t.explore.noApprovedTitle}
                </h3>
                <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 max-w-lg mx-auto">
                  {interests.length > 0
                    ? `We saved your ${interests.length} selected travel vibe${interests.length === 1 ? '' : 's'}. As soon as destinations are approved, your matched Karnataka places and photos will appear right here.`
                    : 'Your travel vibes can be picked in the photo quiz above. Once destinations are approved in Admin Studio, they will appear here with details and photos.'}
                </p>
                {isAdmin && onOpenAdminDestinations && (
                  <button
                    type="button"
                    onClick={onOpenAdminDestinations}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] transition-colors"
                  >
                    <span>Open Admin Destinations (Import &amp; Approve 20 CSV)</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <h3 className="font-serif text-2xl font-bold">{t.explore.noMatchingTitle}</h3>
                <p className="text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70">
                  {t.explore.noMatchingDesc}
                </p>
              </>
            )}
          </div>
        </ScrollReveal>
      ) : (
        <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredDestinations.map((dest) => {
            const saved = isDestinationSaved(dest);
            const inCompare = compareList.some((c) => c.slug === dest.slug);
            const resolvedMedia = resolveDestinationImage(dest, destPhotoMap);
            const budgetLabel =
              BUDGET_LEVEL_OPTIONS.find((b) => b.key === dest.budgetLevel)?.label || dest.budgetLevel;

            return (
              <StaggerItem key={dest.slug}>
                <TiltGlowCard
                  tiltMaxDeg={3.5}
                  className="bg-white dark:bg-[#11100E]/86 rounded-2xl border border-[#18181B]/10 dark:border-[#D6AD65]/18 h-full shadow-xs hover:shadow-md transition-shadow"
                >
                  <article className="flex flex-col h-full">
                    <button
                      type="button"
                      onClick={() => openDestinationDetail(dest)}
                      aria-label={`View guide for ${dest.name}`}
                      className="aspect-[4/3] overflow-hidden relative w-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9A6D2E] bg-[#EFE6D5] dark:bg-[#161411]"
                    >
                      {resolvedMedia.imageUrl ? (
                        <DestinationImage
                          src={resolvedMedia.imageUrl}
                          fallbackUrls={resolvedMedia.fallbackUrls}
                          alt={`${dest.name}${dest.stateOrRegion ? `, ${dest.stateOrRegion}` : ''}`}
                          sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                          placeholderTitle={dest.name}
                          useDefaultFallback={false}
                        />
                      ) : destPhotosLoading ? (
                        <div
                          aria-hidden="true"
                          className="w-full h-full bg-[#EFE6D5] dark:bg-[#161411] taverse-skeleton-shimmer"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#8A6D3B] dark:text-[#D6AD65] px-4 text-center">
                          <Compass className="w-7 h-7 opacity-75" />
                          <span className="font-serif text-lg font-semibold text-[#292722] dark:text-[#F3EFE8]">
                            {dest.name}
                          </span>
                          <span className="text-[11px] uppercase tracking-wider opacity-70">
                            Photo coming soon
                          </span>
                        </div>
                      )}

                      {/* Floating Location Label */}
                      {(dest.district || dest.stateOrRegion) && (
                        <div className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#141416]/65 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white transition-transform duration-300 group-hover:-translate-y-0.5">
                          <MapPin className="w-3 h-3 text-[#C5A46D] shrink-0" />
                          <span>{dest.district || dest.stateOrRegion}</span>
                        </div>
                      )}

                      {/* Hover-revealed additional seasonal & highlight info */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 via-black/45 to-transparent opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 flex items-center justify-between gap-2 text-[11px] text-white/90">
                        <span className="truncate">
                          {dest.bestTime
                            ? `Best: ${dest.bestTime}`
                            : dest.bestMonths.length > 0
                            ? `Best: ${dest.bestMonths.slice(0, 3).join(', ')}`
                            : 'View details'}
                        </span>
                        <span className="shrink-0 font-medium text-[#C5A46D]">
                          Open guide →
                        </span>
                      </div>
                    </button>

                    <div className="p-6 flex flex-col flex-1 justify-between gap-4">
                      <div className="space-y-1.5">
                        <PhotoCredit destination={resolvedMedia.credit} variant="subtle" />
                        {(dest.district || dest.stateOrRegion || dest.country) && (
                          <div className="text-xs font-medium text-[#9A6D2E] dark:text-[#D6AD65]">
                            {[dest.district || dest.stateOrRegion, dest.country].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        <h3 className="font-semibold text-xl tracking-tight">
                          <button
                            type="button"
                            onClick={() => openDestinationDetail(dest)}
                            className="text-left hover:text-[#9A6D2E] dark:hover:text-[#F6D18A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
                          >
                            {dest.name}
                          </button>
                        </h3>
                        {(dest.tagline || dest.overview) && (
                          <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 leading-relaxed line-clamp-2">
                            {dest.tagline || dest.overview}
                          </p>
                        )}
                        {(() => {
                          const metaParts: string[] = [];
                          if (dest.daysNeeded) metaParts.push(dest.daysNeeded);
                          else if (dest.idealDays > 0) metaParts.push(`${dest.idealDays} days`);
                          if (dest.estimatedDailyCostInr > 0) {
                            metaParts.push(`Est. ${formatMoney(dest.estimatedDailyCostInr, 'INR')}/day`);
                          }
                          if (budgetLabel) metaParts.push(budgetLabel);
                          return metaParts.length > 0 ? (
                            <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65 pt-1 tabular-nums">
                              {metaParts.join(' · ')}
                            </div>
                          ) : null;
                        })()}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#D8C5A5]/45 dark:border-[#D6AD65]/16">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => openDestinationDetail(dest)}
                          className="flex-1 min-h-[40px] py-2 rounded-xl bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D] transition-colors"
                        >
                          {t.explore.viewGuide}
                        </motion.button>
                        <MagneticButton
                          type="button"
                          onClick={() => onPlanTrip(`${dest.name}, ${dest.stateOrRegion}`)}
                          className="flex-1 min-h-[40px] py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] transition-colors"
                        >
                          {t.explore.planTrip}
                        </MagneticButton>
                        <Tooltip label={inCompare ? 'Remove from compare' : t.explore.compare}>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.9 }}
                            onClick={() => handleToggleCompare(dest)}
                            aria-label={`Compare ${dest.name}`}
                            className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border transition-colors ${
                              inCompare
                                ? 'bg-[#292722] dark:bg-[#F3EFE8] text-[#F6F0E5] dark:text-[#080807] border-transparent'
                                : 'bg-[#F6F0E5] dark:bg-[#11100E]/86 border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
                            }`}
                          >
                            <GitCompareArrows className="w-3.5 h-3.5" />
                          </motion.button>
                        </Tooltip>
                        <Tooltip label={saved ? t.explore.saved : t.explore.save}>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.84 }}
                            onClick={() => void handleToggleSave(dest)}
                            aria-label={saved ? `Unsave ${dest.name}` : `Save ${dest.name}`}
                            aria-pressed={saved}
                            className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border transition-colors ${
                              saved
                                ? 'bg-[#F6F0E5] dark:bg-[#161411] border-[#C5A46D] text-[#9A6D2E] dark:text-[#D6AD65]'
                                : 'bg-[#F6F0E5] dark:bg-[#11100E]/86 border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
                            }`}
                          >
                            <motion.span
                              key={saved ? 'saved' : 'unsaved'}
                              initial={saved ? { scale: 0.65 } : { scale: 1 }}
                              animate={saved ? { scale: [0.65, 1.32, 0.94, 1] } : { scale: 1 }}
                              transition={{ duration: 0.36, ease: EASE_LUXURY }}
                              className="inline-flex"
                            >
                              <Heart
                                className={`w-4 h-4 transition-colors ${
                                  saved
                                    ? 'fill-[#9A6D2E] dark:fill-[#C5A46D] text-[#9A6D2E] dark:text-[#D6AD65]'
                                    : ''
                                }`}
                              />
                            </motion.span>
                          </motion.button>
                        </Tooltip>
                      </div>
                    </div>
                  </article>
                </TiltGlowCard>
              </StaggerItem>
            );
          })}
        </StaggerGrid>
      )}

      {/* Side-by-Side Comparison Modal */}
      <AnimatePresence>
        {compareOpen && compareList.length === 2 && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="compare-modal-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setCompareOpen(false)}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.24, ease: EASE_LUXURY }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#11100E]/86 rounded-2xl border border-[#18181B]/10 dark:border-[#D6AD65]/18 max-w-3xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 id="compare-modal-title" className="text-xl font-semibold">Compare Destinations</h2>
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  aria-label="Close comparison"
                  className="p-1.5 rounded-lg hover:bg-[#D8C5A5]/20"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {compareList.map((dest) => (
                  <div
                    key={dest.slug}
                    className="p-5 rounded-2xl bg-[#F6F0E5]/55 dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 space-y-3"
                  >
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65] font-semibold">
                        {dest.stateOrRegion} · {dest.country}
                      </div>
                      <h3 className="font-serif text-2xl font-bold">{dest.name}</h3>
                    </div>
                    <div className="space-y-2 text-xs">
                      {(dest.daysNeeded || dest.idealDays > 0) && (
                        <div>
                          <span className="font-semibold">Ideal Duration:</span>{' '}
                          {dest.daysNeeded || `${dest.idealDays} days`}
                        </div>
                      )}
                      {dest.estimatedDailyCostInr > 0 && (
                        <div>
                          <span className="font-semibold">Est. Daily Spend:</span>{' '}
                          {formatMoney(dest.estimatedDailyCostInr, 'INR')} (Estimated)
                        </div>
                      )}
                      {dest.costs && (
                        <div>
                          <span className="font-semibold">Costs:</span> {dest.costs}
                        </div>
                      )}
                      {dest.budgetLevel && (
                        <div>
                          <span className="font-semibold">Budget Level:</span>{' '}
                          {BUDGET_LEVEL_OPTIONS.find((b) => b.key === dest.budgetLevel)?.label || dest.budgetLevel}
                        </div>
                      )}
                      {(dest.bestTime || dest.bestMonths.length > 0) && (
                        <div>
                          <span className="font-semibold">Best Time:</span>{' '}
                          {dest.bestTime || dest.bestMonths.join(', ')}
                        </div>
                      )}
                      {(dest.foodNotes || (dest.foodItems && dest.foodItems.length > 0)) && (
                        <div>
                          <span className="font-semibold">Food:</span>{' '}
                          {dest.foodNotes || dest.foodItems?.join(', ')}
                        </div>
                      )}
                      {dest.transportNotes && (
                        <div>
                          <span className="font-semibold">Transport:</span> {dest.transportNotes}
                        </div>
                      )}
                    </div>
                    <MagneticButton
                      type="button"
                      onClick={() => {
                        setCompareOpen(false);
                        onPlanTrip(`${dest.name}, ${dest.stateOrRegion}`);
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
                    >
                      Plan {dest.name}
                    </MagneticButton>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage E Interest Picker Modal */}
      {interestModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pick your travel interests"
          onClick={() => setInterestModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 max-w-4xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-bold">Pick Your Travel Interests</h2>
                <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-1">
                  Tap the themes you enjoy to personalize &ldquo;Recommended For You&rdquo;. No GPS used.
                  {!canSave && ' Guests save choices for this session only.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close interest picker"
                onClick={() => setInterestModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#D8C5A5]/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <InterestPicker selected={interests} onToggle={handleToggleInterest} />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInterestModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
