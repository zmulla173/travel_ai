import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';

export const EASE_LUXURY = [0.22, 1, 0.36, 1] as const;

/**
 * Returns true only on devices with a fine mouse/trackpad pointer that supports hover.
 * Prevents sticky hover glows, 3D tilt, or magnetic pulls on touch screens.
 */
export function useFinePointer(): boolean {
  const [isFine, setIsFine] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: fine) and (hover: hover)');
    const update = () => setIsFine(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return isFine;
}

/**
 * Cycles smoothly through placeholder strings with a realistic typing/erasing animation
 * when the input is empty and unfocused. Honors prefers-reduced-motion.
 */
export function useTypingPlaceholder(phrases: readonly string[], active: boolean): string {
  const reducedMotion = useReducedMotion();
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!active || phrases.length === 0) return;
    if (reducedMotion) {
      setCharCount(phrases[0].length);
      return;
    }

    const current = phrases[phraseIdx % phrases.length];
    let timeoutMs = deleting ? 22 : 42;

    if (!deleting && charCount >= current.length) {
      timeoutMs = 1900;
    } else if (deleting && charCount <= 0) {
      timeoutMs = 280;
    }

    const timer = window.setTimeout(() => {
      if (!deleting) {
        if (charCount < current.length) {
          setCharCount((c) => c + 1);
        } else {
          setDeleting(true);
        }
      } else if (charCount > 0) {
        setCharCount((c) => c - 1);
      } else {
        setDeleting(false);
        setPhraseIdx((idx) => (idx + 1) % phrases.length);
      }
    }, timeoutMs);

    return () => window.clearTimeout(timer);
  }, [active, charCount, deleting, phraseIdx, phrases, reducedMotion]);

  if (phrases.length === 0) return '';
  if (reducedMotion) return phrases[0];
  const current = phrases[phraseIdx % phrases.length];
  return current.slice(0, Math.max(0, charCount));
}

interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
  children: React.ReactNode;
}

export function MagneticButton({
  strength = 0.22,
  className = '',
  children,
  disabled,
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const finePointer = useFinePointer();
  const reducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 320, damping: 24, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 320, damping: 24, mass: 0.4 });

  const enableMagnet = finePointer && !reducedMotion && !disabled;

  return (
    <motion.button
      ref={ref}
      disabled={disabled}
      style={enableMagnet ? { x: springX, y: springY } : undefined}
      whileTap={disabled || reducedMotion ? undefined : { scale: 0.97 }}
      whileHover={disabled || reducedMotion || !finePointer ? undefined : { scale: 1.015 }}
      transition={{ duration: 0.2, ease: EASE_LUXURY }}
      onMouseMove={(e) => {
        onMouseMove?.(e);
        if (!enableMagnet || !ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const offsetX = e.clientX - (rect.left + rect.width / 2);
        const offsetY = e.clientY - (rect.top + rect.height / 2);
        x.set(Math.max(-10, Math.min(10, offsetX * strength)));
        y.set(Math.max(-8, Math.min(8, offsetY * strength)));
      }}
      onMouseLeave={(e) => {
        onMouseLeave?.(e);
        x.set(0);
        y.set(0);
      }}
      className={className}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
}

interface TiltGlowCardProps {
  children: React.ReactNode;
  className?: string;
  tiltMaxDeg?: number;
  glowBorder?: boolean;
  spotlight?: boolean;
}

export function TiltGlowCard({
  children,
  className = '',
  tiltMaxDeg = 3.5,
  glowBorder = true,
  spotlight = true,
}: TiltGlowCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const finePointer = useFinePointer();
  const reducedMotion = useReducedMotion();
  const enabled = finePointer && !reducedMotion;

  const rotateXRaw = useMotionValue(0);
  const rotateYRaw = useMotionValue(0);
  const mouseX = useMotionValue(50);
  const mouseY = useMotionValue(50);

  const rotateX = useSpring(rotateXRaw, { stiffness: 260, damping: 26, mass: 0.5 });
  const rotateY = useSpring(rotateYRaw, { stiffness: 260, damping: 26, mass: 0.5 });

  const spotlightBg = useMotionTemplate`radial-gradient(320px circle at ${mouseX}% ${mouseY}%, rgba(197, 164, 109, 0.16), transparent 72%)`;

  return (
    <motion.div
      ref={ref}
      style={
        enabled
          ? {
              transformPerspective: 1000,
              rotateX,
              rotateY,
            }
          : undefined
      }
      whileHover={enabled ? { y: -3 } : undefined}
      transition={{ duration: 0.25, ease: EASE_LUXURY }}
      onMouseMove={(e) => {
        if (!enabled || !ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        mouseX.set(px * 100);
        mouseY.set(py * 100);
        rotateYRaw.set((px - 0.5) * 2 * tiltMaxDeg);
        rotateXRaw.set(-(py - 0.5) * 2 * tiltMaxDeg);
      }}
      onMouseLeave={() => {
        rotateXRaw.set(0);
        rotateYRaw.set(0);
      }}
      className={`group relative ${className}`}
    >
      {/* Animated gradient hairline border on hover */}
      {glowBorder && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[1px] rounded-[inherit] overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-0"
        >
          <div className="taverse-conic-spinner opacity-80" />
        </div>
      )}

      {/* Surface wrapper preserving clean card background above border halo */}
      <div className="relative z-10 h-full w-full rounded-[inherit] overflow-hidden bg-inherit flex flex-col">
        {spotlight && enabled && (
          <motion.div
            aria-hidden="true"
            style={{ background: spotlightBg }}
            className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-20"
          />
        )}
        {children}
      </div>
    </motion.div>
  );
}

interface AnimatedAiInputFrameProps {
  children: React.ReactNode;
  className?: string;
  surfaceClassName?: string;
  haloClassName?: string;
  focused?: boolean;
}

export function AnimatedAiInputFrame({
  children,
  className = '',
  surfaceClassName = 'bg-white dark:bg-[#11100E]/86',
  haloClassName = 'from-[#C5A46D]/20 via-[#9A6D2E]/15 to-[#C5A46D]/20',
  focused = false,
}: AnimatedAiInputFrameProps) {
  return (
    <div className={`relative group ${className}`}>
      {/* Subtle breathing ambient aura behind the AI composer */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1.5 rounded-[22px] bg-gradient-to-r ${haloClassName} blur-xl transition-opacity duration-300 ${
          focused ? 'opacity-85' : 'taverse-breathe group-hover:opacity-65'
        }`}
      />

      {/* Continuously rotating gradient perimeter border */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-[1.25px] rounded-[inherit] overflow-hidden transition-opacity duration-300 ${
          focused ? 'opacity-95' : 'opacity-50 group-hover:opacity-80'
        }`}
      >
        <div className="taverse-conic-spinner" />
      </div>

      {/* Inner surface */}
      <div
        className={`relative z-10 rounded-[inherit] ${surfaceClassName} shadow-sm transition-shadow duration-300 group-focus-within:shadow-md`}
      >
        {children}
      </div>
    </div>
  );
}

interface WordRevealHeadingProps {
  text: string;
  className?: string;
  as?: 'h1' | 'h2';
}

export function WordRevealHeading({
  text,
  className = '',
  as = 'h1',
}: WordRevealHeadingProps) {
  const reducedMotion = useReducedMotion();
  const words = text.split(' ');
  const Tag = as === 'h2' ? motion.h2 : motion.h1;

  if (reducedMotion) {
    return as === 'h2' ? <h2 className={className}>{text}</h2> : <h1 className={className}>{text}</h1>;
  }

  return (
    <Tag
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.4 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.045,
          },
        },
      }}
      className={className}
    >
      {words.map((word, i) => (
        <span key={`${word}-${i}`} className="inline-block overflow-hidden align-bottom mr-[0.26em] last:mr-0">
          <motion.span
            className="inline-block"
            variants={{
              hidden: { opacity: 0, y: '28%' },
              visible: {
                opacity: 1,
                y: '0%',
                transition: { duration: 0.48, ease: EASE_LUXURY },
              },
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

export function ScrollReveal({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.06 }}
      transition={{ duration: 0.36, delay, ease: EASE_LUXURY }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.04 }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: 0.045 },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.35, ease: EASE_LUXURY },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Calm layered ambient backdrop for the Welcome Hero:
 * two softly floating mineral/champagne orbs + minimal starlight particles.
 */
export function AmbientBackdrop() {
  const reducedMotion = useReducedMotion();
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      <div className="taverse-orb-1 absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-[#C5A46D]/[0.09] dark:bg-[#C5A46D]/[0.08] blur-[90px]" />
      <div className="taverse-orb-2 absolute top-1/3 -right-28 w-[460px] h-[460px] rounded-full bg-[#9A6D2E]/[0.07] dark:bg-[#C5A46D]/[0.06] blur-[105px]" />
      {!reducedMotion && (
        <div className="hidden md:block absolute inset-0 opacity-45 dark:opacity-35">
          {[
            { top: '18%', left: '14%', dur: 7.2, delay: 0 },
            { top: '26%', left: '46%', dur: 8.8, delay: 1.2 },
            { top: '62%', left: '22%', dur: 9.4, delay: 0.6 },
            { top: '74%', left: '54%', dur: 7.8, delay: 1.9 },
            { top: '34%', left: '84%', dur: 8.4, delay: 0.9 },
          ].map((dot, idx) => (
            <motion.span
              key={idx}
              style={{ top: dot.top, left: dot.left }}
              animate={{
                y: [0, -14, 0],
                opacity: [0.22, 0.55, 0.22],
              }}
              transition={{
                duration: dot.dur,
                delay: dot.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="absolute w-1 h-1 rounded-full bg-[#C5A46D]"
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Antigravity-inspired orbiting AI thinking indicator with clear typing dots.
 */
export function AiOrbitThinking({ label = 'Thinking...' }: { label?: string }) {
  const reducedMotion = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#F4F3EF]/85 dark:bg-[#11100E]/86 border border-[#18181B]/8 dark:border-[#D6AD65]/14 text-sm text-[#52525B] dark:text-[#A6A19A]"
    >
      <div className="relative w-5 h-5 flex items-center justify-center shrink-0" aria-hidden="true">
        <span className="w-1.5 h-1.5 rounded-full bg-[#C5A46D]" />
        {!reducedMotion && (
          <motion.span
            animate={{ rotate: 360 }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-0 rounded-full border border-[#C5A46D]/45 border-t-[#C5A46D]"
          />
        )}
      </div>
      <span className="text-xs font-medium tracking-tight">{label}</span>
      {!reducedMotion ? (
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          {[0, 0.16, 0.32].map((delay) => (
            <motion.span
              key={delay}
              animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1.15, 0.85], y: [0, -2.5, 0] }}
              transition={{ duration: 1.05, delay, repeat: Infinity, ease: 'easeInOut' }}
              className="w-1.5 h-1.5 rounded-full bg-[#9A6D2E] dark:bg-[#D6AD65]"
            />
          ))}
        </span>
      ) : (
        <span className="text-xs">...</span>
      )}
    </div>
  );
}

export function AnimatedCollapse({
  open,
  children,
  className = '',
}: {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.26, ease: EASE_LUXURY }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Tooltip({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      <AnimatePresence>
        {visible && (
          <motion.div
            role="tooltip"
            initial={{ opacity: 0, y: 4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.96 }}
            transition={{ duration: 0.14, ease: EASE_LUXURY }}
            className="pointer-events-none hidden sm:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-md bg-[#18181B] dark:bg-[#F3EFE8] text-white dark:text-[#080807] text-[10px] font-medium whitespace-nowrap shadow-md z-40"
          >
            {label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
