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
}

function createLuxuryMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'taverse-map-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#C5A46D;border:3px solid #292722;box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">
      <div style="width:8px;height:8px;border-radius:9999px;background:#292722;"></div>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function createOriginMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'taverse-map-origin-pin',
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:#F6F0E5;border:3px solid #292722;box-shadow:0 2px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;">
      <div style="width:6px;height:6px;border-radius:9999px;background:#292722;"></div>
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

export function InteractiveMap({ place, title, compact = false, route = null }: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const [geo, setGeo] = useState<GeoResponse | null>(null);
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

  useEffect(() => {
    if (!geo || !containerRef.current) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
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
        color: '#8A6D3B',
        weight: 4,
        opacity: 0.9,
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

    // Ensure proper layout after container mount
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
    };
  }, [geo, title, compact, route]);

  if (!place.trim()) return null;

  const osmUrl = geo
    ? `https://www.openstreetmap.org/?mlat=${geo.latitude}&mlon=${geo.longitude}#map=12/${geo.latitude}/${geo.longitude}`
    : '';

  return (
    <section
      className={`no-print bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#2f2b24] overflow-hidden ${
        compact ? 'p-4 space-y-3' : 'p-6 sm:p-8 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#C5A46D] shrink-0" />
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#C5A46D]">
              Interactive Map
            </div>
            {route ? (
              <div className="text-xs font-semibold">
                {route.origin.name} → {route.destination.name} ({route.distanceKm.toLocaleString('en-IN')} km)
              </div>
            ) : (
              geo && (
                <div className="text-xs font-semibold">
                  {geo.name}
                  {geo.region ? `, ${geo.region}` : ''}
                  {geo.country ? ` · ${geo.country}` : ''}
                </div>
              )
            )}
          </div>
        </div>

        {(route || geo) && (
          <a
            href={route ? route.osmDirectionsUrl : osmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8A6D3B] dark:text-[#C5A46D] hover:underline"
          >
            <span>{route ? 'Open Route' : 'Open Full Map'}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {loading && (
        <div
          className={`w-full rounded-2xl bg-[#F6F0E5]/70 dark:bg-[#171612] flex items-center justify-center text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 ${
            compact ? 'h-52' : 'h-80'
          }`}
        >
          Loading map for {place}...
        </div>
      )}

      {!loading && error && (
        <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#171612] text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75">
          {error}
        </div>
      )}

      {!loading && geo && (
        <>
          <div
            ref={containerRef}
            className={`w-full rounded-2xl overflow-hidden border border-[#D8C5A5]/60 dark:border-[#2f2b24] z-0 ${
              compact ? 'h-52' : 'h-80'
            }`}
          />
          <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65 flex flex-wrap items-center justify-between gap-2">
            <span>
              Map data ©{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-[#C5A46D]"
              >
                OpenStreetMap contributors
              </a>
            </span>
            <span>
              {geo.latitude.toFixed(3)}, {geo.longitude.toFixed(3)}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
