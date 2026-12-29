import React, { useEffect, useState } from 'react';
import {
  Bike,
  Car,
  ExternalLink,
  Footprints,
  Loader2,
  Navigation,
  Route,
  X,
} from 'lucide-react';
import { ROUTE_PROFILE_OPTIONS, RouteProfile, RouteResult } from '../../types/route';

interface RoutePanelProps {
  initialFrom?: string;
  initialTo: string;
  compact?: boolean;
  onRouteLoaded?: (route: RouteResult | null) => void;
}

function formatRouteDuration(minutes: number): string {
  if (minutes <= 0) return 'Under 1 min';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs} hr ${mins} min`;
}

function getProfileIcon(profile: RouteProfile) {
  if (profile === 'walking') return Footprints;
  if (profile === 'cycling') return Bike;
  return Car;
}

export function RoutePanel({
  initialFrom = '',
  initialTo,
  compact = false,
  onRouteLoaded,
}: RoutePanelProps) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [profile, setProfile] = useState<RouteProfile>('driving');
  const [loading, setLoading] = useState(false);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  useEffect(() => {
    setFrom(initialFrom);
    setTo(initialTo);
    setRoute(null);
    setError(null);
    setFallbackUrl(null);
    onRouteLoaded?.(null);
  }, [initialFrom, initialTo]);

  async function handleFetchRoute(e?: React.FormEvent, nextProfile?: RouteProfile) {
    e?.preventDefault();
    const targetProfile = nextProfile || profile;
    const cleanFrom = from.trim();
    const cleanTo = to.trim();

    if (!cleanFrom || !cleanTo) {
      setError('Enter both a starting place and a destination to check the route.');
      setFallbackUrl(null);
      return;
    }

    setLoading(true);
    setError(null);
    setFallbackUrl(null);

    try {
      const url = `/api/routes?from=${encodeURIComponent(cleanFrom)}&to=${encodeURIComponent(
        cleanTo,
      )}&profile=${encodeURIComponent(targetProfile)}`;
      const resp = await fetch(url);
      const payload = (await resp.json().catch(() => ({}))) as Partial<RouteResult> & {
        error?: string;
        osmDirectionsUrl?: string;
      };

      if (!resp.ok || typeof payload.distanceKm !== 'number' || !payload.origin || !payload.destination) {
        setRoute(null);
        onRouteLoaded?.(null);
        setFallbackUrl(typeof payload.osmDirectionsUrl === 'string' ? payload.osmDirectionsUrl : null);
        throw new Error(payload.error || 'Could not calculate this route right now.');
      }

      const fullResult = payload as RouteResult;
      setRoute(fullResult);
      onRouteLoaded?.(fullResult);
    } catch (err) {
      setRoute(null);
      onRouteLoaded?.(null);
      setError(err instanceof Error ? err.message : 'Live routing is temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }

  function handleClearRoute() {
    setRoute(null);
    setError(null);
    setFallbackUrl(null);
    onRouteLoaded?.(null);
  }

  return (
    <section
      className={`no-print bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 ${
        compact ? 'p-4 space-y-3' : 'p-6 sm:p-8 space-y-5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Route className="w-4 h-4 text-[#C5A46D] shrink-0" />
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65]">
              Routes & Travel Time
            </div>
            {!compact && (
              <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 mt-0.5">
                Check estimated road distance and duration via OSRM & OpenStreetMap.
              </p>
            )}
          </div>
        </div>

        {route && (
          <button
            type="button"
            onClick={handleClearRoute}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#292722]/65 dark:text-[#F6F0E5]/65 hover:text-[#C5A46D]"
          >
            <X className="w-3 h-3" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <form onSubmit={(e) => void handleFetchRoute(e)} className="space-y-3">
        <div className={`grid grid-cols-1 ${compact ? 'gap-2' : 'sm:grid-cols-2 gap-3'}`}>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[#292722]/70 dark:text-[#F6F0E5]/70">
              From
            </span>
            <input
              type="text"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              placeholder="e.g. Jaipur, India"
              maxLength={120}
              className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs focus:outline-none focus:border-[#C5A46D]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[#292722]/70 dark:text-[#F6F0E5]/70">
              To
            </span>
            <input
              type="text"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="e.g. Udaipur, India"
              maxLength={120}
              className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs focus:outline-none focus:border-[#C5A46D]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="group" aria-label="Travel mode">
            {ROUTE_PROFILE_OPTIONS.map((opt) => {
              const Icon = getProfileIcon(opt.key);
              const active = profile === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setProfile(opt.key);
                    if (route && from.trim() && to.trim()) {
                      void handleFetchRoute(undefined, opt.key);
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#292722] text-[#F6F0E5] border-[#292722] dark:bg-[#D6AD65] dark:text-[#080807] dark:border-[#D6AD65]'
                      : 'bg-transparent text-[#292722]/75 dark:text-[#F6F0E5]/75 border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Finding route...</span>
              </>
            ) : (
              <>
                <Navigation className="w-3.5 h-3.5" />
                <span>Check Route</span>
              </>
            )}
          </button>
        </div>
      </form>

      {!loading && error && (
        <div className="p-3.5 rounded-2xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80 space-y-2">
          <p>{error}</p>
          {fallbackUrl && (
            <a
              href={fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
            >
              <span>Open directions on OpenStreetMap</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {!loading && route && (
        <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 space-y-3">
          <div className={`grid grid-cols-2 gap-3 ${compact ? '' : 'sm:grid-cols-3'}`}>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                Road Distance
              </div>
              <div className="font-serif text-xl font-bold mt-0.5">
                {route.distanceKm.toLocaleString('en-IN')} km
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                Est. Travel Time
              </div>
              <div className="font-serif text-xl font-bold mt-0.5">
                {formatRouteDuration(route.durationMinutes)}
              </div>
            </div>
            <div className={compact ? 'col-span-2' : ''}>
              <div className="text-[10px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                Route
              </div>
              <div className="text-xs font-semibold mt-1">
                {route.origin.name} → {route.destination.name}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65 space-y-1 pt-2 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/16">
            <p className="text-amber-800 dark:text-amber-300 font-medium">{route.notice}</p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Routing by{' '}
                <a
                  href={route.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-[#C5A46D]"
                >
                  OSRM
                </a>{' '}
                · Data ©{' '}
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-[#C5A46D]"
                >
                  OpenStreetMap
                </a>
              </span>
              <a
                href={route.osmDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
              >
                <span>Open Directions</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
