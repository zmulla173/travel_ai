import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coffee,
  Compass,
  Droplets,
  Footprints,
  Landmark,
  Leaf,
  Mountain,
  RotateCcw,
  Sparkles,
  Sun,
  Trees,
  Utensils,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { TRAVEL_INTEREST_OPTIONS, TravelInterestOption } from '../../types/account';
import { sanitizeSafeImageUrl } from '../../lib/validation';
import { EASE_LUXURY } from '../motion/MotionPrimitives';

export interface VibePhotoCreditItem {
  key: string;
  imageUrl: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourcePage: string;
  creditText: string;
  provider: 'wikimedia';
}

interface QuizStepDef {
  id: string;
  title: string;
  prompt: string;
  helper: string;
  keys: string[];
}

export const VIBE_QUIZ_STEPS: QuizStepDef[] = [
  {
    id: 'landscapes',
    title: 'Landscapes',
    prompt: 'Which Karnataka landscapes draw you in?',
    helper: 'Pick one or more photos that feel like your kind of trip.',
    keys: ['heritage', 'hills', 'beaches', 'wildlife'],
  },
  {
    id: 'atmosphere',
    title: 'Atmosphere',
    prompt: 'What local experiences do you love most?',
    helper: 'Select as many vibes as you like, or skip this step.',
    keys: ['temples', 'waterfalls', 'coffee', 'food'],
  },
  {
    id: 'pace',
    title: 'Pace',
    prompt: 'How do you like to spend your days?',
    helper: 'Optional — choose your energy level to fine-tune matches.',
    keys: ['trekking', 'wellness'],
  },
];

const VIBE_ICONS: Record<string, React.ReactNode> = {
  heritage: <Landmark className="w-6 h-6" />,
  temples: <Sparkles className="w-6 h-6" />,
  hills: <Mountain className="w-6 h-6" />,
  waterfalls: <Droplets className="w-6 h-6" />,
  beaches: <Sun className="w-6 h-6" />,
  wildlife: <Trees className="w-6 h-6" />,
  coffee: <Coffee className="w-6 h-6" />,
  food: <Utensils className="w-6 h-6" />,
  trekking: <Footprints className="w-6 h-6" />,
  wellness: <Leaf className="w-6 h-6" />,
};

const SAFE_HTTPS_PATTERN = /^https:\/\/[a-zA-Z0-9\-._~:/?#@!$&()*+,;=%]+$/;

function safeExternalUrl(url: string | undefined): string {
  const trimmed = (url || '').trim();
  return trimmed && SAFE_HTTPS_PATTERN.test(trimmed) ? trimmed : '';
}

interface ExploreInterestQuizProps {
  selected: string[];
  onToggle: (key: string) => void;
  vibePhotos: Record<string, VibePhotoCreditItem | null>;
  photosLoading: boolean;
  photosError: string | null;
  onRetryPhotos: () => void;
  completed: boolean;
  onComplete: () => void;
  onRetake: () => void;
  canSave: boolean;
  matchCount: number;
}

export function ExploreInterestQuiz({
  selected,
  onToggle,
  vibePhotos,
  photosLoading,
  photosError,
  onRetryPhotos,
  completed,
  onComplete,
  onRetake,
  canSave,
  matchCount,
}: ExploreInterestQuizProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const optionByKey = useMemo(() => {
    const map = new Map<string, TravelInterestOption>();
    for (const opt of TRAVEL_INTEREST_OPTIONS) map.set(opt.key, opt);
    return map;
  }, []);

  const currentStep = VIBE_QUIZ_STEPS[Math.min(stepIndex, VIBE_QUIZ_STEPS.length - 1)];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === VIBE_QUIZ_STEPS.length - 1;

  const selectedLabels = useMemo(
    () =>
      selected
        .map((k) => optionByKey.get(k)?.label)
        .filter((l): l is string => Boolean(l)),
    [selected, optionByKey],
  );

  const handleRetakeClick = () => {
    setStepIndex(0);
    onRetake();
  };

  if (completed) {
    return (
      <section
        aria-label="Your selected travel vibes"
        className="bg-white dark:bg-[#161411] rounded-2xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-medium text-[#8A6D3B] dark:text-[#D6AD65]">
            Your Travel Vibe Profile
          </div>
          <div className="font-serif text-xl font-bold text-[#292722] dark:text-[#F3EFE8]">
            {selectedLabels.length > 0 ? selectedLabels.join(' · ') : 'Showing all Karnataka vibes'}
          </div>
          <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 tabular-nums">
            {matchCount > 0
              ? `${matchCount} matched place${matchCount === 1 ? '' : 's'} below`
              : 'Matches update automatically as places are approved'}
            {!canSave && ' · Choices kept for this session'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRetakeClick}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold hover:border-[#C5A46D] transition-colors shrink-0 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Edit Vibes</span>
        </button>
      </section>
    );
  }

  const options = currentStep.keys
    .map((k) => optionByKey.get(k))
    .filter((o): o is TravelInterestOption => Boolean(o));

  return (
    <section
      aria-label="Travel vibe quiz"
      className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 p-5 sm:p-8 space-y-6"
    >
      {/* Top Progress Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#8A6D3B] dark:text-[#D6AD65] tabular-nums">
            <span>Step {stepIndex + 1} of {VIBE_QUIZ_STEPS.length}</span>
            <span aria-hidden="true">·</span>
            <span>{currentStep.title}</span>
            {selected.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{selected.length} selected</span>
              </>
            )}
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#292722] dark:text-[#F3EFE8] text-balance">
            {currentStep.prompt}
          </h2>
          <p className="text-xs sm:text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70">
            {currentStep.helper}
            {!canSave && ' Guests keep choices for this session only.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline self-start sm:self-center whitespace-nowrap min-h-[40px] px-2"
        >
          Skip to places →
        </button>
      </div>

      {/* Step progress bars */}
      <div className="grid grid-cols-3 gap-2" aria-hidden="true">
        {VIBE_QUIZ_STEPS.map((s, idx) => (
          <div
            key={s.id}
            className={`h-1 rounded-full transition-colors duration-200 ${
              idx <= stepIndex
                ? 'bg-[#C5A46D]'
                : 'bg-[#D8C5A5]/45 dark:bg-[#3A352C]'
            }`}
          />
        ))}
      </div>

      {photosError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{photosError} Showing illustrated vibe cards as fallback.</span>
          <button
            type="button"
            onClick={onRetryPhotos}
            className="font-semibold underline hover:opacity-80 whitespace-nowrap"
          >
            Retry photos
          </button>
        </div>
      )}

      {/* Visual MCQ Cards */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep.id}
          initial={{ opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -14 }}
          transition={{ duration: 0.22, ease: EASE_LUXURY }}
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            options.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-2'
          } gap-4 sm:gap-5`}
        >
          {options.map((opt) => {
            const active = selected.includes(opt.key);
            const photo = vibePhotos[opt.key] || null;
            const safeImg = !brokenImages[opt.key]
              ? sanitizeSafeImageUrl(photo?.imageUrl, '')
              : '';
            const sourcePage = safeExternalUrl(photo?.sourcePage);
            const licenseUrl = safeExternalUrl(photo?.licenseUrl);

            return (
              <div key={opt.key} className="flex flex-col gap-1.5">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggle(opt.key)}
                  className={`group relative aspect-[4/3] w-full rounded-2xl overflow-hidden text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#24221D] active:scale-[0.985] ${
                    active
                      ? 'ring-2 ring-[#C5A46D] ring-offset-2 ring-offset-white dark:ring-offset-[#24221D]'
                      : 'border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 hover:border-[#C5A46D]'
                  }`}
                >
                  {photosLoading && !photo ? (
                    <div className="w-full h-full bg-[#EFE6D5] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
                  ) : safeImg ? (
                    <img
                      src={safeImg}
                      alt={opt.label}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [opt.key]: true }))
                      }
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div
                      className={`w-full h-full bg-gradient-to-br ${opt.gradient} flex items-center justify-center text-white/85`}
                    >
                      {VIBE_ICONS[opt.key] || <Compass className="w-6 h-6" />}
                    </div>
                  )}

                  {/* Measured dark contrast scrim for readable text over any photo */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />

                  {/* Selection Indicator (Icon + explicit text so state is never hue-only) */}
                  <div className="pointer-events-none absolute top-3 right-3">
                    {active ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C5A46D] text-[#171612] text-[11px] font-bold shadow-xs">
                        <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                        <span>Selected</span>
                      </span>
                    ) : (
                      <span className="inline-flex w-7 h-7 rounded-full border border-white/70 bg-black/25 backdrop-blur-xs" />
                    )}
                  </div>

                  {/* Card Text */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 text-white space-y-0.5">
                    <div className="font-serif text-lg sm:text-xl font-bold leading-tight">
                      {opt.label}
                    </div>
                    <div className="text-xs text-white/85 leading-snug">
                      {opt.subtitle}
                    </div>
                  </div>
                </button>

                {/* Required Wikimedia Commons Attribution Credit */}
                {photo && safeImg && (
                  <p className="text-[10px] leading-snug text-[#292722]/60 dark:text-[#F6F0E5]/60 px-1 truncate">
                    <span>{photo.author || 'Wikimedia Commons contributor'}</span>
                    {photo.license && (
                      <>
                        {' · '}
                        {licenseUrl ? (
                          <a
                            href={licenseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-[#8A6D3B] dark:hover:text-[#F6D18A]"
                          >
                            {photo.license}
                          </a>
                        ) : (
                          <span>{photo.license}</span>
                        )}
                      </>
                    )}
                    {' · '}
                    {sourcePage ? (
                      <a
                        href={sourcePage}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-[#8A6D3B] dark:hover:text-[#F6D18A]"
                      >
                        Wikimedia Commons
                      </a>
                    ) : (
                      <span>Wikimedia Commons</span>
                    )}
                  </p>
                )}
              </div>
            );
          })}
        </motion.div>
      </AnimatePresence>

      {/* Footer Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/22">
        <button
          type="button"
          disabled={isFirstStep}
          onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 text-xs font-semibold hover:border-[#C5A46D] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2.5">
          {!isLastStep ? (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.min(VIBE_QUIZ_STEPS.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] transition-colors whitespace-nowrap"
            >
              <span>Next Step</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 min-h-[44px] rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] transition-colors whitespace-nowrap"
            >
              <span>See My Matches{selected.length > 0 ? ` (${selected.length} vibes)` : ''}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
