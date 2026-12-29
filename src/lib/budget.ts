import { SupportedCurrency } from '../types/account';
import {
  BUDGET_CATEGORIES,
  BudgetCategory,
  ExchangeRatesPayload,
  Trip,
  TripDay,
} from '../types/trip';

export interface CategoryTotal {
  key: BudgetCategory;
  label: string;
  originalAmount: number;
  convertedAmount: number | null;
  itemCount: number;
}

export interface DayTotal {
  dayNumber: number;
  originalAmount: number;
  convertedAmount: number | null;
  estimatedCount: number;
  verifiedCount: number;
}

export interface BudgetSummary {
  baseCurrency: SupportedCurrency;
  displayCurrency: SupportedCurrency;
  conversionAvailable: boolean;
  conversionRateUsed: number | null;
  totalOriginal: number;
  totalConverted: number | null;
  perPersonOriginal: number;
  perPersonConverted: number | null;
  categories: CategoryTotal[];
  days: DayTotal[];
  estimatedCount: number;
  verifiedCount: number;
  totalItems: number;
  targetDeltaOriginal: number | null;
}

const LOCALE_BY_CURRENCY: Record<SupportedCurrency, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
  JPY: 'ja-JP',
};

export function formatMoney(amount: number, currency: SupportedCurrency): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const maxFrac = currency === 'JPY' || currency === 'INR' ? 0 : 2;
  try {
    return new Intl.NumberFormat(LOCALE_BY_CURRENCY[currency] || 'en-IN', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: maxFrac,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(maxFrac)}`;
  }
}

/**
 * Computes exact conversion rate from `from` -> `to` using base-INR ECB rates.
 * Returns null if conversion is unavailable (never invents rates).
 */
export function getConversionRate(
  from: SupportedCurrency,
  to: SupportedCurrency,
  ratesPayload: ExchangeRatesPayload | null,
): number | null {
  if (from === to) return 1;
  if (!ratesPayload) return null;
  const fromRate = ratesPayload.rates[from];
  const toRate = ratesPayload.rates[to];
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0 || toRate <= 0) {
    return null;
  }
  return toRate / fromRate;
}

export function convertAmount(
  amount: number,
  from: SupportedCurrency,
  to: SupportedCurrency,
  ratesPayload: ExchangeRatesPayload | null,
): number | null {
  const rate = getConversionRate(from, to, ratesPayload);
  if (rate === null) return null;
  return amount * rate;
}

/**
 * Deterministic budget calculator — all totals, splits, category sums, and
 * currency conversions are calculated strictly here in app code, never by AI.
 */
export function computeBudgetSummary(
  days: TripDay[],
  travellers: number,
  baseCurrency: SupportedCurrency,
  displayCurrency: SupportedCurrency,
  ratesPayload: ExchangeRatesPayload | null,
  targetBudget?: number,
): BudgetSummary {
  const safeTravellers = Math.max(1, Math.round(travellers) || 1);
  const rate = getConversionRate(baseCurrency, displayCurrency, ratesPayload);
  const conversionAvailable = rate !== null;

  const categoryTotals: Record<BudgetCategory, { amount: number; count: number }> = {
    stay: { amount: 0, count: 0 },
    food: { amount: 0, count: 0 },
    localTransport: { amount: 0, count: 0 },
    intercityTransport: { amount: 0, count: 0 },
    activities: { amount: 0, count: 0 },
    attractions: { amount: 0, count: 0 },
    shopping: { amount: 0, count: 0 },
    other: { amount: 0, count: 0 },
  };

  let totalOriginal = 0;
  let estimatedCount = 0;
  let verifiedCount = 0;

  const dayTotals: DayTotal[] = days.map((day) => {
    let daySum = 0;
    let dayEst = 0;
    let dayVer = 0;

    for (const act of day.activities) {
      const cost = Number.isFinite(act.estimatedCost) && act.estimatedCost > 0 ? act.estimatedCost : 0;
      daySum += cost;
      totalOriginal += cost;

      const cat = categoryTotals[act.category] ? act.category : 'other';
      categoryTotals[cat].amount += cost;
      categoryTotals[cat].count += 1;

      if (act.costType === 'verified') {
        verifiedCount += 1;
        dayVer += 1;
      } else {
        estimatedCount += 1;
        dayEst += 1;
      }
    }

    return {
      dayNumber: day.dayNumber,
      originalAmount: daySum,
      convertedAmount: conversionAvailable && rate !== null ? daySum * rate : null,
      estimatedCount: dayEst,
      verifiedCount: dayVer,
    };
  });

  const categories: CategoryTotal[] = BUDGET_CATEGORIES.map((cat) => {
    const entry = categoryTotals[cat.key];
    return {
      key: cat.key,
      label: cat.label,
      originalAmount: entry.amount,
      convertedAmount: conversionAvailable && rate !== null ? entry.amount * rate : null,
      itemCount: entry.count,
    };
  });

  const perPersonOriginal = totalOriginal / safeTravellers;
  const totalConverted = conversionAvailable && rate !== null ? totalOriginal * rate : null;
  const perPersonConverted = totalConverted !== null ? totalConverted / safeTravellers : null;
  const targetDeltaOriginal =
    typeof targetBudget === 'number' && Number.isFinite(targetBudget) && targetBudget > 0
      ? targetBudget - totalOriginal
      : null;

  return {
    baseCurrency,
    displayCurrency,
    conversionAvailable,
    conversionRateUsed: rate,
    totalOriginal,
    totalConverted,
    perPersonOriginal,
    perPersonConverted,
    categories,
    days: dayTotals,
    estimatedCount,
    verifiedCount,
    totalItems: estimatedCount + verifiedCount,
    targetDeltaOriginal,
  };
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes) || 0);
  if (safe < 60) return `${safe}m`;
  const hrs = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

/**
 * Generates a cryptographically random 48-character URL-safe token (>= 192 bits entropy).
 */
export function generateShareToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createClientSafeId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now().toString(36)}-${hex}`;
}

export function summarizeDaysDiff(previousDays: TripDay[], currentDays: TripDay[]): string {
  const prevActivities = previousDays.reduce((sum, d) => sum + d.activities.length, 0);
  const currActivities = currentDays.reduce((sum, d) => sum + d.activities.length, 0);
  const changedDays: number[] = [];

  const maxLen = Math.max(previousDays.length, currentDays.length);
  for (let i = 0; i < maxLen; i++) {
    const prev = previousDays[i];
    const curr = currentDays[i];
    if (!prev || !curr || JSON.stringify(prev) !== JSON.stringify(curr)) {
      changedDays.push((curr || prev).dayNumber);
    }
  }

  if (changedDays.length === 0) return 'Matches current plan';
  const dayLabel = changedDays.length === 1 ? `Day ${changedDays[0]}` : `Days ${changedDays.join(', ')}`;
  const actDelta = currActivities - prevActivities;
  const actText =
    actDelta === 0
      ? 'same activity count'
      : actDelta > 0
        ? `${actDelta} more activit${actDelta === 1 ? 'y' : 'ies'} now`
        : `${Math.abs(actDelta)} fewer activit${Math.abs(actDelta) === 1 ? 'y' : 'ies'} now`;
  return `Differs on ${dayLabel} (${actText})`;
}

export function buildTextExport(trip: Trip, summary: BudgetSummary): string {
  const lines: string[] = [
    `${trip.title}`,
    `Destination: ${trip.destination}${trip.origin ? ` (from ${trip.origin})` : ''}`,
    `Duration: ${trip.durationDays} day(s) · Travellers: ${trip.travellers}`,
    trip.startDate ? `Start Date: ${trip.startDate}` : 'Dates: Flexible',
    `Estimated Total (${summary.baseCurrency}): ${formatMoney(summary.totalOriginal, summary.baseCurrency)}`,
    `Per Person (${summary.baseCurrency}): ${formatMoney(summary.perPersonOriginal, summary.baseCurrency)}`,
    `Items: ${summary.verifiedCount} verified, ${summary.estimatedCount} estimated`,
    '',
  ];

  if (trip.summary) {
    lines.push(trip.summary, '');
  }

  if (trip.assumptions.length > 0) {
    lines.push('Assumptions:');
    for (const a of trip.assumptions) {
      lines.push(`- ${a}`);
    }
    lines.push('');
  }

  for (const day of trip.days) {
    lines.push(`=== DAY ${day.dayNumber}: ${day.title} ===`);
    if (day.summary) lines.push(day.summary);
    for (const act of day.activities) {
      const label = act.costType === 'verified' ? 'VERIFIED' : 'ESTIMATED';
      lines.push(
        `  [${act.slot.toUpperCase()}] ${act.title} @ ${act.place} | ${formatDuration(act.durationMinutes)} | ${act.distanceKm} km | ${formatMoney(act.estimatedCost, trip.baseCurrency)} (${label})`,
      );
      if (act.source) lines.push(`     Source: ${act.source}`);
      if (act.tips) lines.push(`     Tip: ${act.tips}`);
    }
    lines.push('');
  }

  lines.push('Note: Costs marked Estimated are approximate planning ranges — verify live prices and hours locally.');
  return lines.join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
