import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, MapPin, Star } from 'lucide-react';
import { EASE_LUXURY, MagneticButton, TiltGlowCard } from '../motion/MotionPrimitives';

export interface FeaturedHeroSlide {
  id: string;
  regionLabel: string;
  title: string;
  plannerDestination: string;
  fallbackSrc: string;
  srcSet: string;
  alt: string;
  featuredLabel?: string;
}

interface FeaturedDestinationCarouselProps {
  defaultRegionLabel: string;
  defaultTitle: string;
  draftItineraryLabel: string;
  onDraftItinerary: (destination: string) => void;
}

/**
 * Interactive 4-destination showcase card cycling through bundled local
 * high-resolution assets for Himachal Pradesh, Ladakh, Kerala, and Rajasthan.
 */
export function FeaturedDestinationCarousel({
  defaultRegionLabel,
  defaultTitle,
  draftItineraryLabel,
  onDraftItinerary,
}: FeaturedDestinationCarouselProps) {
  const reducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isPaused, setIsPaused] = useState(false);

  const slides: FeaturedHeroSlide[] = [
    {
      id: 'himachal',
      regionLabel: defaultRegionLabel.replace(/\s*·\s*Featured region$/i, '').trim() || 'Himachal Pradesh',
      title: defaultTitle,
      plannerDestination: 'Himachal Pradesh',
      fallbackSrc: '/images/hero_travel_banner_1798469170872.jpg',
      srcSet:
        '/images/hero_travel_banner_1798469170872-mobile.webp 640w, /images/hero_travel_banner_1798469170872-desktop.webp 1280w',
      alt: 'Mountain valley retreat in Himachal Pradesh surrounded by pine slopes',
      featuredLabel: 'Featured',
    },
    {
      id: 'ladakh',
      regionLabel: 'Ladakh',
      title: 'High-altitude passes and serene monasteries',
      plannerDestination: 'Ladakh',
      fallbackSrc: '/images/destination_ladakh_1798469170309.jpg',
      srcSet:
        '/images/destination_ladakh_1798469170309-mobile.webp 640w, /images/destination_ladakh_1798469170309-desktop.webp 1280w',
      alt: 'Dramatic mountain peaks and clear sky across Ladakh valley',
      featuredLabel: 'Featured',
    },
    {
      id: 'kerala',
      regionLabel: 'Kerala',
      title: 'Misty tea hills and quiet backwaters',
      plannerDestination: 'Kerala',
      fallbackSrc: '/images/destination_kerala_1798469171088.jpg',
      srcSet:
        '/images/destination_kerala_1798469171088-mobile.webp 640w, /images/destination_kerala_1798469171088-desktop.webp 1280w',
      alt: 'Calm palm-lined backwaters in Kerala at soft golden light',
      featuredLabel: 'Featured',
    },
    {
      id: 'rajasthan',
      regionLabel: 'Rajasthan',
      title: 'Desert forts and gilded courtyard palaces',
      plannerDestination: 'Rajasthan',
      fallbackSrc: '/images/destination_rajasthan_1798469170279.jpg',
      srcSet:
        '/images/destination_rajasthan_1798469170279-mobile.webp 640w, /images/destination_rajasthan_1798469170279-desktop.webp 1280w',
      alt: 'Historic sandstone palace architecture in Rajasthan glowing at sunset',
      featuredLabel: 'Featured',
    },
  ];

  const stepSlide = useCallback(
    (delta: 1 | -1) => {
      setDirection(delta);
      setActiveIndex((prev) => (prev + delta + slides.length) % slides.length);
    },
    [slides.length],
  );

  const selectSlide = useCallback(
    (nextIndex: number) => {
      if (nextIndex === activeIndex) return;
      setDirection(nextIndex > activeIndex ? 1 : -1);
      setActiveIndex(nextIndex);
    },
    [activeIndex],
  );

  useEffect(() => {
    if (reducedMotion || isPaused) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [isPaused, reducedMotion, slides.length]);

  const current = slides[activeIndex];

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured destinations"
      tabIndex={0}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepSlide(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepSlide(1);
        }
      }}
      className="relative rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
    >
      {/* Subtle whisper-soft champagne edge rim halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-1 rounded-[28px] bg-gradient-to-tr from-[#D6AD65]/12 via-transparent to-[#F6D18A]/18 blur-xl opacity-0 dark:opacity-100"
      />

      <TiltGlowCard
        tiltMaxDeg={2.8}
        className="rounded-[22px] border border-[#18181B]/12 dark:border-[#D6AD65]/38 aspect-[4/3] bg-[#F4F3EF] dark:bg-[#11100E] shadow-[0_20px_50px_-24px_rgba(24,24,27,0.3)] dark:shadow-[0_26px_70px_-28px_rgba(214,173,101,0.22)]"
      >
        <div className="relative w-full h-full flex flex-col justify-between overflow-hidden rounded-[inherit]">
          {/* Animated photography backdrop */}
          <AnimatePresence initial={false} mode="wait" custom={direction}>
            <motion.img
              key={current.id}
              src={current.fallbackSrc}
              srcSet={current.srcSet}
              sizes="(max-width: 768px) 100vw, 680px"
              width="1280"
              height="960"
              alt={current.alt}
              fetchPriority={activeIndex === 0 ? 'high' : 'auto'}
              decoding={activeIndex === 0 ? 'sync' : 'async'}
              referrerPolicy="no-referrer"
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0.35, scale: 1.045 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0.3, scale: 1.02 }}
              transition={{ duration: 0.55, ease: EASE_LUXURY }}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
          </AnimatePresence>

          {/* Subtle top scrim for crisp badge legibility + deep bottom vignette for serif title */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/42 via-transparent to-black/84"
          />

          {/* Top-left pin label & top-right Featured tag */}
          <div className="relative z-10 flex items-start justify-between gap-3 p-4 sm:p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={`pin-${current.id}`}
                initial={reducedMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: 4 }}
                transition={{ duration: 0.3, ease: EASE_LUXURY }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F3EFE8] drop-shadow-sm"
              >
                <MapPin className="w-3.5 h-3.5 text-[#F6D18A] shrink-0" />
                <span>{current.regionLabel}</span>
              </motion.div>
            </AnimatePresence>

            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#080807]/50 backdrop-blur-md border border-[#F6D18A]/35 text-[11px] font-medium text-[#F6D18A] shrink-0">
              <Star className="w-3 h-3 fill-[#F6D18A] text-[#F6D18A]" aria-hidden="true" />
              <span>{current.featuredLabel}</span>
            </span>
          </div>

          {/* Bottom overlay: serif title, Planner CTA, and circular carousel controls */}
          <div className="relative z-10 flex flex-col justify-end p-5 sm:p-7 text-white">
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={`copy-${current.id}`}
                initial={reducedMotion ? false : { opacity: 0, x: direction * 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, x: direction * -12 }}
                transition={{ duration: 0.36, ease: EASE_LUXURY }}
              >
                <h2 className="font-serif text-2xl sm:text-[32px] font-semibold leading-[1.12] tracking-tight mb-4 text-[#F3EFE8] text-balance drop-shadow-sm max-w-md">
                  {current.title}
                </h2>
              </motion.div>
            </AnimatePresence>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <MagneticButton
                type="button"
                onClick={() => onDraftItinerary(current.plannerDestination)}
                className="group/cta inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full bg-[#080807]/50 hover:bg-[#080807]/72 backdrop-blur-md border border-[#F3EFE8]/35 hover:border-[#F6D18A]/70 text-xs font-medium text-[#F3EFE8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D18A]"
              >
                <span>{draftItineraryLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#F6D18A] transition-transform duration-200 group-hover/cta:translate-x-0.5" />
              </MagneticButton>

              <div className="flex items-center gap-2">
                {/* Subtle slim pagination dots */}
                <div className="hidden sm:flex items-center gap-1.5 mr-1.5" aria-label="Slide selector">
                  {slides.map((slide, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        aria-label={`Show ${slide.regionLabel}`}
                        aria-current={isActive ? 'true' : undefined}
                        onClick={() => selectSlide(idx)}
                        className={`h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D18A] ${
                          isActive
                            ? 'w-5 bg-[#F6D18A]'
                            : 'w-1.5 bg-white/40 hover:bg-white/70'
                        }`}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => stepSlide(-1)}
                  aria-label="Previous destination"
                  className="w-9 h-9 rounded-full bg-[#080807]/55 hover:bg-[#080807]/80 backdrop-blur-md border border-white/25 hover:border-[#F6D18A]/65 inline-flex items-center justify-center text-[#F3EFE8] hover:text-[#F6D18A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D18A]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepSlide(1)}
                  aria-label="Next destination"
                  className="w-9 h-9 rounded-full bg-[#080807]/55 hover:bg-[#080807]/80 backdrop-blur-md border border-white/25 hover:border-[#F6D18A]/65 inline-flex items-center justify-center text-[#F3EFE8] hover:text-[#F6D18A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D18A]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </TiltGlowCard>
    </div>
  );
}
