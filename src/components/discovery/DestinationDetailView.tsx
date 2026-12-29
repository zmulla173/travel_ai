import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  Compass,
  GitCompareArrows,
  Heart,
  HelpCircle,
  MapPin,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useLanguage } from '../../context/LanguageContext';
import {
  BUDGET_LEVEL_OPTIONS,
  DESTINATION_CATEGORY_OPTIONS,
  Destination,
} from '../../types/destination';
import { formatMoney } from '../../lib/budget';
import {
  ApiDestinationPhotoItem,
  resolveDestinationImage,
} from '../../data/destinationImageMap';
import {
  AnimatedCollapse,
  EASE_LUXURY,
  MagneticButton,
  ScrollReveal,
} from '../motion/MotionPrimitives';
import { WeatherPanel } from '../weather/WeatherPanel';
import { InteractiveMap } from '../maps/InteractiveMap';
import { RoutePanel } from '../maps/RoutePanel';
import { RouteResult } from '../../types/route';
import { fetchPlacePhotos } from '../../features/discovery/discoveryApi';
import { AttributedPhoto } from '../../types/discovery';
import { DestinationImage } from './DestinationImage';
import { PhotoCredit } from './PhotoCredit';

interface DestinationDetailViewProps {
  destination: Destination;
  apiPhotoMap?: Record<string, ApiDestinationPhotoItem | null>;
  isSaved: boolean;
  isVisited?: boolean;
  onToggleSave: (dest: Destination) => void;
  onToggleVisited?: (dest: Destination) => void;
  onBack: () => void;
  onPlanTrip: (destName: string) => void;
  onCompare: (dest: Destination) => void;
}

export function DestinationDetailView({
  destination,
  apiPhotoMap,
  isSaved,
  isVisited = false,
  onToggleSave,
  onToggleVisited,
  onBack,
  onPlanTrip,
  onCompare,
}: DestinationDetailViewProps) {
  const { t } = useLanguage();
  const resolvedHero = resolveDestinationImage(destination, apiPhotoMap);
  const budgetLabel =
    BUDGET_LEVEL_OPTIONS.find((b) => b.key === destination.budgetLevel)?.label ||
    destination.budgetLevel;
  const [activeRoute, setActiveRoute] = useState<RouteResult | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [livePhotos, setLivePhotos] = useState<AttributedPhoto[]>([]);
  const [livePhotosLoading, setLivePhotosLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLivePhotosLoading(true);
    const placeQuery = [destination.name, destination.stateOrRegion, destination.country]
      .filter((v, i, arr) => v && arr.indexOf(v) === i)
      .join(' ');
    fetchPlacePhotos(placeQuery, { limit: 6, signal: controller.signal })
      .then((res) => {
        setLivePhotos(res.results || []);
      })
      .catch(() => {
        setLivePhotos([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLivePhotosLoading(false);
        }
      });
    return () => controller.abort();
  }, [destination.name, destination.stateOrRegion, destination.country]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE_LUXURY }}
      className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="group inline-flex items-center gap-2 text-sm font-medium text-[#292722]/80 dark:text-[#F6F0E5]/80 hover:text-[#C5A46D] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
          <span>{t.explore.backToExplore}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => onCompare(destination)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D] transition-colors"
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span>{t.explore.compare}</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={() => onToggleSave(destination)}
            aria-pressed={isSaved}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
              isSaved
                ? 'bg-[#F6F0E5] dark:bg-[#161411] border-[#C5A46D] text-[#9A6D2E] dark:text-[#D6AD65]'
                : 'bg-white dark:bg-[#161411] border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
            }`}
          >
            <motion.span
              key={isSaved ? 'saved' : 'unsaved'}
              initial={isSaved ? { scale: 0.65 } : { scale: 1 }}
              animate={isSaved ? { scale: [0.65, 1.32, 0.94, 1] } : { scale: 1 }}
              transition={{ duration: 0.36, ease: EASE_LUXURY }}
              className="inline-flex"
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  isSaved
                    ? 'fill-[#9A6D2E] dark:fill-[#C5A46D] text-[#9A6D2E] dark:text-[#D6AD65]'
                    : ''
                }`}
              />
            </motion.span>
            <span>{isSaved ? t.explore.saved : t.explore.save}</span>
          </motion.button>
          {onToggleVisited && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => onToggleVisited(destination)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
                isVisited
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/60 text-emerald-800 dark:text-emerald-200'
                  : 'bg-white dark:bg-[#161411] border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isVisited ? 'Visited' : 'Mark as Visited'}</span>
            </motion.button>
          )}
          <MagneticButton
            type="button"
            onClick={() => onPlanTrip(`${destination.name}, ${destination.stateOrRegion}`)}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.explore.planTrip}</span>
          </MagneticButton>
        </div>
      </div>

      {/* Hero Photo & Title */}
      <div className="group relative rounded-3xl overflow-hidden border border-[#D8C5A5] dark:border-[#D6AD65]/16 aspect-[16/9] shadow-lg bg-[#24221D]">
        {resolvedHero.imageUrl || livePhotos[0]?.imageUrl ? (
          <DestinationImage
            src={resolvedHero.imageUrl || livePhotos[0]?.imageUrl}
            fallbackUrls={[...resolvedHero.fallbackUrls, ...livePhotos.map((p) => p.imageUrl)]}
            alt={destination.name}
            loading="eager"
            sizes="(max-width: 1024px) 100vw, 1024px"
            className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            placeholderTitle={destination.name}
            useDefaultFallback={false}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#2C2820] via-[#1F1D18] to-[#171612] flex flex-col items-center justify-center gap-2">
            <Compass className="w-16 h-16 text-[#C5A46D]/35" />
            <span className="text-xs uppercase tracking-widest text-white/45">
              Photo coming soon
            </span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-6 sm:p-10 text-white space-y-2">
          <div className="text-xs uppercase tracking-widest text-[#C5A46D] font-semibold">
            {[destination.district, destination.stateOrRegion, destination.country]
              .filter(Boolean)
              .filter((v, i, arr) => arr.indexOf(v) === i)
              .join(' · ')}
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold">{destination.name}</h1>
          {destination.tagline && (
            <p className="text-sm sm:text-base text-white/85 max-w-2xl">{destination.tagline}</p>
          )}
          <PhotoCredit destination={resolvedHero.imageUrl ? resolvedHero.credit : destination} variant="overlay" />
        </div>
      </div>

      {/* Key Facts */}
      {(destination.daysNeeded ||
        destination.idealDays > 0 ||
        destination.estimatedDailyCostInr > 0 ||
        destination.costs ||
        destination.bestTime ||
        destination.bestMonths.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(destination.daysNeeded || destination.idealDays > 0) && (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16">
              <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                Days Needed
              </div>
              <div className="font-serif text-2xl font-bold mt-1">
                {destination.daysNeeded || `${destination.idealDays} Days`}
              </div>
            </div>
          )}
          {(destination.estimatedDailyCostInr > 0 || destination.costs) && (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16">
              <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                Est. Cost
              </div>
              <div className="font-serif text-xl font-bold mt-1">
                {destination.estimatedDailyCostInr > 0
                  ? formatMoney(destination.estimatedDailyCostInr, 'INR')
                  : destination.costs}
              </div>
              <div className="text-[10px] text-amber-800 dark:text-amber-300 font-medium">
                {['Estimated', budgetLabel].filter(Boolean).join(' · ')}
              </div>
            </div>
          )}
          {(destination.bestTime || destination.bestMonths.length > 0) && (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 sm:col-span-2">
              <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                Best Time to Visit
              </div>
              <div className="text-sm font-semibold mt-2 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#C5A46D] shrink-0" />
                <span>{destination.bestTime || destination.bestMonths.join(', ')}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Overview & Highlights */}
      {(destination.overview ||
        destination.categories.length > 0 ||
        (destination.interestTags && destination.interestTags.length > 0) ||
        destination.highlights.length > 0) && (
        <ScrollReveal>
          <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 sm:p-8 space-y-5">
          {destination.overview && (
            <div className="space-y-2">
              <h2 className="font-serif text-2xl font-bold">Overview</h2>
              <p className="text-sm leading-relaxed text-[#292722]/85 dark:text-[#F6F0E5]/85">
                {destination.overview}
              </p>
            </div>
          )}

          {(destination.category || destination.categories.length > 0 || (destination.interestTags && destination.interestTags.length > 0)) && (
            <div className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 space-y-1">
              {(destination.category || destination.categories.length > 0) && (
                <div>
                  {[
                    destination.category,
                    ...destination.categories.map(
                      (c) => DESTINATION_CATEGORY_OPTIONS.find((opt) => opt.key === c)?.label || c,
                    ),
                  ]
                    .filter(Boolean)
                    .filter((v, i, arr) => arr.indexOf(v) === i)
                    .join(' · ')}
                </div>
              )}
              {destination.interestTags && destination.interestTags.length > 0 && (
                <div className="text-[#8A6D3B] dark:text-[#D6AD65]">
                  Interests: {destination.interestTags.join(', ')}
                </div>
              )}
            </div>
          )}

          {destination.highlights.length > 0 && (
            <div className="pt-4 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/16">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65] mb-2">
                Highlights
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-[#292722]/85 dark:text-[#F6F0E5]/85">
                {destination.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Compass className="w-4 h-4 text-[#C5A46D] shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        </ScrollReveal>
      )}

      {/* Attractions */}
      {destination.attractions.length > 0 && (
        <ScrollReveal>
          <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 sm:p-8 space-y-4">
          <h2 className="font-serif text-2xl font-bold">Key Attractions & Experiences</h2>
          <div className="divide-y divide-[#D8C5A5]/50 dark:divide-[#2f2b24]">
            {destination.attractions.map((att, idx) => (
              <div key={idx} className="py-4 space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold text-base flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#C5A46D] shrink-0" />
                    <span>{att.name}</span>
                  </h3>
                  <span className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                    {att.durationLabel}
                  </span>
                </div>
                <p className="text-sm text-[#292722]/80 dark:text-[#F6F0E5]/80">{att.description}</p>
                <div className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                  {att.costLabel}
                </div>
              </div>
            ))}
          </div>
        </section>
        </ScrollReveal>
      )}

      {/* Practical Notes Grid */}
      {(destination.foodNotes ||
        (destination.foodItems && destination.foodItems.length > 0) ||
        destination.cultureNotes ||
        destination.transportNotes ||
        destination.stayNotes ||
        (destination.nearbyPlaces && destination.nearbyPlaces.length > 0)) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(destination.foodNotes || (destination.foodItems && destination.foodItems.length > 0)) && (
            <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-2">
              <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                <Utensils className="w-4 h-4 text-[#C5A46D]" />
                <span>Food & Local Flavours</span>
              </h3>
              {destination.foodNotes && (
                <p className="text-sm leading-relaxed text-[#292722]/80 dark:text-[#F6F0E5]/80">
                  {destination.foodNotes}
                </p>
              )}
              {destination.foodItems && destination.foodItems.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-[#292722]/80 dark:text-[#F6F0E5]/80 space-y-1">
                  {destination.foodItems.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {destination.nearbyPlaces && destination.nearbyPlaces.length > 0 && (
            <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-2">
              <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#C5A46D]" />
                <span>Nearby Places</span>
              </h3>
              <ul className="list-disc pl-5 text-sm text-[#292722]/80 dark:text-[#F6F0E5]/80 space-y-1">
                {destination.nearbyPlaces.map((place, i) => (
                  <li key={i}>{place}</li>
                ))}
              </ul>
            </section>
          )}

          {destination.cultureNotes && (
            <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-2">
              <h3 className="font-serif text-xl font-bold">Culture & Etiquette</h3>
              <p className="text-sm leading-relaxed text-[#292722]/80 dark:text-[#F6F0E5]/80">
                {destination.cultureNotes}
              </p>
            </section>
          )}

          {destination.transportNotes && (
            <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-2">
              <h3 className="font-serif text-xl font-bold">Getting There & Around</h3>
              <p className="text-sm leading-relaxed text-[#292722]/80 dark:text-[#F6F0E5]/80">
                {destination.transportNotes}
              </p>
            </section>
          )}

          {destination.stayNotes && (
            <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-2">
              <h3 className="font-serif text-xl font-bold">Where to Stay</h3>
              <p className="text-sm leading-relaxed text-[#292722]/80 dark:text-[#F6F0E5]/80">
                {destination.stayNotes}
              </p>
            </section>
          )}
        </div>
      )}

      {/* Live Destination Photos Gallery */}
      {(livePhotosLoading || livePhotos.length > 0) && (
        <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-2xl font-bold flex items-center gap-2">
              <Camera className="w-5 h-5 text-[#C5A46D]" />
              <span>More Photos of {destination.name}</span>
            </h2>
            <span className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
              Live verified destination imagery
            </span>
          </div>
          {livePhotosLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="aspect-[4/3] rounded-2xl bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {livePhotos.slice(0, 6).map((photo) => (
                <div
                  key={photo.id}
                  className="group rounded-2xl overflow-hidden bg-[#F6F0E5]/45 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 flex flex-col"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[#EFE6D5] dark:bg-[#161411]">
                    <DestinationImage
                      src={photo.imageUrl}
                      fallbackUrls={[photo.thumbUrl]}
                      alt={`${destination.name} — ${photo.title}`}
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      placeholderTitle={destination.name}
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
          )}
        </section>
      )}

      {/* Live Weather (Open-Meteo) */}
      <WeatherPanel place={`${destination.name}, ${destination.country}`} />

      {/* Interactive Map (OpenStreetMap + Leaflet) */}
      <InteractiveMap
        place={`${destination.name}, ${destination.country}`}
        title={destination.name}
        route={activeRoute}
      />

      {/* Routes & Travel Time (OSRM) */}
      <RoutePanel
        key={destination.slug}
        initialTo={`${destination.name}, ${destination.country}`}
        onRouteLoaded={setActiveRoute}
      />

      {/* Tips & FAQs */}
      {(destination.tips.length > 0 || destination.faqs.length > 0) && (
        <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 sm:p-8 space-y-6">
          {destination.tips.length > 0 && (
            <div className="space-y-2">
              <h2 className="font-serif text-2xl font-bold">Practical Tips</h2>
              <ul className="list-disc pl-5 text-sm space-y-1.5 text-[#292722]/85 dark:text-[#F6F0E5]/85">
                {destination.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}

          {destination.faqs.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/16">
              <h2 className="font-serif text-2xl font-bold flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-[#C5A46D]" />
                <span>FAQs</span>
              </h2>
              <div className="divide-y divide-[#D8C5A5]/45 dark:divide-[#2f2b24]">
                {destination.faqs.map((faq, i) => {
                  const isOpen = openFaqIdx === i;
                  return (
                    <div key={i} className="py-2">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx(isOpen ? null : i)}
                        className="w-full py-2 flex items-center justify-between gap-3 text-left text-sm font-semibold hover:text-[#9A6D2E] dark:hover:text-[#F6D18A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
                      >
                        <span>{faq.question}</span>
                        <motion.span
                          animate={{ rotate: isOpen ? 180 : 0 }}
                          transition={{ duration: 0.22, ease: EASE_LUXURY }}
                          className="shrink-0 text-[#C5A46D]"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </motion.span>
                      </button>
                      <AnimatedCollapse open={isOpen}>
                        <p className="pb-2 text-sm text-[#292722]/80 dark:text-[#F6F0E5]/80 leading-relaxed">
                          {faq.answer}
                        </p>
                      </AnimatedCollapse>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Source & Phase 6 note */}
      <ScrollReveal>
        <div className="p-5 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#161411]/72 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/18 text-xs text-[#292722]/75 dark:text-[#F3EFE8]/78 space-y-1">
          {(destination.source || destination.reviewDate) && (
            <div>
              {destination.source && (
                <>
                  <span className="font-semibold">Source:</span> {destination.source}
                </>
              )}
              {destination.source && destination.reviewDate ? ' · ' : ''}
              {destination.reviewDate && (
                <>
                  <span className="font-semibold">Reviewed:</span> {destination.reviewDate}
                </>
              )}
            </div>
          )}
          <div>
            Always verify current timings, permits, and ticket fees locally before visiting.
          </div>
        </div>
      </ScrollReveal>
    </motion.div>
  );
}
