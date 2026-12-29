import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface SparkSpec {
  top: string;
  left: string;
  size: number;
  dur: number;
  delay: number;
  desktopOnly?: boolean;
}

// Sparse sparks positioned deliberately near the outer silk ribbon paths
// so the central reading zone remains calm and uncluttered.
const EDGE_SPARKS: SparkSpec[] = [
  { top: '12%', left: '8%', size: 2, dur: 6.4, delay: 0.2 },
  { top: '21%', left: '22%', size: 1.5, dur: 7.8, delay: 1.1, desktopOnly: true },
  { top: '16%', left: '72%', size: 1.5, dur: 8.6, delay: 0.7, desktopOnly: true },
  { top: '28%', left: '89%', size: 2, dur: 6.9, delay: 1.8 },
  { top: '58%', left: '94%', size: 1.5, dur: 7.4, delay: 2.3, desktopOnly: true },
  { top: '76%', left: '6%', size: 2, dur: 8.2, delay: 0.4 },
  { top: '86%', left: '19%', size: 1.5, dur: 7.1, delay: 1.5 },
  { top: '88%', left: '46%', size: 1.5, dur: 9.0, delay: 0.9, desktopOnly: true },
  { top: '82%', left: '68%', size: 2, dur: 7.6, delay: 2.0 },
  { top: '70%', left: '84%', size: 1.5, dur: 8.4, delay: 1.3, desktopOnly: true },
];

interface HeroLiquidGoldBackdropProps {
  variant?: 'hero' | 'workspace';
}

/**
 * Whisper-quiet liquid-gold silk wave backdrop shared across the homepage
 * and every workspace page. Keeps the central obsidian canvas (#080807 dark /
 * #FCFCFA light) calm and legible while flowing champagne ribbons drift softly
 * along the outer edges.
 */
export function HeroLiquidGoldBackdrop({ variant = 'hero' }: HeroLiquidGoldBackdropProps) {
  const reducedMotion = useReducedMotion();
  const isWorkspace = variant === 'workspace';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#FCFCFA] dark:bg-[#080807] ${
        isWorkspace ? 'opacity-65 dark:opacity-78' : 'opacity-100'
      }`}
    >
      {/* Subtle outer-corner ambient warmth only — never washing the center */}
      <div className="absolute -top-36 -left-36 h-[420px] w-[420px] rounded-full bg-[#C5A46D]/[0.05] dark:bg-[#D6AD65]/[0.055] blur-[120px]" />
      <div className="absolute -bottom-32 right-[-6%] h-[420px] w-[520px] rounded-full bg-[#9A6D2E]/[0.05] dark:bg-[#C5A46D]/[0.06] blur-[130px]" />

      {/* Upper-left silk ribbon sweeping gently across the top margin */}
      <div
        className={`absolute -top-6 -left-[12%] w-[124%] h-[42vh] min-h-[240px] max-h-[420px] opacity-80 dark:opacity-100 ${
          reducedMotion ? '' : 'taverse-silk-drift-a'
        }`}
      >
        <svg
          viewBox="0 0 1600 380"
          fill="none"
          preserveAspectRatio="none"
          className="h-full w-full"
        >
          <defs>
            <linearGradient id="taverse-lg-top-veil" x1="0%" y1="0%" x2="78%" y2="85%">
              <stop offset="0%" stopColor="#D6AD65" stopOpacity="0.14" />
              <stop offset="32%" stopColor="#C5A46D" stopOpacity="0.06" />
              <stop offset="68%" stopColor="#9A6D2E" stopOpacity="0.015" />
              <stop offset="100%" stopColor="#9A6D2E" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="taverse-lg-top-rim" x1="0%" y1="10%" x2="72%" y2="80%">
              <stop offset="0%" stopColor="#F6D18A" stopOpacity="0.42" />
              <stop offset="28%" stopColor="#D6AD65" stopOpacity="0.28" />
              <stop offset="58%" stopColor="#9A6D2E" stopOpacity="0.12" />
              <stop offset="86%" stopColor="#9A6D2E" stopOpacity="0" />
            </linearGradient>
            <filter id="taverse-lg-soft-blur" x="-10%" y="-25%" width="120%" height="150%">
              <feGaussianBlur stdDeviation="5.5" />
            </filter>
          </defs>

          {/* Soft translucent silk body */}
          <path
            d="M-40 20 C 160 110, 290 190, 520 140 C 720 96, 860 185, 1140 168 L 1140 212 C 860 228, 700 135, 505 182 C 280 236, 130 155, -40 72 Z"
            fill="url(#taverse-lg-top-veil)"
          />
          {/* Subtle diffused rim glow */}
          <path
            d="M-40 34 C 155 126, 285 204, 515 152 C 715 106, 855 196, 1120 176"
            stroke="url(#taverse-lg-top-rim)"
            strokeWidth="4.5"
            filter="url(#taverse-lg-soft-blur)"
            className="opacity-35 dark:opacity-70"
          />
          {/* Razor champagne silk edge */}
          <path
            d="M-40 34 C 155 126, 285 204, 515 152 C 715 106, 855 196, 1120 176"
            stroke="url(#taverse-lg-top-rim)"
            strokeWidth="1.2"
            className="opacity-45 dark:opacity-85"
          />
          {/* Secondary whisper-thin counter strand */}
          <path
            d="M-40 66 C 175 162, 340 218, 560 162 C 745 116, 900 150, 1080 128"
            stroke="url(#taverse-lg-top-rim)"
            strokeWidth="0.7"
            className="opacity-30 dark:opacity-50"
          />
        </svg>
      </div>

      {/* Right outer-edge silk wisp curving subtly behind the featured card */}
      <div
        className={`hidden md:block absolute top-[22%] -right-[8%] w-[46%] h-[56vh] opacity-60 dark:opacity-90 ${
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
            <linearGradient id="taverse-lg-right-rim" x1="100%" y1="35%" x2="10%" y2="75%">
              <stop offset="0%" stopColor="#F6D18A" stopOpacity="0.34" />
              <stop offset="35%" stopColor="#D6AD65" stopOpacity="0.2" />
              <stop offset="75%" stopColor="#9A6D2E" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#9A6D2E" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M720 110 C 570 190, 490 275, 360 320 C 245 360, 160 400, 60 460"
            stroke="url(#taverse-lg-right-rim)"
            strokeWidth="1.2"
          />
          <path
            d="M720 150 C 585 230, 510 315, 390 360 C 295 395, 220 435, 130 500"
            stroke="url(#taverse-lg-right-rim)"
            strokeWidth="0.7"
            strokeOpacity="0.6"
          />
          <path
            d="M720 190 C 600 280, 540 365, 420 420 L 420 450 C 550 390, 615 305, 720 220 Z"
            fill="url(#taverse-lg-right-rim)"
            fillOpacity="0.16"
          />
        </svg>
      </div>

      {/* Lower horizon flowing liquid-gold silk ribbons extending past viewport edges */}
      <div
        className={`absolute bottom-0 -left-[12%] w-[124%] h-[36vh] min-h-[210px] max-h-[340px] opacity-70 dark:opacity-100 ${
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
            <linearGradient id="taverse-lg-btm-veil-1" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#D6AD65" stopOpacity="0.1" />
              <stop offset="28%" stopColor="#9A6D2E" stopOpacity="0.03" />
              <stop offset="56%" stopColor="#D6AD65" stopOpacity="0.075" />
              <stop offset="84%" stopColor="#F6D18A" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#9A6D2E" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="taverse-lg-btm-rim-1" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#D6AD65" stopOpacity="0.28" />
              <stop offset="22%" stopColor="#9A6D2E" stopOpacity="0.12" />
              <stop offset="50%" stopColor="#F6D18A" stopOpacity="0.34" />
              <stop offset="76%" stopColor="#D6AD65" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#F6D18A" stopOpacity="0.38" />
            </linearGradient>
            <linearGradient id="taverse-lg-btm-rim-2" x1="100%" y1="50%" x2="0%" y2="50%">
              <stop offset="0%" stopColor="#D6AD65" stopOpacity="0.22" />
              <stop offset="35%" stopColor="#C5A46D" stopOpacity="0.14" />
              <stop offset="68%" stopColor="#9A6D2E" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#D6AD65" stopOpacity="0.2" />
            </linearGradient>
            <filter id="taverse-lg-btm-glow" x="-8%" y="-25%" width="116%" height="150%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
          </defs>

          {/* Silk ribbon body */}
          <path
            d="M-40 165 C 180 245, 390 250, 650 185 C 885 126, 1080 232, 1320 186 C 1455 160, 1545 125, 1650 96 L 1650 320 L -40 320 Z"
            fill="url(#taverse-lg-btm-veil-1)"
          />
          {/* Subtle diffused specular crest */}
          <path
            d="M-40 165 C 180 245, 390 250, 650 185 C 885 126, 1080 232, 1320 186 C 1455 160, 1545 125, 1650 96"
            stroke="url(#taverse-lg-btm-rim-1)"
            strokeWidth="5"
            filter="url(#taverse-lg-btm-glow)"
            className="opacity-30 dark:opacity-65"
          />
          {/* Primary hairline metallic edge */}
          <path
            d="M-40 165 C 180 245, 390 250, 650 185 C 885 126, 1080 232, 1320 186 C 1455 160, 1545 125, 1650 96"
            stroke="url(#taverse-lg-btm-rim-1)"
            strokeWidth="1.25"
            className="opacity-45 dark:opacity-80"
          />
          {/* Secondary interwoven silk strand */}
          <path
            d="M-40 205 C 210 278, 430 220, 695 210 C 930 200, 1140 264, 1390 212 C 1500 188, 1575 160, 1650 140"
            stroke="url(#taverse-lg-btm-rim-2)"
            strokeWidth="0.9"
            className="opacity-35 dark:opacity-60"
          />
          {/* Deep tertiary fold */}
          <path
            d="M-40 248 C 250 298, 520 262, 820 254 C 1100 246, 1350 288, 1650 218"
            stroke="url(#taverse-lg-btm-rim-1)"
            strokeWidth="0.6"
            className="opacity-25 dark:opacity-40"
          />
        </svg>
      </div>

      {!isWorkspace && (
        <>
      {/* Upper-right subtle dotted flight arc + delicate aircraft silhouette */}
      <div className="hidden lg:block absolute top-[8%] right-[11%] w-[44%] h-[28vh] min-h-[180px] opacity-65 dark:opacity-85">
        <svg viewBox="0 0 640 240" fill="none" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id="taverse-lg-arc" x1="0%" y1="100%" x2="92%" y2="18%">
              <stop offset="0%" stopColor="#9A6D2E" stopOpacity="0" />
              <stop offset="30%" stopColor="#D6AD65" stopOpacity="0.16" />
              <stop offset="72%" stopColor="#F6D18A" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#D6AD65" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          {/* Faint orbital latitude ring */}
          <ellipse
            cx="260"
            cy="255"
            rx="320"
            ry="190"
            stroke="#D6AD65"
            strokeOpacity="0.07"
            strokeWidth="0.7"
          />
          {/* Dotted flight arc */}
          <path
            d="M65 205 C 185 110, 325 66, 470 54"
            stroke="url(#taverse-lg-arc)"
            strokeWidth="1.05"
            strokeDasharray="3 5"
            strokeLinecap="round"
          />
          {/* Tiny refined gold airplane silhouette near arc crest */}
          <g
            transform="translate(474, 52)"
            className={reducedMotion ? '' : 'taverse-plane-float'}
          >
            <circle cx="0" cy="0" r="10" fill="#F6D18A" fillOpacity="0.1" />
            <path
              d="M9 0 L2 -1.8 L-3.8 -7.8 L-5.6 -7.4 L-2.6 -1.5 L-7.6 -0.8 L-9.6 -3.2 L-10.8 -2.8 L-9.5 0 L-10.8 2.8 L-9.6 3.2 L-7.6 0.8 L-2.6 1.5 L-5.6 7.4 L-3.8 7.8 L2 1.8 Z"
              fill="#D6AD65"
              className="dark:fill-[#F6D18A]"
              fillOpacity="0.68"
            />
          </g>
        </svg>
      </div>

      {/* Upper-right low-opacity geometric compass rose */}
      <div
        className={`hidden md:block absolute top-[21%] right-[3.5%] w-[96px] h-[96px] opacity-[0.16] dark:opacity-[0.26] ${
          reducedMotion ? '' : 'taverse-compass-sway'
        }`}
      >
        <svg viewBox="0 0 120 120" fill="none" className="h-full w-full">
          <circle cx="60" cy="60" r="42" stroke="#9A6D2E" className="dark:stroke-[#D6AD65]" strokeWidth="0.7" strokeOpacity="0.55" />
          <circle cx="60" cy="60" r="28" stroke="#9A6D2E" className="dark:stroke-[#D6AD65]" strokeWidth="0.5" strokeOpacity="0.4" strokeDasharray="2 3" />
          {/* 4-point compass star */}
          <path
            d="M60 16 L64.2 55.8 L104 60 L64.2 64.2 L60 104 L55.8 64.2 L16 60 L55.8 55.8 Z"
            fill="#9A6D2E"
            className="dark:fill-[#D6AD65]"
            fillOpacity="0.45"
          />
          {/* Secondary diagonals */}
          <path
            d="M60 36 L62.5 57.5 L84 60 L62.5 62.5 L60 84 L57.5 62.5 L36 60 L57.5 57.5 Z"
            stroke="#9A6D2E"
            className="dark:stroke-[#D6AD65]"
            strokeWidth="0.6"
            strokeOpacity="0.65"
            transform="rotate(45 60 60)"
          />
          <circle cx="60" cy="60" r="2.2" fill="#9A6D2E" className="dark:fill-[#F6D18A]" fillOpacity="0.7" />
          <text x="60" y="10" textAnchor="middle" fontSize="9" fill="#9A6D2E" className="dark:fill-[#D6AD65] font-serif" fillOpacity="0.8">N</text>
          <text x="60" y="117" textAnchor="middle" fontSize="9" fill="#9A6D2E" className="dark:fill-[#D6AD65] font-serif" fillOpacity="0.7">S</text>
          <text x="114" y="63" textAnchor="middle" fontSize="9" fill="#9A6D2E" className="dark:fill-[#D6AD65] font-serif" fillOpacity="0.7">E</text>
          <text x="6" y="63" textAnchor="middle" fontSize="9" fill="#9A6D2E" className="dark:fill-[#D6AD65] font-serif" fillOpacity="0.7">W</text>
        </svg>
      </div>

      {/* Bottom-right distant mountain ridge silhouette (quiet & anchored) */}
      <div className="hidden sm:block absolute bottom-0 right-0 w-[58%] max-w-[820px] h-[24vh] min-h-[140px] max-h-[240px]">
        <svg
          viewBox="0 0 820 240"
          fill="none"
          preserveAspectRatio="none"
          className="h-full w-full"
        >
          <defs>
            <linearGradient id="taverse-lg-ridge-rim" x1="15%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#9A6D2E" stopOpacity="0" />
              <stop offset="52%" stopColor="#D6AD65" stopOpacity="0.16" />
              <stop offset="88%" stopColor="#F6D18A" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#D6AD65" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          {/* Distant hazy back ridge */}
          <path
            d="M120 240 L260 182 L355 196 L485 130 L580 162 L695 82 L775 118 L820 96 L820 240 Z"
            className="fill-[#EDE9E0]/60 dark:fill-[#110F0B]/75"
          />
          <path
            d="M260 182 L355 196 L485 130 L580 162 L695 82 L775 118 L820 96"
            stroke="url(#taverse-lg-ridge-rim)"
            strokeWidth="0.9"
            className="opacity-45 dark:opacity-85"
          />
          {/* Closer dark ridge grounding the bottom-right corner */}
          <path
            d="M340 240 L460 198 L545 208 L655 148 L742 174 L820 126 L820 240 Z"
            className="fill-[#E4DFD4]/55 dark:fill-[#090807]/95"
          />
        </svg>
      </div>
        </>
      )}

      {/* Central calm vignette protecting hero typography legibility */}
      <div
        className="absolute inset-0 dark:opacity-100 opacity-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 44% 48%, rgba(8, 8, 7, 0.88) 0%, rgba(8, 8, 7, 0.42) 55%, rgba(8, 8, 7, 0) 100%)',
        }}
      />

      {/* Sparse edge-clustered floating golden sparks */}
      {!reducedMotion && (
        <div className="absolute inset-0">
          {EDGE_SPARKS.map((spark, idx) => (
            <motion.span
              key={idx}
              style={{
                top: spark.top,
                left: spark.left,
                width: `${spark.size}px`,
                height: `${spark.size}px`,
              }}
              animate={{
                y: [0, -10, 0],
                opacity: [0.12, 0.55, 0.12],
              }}
              transition={{
                duration: spark.dur,
                delay: spark.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className={`absolute rounded-full bg-[#9A6D2E] dark:bg-[#F6D18A] ${
                spark.desktopOnly ? 'hidden md:block' : 'block'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
