import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, MapPin } from 'lucide-react';
import { RouteResult } from '../../types/route';

interface GeoResponse {
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
  cached: boolean;
}

interface InteractiveMapProps {
  place: string;
  title?: string;
  compact?: boolean;
  route?: RouteResult | null;
  focusPlace?: string | null;
  focusLabel?: string | null;
  onClearFocus?: () => void;
}

function createLuxuryMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'taverse-map-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#C5A46D;border:3px solid #18181B;box-shadow:0 3px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
      <div style="width:8px;height:8px;border-radius:9999px;background:#18181B;"></div>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function createFocusMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'taverse-map-focus-pin',
    html: `<div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
      <div style="position:absolute;inset:0;border-radius:9999px;background:rgba(197,164,109,0.28);border:2px solid #E3C996;"></div>
      <div style="width:16px;height:16px;border-radius:9999px;background:#10B981;border:3px solid #18181B;box-shadow:0 3px 12px rgba(16,185,129,0.45);"></div>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

function createOriginMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'taverse-map-origin-pin',
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:#F6F0E5;border:3px solid #18181B;box-shadow:0 2px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;">
      <div style="width:6px;height:6px;border-radius:9999px;background:#18181B;"></div>
    </div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -11],
  });
}

function buildPopupElement(label: string, subtitle?: string): HTMLDivElement {
  const popupContent = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = label;
  popupContent.appendChild(heading);
  if (subtitle) {
    const sub = document.createElement('div');
    sub.style.fontSize = '11px';
    sub.style.marginTop = '2px';
    sub.textContent = subtitle;
    popupContent.appendChild(sub);
  }
  return popupContent;
}

export function InteractiveMap({
  place,
  title,
  compact = false,
  route = null,
  focusPlace = null,
  focusLabel = null,
  onClearFocus,
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const focusMarkerRef = useRef<L.Marker | null>(null);

  const [geo, setGeo] = useState<GeoResponse | null>(null);
  const [focusGeo, setFocusGeo] = useState<GeoResponse | null>(null);
  const [focusStatus, setFocusStatus] = useState<'idle' | 'loading' | 'miss'>('idle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = place.trim();
    if (!trimmed) {
      setGeo(null);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/geo/search?q=${encodeURIComponent(trimmed)}`)
      .then(async (resp) => {
        const payload = (await resp.json().catch(() => ({}))) as GeoResponse & { error?: string };
        if (!resp.ok || typeof payload.latitude !== 'number' || typeof payload.longitude !== 'number') {
          throw new Error(payload.error || 'Map coordinates could not be loaded.');
        }
        return payload;
      })
      .then((payload) => {
        if (active) setGeo(payload);
      })
      .catch((err) => {
        if (active) {
          setGeo(null);
          setError(err instanceof Error ? err.message : 'Map location unavailable right now.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [place]);

  // Geocode focused itinerary stop when selected from Timeline
  useEffect(() => {
    const target = (focusPlace || '').trim();
    if (!target) {
      setFocusGeo(null);
      setFocusStatus('idle');
      return;
    }

    let active = true;
    setFocusStatus('loading');
    const query = place.trim() && !target.toLowerCase().includes(place.trim().toLowerCase())
      ? `${target}, ${place.trim()}`
      : target;

    const search = (q: string) =>
      fetch(`/api/geo/search?q=${encodeURIComponent(q)}`).then(async (resp) => {
        const payload = (await resp.json().catch(() => ({}))) as GeoResponse;
        if (!resp.ok || typeof payload.latitude !== 'number' || typeof payload.longitude !== 'number') {
          return null;
        }
        return payload;
      });

    search(query)
      .then((res) => res || (query !== target ? search(target) : null))
      .then((res) => {
        if (!active) return;
        if (res) {
          setFocusGeo(res);
          setFocusStatus('idle');
        } else {
          setFocusGeo(null);
          setFocusStatus('miss');
        }
      })
      .catch(() => {
        if (active) {
          setFocusGeo(null);
          setFocusStatus('miss');
        }
      });

    return () => {
      active = false;
    };
  }, [focusPlace, place]);

  useEffect(() => {
    if (!geo || !containerRef.current) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
      focusMarkerRef.current = null;
    }

    const map = L.map(containerRef.current, {
      center: [geo.latitude, geo.longitude],
      zoom: compact ? 11 : 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const hasRoute =
      route &&
      typeof route.origin?.latitude === 'number' &&
      typeof route.origin?.longitude === 'number' &&
      typeof route.destination?.latitude === 'number' &&
      typeof route.destination?.longitude === 'number';

    if (hasRoute) {
      const originLatLng: L.LatLngExpression = [route.origin.latitude, route.origin.longitude];
      const destLatLng: L.LatLngExpression = [route.destination.latitude, route.destination.longitude];

      L.marker(originLatLng, { icon: createOriginMarkerIcon() })
        .addTo(map)
        .bindPopup(
          buildPopupElement(
            `Start: ${route.origin.name}`,
            [route.origin.region, route.origin.country].filter(Boolean).join(', '),
          ),
        );

      L.marker(destLatLng, { icon: createLuxuryMarkerIcon() })
        .addTo(map)
        .bindPopup(
          buildPopupElement(
            `Destination: ${route.destination.name}`,
            [route.destination.region, route.destination.country].filter(Boolean).join(', '),
          ),
        );

      const linePoints: L.LatLngExpression[] =
        route.geometry.length >= 2
          ? route.geometry.map((pt) => [pt.lat, pt.lon] as [number, number])
          : [originLatLng, destLatLng];

      const polyline = L.polyline(linePoints, {
        color: '#C5A46D',
        weight: 4,
        opacity: 0.92,
      }).addTo(map);

      const bounds = polyline.getBounds().extend(originLatLng).extend(destLatLng);
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    } else {
      const popupContent = buildPopupElement(
        title || geo.name,
        [geo.region, geo.country].filter(Boolean).join(', '),
      );

      L.marker([geo.latitude, geo.longitude], { icon: createLuxuryMarkerIcon() })
        .addTo(map)
        .bindPopup(popupContent);
    }

    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      focusMarkerRef.current = null;
    };
  }, [geo, title, compact, route]);

  // Smoothly highlight focused itinerary stop without rebuilding the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (focusMarkerRef.current) {
      focusMarkerRef.current.remove();
      focusMarkerRef.current = null;
    }

    if (!focusGeo) return;

    const marker = L.marker([focusGeo.latitude, focusGeo.longitude], {
      icon: createFocusMarkerIcon(),
      zIndexOffset: 500,
    })
      .addTo(map)
      .bindPopup(
        buildPopupElement(
          focusLabel || focusPlace || focusGeo.name,
          [focusGeo.name, focusGeo.region].filter(Boolean).join(', '),
        ),
      );
    focusMarkerRef.current = marker;
    marker.openPopup();
    map.flyTo([focusGeo.latitude, focusGeo.longitude], Math.max(map.getZoom(), 13), {
      duration: 0.65,
    });
  }, [focusGeo, focusLabel, focusPlace]);

  if (!place.trim()) return null;

  const activeCoords = focusGeo || geo;
  const osmUrl = activeCoords
    ? `https://www.openstreetmap.org/?mlat=${activeCoords.latitude}&mlon=${activeCoords.longitude}#map=13/${activeCoords.latitude}/${activeCoords.longitude}`
    : '';

  return (
    <section
      className={`no-print bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 overflow-hidden ${
        compact ? 'p-4 space-y-3' : 'p-6 sm:p-8 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-[#C5A46D] shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8A6D3B] dark:text-[#D6AD65]">
              Interactive Map
            </div>
            {focusLabel || focusPlace ? (
              <div className="text-xs font-semibold text-[#18181B] dark:text-[#F3EFE8] truncate">
                {focusStatus === 'loading'
                  ? `Locating ${focusLabel || focusPlace}...`
                  : focusStatus === 'miss'
                    ? `${place} (stop pin approximate)`
                    : `Stop: ${focusLabel || focusPlace}`}
              </div>
            ) : route ? (
              <div className="text-xs font-semibold text-[#18181B] dark:text-[#F3EFE8] truncate tabular-nums">
                {route.origin.name} → {route.destination.name} ({route.distanceKm.toLocaleString('en-IN')} km)
              </div>
            ) : (
              geo && (
                <div className="text-xs font-semibold text-[#18181B] dark:text-[#F3EFE8] truncate">
                  {geo.name}
                  {geo.region ? `, ${geo.region}` : ''}
                  {geo.country ? ` · ${geo.country}` : ''}
                </div>
              )
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(focusPlace || focusLabel) && onClearFocus && (
            <button
              type="button"
              onClick={onClearFocus}
              className="text-[11px] font-semibold text-[#292722]/65 dark:text-[#F6F0E5]/65 hover:text-[#C5A46D] cursor-pointer"
            >
              Reset
            </button>
          )}
          {(route || activeCoords) && (
            <a
              href={route && !focusGeo ? route.osmDirectionsUrl : osmUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
            >
              <span>{route && !focusGeo ? 'Open Route' : 'Full Map'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>

      {loading && (
        <div
          className={`w-full rounded-2xl bg-[#F6F0E5]/70 dark:bg-white/[0.04] taverse-skeleton-shimmer flex items-center justify-center text-xs text-[#292722]/65 dark:text-[#F6F0E5]/60 ${
            compact ? 'h-56' : 'h-80'
          }`}
        >
          Loading map for {place}...
        </div>
      )}

      {!loading && error && (
        <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] text-xs text-[#292722]/75 dark:text-[#F6F0E5]/70">
          {error}
        </div>
      )}

      {!loading && geo && (
        <>
          <div
            ref={containerRef}
            className={`w-full rounded-2xl overflow-hidden border border-[#D8C5A5]/60 dark:border-[#D6AD65]/18 z-0 ${
              compact ? 'h-56' : 'h-80'
            }`}
          />
          <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/55 flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span>
              ©{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-[#C5A46D]"
              >
                OpenStreetMap
              </a>
            </span>
            <span>
              {activeCoords ? `${activeCoords.latitude.toFixed(3)}, ${activeCoords.longitude.toFixed(3)}` : ''}
            </span>
          </div>
        </>
      )}
    </section>
  );
}

