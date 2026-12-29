import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Clock,
  Compass,
  MapPin,
  Printer,
  Users,
} from 'lucide-react';
import { SupportedCurrency } from '../../types/account';
import { CURRENCY_OPTIONS, ExchangeRatesPayload, ShareSnapshot } from '../../types/trip';
import { computeBudgetSummary, formatDuration, formatMoney } from '../../lib/budget';
import { getShareSnapshot } from '../../features/trip/tripRepository';
import { fetchExchangeRates } from '../../features/trip/tripApi';

interface SharedTripViewProps {
  token: string;
  onExitShare: () => void;
}

export function SharedTripView({ token, onExitShare }: SharedTripViewProps) {
  const [snapshot, setSnapshot] = useState<ShareSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [displayCurrency, setDisplayCurrency] = useState<SupportedCurrency>('INR');
  const [rates, setRates] = useState<ExchangeRatesPayload | null>(null);
  const [ratesError, setRatesError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getShareSnapshot(token)
      .then((data) => {
        if (!active) return;
        if (!data) {
          setError('This share link is invalid, has expired, or was revoked by the owner.');
        } else {
          setSnapshot(data);
          setDisplayCurrency(data.baseCurrency);
        }
      })
      .catch(() => {
        if (!active) return;
        setError('This share link is invalid, has expired, or was revoked by the owner.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetchExchangeRates()
      .then((data) => {
        if (active) setRates(data);
      })
      .catch((err) => {
        if (active) setRatesError(err instanceof Error ? err.message : 'Exchange rates unavailable.');
      });

    return () => {
      active = false;
    };
  }, [token]);

  const budget = useMemo(() => {
    if (!snapshot) return null;
    return computeBudgetSummary(
      snapshot.days,
      snapshot.travellers,
      snapshot.baseCurrency,
      displayCurrency,
      rates,
      snapshot.budgetAmount || undefined,
    );
  }, [snapshot, displayCurrency, rates]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-24 text-center space-y-4">
        <div className="w-10 h-10 rounded-full border-2 border-[#C5A46D] border-t-transparent animate-spin mx-auto" />
        <p className="text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70">Loading shared itinerary...</p>
      </div>
    );
  }

  if (error || !snapshot || !budget) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-6">
        <div className="w-12 h-12 rounded-2xl bg-[#D8C5A5]/30 dark:bg-[#161411] flex items-center justify-center mx-auto text-[#8A6D3B] dark:text-[#D6AD65]">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="font-serif text-3xl font-bold">Share Link Unavailable</h1>
          <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
            {error || 'This itinerary could not be opened.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onExitShare}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C5A46D] text-[#171612] text-sm font-semibold hover:bg-[#b08f5a] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Go to Taverse AI</span>
        </button>
      </div>
    );
  }

  const showConverted = displayCurrency !== snapshot.baseCurrency && budget.totalConverted !== null;

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExitShare}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#292722]/80 dark:text-[#F6F0E5]/80 hover:text-[#C5A46D]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Open Taverse AI</span>
        </button>
        <div className="flex items-center gap-3">
          <select
            aria-label="Display currency"
            value={displayCurrency}
            onChange={(e) => setDisplayCurrency(e.target.value as SupportedCurrency)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
          >
            {CURRENCY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      <div className="print-surface bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-8 space-y-6">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65] font-semibold">
            <Compass className="w-3.5 h-3.5" />
            <span>Read-only Shared Itinerary</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">{snapshot.title}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#C5A46D]" />
              {snapshot.destination}
              {snapshot.origin ? ` (from ${snapshot.origin})` : ''}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#C5A46D]" />
              {snapshot.durationDays} {snapshot.durationDays === 1 ? 'Day' : 'Days'}
              {snapshot.startDate ? ` · Starts ${snapshot.startDate}` : ''}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#C5A46D]" />
              {snapshot.travellers} {snapshot.travellers === 1 ? 'Traveller' : 'Travellers'}
            </span>
          </div>
          {snapshot.summary && (
            <p className="text-sm text-[#292722]/85 dark:text-[#F6F0E5]/85 leading-relaxed max-w-3xl">
              {snapshot.summary}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#D8C5A5]/60 dark:border-[#D6AD65]/16">
          <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86">
            <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">Estimated Total</div>
            <div className="font-serif text-2xl font-bold mt-1">
              {formatMoney(budget.totalOriginal, snapshot.baseCurrency)}
            </div>
            {showConverted && budget.totalConverted !== null && (
              <div className="text-xs text-[#8A6D3B] dark:text-[#D6AD65] mt-0.5">
                ≈ {formatMoney(budget.totalConverted, displayCurrency)}
              </div>
            )}
          </div>
          <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86">
            <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">Per Person</div>
            <div className="font-serif text-2xl font-bold mt-1">
              {formatMoney(budget.perPersonOriginal, snapshot.baseCurrency)}
            </div>
            {showConverted && budget.perPersonConverted !== null && (
              <div className="text-xs text-[#8A6D3B] dark:text-[#D6AD65] mt-0.5">
                ≈ {formatMoney(budget.perPersonConverted, displayCurrency)}
              </div>
            )}
          </div>
          <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86">
            <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">Cost Labels</div>
            <div className="text-sm font-semibold mt-2">
              {budget.verifiedCount} verified · {budget.estimatedCount} estimated
            </div>
            <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65 mt-0.5">
              Verify live prices & hours locally
            </div>
          </div>
        </div>

        {ratesError && displayCurrency !== snapshot.baseCurrency && (
          <p className="text-xs text-amber-800 dark:text-amber-300">{ratesError}</p>
        )}
        {rates && showConverted && (
          <p className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65">
            Reference rate source: {rates.source} (date {rates.date}). Original currency is {snapshot.baseCurrency}.
          </p>
        )}

        {snapshot.assumptions.length > 0 && (
          <div className="p-4 rounded-2xl bg-[#F6F0E5]/40 dark:bg-[#11100E]/72 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65]">
              Planning Assumptions
            </div>
            <ul className="list-disc pl-5 text-xs space-y-1 text-[#292722]/80 dark:text-[#F6F0E5]/80">
              {snapshot.assumptions.map((a, idx) => (
                <li key={idx}>{a}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="space-y-6">
        {snapshot.days.map((day, idx) => {
          const dayBudget = budget.days[idx];
          return (
            <section
              key={day.dayNumber}
              className="print-surface print-break-avoid bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 sm:p-8 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 pb-3">
                <div>
                  <span className="text-xs uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65] font-semibold">
                    Day {day.dayNumber}
                  </span>
                  <h2 className="font-serif text-2xl font-bold">{day.title}</h2>
                </div>
                {dayBudget && (
                  <div className="text-right">
                    <div className="text-sm font-semibold">
                      {formatMoney(dayBudget.originalAmount, snapshot.baseCurrency)}
                    </div>
                    {showConverted && dayBudget.convertedAmount !== null && (
                      <div className="text-[11px] text-[#8A6D3B] dark:text-[#D6AD65]">
                        ≈ {formatMoney(dayBudget.convertedAmount, displayCurrency)}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {day.summary && (
                <p className="text-sm text-[#292722]/80 dark:text-[#F6F0E5]/80">{day.summary}</p>
              )}

              <div className="divide-y divide-[#D8C5A5]/40 dark:divide-[#2f2b24]">
                {day.activities.map((act) => (
                  <div key={act.id} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-[#8A6D3B] dark:text-[#D6AD65]">
                        {act.slot}
                        {' · '}
                        {act.costType === 'verified' ? 'Verified' : 'Estimated'}
                      </div>
                      <h3 className="font-semibold text-base">{act.title}</h3>
                      <div className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>{act.place}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDuration(act.durationMinutes)}
                        </span>
                        {act.distanceKm > 0 && (
                          <>
                            <span>·</span>
                            <span>{act.distanceKm} km</span>
                          </>
                        )}
                      </div>
                      {act.tips && (
                        <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 pt-1">
                          Tip: {act.tips}
                        </p>
                      )}
                      {act.source && (
                        <p className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                          Source: {act.source}
                        </p>
                      )}
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <div className="text-sm font-semibold">
                        {formatMoney(act.estimatedCost, snapshot.baseCurrency)}
                      </div>
                      <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                        {act.costType === 'verified' ? 'Verified' : 'Estimated'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <p className="text-center text-xs text-[#292722]/60 dark:text-[#F6F0E5]/60 pt-4">
        All totals and currency conversions are calculated by Taverse AI app logic. Costs marked Estimated are approximate planning ranges — confirm prices and timings locally.
      </p>
    </div>
  );
}
