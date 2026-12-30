import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BackdropVariant,
  DARK_SUBTLE_SPARKS,
  LIGHT_RICH_SPARKS,
  getBackdropContainerClasses,
} from './goldBackdropConfig';

interface HeroLiquidGoldBackdropProps {
  variant?: BackdropVariant;
}

/**
 * Dual-calibrated liquid-gold backdrop shared across the homepage and every workspace page:
 * - Light Mode: Rich, sculpted golden silk ribbons, mid-canvas diagonal sweep, warm ambient
 *   blooms, and brighter sparks with crest glints (kept clear of hero text).
 * - Dark Mode: Restrained obsidian atmosphere with gentle corner warmth, slender champagne
 *   silk lines along the outer edges and horizon, and delicate perimeter gold dust.
 */
export function HeroLiquidGoldBackdrop({ variant = 'hero' }: HeroLiquidGoldBackdropProps) {
  const reducedMotion = useReducedMotion();
  const isWorkspace = variant === 'workspace';
  const uid = useId().replace(/:/g, '');

  const ids = {
    // Light Mode rich profile IDs
    lTopVeil: `taverse-lg-l-top-veil-${uid}`,
    lTopRim: `taverse-lg-l-top-rim-${uid}`,
    lTopGlowBlur: `taverse-lg-l-top-blur-${uid}`,
    lTopCoreBlur: `taverse-lg-l-top-core-${uid}`,
    lMidVeil: `taverse-lg-l-mid-veil-${uid}`,
    lMidRim: `taverse-lg-l-mid-rim-${uid}`,
    lMidBlur: `taverse-lg-l-mid-blur-${uid}`,
    lRightVeil: `taverse-lg-l-right-veil-${uid}`,
    lRightRim: `taverse-lg-l-right-rim-${uid}`,
    lRightBlur: `taverse-lg-l-right-blur-${uid}`,
    lBtmVeil1: `taverse-lg-l-btm-veil-1-${uid}`,
    lBtmVeil2: `taverse-lg-l-btm-veil-2-${uid}`,
    lBtmRim1: `taverse-lg-l-btm-rim-1-${uid}`,
    lBtmRim2: `taverse-lg-l-btm-rim-2-${uid}`,
    lBtmGlowWide: `taverse-lg-l-btm-wide-${uid}`,
    lBtmGlowCore: `taverse-lg-l-btm-core-${uid}`,

    // Dark Mode subtle profile IDs
    dTopVeil: `taverse-lg-d-top-veil-${uid}`,
    dTopRim: `taverse-lg-d-top-rim-${uid}`,
    dTopGlowBlur: `taverse-lg-d-top-blur-${uid}`,
    dRightVeil: `taverse-lg-d-right-veil-${uid}`,
    dRightRim: `taverse-lg-d-right-rim-${uid}`,
    dRightBlur: `taverse-lg-d-right-blur-${uid}`,
    dBtmVeil: `taverse-lg-d-btm-veil-${uid}`,
    dBtmRim1: `taverse-lg-d-btm-rim-1-${uid}`,
    dBtmRim2: `taverse-lg-d-btm-rim-2-${uid}`,
    dBtmGlowBlur: `taverse-lg-d-btm-blur-${uid}`,

    // Shared Hero motifs
    arc: `taverse-lg-arc-${uid}`,
    ridgeRim: `taverse-lg-ridge-rim-${uid}`,
  };

  return (
    <div
      data-testid="liquid-gold-backdrop"
      data-variant={variant}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#FCFCFA] dark:bg-[#080807] ${getBackdropContainerClasses(
        variant,
      )}`}
    >
      {/* ===================================================================
          LIGHT MODE PROFILE: Rich Sculpted Golden Silk & Bright Sparks
         =================================================================== */}
      <div className="block dark:hidden absolute inset-0">
        {/* Warm golden ambient blooms */}
        <div className="absolute -top-36 -left-32 h-[520px] w-[520px] rounded-full bg-[#C89B4B]/[0.16] blur-[125px]" />
        <div className="absolute top-[28%] -left-24 h-[420px] w-[420px] rounded-full bg-[#B88432]/[0.10] blur-[130px]" />
        <div className="hidden md:block absolute top-[14%] right-[-8%] h-[440px] w-[460px] rounded-full bg-[#C89B4B]/[0.11] blur-[130px]" />
        <div className="absolute -bottom-36 right-[-4%] h-[500px] w-[620px] rounded-full bg-[#B88432]/[0.15] blur-[135px]" />
        <div className="absolute -bottom-32 left-[18%] h-[360px] w-[520px] rounded-full bg-[#C89B4B]/[0.10] blur-[130px]" />

        {/* Upper-left rich silk ribbon */}
        <div
          className={`absolute -top-8 -left-[12%] w-[124%] h-[46vh] min-h-[260px] max-h-[450px] ${
            reducedMotion ? '' : 'taverse-silk-drift-a'
          }`}
        >
          <svg
            viewBox="0 0 1600 420"
            fill="none"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id={ids.lTopVeil} x1="0%" y1="0%" x2="86%" y2="85%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.34" />
                <stop offset="28%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.2" />
                <stop offset="62%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0.08" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={ids.lTopRim} x1="0%" y1="8%" x2="84%" y2="80%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.96" />
                <stop offset="26%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.82" />
                <stop offset="58%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.52" />
                <stop offset="88%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0.14" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
              </linearGradient>
              <filter id={ids.lTopGlowBlur} x="-10%" y="-35%" width="120%" height="170%">
                <feGaussianBlur stdDeviation="10" />
              </filter>
              <filter id={ids.lTopCoreBlur} x="-8%" y="-25%" width="116%" height="150%">
                <feGaussianBlur stdDeviation="3" />
              </filter>
            </defs>

            <path
              d="M-40 16 C 175 112, 315 215, 555 152 C 775 94, 935 205, 1280 178 C 1410 168, 1520 132, 1650 112 L 1650 164 C 1510 190, 1390 226, 1240 238 C 910 264, 745 148, 535 206 C 295 272, 145 170, -40 82 Z"
              fill={`url(#${ids.lTopVeil})`}
            />
            <path
              d="M-40 34 C 170 132, 310 232, 550 168 C 770 110, 930 220, 1275 190 C 1410 178, 1525 142, 1650 120"
              stroke={`url(#${ids.lTopRim})`}
              strokeWidth="20"
              filter={`url(#${ids.lTopGlowBlur})`}
              className="opacity-45"
            />
            <path
              d="M-40 34 C 170 132, 310 232, 550 168 C 770 110, 930 220, 1275 190 C 1410 178, 1525 142, 1650 120"
              stroke={`url(#${ids.lTopRim})`}
              strokeWidth="6.5"
              filter={`url(#${ids.lTopCoreBlur})`}
              className="opacity-65"
            />
            <path
              d="M-40 34 C 170 132, 310 232, 550 168 C 770 110, 930 220, 1275 190 C 1410 178, 1525 142, 1650 120"
              stroke={`url(#${ids.lTopRim})`}
              strokeWidth="2.1"
              className="opacity-85"
            />
            <path
              d="M-40 72 C 190 175, 360 245, 595 182 C 795 128, 970 178, 1210 150 C 1380 130, 1510 164, 1650 144"
              stroke={`url(#${ids.lTopRim})`}
              strokeWidth="1.35"
              className="opacity-60"
            />
            <path
              d="M-40 105 C 215 202, 415 224, 645 198 C 865 174, 1060 222, 1340 198"
              stroke={`url(#${ids.lTopRim})`}
              strokeWidth="0.9"
              className="opacity-45"
            />
          </svg>
        </div>

        {/* Sweeping mid-canvas diagonal liquid-gold ribbon */}
        <div
          className={`absolute top-[25%] -left-[10%] w-[120%] h-[48vh] min-h-[260px] max-h-[460px] ${
            reducedMotion ? '' : 'taverse-silk-drift-c'
          }`}
        >
          <svg
            viewBox="0 0 1600 420"
            fill="none"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id={ids.lMidVeil} x1="0%" y1="30%" x2="100%" y2="75%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.16" />
                <stop offset="35%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.08" />
                <stop offset="72%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.18" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.24" />
              </linearGradient>
              <linearGradient id={ids.lMidRim} x1="0%" y1="25%" x2="100%" y2="75%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.65" />
                <stop offset="32%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.34" />
                <stop offset="68%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.68" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.9" />
              </linearGradient>
              <filter id={ids.lMidBlur} x="-10%" y="-30%" width="120%" height="160%">
                <feGaussianBlur stdDeviation="8.5" />
              </filter>
            </defs>

            <path
              d="M-40 120 C 260 65, 520 190, 820 235 C 1090 275, 1340 175, 1650 260 L 1650 306 C 1340 226, 1075 322, 800 280 C 500 234, 240 118, -40 164 Z"
              fill={`url(#${ids.lMidVeil})`}
            />
            <path
              d="M-40 128 C 260 72, 520 198, 820 242 C 1090 282, 1340 182, 1650 268"
              stroke={`url(#${ids.lMidRim})`}
              strokeWidth="16"
              filter={`url(#${ids.lMidBlur})`}
              className="opacity-35"
            />
            <path
              d="M-40 128 C 260 72, 520 198, 820 242 C 1090 282, 1340 182, 1650 268"
              stroke={`url(#${ids.lMidRim})`}
              strokeWidth="1.75"
              className="opacity-70"
            />
            <path
              d="M-40 156 C 280 106, 540 225, 840 265 C 1110 300, 1355 215, 1650 296"
              stroke={`url(#${ids.lMidRim})`}
              strokeWidth="1.0"
              className="opacity-45"
            />
          </svg>
        </div>

        {/* Right outer-edge sculpted fold */}
        <div
          className={`hidden sm:block absolute top-[18%] -right-[8%] w-[52%] h-[62vh] ${
            reducedMotion ? '' : 'taverse-silk-drift-b'
          }`}
        >
          <svg
            viewBox="0 0 700 560"
            fill="none"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id={ids.lRightVeil} x1="100%" y1="25%" x2="10%" y2="85%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.3" />
                <stop offset="45%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.14" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={ids.lRightRim} x1="100%" y1="30%" x2="8%" y2="78%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.92" />
                <stop offset="38%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.65" />
                <stop offset="76%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
              </linearGradient>
              <filter id={ids.lRightBlur} x="-15%" y="-25%" width="130%" height="150%">
                <feGaussianBlur stdDeviation="8" />
              </filter>
            </defs>

            <path
              d="M720 118 C 575 208, 505 292, 365 344 C 245 388, 155 432, 65 492 L 100 526 C 195 466, 285 424, 410 382 C 555 332, 620 250, 720 170 Z"
              fill={`url(#${ids.lRightVeil})`}
            />
            <path
              d="M720 118 C 575 208, 505 292, 365 344 C 245 388, 155 432, 65 492"
              stroke={`url(#${ids.lRightRim})`}
              strokeWidth="15"
              filter={`url(#${ids.lRightBlur})`}
              className="opacity-40"
            />
            <path
              d="M720 118 C 575 208, 505 292, 365 344 C 245 388, 155 432, 65 492"
              stroke={`url(#${ids.lRightRim})`}
              strokeWidth="1.9"
              className="opacity-80"
            />
            <path
              d="M720 164 C 588 248, 515 332, 390 382 C 292 420, 212 458, 125 518"
              stroke={`url(#${ids.lRightRim})`}
              strokeWidth="1.2"
              className="opacity-55"
            />
          </svg>
        </div>

        {/* Lower horizon rich flowing silk ribbons */}
        <div
          className={`absolute bottom-0 -left-[12%] w-[124%] h-[42vh] min-h-[240px] max-h-[400px] ${
            reducedMotion ? '' : 'taverse-silk-drift-b'
          }`}
        >
          <svg
            viewBox="0 0 1600 340"
            fill="none"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id={ids.lBtmVeil1} x1="0%" y1="45%" x2="100%" y2="55%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.28" />
                <stop offset="28%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0.12" />
                <stop offset="56%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.22" />
                <stop offset="84%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.32" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.2" />
              </linearGradient>
              <linearGradient id={ids.lBtmVeil2} x1="100%" y1="20%" x2="0%" y2="85%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.24" />
                <stop offset="45%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.12" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.18" />
              </linearGradient>
              <linearGradient id={ids.lBtmRim1} x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.82" />
                <stop offset="22%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.52" />
                <stop offset="50%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.95" />
                <stop offset="76%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.78" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.98" />
              </linearGradient>
              <linearGradient id={ids.lBtmRim2} x1="100%" y1="50%" x2="0%" y2="50%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.75" />
                <stop offset="35%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.48" />
                <stop offset="68%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.7" />
              </linearGradient>
              <filter id={ids.lBtmGlowWide} x="-10%" y="-35%" width="120%" height="170%">
                <feGaussianBlur stdDeviation="11" />
              </filter>
              <filter id={ids.lBtmGlowCore} x="-8%" y="-25%" width="116%" height="150%">
                <feGaussianBlur stdDeviation="3.2" />
              </filter>
            </defs>

            <path
              d="M-40 138 C 185 228, 395 236, 655 162 C 890 98, 1085 215, 1325 166 C 1460 138, 1550 96, 1650 64 L 1650 340 L -40 340 Z"
              fill={`url(#${ids.lBtmVeil1})`}
            />
            <path
              d="M-40 198 C 215 276, 445 212, 710 202 C 945 192, 1155 256, 1405 202 C 1510 178, 1580 148, 1650 124 L 1650 340 L -40 340 Z"
              fill={`url(#${ids.lBtmVeil2})`}
            />
            <path
              d="M-40 138 C 185 228, 395 236, 655 162 C 890 98, 1085 215, 1325 166 C 1460 138, 1550 96, 1650 64"
              stroke={`url(#${ids.lBtmRim1})`}
              strokeWidth="24"
              filter={`url(#${ids.lBtmGlowWide})`}
              className="opacity-45"
            />
            <path
              d="M-40 138 C 185 228, 395 236, 655 162 C 890 98, 1085 215, 1325 166 C 1460 138, 1550 96, 1650 64"
              stroke={`url(#${ids.lBtmRim1})`}
              strokeWidth="7.5"
              filter={`url(#${ids.lBtmGlowCore})`}
              className="opacity-65"
            />
            <path
              d="M-40 138 C 185 228, 395 236, 655 162 C 890 98, 1085 215, 1325 166 C 1460 138, 1550 96, 1650 64"
              stroke={`url(#${ids.lBtmRim1})`}
              strokeWidth="2.4"
              className="opacity-90"
            />
            <path
              d="M-40 198 C 215 276, 445 212, 710 202 C 945 192, 1155 256, 1405 202 C 1510 178, 1580 148, 1650 124"
              stroke={`url(#${ids.lBtmRim2})`}
              strokeWidth="6"
              filter={`url(#${ids.lBtmGlowCore})`}
              className="opacity-40"
            />
            <path
              d="M-40 198 C 215 276, 445 212, 710 202 C 945 192, 1155 256, 1405 202 C 1510 178, 1580 148, 1650 124"
              stroke={`url(#${ids.lBtmRim2})`}
              strokeWidth="1.65"
              className="opacity-75"
            />
            <path
              d="M-40 250 C 260 304, 535 262, 840 254 C 1120 246, 1365 294, 1650 214"
              stroke={`url(#${ids.lBtmRim1})`}
              strokeWidth="1.15"
              className="opacity-55"
            />
          </svg>
        </div>

        {/* Light Mode bright haloed sparks & crest glints */}
        <div className="absolute inset-0">
          {LIGHT_RICH_SPARKS.map((spark) => {
            const baseClasses = `absolute flex items-center justify-center ${
              spark.desktopOnly ? 'hidden md:flex' : 'flex'
            }`;
            const orbStyle: React.CSSProperties = {
              width: `${spark.size}px`,
              height: `${spark.size}px`,
              borderRadius: '9999px',
              backgroundColor: 'var(--taverse-gold-spark-core)',
              boxShadow: `0 0 ${spark.haloBlur}px 2px var(--taverse-gold-spark-glow)`,
            };
            const node = (
              <>
                {spark.twinkle && (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    className="pointer-events-none absolute -inset-2.5 w-[calc(100%+20px)] h-[calc(100%+20px)]"
                  >
                    <path
                      d="M12 0 L13.4 10.6 L24 12 L13.4 13.4 L12 24 L10.6 13.4 L0 12 L10.6 10.6 Z"
                      fill="var(--taverse-gold-spark-core)"
                      fillOpacity="0.9"
                    />
                  </svg>
                )}
                <span className="block" style={orbStyle} />
              </>
            );

            if (reducedMotion) {
              return (
                <span
                  key={spark.id}
                  style={{
                    top: spark.top,
                    left: spark.left,
                    width: `${spark.size}px`,
                    height: `${spark.size}px`,
                    opacity: spark.peakOpacity * 0.8,
                  }}
                  className={baseClasses}
                >
                  {node}
                </span>
              );
            }

            return (
              <motion.span
                key={spark.id}
                style={{
                  top: spark.top,
                  left: spark.left,
                  width: `${spark.size}px`,
                  height: `${spark.size}px`,
                }}
                animate={{
                  y: [0, -12, 0],
                  opacity: [spark.peakOpacity * 0.45, spark.peakOpacity, spark.peakOpacity * 0.45],
                  scale: [0.88, 1.18, 0.88],
                }}
                transition={{
                  duration: spark.dur,
                  delay: spark.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className={baseClasses}
              >
                {node}
              </motion.span>
            );
          })}
        </div>
      </div>

      {/* ===================================================================
          DARK MODE PROFILE: Calm Obsidian & Subtle Champagne Accents
         =================================================================== */}
      <div className="hidden dark:block absolute inset-0">
        {/* Gentle outer-corner ambient gold warmth */}
        <div className="absolute -top-36 -left-36 h-[440px] w-[440px] rounded-full bg-[#D6AD65]/[0.07] blur-[125px]" />
        <div className="absolute -bottom-36 -right-12 h-[440px] w-[540px] rounded-full bg-[#C5A46D]/[0.075] blur-[130px]" />

        {/* Upper-left restrained silk wave */}
        <div
          className={`absolute -top-6 -left-[12%] w-[124%] h-[36vh] min-h-[210px] max-h-[340px] ${
            reducedMotion ? '' : 'taverse-silk-drift-a'
          }`}
        >
          <svg
            viewBox="0 0 1600 360"
            fill="none"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id={ids.dTopVeil} x1="0%" y1="0%" x2="78%" y2="85%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.12" />
                <stop offset="32%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.05" />
                <stop offset="68%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0.015" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={ids.dTopRim} x1="0%" y1="10%" x2="76%" y2="82%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.62" />
                <stop offset="30%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.44" />
                <stop offset="64%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.2" />
                <stop offset="92%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
              </linearGradient>
              <filter id={ids.dTopGlowBlur} x="-10%" y="-30%" width="120%" height="160%">
                <feGaussianBlur stdDeviation="5.5" />
              </filter>
            </defs>

            <path
              d="M-40 18 C 165 102, 295 178, 520 132 C 725 88, 865 172, 1180 152 L 1180 186 C 865 204, 705 122, 505 166 C 280 216, 135 144, -40 62 Z"
              fill={`url(#${ids.dTopVeil})`}
            />
            <path
              d="M-40 30 C 160 116, 290 190, 515 142 C 720 96, 860 180, 1165 160"
              stroke={`url(#${ids.dTopRim})`}
              strokeWidth="8"
              filter={`url(#${ids.dTopGlowBlur})`}
              className="opacity-50"
            />
            <path
              d="M-40 30 C 160 116, 290 190, 515 142 C 720 96, 860 180, 1165 160"
              stroke={`url(#${ids.dTopRim})`}
              strokeWidth="1.35"
              className="opacity-78"
            />
            <path
              d="M-40 62 C 178 150, 342 198, 560 150 C 745 108, 905 140, 1110 120"
              stroke={`url(#${ids.dTopRim})`}
              strokeWidth="0.75"
              className="opacity-48"
            />
          </svg>
        </div>

        {/* Right outer-edge delicate silk wisp */}
        <div
          className={`hidden md:block absolute top-[20%] -right-[8%] w-[44%] h-[54vh] ${
            reducedMotion ? '' : 'taverse-silk-drift-b'
          }`}
        >
          <svg
            viewBox="0 0 700 560"
            fill="none"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id={ids.dRightVeil} x1="100%" y1="25%" x2="10%" y2="85%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.11" />
                <stop offset="50%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.045" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={ids.dRightRim} x1="100%" y1="30%" x2="10%" y2="76%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.54" />
                <stop offset="40%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.34" />
                <stop offset="78%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.12" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
              </linearGradient>
              <filter id={ids.dRightBlur} x="-15%" y="-25%" width="130%" height="150%">
                <feGaussianBlur stdDeviation="5" />
              </filter>
            </defs>

            <path
              d="M720 130 C 580 210, 505 290, 370 335 C 255 375, 165 415, 75 470 L 95 492 C 188 438, 280 398, 398 358 C 535 312, 610 232, 720 156 Z"
              fill={`url(#${ids.dRightVeil})`}
            />
            <path
              d="M720 130 C 580 210, 505 290, 370 335 C 255 375, 165 415, 75 470"
              stroke={`url(#${ids.dRightRim})`}
              strokeWidth="7"
              filter={`url(#${ids.dRightBlur})`}
              className="opacity-44"
            />
            <path
              d="M720 130 C 580 210, 505 290, 370 335 C 255 375, 165 415, 75 470"
              stroke={`url(#${ids.dRightRim})`}
              strokeWidth="1.2"
              className="opacity-68"
            />
          </svg>
        </div>

        {/* Lower horizon understated silk ribbon */}
        <div
          className={`absolute bottom-0 -left-[12%] w-[124%] h-[32vh] min-h-[180px] max-h-[300px] ${
            reducedMotion ? '' : 'taverse-silk-drift-b'
          }`}
        >
          <svg
            viewBox="0 0 1600 320"
            fill="none"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id={ids.dBtmVeil} x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.1" />
                <stop offset="30%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0.035" />
                <stop offset="60%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.075" />
                <stop offset="86%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.12" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.07" />
              </linearGradient>
              <linearGradient id={ids.dBtmRim1} x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.48" />
                <stop offset="25%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.24" />
                <stop offset="52%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.58" />
                <stop offset="78%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.42" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.62" />
              </linearGradient>
              <linearGradient id={ids.dBtmRim2} x1="100%" y1="50%" x2="0%" y2="50%">
                <stop offset="0%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.38" />
                <stop offset="38%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.2" />
                <stop offset="72%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0.1" />
                <stop offset="100%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.32" />
              </linearGradient>
              <filter id={ids.dBtmGlowBlur} x="-8%" y="-30%" width="116%" height="160%">
                <feGaussianBlur stdDeviation="5.5" />
              </filter>
            </defs>

            <path
              d="M-40 164 C 185 236, 395 244, 655 178 C 890 122, 1085 224, 1325 180 C 1460 154, 1550 116, 1650 86 L 1650 320 L -40 320 Z"
              fill={`url(#${ids.dBtmVeil})`}
            />
            <path
              d="M-40 164 C 185 236, 395 244, 655 178 C 890 122, 1085 224, 1325 180 C 1460 154, 1550 116, 1650 86"
              stroke={`url(#${ids.dBtmRim1})`}
              strokeWidth="9.5"
              filter={`url(#${ids.dBtmGlowBlur})`}
              className="opacity-52"
            />
            <path
              d="M-40 164 C 185 236, 395 244, 655 178 C 890 122, 1085 224, 1325 180 C 1460 154, 1550 116, 1650 86"
              stroke={`url(#${ids.dBtmRim1})`}
              strokeWidth="1.45"
              className="opacity-82"
            />
            <path
              d="M-40 210 C 215 278, 445 224, 710 214 C 945 204, 1155 262, 1405 212 C 1510 190, 1580 162, 1650 140"
              stroke={`url(#${ids.dBtmRim2})`}
              strokeWidth="0.95"
              className="opacity-58"
            />
          </svg>
        </div>

        {/* Dark Mode delicate perimeter dust sparks */}
        <div className="absolute inset-0">
          {DARK_SUBTLE_SPARKS.map((spark) => {
            const baseClasses = `absolute rounded-full ${
              spark.desktopOnly ? 'hidden md:block' : 'block'
            }`;
            const sharedStyle: React.CSSProperties = {
              top: spark.top,
              left: spark.left,
              width: `${spark.size}px`,
              height: `${spark.size}px`,
              backgroundColor: 'var(--taverse-gold-spark-core)',
              boxShadow: `0 0 ${spark.haloBlur}px 1px var(--taverse-gold-spark-glow)`,
            };

            if (reducedMotion) {
              return (
                <span
                  key={spark.id}
                  style={{ ...sharedStyle, opacity: spark.peakOpacity * 0.7 }}
                  className={baseClasses}
                />
              );
            }

            return (
              <motion.span
                key={spark.id}
                style={sharedStyle}
                animate={{
                  y: [0, -9, 0],
                  opacity: [spark.peakOpacity * 0.3, spark.peakOpacity, spark.peakOpacity * 0.3],
                }}
                transition={{
                  duration: spark.dur,
                  delay: spark.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className={baseClasses}
              />
            );
          })}
        </div>
      </div>

      {/* ===================================================================
          SHARED HERO ARCHITECTURAL TRAVEL MOTIFS
         =================================================================== */}
      {!isWorkspace && (
        <>
          {/* Upper-right subtle dotted flight arc + aircraft silhouette */}
          <div className="hidden lg:block absolute top-[8%] right-[11%] w-[44%] h-[28vh] min-h-[180px] opacity-80 dark:opacity-80">
            <svg viewBox="0 0 640 240" fill="none" className="h-full w-full overflow-visible">
              <defs>
                <linearGradient id={ids.arc} x1="0%" y1="100%" x2="92%" y2="18%">
                  <stop offset="0%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
                  <stop offset="30%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.24" />
                  <stop offset="72%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.48" />
                  <stop offset="100%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.12" />
                </linearGradient>
              </defs>
              <ellipse
                cx="260"
                cy="255"
                rx="320"
                ry="190"
                stroke="var(--taverse-gold-rim-mid)"
                strokeOpacity="0.12"
                strokeWidth="0.8"
              />
              <path
                d="M65 205 C 185 110, 325 66, 470 54"
                stroke={`url(#${ids.arc})`}
                strokeWidth="1.25"
                strokeDasharray="3.5 5.5"
                strokeLinecap="round"
              />
              <g
                transform="translate(474, 52)"
                className={reducedMotion ? '' : 'taverse-plane-float'}
              >
                <circle cx="0" cy="0" r="12" fill="var(--taverse-gold-rim-bright)" fillOpacity="0.16" />
                <path
                  d="M9 0 L2 -1.8 L-3.8 -7.8 L-5.6 -7.4 L-2.6 -1.5 L-7.6 -0.8 L-9.6 -3.2 L-10.8 -2.8 L-9.5 0 L-10.8 2.8 L-9.6 3.2 L-7.6 0.8 L-2.6 1.5 L-5.6 7.4 L-3.8 7.8 L2 1.8 Z"
                  fill="var(--taverse-gold-rim-peak)"
                  fillOpacity="0.78"
                />
              </g>
            </svg>
          </div>

          {/* Upper-right low-opacity geometric compass rose */}
          <div
            className={`hidden md:block absolute top-[21%] right-[3.5%] w-[96px] h-[96px] opacity-[0.24] dark:opacity-[0.26] ${
              reducedMotion ? '' : 'taverse-compass-sway'
            }`}
          >
            <svg viewBox="0 0 120 120" fill="none" className="h-full w-full">
              <circle cx="60" cy="60" r="42" stroke="var(--taverse-gold-rim-mid)" strokeWidth="0.75" strokeOpacity="0.6" />
              <circle cx="60" cy="60" r="28" stroke="var(--taverse-gold-rim-mid)" strokeWidth="0.55" strokeOpacity="0.45" strokeDasharray="2 3" />
              <path
                d="M60 16 L64.2 55.8 L104 60 L64.2 64.2 L60 104 L55.8 64.2 L16 60 L55.8 55.8 Z"
                fill="var(--taverse-gold-rim-bright)"
                fillOpacity="0.5"
              />
              <path
                d="M60 36 L62.5 57.5 L84 60 L62.5 62.5 L60 84 L57.5 62.5 L36 60 L57.5 57.5 Z"
                stroke="var(--taverse-gold-rim-peak)"
                strokeWidth="0.65"
                strokeOpacity="0.7"
                transform="rotate(45 60 60)"
              />
              <circle cx="60" cy="60" r="2.2" fill="var(--taverse-gold-rim-peak)" fillOpacity="0.75" />
              <text x="60" y="10" textAnchor="middle" fontSize="9" fill="var(--taverse-gold-rim-mid)" className="font-serif" fillOpacity="0.85">N</text>
              <text x="60" y="117" textAnchor="middle" fontSize="9" fill="var(--taverse-gold-rim-mid)" className="font-serif" fillOpacity="0.75">S</text>
              <text x="114" y="63" textAnchor="middle" fontSize="9" fill="var(--taverse-gold-rim-mid)" className="font-serif" fillOpacity="0.75">E</text>
              <text x="6" y="63" textAnchor="middle" fontSize="9" fill="var(--taverse-gold-rim-mid)" className="font-serif" fillOpacity="0.75">W</text>
            </svg>
          </div>

          {/* Bottom-right distant mountain ridge silhouette */}
          <div className="hidden sm:block absolute bottom-0 right-0 w-[58%] max-w-[820px] h-[23vh] min-h-[135px] max-h-[230px]">
            <svg
              viewBox="0 0 820 240"
              fill="none"
              preserveAspectRatio="none"
              className="h-full w-full"
            >
              <defs>
                <linearGradient id={ids.ridgeRim} x1="15%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="var(--taverse-gold-rim-deep)" stopOpacity="0" />
                  <stop offset="50%" stopColor="var(--taverse-gold-rim-mid)" stopOpacity="0.24" />
                  <stop offset="88%" stopColor="var(--taverse-gold-rim-peak)" stopOpacity="0.36" />
                  <stop offset="100%" stopColor="var(--taverse-gold-rim-bright)" stopOpacity="0.18" />
                </linearGradient>
              </defs>
              <path
                d="M120 240 L260 182 L355 196 L485 130 L580 162 L695 82 L775 118 L820 96 L820 240 Z"
                className="fill-[#EDE9E0]/55 dark:fill-[#110F0B]/70"
              />
              <path
                d="M260 182 L355 196 L485 130 L580 162 L695 82 L775 118 L820 96"
                stroke={`url(#${ids.ridgeRim})`}
                strokeWidth="1.2"
                className="opacity-65 dark:opacity-80"
              />
              <path
                d="M340 240 L460 198 L545 208 L655 148 L742 174 L820 126 L820 240 Z"
                className="fill-[#E4DFD4]/50 dark:fill-[#090807]/88"
              />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
