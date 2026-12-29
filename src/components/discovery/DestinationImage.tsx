import React, { useEffect, useMemo, useState } from 'react';
import { Compass } from 'lucide-react';
import {
  DEFAULT_DESTINATION_IMAGE_URL,
  sanitizeLiveImageUrl,
} from '../../lib/validation';

interface DestinationImageProps {
  src?: string;
  fallbackUrls?: string[];
  alt: string;
  className?: string;
  containerClassName?: string;
  loading?: 'lazy' | 'eager';
  sizes?: string;
  placeholderTitle?: string;
  placeholderSubtitle?: string;
  useDefaultFallback?: boolean;
}

/**
 * Resilient destination image component:
 * - Validates URLs safely (up to 1400 chars for live Unsplash/Pixabay/Wikimedia URLs)
 * - Shows a smooth shimmer skeleton until loaded
 * - Automatically cascades through fallbackUrls and DEFAULT_DESTINATION_IMAGE_URL on network/CDN errors
 * - Renders a clean branded placeholder if all image URLs fail
 */
export function DestinationImage({
  src,
  fallbackUrls = [],
  alt,
  className = 'w-full h-full object-cover',
  containerClassName = 'relative w-full h-full overflow-hidden',
  loading = 'lazy',
  sizes,
  placeholderTitle,
  placeholderSubtitle = 'Photo coming soon',
  useDefaultFallback = true,
}: DestinationImageProps) {
  const candidates = useMemo(() => {
    const rawList = [src, ...fallbackUrls];
    if (useDefaultFallback) {
      rawList.push(DEFAULT_DESTINATION_IMAGE_URL);
    }
    const cleanList: string[] = [];
    const seen = new Set<string>();
    for (const raw of rawList) {
      const safe = sanitizeLiveImageUrl(raw, '');
      if (safe && !seen.has(safe)) {
        seen.add(safe);
        cleanList.push(safe);
      }
    }
    return cleanList;
  }, [src, fallbackUrls, useDefaultFallback]);

  const candidatesKey = candidates.join('|');
  const [attemptIndex, setAttemptIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setAttemptIndex(0);
    setLoaded(false);
  }, [candidatesKey]);

  const activeUrl = attemptIndex < candidates.length ? candidates[attemptIndex] : '';

  const handleError = () => {
    if (attemptIndex + 1 < candidates.length) {
      setLoaded(false);
      setAttemptIndex((idx) => idx + 1);
    } else {
      setAttemptIndex(candidates.length);
      setLoaded(true);
    }
  };

  if (!activeUrl) {
    return (
      <div
        className={`${containerClassName} bg-gradient-to-br from-[#EFE6D5] via-[#E7D8BE] to-[#DFCCA8] dark:from-[#2C2820] dark:via-[#1F1D18] dark:to-[#171612] flex flex-col items-center justify-center gap-2 text-[#8A6D3B] dark:text-[#D6AD65] px-4 text-center`}
      >
        <Compass className="w-7 h-7 opacity-75" />
        {placeholderTitle && (
          <span className="font-serif text-base font-semibold text-[#292722] dark:text-[#F3EFE8] line-clamp-1">
            {placeholderTitle}
          </span>
        )}
        <span className="text-[11px] uppercase tracking-wider opacity-75">
          {placeholderSubtitle}
        </span>
      </div>
    );
  }

  return (
    <div className={containerClassName}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#EFE6D5] dark:bg-[#161411] taverse-skeleton-shimmer"
        />
      )}
      <img
        src={activeUrl}
        alt={alt}
        loading={loading}
        sizes={sizes}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={handleError}
        className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
