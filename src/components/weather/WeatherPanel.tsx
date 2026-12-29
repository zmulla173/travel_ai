import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  Sun,
  Wind,
} from 'lucide-react';
import { WeatherPayload } from '../../types/weather';

interface WeatherPanelProps {
  place: string;
  compact?: boolean;
}

function WeatherIcon({ code, className = 'w-5 h-5' }: { code: number; className?: string }) {
  if (code === 0 || code === 1) return <Sun className={`${className} text-amber-500`} />;
  if (code === 2 || code === 3) return <Cloud className={`${className} text-[#8A6D3B] dark:text-[#C5A46D]`} />;
  if (code === 45 || code === 48) return <CloudFog className={`${className} text-stone-500`} />;
  if (code >= 51 && code <= 57) return <CloudDrizzle className={`${className} text-sky-600 dark:text-sky-400`} />;
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className={`${className} text-sky-700 dark:text-sky-400`} />;
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return <CloudSnow className={`${className} text-sky-400`} />;
  }
  if (code >= 95) return <CloudLightning className={`${className} text-indigo-500`} />;
  return <Cloud className={`${className} text-[#8A6D3B] dark:text-[#C5A46D]`} />;
}

function formatDayLabel(isoDate: string, idx: number): string {
  if (idx === 0) return 'Today';
  try {
    const dt = new Date(`${isoDate}T00:00:00`);
    return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  } catch {
    return isoDate;
  }
}

function formatUpdatedTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function WeatherPanel({ place, compact = false }: WeatherPanelProps) {
  const [data, setData] = useState<WeatherPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = place.trim();
    if (!trimmed) {
      setData(null);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/weather?place=${encodeURIComponent(trimmed)}`)
      .then(async (resp) => {
        const payload = (await resp.json().catch(() => ({}))) as WeatherPayload & { error?: string };
        if (!resp.ok || !payload.current) {
          throw new Error(payload.error || 'Live weather is unavailable right now.');
        }
        return payload;
      })
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch((err) => {
        if (active) {
          setData(null);
          setError(err instanceof Error ? err.message : 'Live weather is unavailable right now.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [place]);

  if (!place.trim()) return null;

  return (
    <section
      className={`print-surface print-break-avoid bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] ${
        compact ? 'p-5 space-y-4' : 'p-6 sm:p-8 space-y-5'
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#C5A46D]">
            Live Weather & 7-Day Forecast
          </div>
          {data && (
            <h3 className={`font-serif font-bold ${compact ? 'text-xl' : 'text-2xl'}`}>
              {data.locationName}
              {data.adminRegion ? `, ${data.adminRegion}` : ''}
              {data.country ? ` · ${data.country}` : ''}
            </h3>
          )}
        </div>
        {data && (
          <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
            Updated {formatUpdatedTime(data.fetchedAt)}
            {data.cached ? ' (cached)' : ''}
          </div>
        )}
      </div>

      {loading && (
        <div className="py-6 text-center text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
          Loading live forecast for {place}...
        </div>
      )}

      {!loading && error && (
        <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#171612] text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75">
          {error}
        </div>
      )}

      {!loading && data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#D8C5A5]/50 dark:border-[#2f2b24]">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#F6F0E5] dark:bg-[#171612] flex items-center justify-center">
                <WeatherIcon code={data.current.weatherCode} className="w-6 h-6" />
              </div>
              <div>
                <div className="font-serif text-3xl font-bold leading-none">
                  {data.current.temperatureC}°C
                </div>
                <div className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 mt-1">
                  {data.current.conditionLabel} · Feels like {data.current.apparentTemperatureC}°C
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80">
              <span className="inline-flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                {data.current.relativeHumidityPct}% humidity
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#C5A46D]" />
                {data.current.windSpeedKmh} km/h wind
              </span>
            </div>
          </div>

          <div
            className={`grid gap-2.5 ${
              compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
            }`}
          >
            {(compact ? data.daily.slice(0, 4) : data.daily).map((day, idx) => (
              <div
                key={day.date}
                className="p-3 rounded-2xl bg-[#F6F0E5]/55 dark:bg-[#171612] border border-[#D8C5A5]/50 dark:border-[#2f2b24] flex flex-col items-center text-center gap-1"
              >
                <div className="text-[11px] font-semibold">{formatDayLabel(day.date, idx)}</div>
                <WeatherIcon code={day.weatherCode} className="w-4 h-4 my-0.5" />
                <div className="text-xs font-bold">
                  {day.tempMaxC}° / <span className="font-normal text-[#292722]/65 dark:text-[#F6F0E5]/65">{day.tempMinC}°</span>
                </div>
                {day.precipitationProbabilityMax !== null && (
                  <div className="text-[10px] text-sky-700 dark:text-sky-400">
                    {day.precipitationProbabilityMax}% rain
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65 flex flex-wrap items-center justify-between gap-2">
            <span>
              Weather data by{' '}
              <a
                href={data.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-[#C5A46D] font-medium"
              >
                Open-Meteo.com
              </a>{' '}
              (CC BY 4.0)
            </span>
            <span>Verify mountain or coastal advisories locally.</span>
          </div>
        </>
      )}
    </section>
  );
}
