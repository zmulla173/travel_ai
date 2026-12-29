import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BedDouble,
  Camera,
  Compass,
  ExternalLink,
  Landmark,
  MapPin,
  Mountain,
  RefreshCw,
  Search,
  Sparkles,
  Trees,
} from 'lucide-react';
import { fetchPlaceDiscovery } from '../../features/discovery/discoveryApi';
import {
  DiscoveredAttraction,
  PlaceDiscoveryProfile,
} from '../../types/discovery';
import { RouteResult } from '../../types/route';
import { InteractiveMap } from '../maps/InteractiveMap';
import { RoutePanel } from '../maps/RoutePanel';
import { WeatherPanel } from '../weather/WeatherPanel';
import { DestinationImage } from './DestinationImage';
import { PhotoCredit } from './PhotoCredit';

interface PlaceDiscoveryPanelProps {
  initialQuery?: string;
  onPlanTrip: (destinationName: string) => void;
}

type PlaceCategoryFilter = 'all' | 'famous' | 'historical' | 'natural' | 'stay';

const SUGGESTED_PLACES = [
  'Goa, India',
  'Kyoto, Japan',
  'Mysuru, India',
  'Paris, France',
  'Ubud, Bali',
  'Manali, India',
];

export function PlaceDiscoveryPanel({
  initialQuery = '',
  onPlanTrip,
}: PlaceDiscoveryPanelProps) {
  const [inputQuery, setInputQuery] = useState(initialQuery || 'Goa, India');
  const [profile, setProfile] = useState<PlaceDiscoveryProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategoryFilter>('all');
  const [activeRoute, setActiveRoute] = useState<RouteResult | null>(null);

  const runSearch = useCallback(async (queryToLoad: string) => {
    const clean = queryToLoad.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setActiveRoute(null);
    try {
      const data = await fetchPlaceDiscovery(clean);
      setProfile(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to discover this destination right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuery.trim()) {
      setInputQuery(initialQuery);
      void runSearch(initialQuery);
    } else if (!profile) {
      void runSearch('Goa, India');
    }
  }, [initialQuery, runSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(inputQuery);
  };

  const visibleGroups = useMemo(() => {
    if (!profile) return [];
    const groups: {
      key: Exclude<PlaceCategoryFilter, 'all'>;
      title: string;
      icon: React.ReactNode;
      items: DiscoveredAttraction[];
    }[] = [
      {
        key: 'famous',
        title: 'Famous Tourist Attractions & Landmarks',
        icon: <Compass className="w-4 h-4 text-[#C5A46D]" />,
        items: profile.famousAttractions,
      },
      {
        key: 'historical',
        title: 'Historical Monuments & Temples',
        icon: <Landmark className="w-4 h-4 text-[#C5A46D]" />,
        items: profile.historicalPlaces,
      },
      {
        key: 'natural',
        title: 'Natural Attractions (Beaches, Mountains & Waterfalls)',
        icon: <Mountain className="w-4 h-4 text-[#C5A46D]" />,
        items: profile.naturalAttractions,
      },
      {
        key: 'stay',
        title: 'Hotels & Stays (Where Available)',
        icon: <BedDouble className="w-4 h-4 text-[#C5A46D]" />,
        items: profile.hotelsAndStays,
      },
    ];
    return groups.filter(
      (g) => g.items.length > 0 && (categoryFilter === 'all' || categoryFilter === g.key),
    );
  }, [profile, categoryFilter]);

  return (
    <div className="space-y-6">
      {/* Live Place Search Bar */}
      <div className="bg-white dark:bg-[#161411] rounded-2xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-4 sm:p-5 space-y-3">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16">
            <Search className="w-4 h-4 text-[#C5A46D] shrink-0" />
            <input
              type="text"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder="Search any city, beach, mountain, or destination (e.g. Goa, Kyoto, Paris)..."
              aria-label="Search city or tourist place"
              className="w-full bg-transparent text-sm focus:outline-none placeholder:text-[#292722]/45 dark:placeholder:text-[#F6F0E5]/45"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !inputQuery.trim()}
            className="px-5 py-2.5 min-h-[42px] rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-50 transition-colors shrink-0"
          >
            {loading ? 'Discovering…' : 'Discover Place'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#292722]/60 dark:text-[#F6F0E5]/60 text-[11px]">Try:</span>
          {SUGGESTED_PLACES.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => {
                setInputQuery(suggestion);
                void runSearch(suggestion);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#F6F0E5]/80 dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 hover:border-[#C5A46D] text-[11px] font-medium transition-colors"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void runSearch(inputQuery)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#11100E]/86 border border-red-500/30 font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-6" aria-label="Discovering tourist places">
          <div className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-4">
            <div className="h-7 w-56 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
            <div className="h-4 w-full rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
            <div className="h-4 w-4/5 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 overflow-hidden"
              >
                <div className="aspect-[4/3] bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                <div className="p-4 space-y-2">
                  <div className="h-4 w-36 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                  <div className="h-3 w-full rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : profile ? (
        <div className="space-y-8">
          {/* Place Summary Header */}
          <section className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 sm:p-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65] font-semibold">
                  {[profile.region, profile.country]
                    .filter((v, i, arr) => v && arr.indexOf(v) === i)
                    .join(' · ')}
                </div>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#292722] dark:text-[#F3EFE8]">
                  {profile.name}
                </h2>
                <p className="text-xs font-medium text-[#8A6D3B] dark:text-[#D6AD65]">
                  Known for: {profile.whyFamous}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onPlanTrip([profile.name, profile.country].filter(Boolean).join(', '))
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] transition-colors shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Plan Trip to {profile.name}</span>
              </button>
            </div>

            <p className="text-sm leading-relaxed text-[#292722]/85 dark:text-[#F6F0E5]/85">
              {profile.overview}
            </p>

            <div className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 flex items-center gap-1.5 pt-2 border-t border-[#D8C5A5]/45 dark:border-[#D6AD65]/16">
              <MapPin className="w-3.5 h-3.5 text-[#C5A46D] shrink-0" />
              <span>{profile.geographicalDetails}</span>
            </div>
          </section>

          {/* Matching Destination Photographs */}
          {profile.photos.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                  <Camera className="w-4 h-4 text-[#C5A46D]" />
                  <span>{profile.name} Photo Gallery</span>
                </h3>
                <span className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                  Matched to {profile.name}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {profile.photos.slice(0, 8).map((photo) => (
                  <div
                    key={photo.id}
                    className="group rounded-2xl overflow-hidden bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 flex flex-col"
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-[#EFE6D5] dark:bg-[#161411]">
                      <DestinationImage
                        src={photo.imageUrl}
                        fallbackUrls={[photo.thumbUrl]}
                        alt={`${profile.name} — ${photo.title}`}
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                        placeholderTitle={profile.name}
                      />
                    </div>
                    <div className="p-3 space-y-1">
                      <div className="text-xs font-medium line-clamp-1">{photo.title}</div>
                      <PhotoCredit
                        destination={{
                          imageUrl: photo.imageUrl,
                          imageAuthor: photo.author,
                          imageLicense: photo.license,
                          imageLicenseUrl: photo.licenseUrl,
                          imageSourcePage: photo.sourcePage,
                          imageProvider: photo.provider,
                        }}
                        variant="subtle"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Category Filter Tabs for Tourist Places */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'all', label: 'All Places' },
                { key: 'famous', label: `Tourist Attractions (${profile.famousAttractions.length})` },
                { key: 'historical', label: `Historical & Temples (${profile.historicalPlaces.length})` },
                { key: 'natural', label: `Nature, Beaches & Waterfalls (${profile.naturalAttractions.length})` },
                { key: 'stay', label: `Hotels & Stays (${profile.hotelsAndStays.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  categoryFilter === tab.key
                    ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D]'
                    : 'bg-white dark:bg-[#161411] border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Categorized Attractions */}
          {visibleGroups.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-8 text-center text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70">
              No places returned in this category for {profile.name}. Try switching to All Places.
            </div>
          ) : (
            <div className="space-y-8">
              {visibleGroups.map((group) => (
                <section key={group.key} className="space-y-3">
                  <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                    {group.icon}
                    <span>{group.title}</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {group.items.map((item) => (
                      <article
                        key={item.id}
                        className="group rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 overflow-hidden flex flex-col"
                      >
                        <div className="aspect-[16/10] overflow-hidden bg-[#EFE6D5] dark:bg-[#161411] relative">
                          <DestinationImage
                            src={item.photo?.imageUrl}
                            fallbackUrls={[item.photo?.thumbUrl || '']}
                            alt={`${item.name} in ${profile.name}`}
                            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                            placeholderTitle={item.name}
                            placeholderSubtitle={item.subcategory}
                            useDefaultFallback={false}
                          />
                          {item.distanceKm !== undefined && (
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-medium">
                              {item.distanceKm} km away
                            </span>
                          )}
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="text-[11px] uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65] font-semibold">
                              {item.subcategory}
                            </div>
                            <h4 className="font-serif text-lg font-bold text-[#292722] dark:text-[#F3EFE8]">
                              {item.name}
                            </h4>
                            <p className="text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80 leading-relaxed line-clamp-3">
                              {item.shortDescription}
                            </p>
                            <p className="text-[11px] text-[#8A6D3B] dark:text-[#D6AD65]">
                              {item.whyFamous}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-[#D8C5A5]/40 dark:border-[#D6AD65]/16 space-y-1">
                            {item.photo && (
                              <PhotoCredit
                                destination={{
                                  imageUrl: item.photo.imageUrl,
                                  imageAuthor: item.photo.author,
                                  imageLicense: item.photo.license,
                                  imageLicenseUrl: item.photo.licenseUrl,
                                  imageSourcePage: item.photo.sourcePage,
                                  imageProvider: item.photo.provider,
                                }}
                                variant="subtle"
                              />
                            )}
                            <div className="flex items-center justify-between gap-2 text-[10px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                              <span className="truncate">{item.locationLabel}</span>
                              {item.sourceUrl && (
                                <a
                                  href={item.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 underline shrink-0"
                                >
                                  <span>{item.sourceName}</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* Useful Travel Info from Wikivoyage */}
          {(profile.usefulTravelInfo.gettingThere ||
            profile.usefulTravelInfo.gettingAround ||
            profile.usefulTravelInfo.bestTimeNotes ||
            profile.usefulTravelInfo.foodNotes ||
            profile.usefulTravelInfo.stayOverview ||
            profile.usefulTravelInfo.safetyNotes) && (
            <section className="space-y-3">
              <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                <Trees className="w-4 h-4 text-[#C5A46D]" />
                <span>Useful Travel Information</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: 'Getting There', value: profile.usefulTravelInfo.gettingThere },
                  { label: 'Getting Around', value: profile.usefulTravelInfo.gettingAround },
                  { label: 'Climate & Best Time', value: profile.usefulTravelInfo.bestTimeNotes },
                  { label: 'Local Food Notes', value: profile.usefulTravelInfo.foodNotes },
                  { label: 'Stays Overview', value: profile.usefulTravelInfo.stayOverview },
                  { label: 'Safety & Practical Notes', value: profile.usefulTravelInfo.safetyNotes },
                ]
                  .filter((entry) => Boolean(entry.value))
                  .map((entry) => (
                    <div
                      key={entry.label}
                      className="rounded-2xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-5 space-y-1.5"
                    >
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65]">
                        {entry.label}
                      </h4>
                      <p className="text-xs leading-relaxed text-[#292722]/85 dark:text-[#F6F0E5]/85">
                        {entry.value}
                      </p>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* Existing Working Weather, Map & Route Panels (Unmodified Integrations) */}
          <WeatherPanel
            place={[profile.name, profile.country].filter(Boolean).join(', ')}
          />
          <InteractiveMap
            place={[profile.name, profile.country].filter(Boolean).join(', ')}
            title={profile.name}
            route={activeRoute}
          />
          <RoutePanel
            key={profile.name}
            initialTo={[profile.name, profile.country].filter(Boolean).join(', ')}
            onRouteLoaded={setActiveRoute}
          />

          {/* Attributions */}
          <div className="rounded-2xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 p-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[#292722]/70 dark:text-[#F6F0E5]/70">
            <span className="font-semibold text-[#8A6D3B] dark:text-[#D6AD65]">
              Sources &amp; Licences:
            </span>
            {profile.attributions.map((attr) => (
              <a
                key={attr.name}
                href={attr.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline decoration-[#8A6D3B]/40 hover:text-[#8A6D3B] dark:hover:text-[#F6D18A]"
              >
                <span>
                  {attr.name} ({attr.license})
                </span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
