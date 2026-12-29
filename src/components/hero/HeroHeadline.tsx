import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { EASE_LUXURY } from '../motion/MotionPrimitives';

interface HeroHeadlineProps {
  text: string;
  className?: string;
}

/**
 * Editorial serif hero headline that highlights "calm" in champagne gold
 * with a delicate hand-drawn curved underline when present (English),
 * and gracefully renders full headlines across all other languages.
 */
export function HeroHeadline({ text, className = '' }: HeroHeadlineProps) {
  const reducedMotion = useReducedMotion();
  const words = text.split(' ');
  const highlightIdx = words.findIndex((word) => /^calm[.,!?]?$/i.test(word));

  if (reducedMotion) {
    return (
      <h1 className={className}>
        {words.map((word, idx) =>
          idx === highlightIdx ? (
            <span
              key={`${word}-${idx}`}
              className="relative inline-block text-[#9A6D2E] dark:text-[#D6AD65] mr-[0.24em] last:mr-0"
            >
              {word}
              <svg
                aria-hidden="true"
                viewBox="0 0 120 14"
                fill="none"
                preserveAspectRatio="none"
                className="pointer-events-none absolute -bottom-1 left-0 w-full h-[10px]"
              >
                <path
                  d="M2 10 Q 56 2, 118 8"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeOpacity="0.65"
                />
              </svg>
            </span>
          ) : (
            <span key={`${word}-${idx}`} className="inline-block mr-[0.24em] last:mr-0">
              {word}
            </span>
          ),
        )}
      </h1>
    );
  }

  return (
    <motion.h1
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: 0.048 },
        },
      }}
      className={className}
    >
      {words.map((word, idx) => {
        const isHighlight = idx === highlightIdx;
        return (
          <span
            key={`${word}-${idx}`}
            className="relative inline-block overflow-visible align-bottom mr-[0.24em] last:mr-0"
          >
            <motion.span
              className={`inline-block ${
                isHighlight ? 'text-[#9A6D2E] dark:text-[#D6AD65]' : ''
              }`}
              variants={{
                hidden: { opacity: 0, y: '24%' },
                visible: {
                  opacity: 1,
                  y: '0%',
                  transition: { duration: 0.48, ease: EASE_LUXURY },
                },
              }}
            >
              {word}
            </motion.span>
            {isHighlight && (
              <svg
                aria-hidden="true"
                viewBox="0 0 120 14"
                fill="none"
                preserveAspectRatio="none"
                className="pointer-events-none absolute -bottom-1 left-0 w-full h-[10px] text-[#9A6D2E] dark:text-[#D6AD65]"
              >
                <motion.path
                  d="M2 10 Q 56 2, 118 8"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeOpacity="0.72"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.72, delay: 0.42, ease: EASE_LUXURY }}
                />
              </svg>
            )}
          </span>
        );
      })}
    </motion.h1>
  );
}
