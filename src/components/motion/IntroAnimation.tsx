import React, { useEffect, useId, useState } from 'react';
import { Compass } from 'lucide-react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import { EASE_LUXURY } from './MotionPrimitives';

export interface IntroAnimationProps {
  brandName?: string;
  tagline?: string;
  storageKey?: string;
  onComplete?: () => void;
}

const DEFAULT_STORAGE_KEY = 'taverse_intro_seen_v1';

// Quadratic Bezier route points inside 260x64 coordinate space
const P0 = { x: 24, y: 50 };
const P1 = { x: 130, y: 6 };
const P2 = { x: 236, y: 36 };

function bezierPoint(t: number) {
  const mt = 1 - t;
  return {
    x: mt * mt * P0.x + 2 * mt * t * P1.x + t * t * P2.x,
    y: mt * mt * P0.y + 2 * mt * t * P1.y + t * t * P2.y,
  };
}

function bezierAngleDeg(t: number) {
  const dx = 2 * (1 - t) * (P1.x - P0.x) + 2 * t * (P2.x - P1.x);
  const dy = 2 * (1 - t) * (P1.y - P0.y) + 2 * t * (P2.y - P1.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

function hasSeenIntroInSession(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function markIntroSeenInSession(key: string): void {
  try {
    window.sessionStorage.setItem(key, '1');
  } catch {
    // Ignore storage unavailability (private mode / blocked storage)
  }
}

export function IntroAnimation({
  brandName = 'TRAVERSE AI',
  tagline = 'Your Journey. Reimagined.',
  storageKey = DEFAULT_STORAGE_KEY,
  onComplete,
}: IntroAnimationProps) {
  const reducedMotion = useReducedMotion();
  const rawId = useId();
  const maskId = `travel-route-mask-${rawId.replace(/:/g, '')}`;

  const [active, setActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return !hasSeenIntroInSession(storageKey);
  });

  const routeProgress = useMotionValue(0);
  const planeX = useTransform(routeProgress, (t) => bezierPoint(t).x);
  const planeY = useTransform(routeProgress, (t) => bezierPoint(t).y);
  const planeRotate = useTransform(routeProgress, (t) => bezierAngleDeg(t));
  const planeOpacity = useTransform(routeProgress, [0, 0.08, 0.92, 1], [0, 1, 1, 0.9]);

  const finishIntro = React.useCallback(() => {
    markIntroSeenInSession(storageKey);
    setActive(false);
  }, [storageKey]);

  useEffect(() => {
    if (!active) {
      onComplete?.();
      return;
    }

    if (reducedMotion) {
      markIntroSeenInSession(storageKey);
      setActive(false);
      return;
    }

    // Step 3 (1.2s - 2.0s): Smoothly glide the plane along the quadratic arc
    const planeControls = animate(routeProgress, 1, {
      delay: 1.18,
      duration: 0.82,
      ease: EASE_LUXURY,
    });

    // Step 5 (~2.58s): Begin seamless transition to the homepage (total ~2.98s)
    const exitTimer = window.setTimeout(() => {
      markIntroSeenInSession(storageKey);
      setActive(false);
    }, 2580);

    return () => {
      planeControls.stop();
      window.clearTimeout(exitTimer);
    };
  }, [active, onComplete, reducedMotion, routeProgress, storageKey]);

  return (
    <AnimatePresence onExitComplete={() => onComplete?.()}>
      {active && (
        <motion.div
          key="taverse-intro-overlay"
          aria-label={`${brandName} welcome intro`}
          role="presentation"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.025 }}
          transition={{
            duration: 0.38,
            ease: EASE_LUXURY,
          }}
          className="fixed inset-0 z-[70] h-dvh w-full overflow-hidden flex flex-col items-center justify-center px-6 bg-[#FCFCFA] dark:bg-[#141416] text-[#18181B] dark:text-[#F4F4F5] select-none"
        >
          {/* Step 1 (0 - 0.4s): Subtle ambient theme-matched gradient glow */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: EASE_LUXURY }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div className="w-[340px] h-[340px] sm:w-[520px] sm:h-[520px] rounded-full bg-[radial-gradient(circle_at_center,rgba(197,164,109,0.20),rgba(154,109,46,0.06)_48%,transparent_72%)] dark:bg-[radial-gradient(circle_at_center,rgba(197,164,109,0.16),rgba(154,109,46,0.05)_48%,transparent_72%)] blur-2xl" />
          </motion.div>

          {/* Discreet skip button for keyboard/impatient users */}
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.55 }}
            whileHover={{ opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.3 }}
            onClick={finishIntro}
            className="absolute top-5 right-5 sm:top-7 sm:right-8 px-3 py-1.5 rounded-lg text-[11px] font-medium tracking-wide text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
          >
            Skip
          </motion.button>

          {/* Center Composition */}
          <div className="relative z-10 flex flex-col items-center text-center max-w-md w-full">
            {/* Step 3 (1.2 - 2.0s): Curved dotted travel route + tiny airplane + glowing pin */}
            <div className="relative w-[220px] sm:w-[260px] h-14 -mb-2 pointer-events-none" aria-hidden="true">
              <svg
                viewBox="0 0 260 64"
                fill="none"
                className="w-full h-full overflow-visible"
              >
                <defs>
                  <mask id={maskId}>
                    <motion.path
                      d={`M ${P0.x} ${P0.y} Q ${P1.x} ${P1.y} ${P2.x} ${P2.y}`}
                      stroke="white"
                      strokeWidth="4"
                      strokeLinecap="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ delay: 1.18, duration: 0.82, ease: EASE_LUXURY }}
                    />
                  </mask>
                </defs>

                {/* Origin subtle pin dot */}
                <motion.circle
                  cx={P0.x}
                  cy={P0.y}
                  r="3"
                  className="fill-[#9A6D2E] dark:fill-[#C5A46D]"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 0.85 }}
                  transition={{ delay: 1.15, duration: 0.25, ease: EASE_LUXURY }}
                />

                {/* Self-drawing dotted route revealed smoothly via mask */}
                <path
                  d={`M ${P0.x} ${P0.y} Q ${P1.x} ${P1.y} ${P2.x} ${P2.y}`}
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeDasharray="3 5.5"
                  strokeLinecap="round"
                  mask={`url(#${maskId})`}
                  className="text-[#9A6D2E]/75 dark:text-[#C5A46D]/75"
                />

                {/* Destination glowing pin pulse at arc end */}
                <motion.g
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 1.88, duration: 0.28, ease: EASE_LUXURY }}
                  style={{ originX: `${P2.x}px`, originY: `${P2.y}px` }}
                >
                  <circle
                    cx={P2.x}
                    cy={P2.y}
                    r="7"
                    className="fill-[#C5A46D]/25"
                  />
                  <circle
                    cx={P2.x}
                    cy={P2.y}
                    r="3.2"
                    className="fill-[#9A6D2E] dark:fill-[#C5A46D]"
                  />
                </motion.g>

                {/* Tiny minimalist airplane following the exact Bezier trajectory */}
                <motion.g
                  style={{
                    x: planeX,
                    y: planeY,
                    rotate: planeRotate,
                    opacity: planeOpacity,
                  }}
                >
                  <path
                    d="M -6 0 L 6 0 M 1 -4 L 5 0 L 1 4 M -4 -2.2 L -2 0 L -4 2.2"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-[#18181B] dark:text-[#F4F4F5]"
                  />
                </motion.g>
              </svg>
            </div>

            {/* Step 2 (0.4 - 1.2s): Existing logo emblem reveal with subtle glowing halo */}
            <motion.div
              initial={{ opacity: 0, scale: 0.72 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.38, duration: 0.75, ease: EASE_LUXURY }}
              className="relative flex items-center justify-center"
            >
              {/* Soft subtle glowing gradient halo */}
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: [0.35, 0.7, 0.45], scale: [0.96, 1.05, 1] }}
                transition={{ delay: 0.45, duration: 1.6, ease: 'easeInOut' }}
                className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-[#9A6D2E]/25 via-[#C5A46D]/30 to-[#F4F3EF]/25 blur-xl"
              />

              {/* AI orbital ring accent around logo */}
              <div
                aria-hidden="true"
                className="relative p-[1.5px] rounded-[20px] overflow-hidden shadow-[0_14px_40px_-14px_rgba(24,24,27,0.35)] dark:shadow-[0_14px_40px_-14px_rgba(0,0,0,0.65)]"
              >
                <div className="taverse-conic-spinner opacity-75" />
                <div className="relative z-10 w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[18px] bg-[#18181B] dark:bg-[#C5A46D] text-white dark:text-[#141416] flex items-center justify-center">
                  <motion.span
                    initial={{ rotate: -25 }}
                    animate={{ rotate: 0 }}
                    transition={{ delay: 0.45, duration: 0.85, ease: EASE_LUXURY }}
                    className="inline-flex"
                  >
                    <Compass className="w-8 h-8 sm:w-9 sm:h-9" />
                  </motion.span>
                </div>
              </div>
            </motion.div>

            {/* Step 4 (2.0 - 2.5s): Brand text + tagline reveal */}
            <div className="mt-6 space-y-2">
              <motion.div
                initial={{ opacity: 0, letterSpacing: '0.38em', y: 6 }}
                animate={{ opacity: 1, letterSpacing: '0.20em', y: 0 }}
                transition={{ delay: 1.92, duration: 0.48, ease: EASE_LUXURY }}
                className="text-lg sm:text-xl font-semibold tracking-[0.20em] text-[#18181B] dark:text-[#F4F4F5] pl-[0.20em]"
              >
                {brandName}
              </motion.div>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 2.12, duration: 0.4, ease: EASE_LUXURY }}
                className="font-serif italic text-base sm:text-lg text-[#9A6D2E] dark:text-[#C5A46D]"
              >
                {tagline}
              </motion.p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
