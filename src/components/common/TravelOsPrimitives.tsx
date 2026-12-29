import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  ApiDestinationPhotoItem,
  fetchKarnatakaDestinationPhotos,
  findKarnatakaImageEntry,
  readCachedKarnatakaDestinationPhotos,
} from '../../data/destinationImageMap';
import { EASE_LUXURY } from '../motion/MotionPrimitives';

export interface ChartSegment {
  key: string;
  label: string;
  value: number;
  color: string;
  meta?: string;
}

export const LUXURY_CHART_PALETTE: readonly string[] = [
  '#C5A46D', // Champagne Gold
  '#8F7347', // Burnished Bronze
  '#5F8D86', // Mineral Sage
  '#7A8DA3', // Slate Steel
  '#B67C63', // Terracotta Sand
  '#9A86A8', // Smoked Amethyst
  '#6E7278', // Graphite Mist
  '#A59880', // Limestone Taupe
];

/**
 * Smoothly animates a numeric readout while honoring prefers-reduced-motion.
 */
export function AnimatedCounter({
  value,
  format,
  className = '',
}: {
  value: number;
  format?: (val: number) => string;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    if (prefersReduced || !Number.isFinite(value)) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }

    const start = fromRef.current;
    const end = value;
    if (Math.abs(end - start) < 0.01) {
      fromRef.current = end;
      setDisplay(end);
      return;
    }

    const durationMs = 460;
    let rafId = 0;
    const t0 = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = start + (end - start) * eased;
      setDisplay(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        fromRef.current = end;
        setDisplay(end);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, prefersReduced]);

  const text = format
    ? format(display)
    : Number.isInteger(value)
      ? Math.round(display).toLocaleString('en-IN')
      : display.toLocaleString('en-IN', { maximumFractionDigits: 2 });

  return <span className={`tabular-nums ${className}`}>{text}</span>;
}

/**
 * Interactive SVG Donut Chart with animated stroke reveal, hover/click slice selection,
 * center KPI readout, and synchronized legend. No external charting library required.
 */
export function SpendDonutChart({
  segments,
  totalLabel = 'Total',
  formatValue,
  selectedKey,
  onSelectKey,
  emptyMessage = 'No spend data recorded yet.',
  size = 188,
}: {
  segments: ChartSegment[];
  totalLabel?: string;
  formatValue: (val: number) => string;
  selectedKey?: string | null;
  onSelectKey?: (key: string | null) => void;
  emptyMessage?: string;
  size?: number;
}) {
  const prefersReduced = useReducedMotion();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const positive = useMemo(() => segments.filter((s) => s.value > 0), [segments]);
  const total = useMemo(() => positive.reduce((sum, s) => sum + s.value, 0), [positive]);

  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const arcs = useMemo(() => {
    let offset = 0;
    return positive.map((seg) => {
      const share = total > 0 ? seg.value / total : 0;
      const gap = positive.length > 1 ? 2.5 : 0;
      const rawLen = share * circumference;
      const dashLength = Math.max(0, rawLen - gap);
      const item = {
        ...seg,
        share,
        dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
        dashOffset: -offset,
      };
      offset += rawLen;
      return item;
    });
  }, [positive, total, circumference]);

  const activeKey = hoveredKey || selectedKey || null;
  const activeSeg = activeKey ? arcs.find((a) => a.key === activeKey) || null : null;

  if (total <= 0 || arcs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center gap-2">
        <div
          className="rounded-full border-[12px] border-dashed border-[#D8C5A5]/45 dark:border-[#D6AD65]/18"
          style={{ width: Math.min(size, 132), height: Math.min(size, 132) }}
          aria-hidden="true"
        />
        <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 max-w-[220px]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div
        className="relative shrink-0"
        style={{ width: size, height: size }}
        onMouseLeave={() => setHoveredKey(null)}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 overflow-visible"
          role="img"
          aria-label="Expense breakdown donut chart"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-[#E8DFCE]/55 dark:text-white/[0.06]"
          />
          {arcs.map((arc, idx) => {
            const isHighlighted = activeKey ? arc.key === activeKey : true;
            const isSelected = selectedKey === arc.key;
            return (
              <motion.circle
                key={arc.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={isSelected || hoveredKey === arc.key ? strokeWidth + 4 : strokeWidth}
                strokeLinecap="butt"
                strokeDasharray={arc.dashArray}
                strokeDashoffset={arc.dashOffset}
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{
                  opacity: isHighlighted ? 1 : 0.28,
                }}
                transition={{
                  duration: prefersReduced ? 0 : 0.35,
                  delay: prefersReduced ? 0 : idx * 0.04,
                  ease: EASE_LUXURY,
                }}
                className={onSelectKey ? 'cursor-pointer transition-[stroke-width] duration-200' : 'transition-[stroke-width] duration-200'}
                onMouseEnter={() => setHoveredKey(arc.key)}
                onClick={() => {
                  if (!onSelectKey) return;
                  onSelectKey(selectedKey === arc.key ? null : arc.key);
                }}
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#292722]/55 dark:text-[#F6F0E5]/55 truncate max-w-full">
            {activeSeg ? activeSeg.label : totalLabel}
          </span>
          <span className="font-serif text-xl sm:text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8] leading-tight mt-0.5 tabular-nums">
            {formatValue(activeSeg ? activeSeg.value : total)}
          </span>
          <span className="text-[10px] text-[#8A6D3B] dark:text-[#D6AD65] font-medium tabular-nums mt-0.5">
            {activeSeg ? `${Math.round(activeSeg.share * 100)}% of total` : `${arcs.length} ${arcs.length === 1 ? 'category' : 'categories'}`}
          </span>
        </div>
      </div>

      <ul className="flex-1 w-full space-y-2 min-w-0">
        {arcs.map((arc) => {
          const isSelected = selectedKey === arc.key;
          const isDimmed = Boolean(activeKey && activeKey !== arc.key);
          return (
            <li key={arc.key}>
              <button
                type="button"
                onMouseEnter={() => setHoveredKey(arc.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => {
                  if (!onSelectKey) return;
                  onSelectKey(isSelected ? null : arc.key);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl transition-all flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-[#C5A46D]/18 ring-1 ring-[#C5A46D]/50'
                    : 'hover:bg-[#F6F0E5]/70 dark:hover:bg-white/[0.04]'
                } ${isDimmed ? 'opacity-55' : 'opacity-100'} ${onSelectKey ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: arc.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#18181B] dark:text-[#F3EFE8] truncate">
                      {arc.label}
                    </div>
                    {arc.meta && (
                      <div className="text-[10px] text-[#292722]/55 dark:text-[#F6F0E5]/50 truncate">
                        {arc.meta}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-semibold text-[#18181B] dark:text-[#F3EFE8] tabular-nums">
                    {formatValue(arc.value)}
                  </div>
                  <div className="text-[10px] text-[#292722]/55 dark:text-[#F6F0E5]/50 tabular-nums">
                    {Math.round(arc.share * 100)}%
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface ComparisonBarItem {
  key: string;
  label: string;
  primaryValue: number;
  secondaryValue?: number;
  subLabel?: string;
  trailingLabel: string;
  trailingTone?: 'positive' | 'negative' | 'neutral';
  color?: string;
}

/**
 * Animated horizontal bars using compositor-only scaleX transform.
 */
export function ContributionBars({
  items,
  primaryLegend,
  secondaryLegend,
  formatValue,
  emptyMessage = 'No data to compare yet.',
}: {
  items: ComparisonBarItem[];
  primaryLegend?: string;
  secondaryLegend?: string;
  formatValue: (val: number) => string;
  emptyMessage?: string;
}) {
  const prefersReduced = useReducedMotion();
  const maxVal = useMemo(
    () =>
      items.reduce(
        (m, item) => Math.max(m, item.primaryValue, item.secondaryValue || 0),
        0,
      ) || 1,
    [items],
  );

  if (items.length === 0) {
    return (
      <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 py-6 text-center">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {(primaryLegend || secondaryLegend) && (
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/60">
          {primaryLegend && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2 rounded-xs bg-[#C5A46D]" aria-hidden="true" />
              {primaryLegend}
            </span>
          )}
          {secondaryLegend && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2 rounded-xs bg-[#7A8DA3]/75 dark:bg-white/25" aria-hidden="true" />
              {secondaryLegend}
            </span>
          )}
        </div>
      )}

      <div className="space-y-3.5">
        {items.map((item, idx) => {
          const primaryRatio = Math.max(0, Math.min(1, item.primaryValue / maxVal));
          const secondaryRatio =
            item.secondaryValue !== undefined
              ? Math.max(0, Math.min(1, item.secondaryValue / maxVal))
              : null;
          const toneClass =
            item.trailingTone === 'positive'
              ? 'text-emerald-700 dark:text-emerald-400'
              : item.trailingTone === 'negative'
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-[#292722]/70 dark:text-[#F6F0E5]/70';

          return (
            <div key={item.key} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-medium text-[#18181B] dark:text-[#F3EFE8] truncate">
                    {item.label}
                  </span>
                  {item.subLabel && (
                    <span className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/50 ml-2 tabular-nums">
                      {item.subLabel}
                    </span>
                  )}
                </div>
                <span className={`font-semibold tabular-nums shrink-0 ${toneClass}`}>
                  {item.trailingLabel}
                </span>
              </div>

              <div className="space-y-1">
                <div
                  className="h-2 rounded-full bg-[#E8DFCE]/55 dark:bg-white/[0.06] overflow-hidden"
                  title={`${primaryLegend || 'Value'}: ${formatValue(item.primaryValue)}`}
                >
                  <motion.div
                    className="h-full rounded-full origin-left"
                    style={{ backgroundColor: item.color || '#C5A46D' }}
                    initial={prefersReduced ? false : { scaleX: 0 }}
                    animate={{ scaleX: primaryRatio }}
                    transition={{
                      duration: prefersReduced ? 0 : 0.55,
                      delay: prefersReduced ? 0 : idx * 0.05,
                      ease: EASE_LUXURY,
                    }}
                  />
                </div>
                {secondaryRatio !== null && (
                  <div
                    className="h-1.5 rounded-full bg-[#E8DFCE]/40 dark:bg-white/[0.04] overflow-hidden"
                    title={`${secondaryLegend || 'Share'}: ${formatValue(item.secondaryValue || 0)}`}
                  >
                    <motion.div
                      className="h-full rounded-full origin-left bg-[#7A8DA3]/75 dark:bg-white/25"
                      initial={prefersReduced ? false : { scaleX: 0 }}
                      animate={{ scaleX: secondaryRatio }}
                      transition={{
                        duration: prefersReduced ? 0 : 0.55,
                        delay: prefersReduced ? 0 : idx * 0.05 + 0.06,
                        ease: EASE_LUXURY,
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const AVATAR_TONES = [
  'bg-[#C5A46D]/25 text-[#6D5224] dark:text-[#E7CFA2] border-[#C5A46D]/45',
  'bg-[#5F8D86]/20 text-[#2E554F] dark:text-[#A8CFC9] border-[#5F8D86]/40',
  'bg-[#7A8DA3]/20 text-[#34465B] dark:text-[#B9CAE0] border-[#7A8DA3]/40',
  'bg-[#B67C63]/20 text-[#663A27] dark:text-[#E2BDAE] border-[#B67C63]/40',
  'bg-[#9A86A8]/20 text-[#4D3A5B] dark:text-[#D1C2DC] border-[#9A86A8]/40',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MemberAvatarStack({
  names,
  max = 4,
  size = 'sm',
}: {
  names: string[];
  max?: number;
  size?: 'xs' | 'sm' | 'md';
}) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  const dimClass =
    size === 'xs'
      ? 'w-6 h-6 text-[9px]'
      : size === 'md'
        ? 'w-9 h-9 text-[11px]'
        : 'w-7 h-7 text-[10px]';

  return (
    <div className="flex items-center -space-x-2" aria-label={`${names.length} travellers`}>
      {shown.map((name, idx) => (
        <span
          key={`${name}-${idx}`}
          title={name}
          className={`inline-flex items-center justify-center rounded-full border font-semibold ring-2 ring-white dark:ring-[#18181B] select-none ${dimClass} ${
            AVATAR_TONES[idx % AVATAR_TONES.length]
          }`}
        >
          {getInitials(name)}
        </span>
      ))}
      {extra > 0 && (
        <span
          className={`inline-flex items-center justify-center rounded-full border border-[#D8C5A5] dark:border-[#D6AD65]/28 bg-[#F6F0E5] dark:bg-[#242428] text-[#292722]/75 dark:text-[#F6F0E5]/80 font-semibold ring-2 ring-white dark:ring-[#18181B] ${dimClass}`}
        >
          +{extra}
        </span>
      )}
    </div>
  );
}

export interface ToastItem {
  id: string;
  tone: 'success' | 'info' | 'error';
  message: string;
}

export function useToastQueue() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (message: string, tone: ToastItem['tone'] = 'success', durationMs = 3400) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
    },
    [],
  );

  return { toasts, push, dismiss };
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <div
      className="no-print fixed bottom-5 right-5 z-[70] flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon =
            toast.tone === 'error'
              ? AlertCircle
              : toast.tone === 'info'
                ? Info
                : CheckCircle2;
          const borderClass =
            toast.tone === 'error'
              ? 'border-rose-500/35 text-rose-900 dark:text-rose-100'
              : toast.tone === 'info'
                ? 'border-[#C5A46D]/40 text-[#18181B] dark:text-[#F3EFE8]'
                : 'border-emerald-500/35 text-[#18181B] dark:text-[#F3EFE8]';
          const iconClass =
            toast.tone === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : toast.tone === 'info'
                ? 'text-[#C5A46D]'
                : 'text-emerald-600 dark:text-emerald-400';
          return (
            <motion.div
              key={toast.id}
              layout
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: prefersReduced ? 0.1 : 0.22, ease: EASE_LUXURY }}
              className={`pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/95 dark:bg-[#11100E]/92 backdrop-blur-md border shadow-xl text-xs font-medium ${borderClass}`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${iconClass}`} />
              <span className="flex-1 min-w-0 leading-snug">{toast.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => onDismiss(toast.id)}
                className="p-0.5 rounded-md opacity-60 hover:opacity-100 transition-opacity"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

const LOCAL_REGION_COVERS: ReadonlyArray<{ match: RegExp; url: string }> = [
  { match: /\b(rajasthan|jaipur|udaipur|jodhpur|jaisalmer)\b/i, url: '/images/destination_rajasthan_1798469170279.jpg' },
  { match: /\b(kerala|munnar|alleppey|alappuzha|kochi|wayanad)\b/i, url: '/images/destination_kerala_1798469171088.jpg' },
  { match: /\b(ladakh|leh|nubra|pangong|spiti)\b/i, url: '/images/destination_ladakh_1798469170309.jpg' },
];

/**
 * Resolves a verified destination photograph using the existing cached Karnataka photo
 * map and exact local regional assets (never returns mismatched generic stock).
 */
export function useKarnatakaPhotoMap(): Record<string, ApiDestinationPhotoItem | null> {
  const [photoMap, setPhotoMap] = useState<Record<string, ApiDestinationPhotoItem | null>>(() =>
    readCachedKarnatakaDestinationPhotos(),
  );

  useEffect(() => {
    let active = true;
    const cached = readCachedKarnatakaDestinationPhotos();
    if (Object.keys(cached).length > 0) {
      setPhotoMap(cached);
      return;
    }
    void fetchKarnatakaDestinationPhotos().then((fetched) => {
      if (active && Object.keys(fetched).length > 0) {
        setPhotoMap(fetched);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return photoMap;
}

export function resolveCoverPhotoUrl(
  placeName: string | undefined,
  photoMap: Record<string, ApiDestinationPhotoItem | null>,
): string {
  const raw = (placeName || '').trim();
  if (!raw) return '';

  const entry = findKarnatakaImageEntry({
    slug: raw.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: raw,
  });
  if (entry) {
    if (entry.localImageUrl) return entry.localImageUrl;
    const apiPhoto = photoMap[entry.key];
    if (apiPhoto?.imageUrl) return apiPhoto.imageUrl;
    if (apiPhoto?.thumbUrl) return apiPhoto.thumbUrl;
  }

  for (const candidate of Object.values(photoMap)) {
    if (!candidate) continue;
    if (
      raw.toLowerCase().includes(candidate.key.replace(/-/g, ' ')) ||
      raw.toLowerCase().includes(candidate.name.toLowerCase())
    ) {
      return candidate.imageUrl || candidate.thumbUrl || '';
    }
  }

  for (const local of LOCAL_REGION_COVERS) {
    if (local.match.test(raw)) return local.url;
  }

  return '';
}
