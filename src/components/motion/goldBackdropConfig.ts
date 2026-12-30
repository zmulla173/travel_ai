export type BackdropVariant = 'hero' | 'workspace';
export type BackdropTheme = 'light' | 'dark';

export interface SparkSpec {
  id: string;
  top: string;
  left: string;
  size: number;
  dur: number;
  delay: number;
  peakOpacity: number;
  haloBlur: number;
  twinkle?: boolean;
  desktopOnly?: boolean;
}

export interface GoldPalette {
  rimPeak: string;
  rimBright: string;
  rimMid: string;
  rimDeep: string;
  sparkCore: string;
  sparkGlow: string;
}

export const DARK_GOLD_PALETTE: GoldPalette = {
  rimPeak: '#F6D18A',
  rimBright: '#E5BE74',
  rimMid: '#C5A46D',
  rimDeep: '#9A6D2E',
  sparkCore: '#F6D18A',
  sparkGlow: 'rgba(214, 173, 101, 0.45)',
};

export const LIGHT_GOLD_PALETTE: GoldPalette = {
  rimPeak: '#9A6D2E',
  rimBright: '#B88432',
  rimMid: '#C89B4B',
  rimDeep: '#7D541D',
  sparkCore: '#8B5E1D',
  sparkGlow: 'rgba(166, 117, 43, 0.72)',
};

/**
 * Rich, luminous warm bronze-gold sparks & crest glints for Light Mode,
 * kept clear of hero headline/subtitle and reading columns.
 */
export const LIGHT_RICH_SPARKS: readonly SparkSpec[] = [
  // Upper-left silk wave crest sparks
  { id: 'l-ul-1', top: '8%', left: '5%', size: 4, dur: 5.8, delay: 0.1, peakOpacity: 1, haloBlur: 12, twinkle: true },
  { id: 'l-ul-2', top: '13%', left: '12%', size: 3, dur: 6.6, delay: 0.8, peakOpacity: 0.9, haloBlur: 9 },
  { id: 'l-ul-3', top: '19%', left: '19%', size: 2.5, dur: 7.4, delay: 1.4, peakOpacity: 0.84, haloBlur: 8, desktopOnly: true },
  { id: 'l-ul-4', top: '16%', left: '29%', size: 3.5, dur: 6.2, delay: 0.4, peakOpacity: 0.95, haloBlur: 11, twinkle: true },
  { id: 'l-ul-5', top: '23%', left: '39%', size: 2.5, dur: 7.9, delay: 1.9, peakOpacity: 0.8, haloBlur: 7, desktopOnly: true },
  { id: 'l-ul-6', top: '11%', left: '48%', size: 3, dur: 6.9, delay: 1.1, peakOpacity: 0.88, haloBlur: 8, desktopOnly: true },

  // Upper-right & arc sparks
  { id: 'l-ur-1', top: '10%', left: '66%', size: 2.5, dur: 7.2, delay: 0.6, peakOpacity: 0.85, haloBlur: 8, desktopOnly: true },
  { id: 'l-ur-2', top: '15%', left: '75%', size: 4, dur: 6.1, delay: 1.5, peakOpacity: 0.96, haloBlur: 12, twinkle: true },
  { id: 'l-ur-3', top: '23%', left: '84%', size: 3, dur: 6.8, delay: 0.3, peakOpacity: 0.9, haloBlur: 9 },
  { id: 'l-ur-4', top: '18%', left: '93%', size: 3.5, dur: 7.5, delay: 2.0, peakOpacity: 0.94, haloBlur: 10 },

  // Mid-canvas ribbon sparks (safe margins clear of hero text)
  { id: 'l-mid-1', top: '42%', left: '4%', size: 3, dur: 6.5, delay: 0.9, peakOpacity: 0.9, haloBlur: 9 },
  { id: 'l-mid-2', top: '63%', left: '43%', size: 4, dur: 7.1, delay: 1.7, peakOpacity: 0.95, haloBlur: 12, twinkle: true, desktopOnly: true },
  { id: 'l-mid-3', top: '38%', left: '54%', size: 2.5, dur: 8.1, delay: 1.2, peakOpacity: 0.78, haloBlur: 7, desktopOnly: true },
  { id: 'l-mid-4', top: '46%', left: '78%', size: 3.5, dur: 6.4, delay: 0.5, peakOpacity: 0.92, haloBlur: 10, desktopOnly: true },
  { id: 'l-mid-5', top: '56%', left: '91%', size: 4, dur: 6.9, delay: 2.2, peakOpacity: 0.96, haloBlur: 12, twinkle: true },
  { id: 'l-mid-6', top: '61%', left: '86%', size: 2.5, dur: 7.7, delay: 1.0, peakOpacity: 0.84, haloBlur: 7, desktopOnly: true },

  // Lower horizon ribbon crest sparks
  { id: 'l-lh-1', top: '72%', left: '4%', size: 4, dur: 6.0, delay: 0.2, peakOpacity: 0.98, haloBlur: 12, twinkle: true },
  { id: 'l-lh-2', top: '81%', left: '11%', size: 3, dur: 7.3, delay: 1.3, peakOpacity: 0.9, haloBlur: 9 },
  { id: 'l-lh-3', top: '87%', left: '21%', size: 3.5, dur: 6.7, delay: 0.7, peakOpacity: 0.94, haloBlur: 10 },
  { id: 'l-lh-4', top: '79%', left: '32%', size: 2.5, dur: 7.8, delay: 1.8, peakOpacity: 0.84, haloBlur: 7, desktopOnly: true },
  { id: 'l-lh-5', top: '89%', left: '43%', size: 3.5, dur: 6.5, delay: 0.4, peakOpacity: 0.92, haloBlur: 10 },
  { id: 'l-lh-6', top: '84%', left: '56%', size: 3, dur: 7.6, delay: 1.6, peakOpacity: 0.86, haloBlur: 8, desktopOnly: true },
  { id: 'l-lh-7', top: '77%', left: '66%', size: 4, dur: 5.9, delay: 0.9, peakOpacity: 1, haloBlur: 12, twinkle: true },
  { id: 'l-lh-8', top: '86%', left: '76%', size: 3, dur: 7.0, delay: 2.1, peakOpacity: 0.9, haloBlur: 9 },
  { id: 'l-lh-9', top: '71%', left: '88%', size: 3.5, dur: 6.3, delay: 0.6, peakOpacity: 0.95, haloBlur: 11 },
  { id: 'l-lh-10', top: '91%', left: '94%', size: 2.5, dur: 7.5, delay: 1.4, peakOpacity: 0.86, haloBlur: 7 },
];

/**
 * Quiet perimeter gold dust sparks for Dark Mode so obsidian remains calm.
 */
export const DARK_SUBTLE_SPARKS: readonly SparkSpec[] = [
  { id: 'd-ul-1', top: '9%', left: '7%', size: 2.2, dur: 6.4, delay: 0.2, peakOpacity: 0.62, haloBlur: 5 },
  { id: 'd-ul-2', top: '17%', left: '18%', size: 1.8, dur: 7.6, delay: 1.1, peakOpacity: 0.52, haloBlur: 4, desktopOnly: true },
  { id: 'd-ul-3', top: '14%', left: '34%', size: 2, dur: 6.9, delay: 0.6, peakOpacity: 0.55, haloBlur: 5, desktopOnly: true },
  { id: 'd-ur-1', top: '14%', left: '74%', size: 2, dur: 7.2, delay: 0.8, peakOpacity: 0.58, haloBlur: 5, desktopOnly: true },
  { id: 'd-ur-2', top: '24%', left: '89%', size: 2.2, dur: 6.6, delay: 1.6, peakOpacity: 0.6, haloBlur: 5 },
  { id: 'd-mr-1', top: '56%', left: '93%', size: 1.8, dur: 7.8, delay: 1.2, peakOpacity: 0.5, haloBlur: 4, desktopOnly: true },
  { id: 'd-lh-1', top: '76%', left: '6%', size: 2.2, dur: 6.8, delay: 0.4, peakOpacity: 0.62, haloBlur: 5 },
  { id: 'd-lh-2', top: '85%', left: '17%', size: 1.8, dur: 7.5, delay: 1.4, peakOpacity: 0.52, haloBlur: 4 },
  { id: 'd-lh-3', top: '88%', left: '39%', size: 2, dur: 8.1, delay: 0.9, peakOpacity: 0.54, haloBlur: 5, desktopOnly: true },
  { id: 'd-lh-4', top: '82%', left: '67%', size: 2.2, dur: 6.5, delay: 1.7, peakOpacity: 0.64, haloBlur: 5 },
  { id: 'd-lh-5', top: '73%', left: '86%', size: 2, dur: 7.4, delay: 0.7, peakOpacity: 0.58, haloBlur: 5 },
  { id: 'd-lh-6', top: '90%', left: '92%', size: 1.8, dur: 8.0, delay: 1.9, peakOpacity: 0.5, haloBlur: 4, desktopOnly: true },
];

export function getGoldPalette(isDark: boolean): GoldPalette {
  return isDark ? DARK_GOLD_PALETTE : LIGHT_GOLD_PALETTE;
}

export function getSparksForThemeAndViewport(
  theme: BackdropTheme,
  isDesktop: boolean,
): SparkSpec[] {
  const source = theme === 'light' ? LIGHT_RICH_SPARKS : DARK_SUBTLE_SPARKS;
  if (isDesktop) {
    return [...source];
  }
  return source.filter((spark) => !spark.desktopOnly);
}

export function getBackdropContainerClasses(variant: BackdropVariant): string {
  return variant === 'workspace'
    ? 'opacity-88 dark:opacity-80'
    : 'opacity-100';
}

export function parsePercent(percentValue: string): number {
  const numeric = Number.parseFloat(percentValue.replace('%', '').trim());
  return Number.isFinite(numeric) ? numeric : -1;
}
