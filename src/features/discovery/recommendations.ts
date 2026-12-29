import {
  TRAVEL_INTEREST_OPTIONS,
  UserFavorite,
  UserMemory,
} from '../../types/account';
import {
  DESTINATION_CATEGORY_OPTIONS,
  Destination,
  DestinationCategory,
  DestinationRecommendation,
} from '../../types/destination';

export interface RecommendationActivityContext {
  interests?: string[];
  viewedSlugs?: string[];
  visitedSlugs?: string[];
  historyEnabled?: boolean;
}

function categoryLabel(key: DestinationCategory): string {
  return DESTINATION_CATEGORY_OPTIONS.find((c) => c.key === key)?.label || key;
}

function destinationSearchText(dest: Destination): string {
  return [
    dest.name,
    dest.category || '',
    dest.district || '',
    dest.stateOrRegion,
    dest.tagline,
    dest.overview,
    ...(dest.interestTags || []),
    ...dest.categories,
    ...dest.highlights,
  ]
    .join(' ')
    .toLowerCase();
}

function isNearbyMatch(source: Destination, candidate: Destination): boolean {
  const candidateName = candidate.name.toLowerCase();
  const sourceName = source.name.toLowerCase();
  const sourceNearby = (source.nearbyPlaces || []).map((n) => n.toLowerCase());
  const candidateNearby = (candidate.nearbyPlaces || []).map((n) => n.toLowerCase());
  if (sourceNearby.some((n) => n.includes(candidateName) || candidateName.includes(n))) return true;
  if (candidateNearby.some((n) => n.includes(sourceName) || sourceName.includes(n))) return true;
  if (
    source.district &&
    candidate.district &&
    source.district.toLowerCase() === candidate.district.toLowerCase()
  ) {
    return true;
  }
  return false;
}

/**
 * Deterministic Stage F recommendation engine.
 *
 * Priority order:
 *   1. User-selected picture interests
 *   2. Saved places (similar category or nearby)
 *   3. Recently viewed places (when historyEnabled is true)
 *   4. Saved travel memory keywords (when memoryEnabled is true)
 *   5. Editorial fallback (featured / Editor's Pick)
 *
 * Excludes visited and already-saved places, enforces category/district variety,
 * and attaches a short plain-English "why this" reason to every recommendation.
 */
export function computeRecommendations(
  destinations: Destination[],
  favorites: UserFavorite[],
  memoryNotes: UserMemory[],
  memoryEnabled: boolean,
  activity?: RecommendationActivityContext,
): DestinationRecommendation[] {
  const favSlugs = new Set(favorites.map((f) => f.destinationSlug));
  const favNameLookup = favorites.map((f) => f.destinationName.toLowerCase());
  const visitedSet = new Set((activity?.visitedSlugs || []).map((s) => s.toLowerCase()));
  const selectedInterests = (activity?.interests || []).map((s) => s.toLowerCase());
  const historyEnabled = activity?.historyEnabled !== false;
  const viewedSlugs = historyEnabled ? (activity?.viewedSlugs || []) : [];

  const destBySlug = new Map<string, Destination>();
  for (const d of destinations) {
    destBySlug.set(d.slug.toLowerCase(), d);
  }

  const favDestinations = destinations.filter(
    (d) =>
      favSlugs.has(d.slug) ||
      favNameLookup.some((fn) => fn.includes(d.name.toLowerCase())),
  );
  const viewedDestinations = viewedSlugs
    .map((slug) => destBySlug.get(slug.toLowerCase()))
    .filter((d): d is Destination => Boolean(d));

  // Preferred categories from saved destinations
  const favCategoryCounts = new Map<DestinationCategory, { count: number; fromName: string }>();
  for (const dest of favDestinations) {
    for (const cat of dest.categories) {
      const existing = favCategoryCounts.get(cat);
      if (existing) {
        favCategoryCounts.set(cat, { count: existing.count + 1, fromName: existing.fromName });
      } else {
        favCategoryCounts.set(cat, { count: 1, fromName: dest.name });
      }
    }
  }

  // Categories from recently viewed destinations
  const viewedCategoryMap = new Map<DestinationCategory, string>();
  for (const dest of viewedDestinations) {
    for (const cat of dest.categories) {
      if (!viewedCategoryMap.has(cat)) {
        viewedCategoryMap.set(cat, dest.name);
      }
    }
  }

  const memoryText = memoryEnabled
    ? memoryNotes.map((m) => `${m.category} ${m.key} ${m.value}`).join(' ').toLowerCase()
    : '';

  const scored: Array<DestinationRecommendation & { primaryBucket: string }> = [];

  for (const dest of destinations) {
    const slugLower = dest.slug.toLowerCase();
    // Always exclude visited and already-saved places so users discover new ones
    if (visitedSet.has(slugLower)) continue;
    if (
      favSlugs.has(dest.slug) ||
      favNameLookup.some((fn) => fn.includes(dest.name.toLowerCase()))
    ) {
      continue;
    }

    const haystack = destinationSearchText(dest);
    let score = 0;
    const reasons: string[] = [];

    // 1. Selected picture interests (highest priority)
    if (selectedInterests.length > 0) {
      let matchedLabels: string[] = [];
      for (const interestKey of selectedInterests) {
        const option = TRAVEL_INTEREST_OPTIONS.find((opt) => opt.key === interestKey);
        if (!option) continue;
        const hits = option.keywords.some((kw) => haystack.includes(kw));
        if (hits) {
          score += 6;
          matchedLabels.push(option.label.replace(/\s*&.*$/, ''));
        }
      }
      if (matchedLabels.length > 0) {
        reasons.push(`Matches your interest in ${matchedLabels.slice(0, 2).join(' & ')}`);
      }
    }

    // 2. Saved destinations (similar category or nearby)
    let matchedSaved = false;
    for (const savedDest of favDestinations) {
      if (isNearbyMatch(savedDest, dest)) {
        score += 4.5;
        reasons.push(`Near your saved ${savedDest.name}`);
        matchedSaved = true;
        break;
      }
    }
    if (!matchedSaved) {
      for (const cat of dest.categories) {
        const hit = favCategoryCounts.get(cat);
        if (hit) {
          score += 3 * hit.count;
          reasons.push(`Similar to saved ${hit.fromName}`);
          break;
        }
      }
    }

    // 3. Viewed places (only when historyEnabled is true)
    if (viewedDestinations.length > 0) {
      let matchedViewed = false;
      for (const vDest of viewedDestinations) {
        if (vDest.slug === dest.slug) continue;
        if (isNearbyMatch(vDest, dest)) {
          score += 2.5;
          reasons.push(`Near ${vDest.name} you viewed`);
          matchedViewed = true;
          break;
        }
      }
      if (!matchedViewed) {
        for (const cat of dest.categories) {
          const fromName = viewedCategoryMap.get(cat);
          if (fromName && fromName !== dest.name) {
            score += 2;
            reasons.push(`Because you viewed ${fromName}`);
            break;
          }
        }
      }
    }

    // 4. Saved travel memory keywords (when enabled)
    if (memoryText) {
      if (memoryText.includes('budget') && dest.budgetLevel === 'budget') {
        score += 2;
        reasons.push('Fits your budget preference');
      } else if (memoryText.includes('luxury') && dest.budgetLevel === 'luxury') {
        score += 2;
        reasons.push('Fits your calm luxury style');
      } else {
        for (const opt of TRAVEL_INTEREST_OPTIONS) {
          if (
            opt.keywords.some((w) => memoryText.includes(w)) &&
            opt.keywords.some((w) => haystack.includes(w))
          ) {
            score += 2.5;
            reasons.push(`Matches your ${opt.label.toLowerCase()} note`);
            break;
          }
        }
      }
    }

    // 5. Editorial fallback
    if (dest.editorsPick) {
      score += 1.5;
      if (reasons.length === 0) {
        const season = dest.bestTime || dest.bestMonths.slice(0, 3).join(', ');
        reasons.push(season ? `Editor's Pick · Best ${season}` : "Editor's Pick");
      }
    } else if (dest.featured) {
      score += 1;
      if (reasons.length === 0) {
        reasons.push(
          dest.category
            ? `Featured ${dest.category.toLowerCase()} guide`
            : 'Featured Karnataka guide',
        );
      }
    } else if (score === 0) {
      // Allow unvisited approved places to surface gently with variety
      score = 0.25;
      reasons.push(
        dest.district
          ? `Explore ${dest.district}`
          : dest.categories[0]
            ? categoryLabel(dest.categories[0])
            : 'Approved guide',
      );
    }

    const primaryBucket = (dest.category || dest.categories[0] || dest.district || 'other').toLowerCase();
    scored.push({
      destination: dest,
      reason: reasons.slice(0, 2).join(' · '),
      score,
      primaryBucket,
    });
  }

  // Sort by score descending, then pick up to 6 with category variety (max 1 per bucket on first pass)
  scored.sort((a, b) => b.score - a.score || a.destination.name.localeCompare(b.destination.name));

  const picked: DestinationRecommendation[] = [];
  const bucketCounts = new Map<string, number>();

  for (const item of scored) {
    if (picked.length >= 6) break;
    const used = bucketCounts.get(item.primaryBucket) || 0;
    if (used >= 1) continue;
    bucketCounts.set(item.primaryBucket, used + 1);
    picked.push({ destination: item.destination, reason: item.reason, score: item.score });
  }

  // Backfill if fewer than 6 distinct buckets exist
  if (picked.length < 6) {
    const pickedSlugs = new Set(picked.map((p) => p.destination.slug));
    for (const item of scored) {
      if (picked.length >= 6) break;
      if (pickedSlugs.has(item.destination.slug)) continue;
      pickedSlugs.add(item.destination.slug);
      picked.push({ destination: item.destination, reason: item.reason, score: item.score });
    }
  }

  return picked;
}
