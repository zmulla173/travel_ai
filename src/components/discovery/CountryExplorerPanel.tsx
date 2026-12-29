import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Compass,
  ExternalLink,
  Globe,
  Landmark,
  Languages,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  fetchCountriesList,
  fetchCountryProfile,
} from '../../features/discovery/discoveryApi';
import {
  CountryDiscoveryProfile,
  CountrySummaryItem,
} from '../../types/discovery';
import { DestinationImage } from './DestinationImage';
import { PhotoCredit } from './PhotoCredit';

interface CountryExplorerPanelProps {
  onPlanTrip: (destinationName: string) => void;
  onDiscoverPlace: (placeQuery: string) => void;
}

const FEATURED_COUNTRY_CODES = ['IN', 'JP', 'FR', 'IT', 'TH', 'ID', 'CH', 'ES'];

export function CountryExplorerPanel({
  onPlanTrip,
  onDiscoverPlace,
}: CountryExplorerPanelProps) {
  const [countries, setCountries] = useState<CountrySummaryItem[]>([]);
  const [continents, setContinents] = useState<string[]>([]);
  const [listSource, setListSource] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContinent, setSelectedContinent] = useState('all');

  const [selectedProfile, setSelectedProfile] = useState<CountryDiscoveryProfile | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [activeCountryQuery, setActiveCountryQuery] = useState<string | null>(null);

  const loadDirectory = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const data = await fetchCountriesList();
      setCountries(data.countries || []);
      setContinents(data.continents || []);
      setListSource(data.sourceName || '');
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : 'Unable to load the country directory right now.',
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const openCountry = useCallback(async (countryNameOrCode: string) => {
    setActiveCountryQuery(countryNameOrCode);
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const profile = await fetchCountryProfile(countryNameOrCode);
      setSelectedProfile(profile);
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Unable to load country details right now.',
      );
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = countries.filter((c) => {
      if (selectedContinent !== 'all' && c.continent !== selectedContinent) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase() === q ||
        c.capital.toLowerCase().includes(q) ||
        c.continent.toLowerCase().includes(q)
      );
    });

    if (!q && selectedContinent === 'all') {
      // Float popular travel countries first while preserving full alphabetical list
      const featuredSet = new Set(FEATURED_COUNTRY_CODES);
      const featured = filtered.filter((c) => featuredSet.has(c.code));
      const rest = filtered.filter((c) => !featuredSet.has(c.code));
      return [...featured, ...rest];
    }
    return filtered;
  }, [countries, searchQuery, selectedContinent]);

  if (activeCountryQuery) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveCountryQuery(null);
              setSelectedProfile(null);
              setDetailError(null);
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#292722]/80 dark:text-[#F6F0E5]/80 hover:text-[#8A6D3B] dark:hover:text-[#F6D18A] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to all countries</span>
          </button>

          {selectedProfile && (
            <div className="flex flex-wrap items-center gap-2">
              {selectedProfile.capital && selectedProfile.capital !== 'Not listed' && (
                <button
                  type="button"
                  onClick={() =>
                    onDiscoverPlace(`${selectedProfile.capital}, ${selectedProfile.name}`)
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D] transition-colors"
                >
                  <Compass className="w-3.5 h-3.5 text-[#C5A46D]" />
                  <span>Explore {selectedProfile.capital}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onPlanTrip(selectedProfile.name)}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Plan Trip to {selectedProfile.name}</span>
              </button>
            </div>
          )}
        </div>

        {loadingDetail ? (
          <div className="space-y-6" aria-label="Loading country guide">
            <div className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-11 rounded-lg bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                <div className="space-y-2 flex-1">
                  <div className="h-6 w-48 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                  <div className="h-3.5 w-64 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                </div>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 rounded-2xl bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer"
                  />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[4/3] rounded-2xl bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer"
                />
              ))}
            </div>
          </div>
        ) : detailError ? (
          <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{detailError}</span>
            </div>
            <button
              type="button"
              onClick={() => void openCountry(activeCountryQuery)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#11100E]/86 border border-red-500/30 text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : selectedProfile ? (
          <div className="space-y-6">
            {/* Country Header Card */}
            <section className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {selectedProfile.flagUrl && (
                  <img
                    src={selectedProfile.flagUrl}
                    alt={`Flag of ${selectedProfile.name}`}
                    referrerPolicy="no-referrer"
                    className="w-20 h-14 object-cover rounded-xl border border-[#D8C5A5]/60 dark:border-[#D6AD65]/18 shadow-xs shrink-0"
                  />
                )}
                <div className="space-y-1">
                  <div className="text-xs uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65] font-semibold">
                    {[selectedProfile.continent, selectedProfile.region]
                      .filter((v, i, arr) => v && arr.indexOf(v) === i)
                      .join(' · ')}
                  </div>
                  <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#292722] dark:text-[#F3EFE8]">
                    {selectedProfile.name}
                  </h2>
                  {selectedProfile.officialName &&
                    selectedProfile.officialName !== selectedProfile.name && (
                      <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                        {selectedProfile.officialName}
                      </p>
                    )}
                </div>
              </div>

              {/* Essential Facts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60 flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-[#C5A46D]" />
                    <span>Capital City</span>
                  </div>
                  <div className="font-serif text-lg font-bold">
                    {selectedProfile.capital || 'Not listed'}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#C5A46D]" />
                    <span>Population</span>
                  </div>
                  <div className="font-serif text-lg font-bold tabular-nums">
                    {selectedProfile.population
                      ? selectedProfile.population.toLocaleString('en-US')
                      : 'Not listed'}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60 flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5 text-[#C5A46D]" />
                    <span>Official Languages</span>
                  </div>
                  <div className="text-sm font-semibold">
                    {selectedProfile.officialLanguages.length > 0
                      ? selectedProfile.officialLanguages.join(', ')
                      : 'Check official portal'}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60 flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-[#C5A46D]" />
                    <span>Currency</span>
                  </div>
                  <div className="text-sm font-semibold">
                    {selectedProfile.currencies.length > 0
                      ? selectedProfile.currencies.join(', ')
                      : 'Not listed'}
                  </div>
                </div>
              </div>
            </section>

            {/* Real Country Photographs */}
            {selectedProfile.photos.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-xl font-bold">
                    Photographs of {selectedProfile.name}
                  </h3>
                  <span className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                    Real destination photography with attribution
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {selectedProfile.photos.slice(0, 6).map((photo) => (
                    <div
                      key={photo.id}
                      className="group rounded-2xl overflow-hidden bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 flex flex-col"
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-[#EFE6D5] dark:bg-[#161411]">
                        <DestinationImage
                          src={photo.imageUrl}
                          fallbackUrls={[photo.thumbUrl]}
                          alt={`${selectedProfile.name} — ${photo.title}`}
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                          placeholderTitle={selectedProfile.name}
                        />
                      </div>
                      <div className="p-3 space-y-1">
                        <div className="text-xs font-medium line-clamp-1">{photo.title}</div>
                        <PhotoCredit
                          destination={{
                            imageUrl: photo.imageUrl,
                            imageAuthor: photo.author,
                            imageLicense: photo.license,
                            imageLicenseUrl: photo.licenseUrl,
                            imageSourcePage: photo.sourcePage,
                            imageProvider: photo.provider,
                          }}
                          variant="subtle"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Overview, History, Culture, Food, Best Time & Facts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-3">
                <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#C5A46D]" />
                  <span>Overview &amp; History</span>
                </h3>
                <p className="text-sm leading-relaxed text-[#292722]/85 dark:text-[#F6F0E5]/85">
                  {selectedProfile.overview}
                </p>
                {selectedProfile.history && (
                  <div className="pt-3 border-t border-[#D8C5A5]/45 dark:border-[#D6AD65]/16">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65] mb-1.5">
                      Historical Context
                    </h4>
                    <p className="text-sm leading-relaxed text-[#292722]/80 dark:text-[#F6F0E5]/80">
                      {selectedProfile.history}
                    </p>
                  </div>
                )}
              </section>

              <section className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-3">
                <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#C5A46D]" />
                  <span>Culture &amp; Traditions</span>
                </h3>
                <p className="text-sm leading-relaxed text-[#292722]/85 dark:text-[#F6F0E5]/85">
                  {selectedProfile.cultureAndTraditions ||
                    'Cultural etiquette details are not listed in the current open-data extract; check the linked Wikivoyage guide below.'}
                </p>
                {selectedProfile.bestTimeToVisit && (
                  <div className="pt-3 border-t border-[#D8C5A5]/45 dark:border-[#D6AD65]/16">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65] mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Best Time to Visit &amp; Climate</span>
                    </h4>
                    <p className="text-sm leading-relaxed text-[#292722]/80 dark:text-[#F6F0E5]/80">
                      {selectedProfile.bestTimeToVisit}
                    </p>
                  </div>
                )}
              </section>

              <section className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-3">
                <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-[#C5A46D]" />
                  <span>Famous Foods &amp; Cuisine</span>
                </h3>
                {selectedProfile.foodNotes ? (
                  <>
                    <p className="text-sm leading-relaxed text-[#292722]/85 dark:text-[#F6F0E5]/85">
                      {selectedProfile.foodNotes}
                    </p>
                    {selectedProfile.famousFoods.length > 0 && (
                      <ul className="list-disc pl-5 text-xs space-y-1 text-[#292722]/75 dark:text-[#F6F0E5]/75">
                        {selectedProfile.famousFoods.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-[#292722]/65 dark:text-[#F6F0E5]/65">
                    Regional cuisine highlights are available on the linked Wikivoyage page below.
                  </p>
                )}
              </section>

              <section className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-6 space-y-3">
                <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#C5A46D]" />
                  <span>Verified Highlights &amp; Interesting Facts</span>
                </h3>
                {selectedProfile.interestingFacts.length > 0 ? (
                  <ul className="list-disc pl-5 text-sm space-y-1.5 text-[#292722]/85 dark:text-[#F6F0E5]/85">
                    {selectedProfile.interestingFacts.map((fact, idx) => (
                      <li key={idx}>{fact}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[#292722]/65 dark:text-[#F6F0E5]/65">
                    No additional structured facts available for this country.
                  </p>
                )}
              </section>
            </div>

            {/* Source Attributions */}
            <div className="rounded-2xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 p-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[#292722]/70 dark:text-[#F6F0E5]/70">
              <span className="font-semibold text-[#8A6D3B] dark:text-[#D6AD65]">
                Verified Open Data Sources:
              </span>
              {selectedProfile.attributions.map((attr) => (
                <a
                  key={attr.name}
                  href={attr.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline decoration-[#8A6D3B]/40 hover:text-[#8A6D3B] dark:hover:text-[#F6D18A]"
                >
                  <span>
                    {attr.name} ({attr.license})
                  </span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search & Continent Filter */}
      <div className="bg-white dark:bg-[#161411] rounded-2xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16">
            <Search className="w-4 h-4 text-[#C5A46D] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search any country, capital, or ISO code (e.g. India, Japan, Italy)..."
              aria-label="Search countries"
              className="w-full bg-transparent text-sm focus:outline-none placeholder:text-[#292722]/45 dark:placeholder:text-[#F6F0E5]/45"
            />
          </div>

          <select
            aria-label="Filter countries by continent"
            value={selectedContinent}
            onChange={(e) => setSelectedContinent(e.target.value)}
            className="sm:col-span-4 px-3 py-2.5 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
          >
            <option value="all">All Continents ({countries.length})</option>
            {continents.map((cont) => (
              <option key={cont} value={cont}>
                {cont}
              </option>
            ))}
          </select>
        </div>
        {listSource && (
          <div className="mt-2.5 text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
            Country facts via {listSource} · History, culture, food &amp; travel insights via Wikipedia &amp; Wikivoyage
          </div>
        )}
      </div>

      {listError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{listError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDirectory()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#11100E]/86 border border-red-500/30 font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loadingList ? (
        <div
          aria-label="Loading countries"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 p-4 space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-8 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-4 w-32 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                  <div className="h-3 w-20 rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
                </div>
              </div>
              <div className="h-3 w-full rounded bg-[#F4F3EF] dark:bg-[#161411] taverse-skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : filteredCountries.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-10 text-center space-y-3">
          <Globe className="w-8 h-8 text-[#C5A46D] mx-auto" />
          <h3 className="font-serif text-xl font-bold">No matching countries found</h3>
          <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
            Try another country name, capital city, or reset the continent filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCountries.slice(0, 60).map((country) => (
            <button
              key={country.code}
              type="button"
              onClick={() => void openCountry(country.name)}
              className="text-left rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 p-4 hover:border-[#C5A46D] hover:shadow-sm transition-all flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                {country.flagUrl ? (
                  <img
                    src={country.flagUrl}
                    alt={`${country.name} flag`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-12 h-8 object-cover rounded-md border border-[#D8C5A5]/50 dark:border-[#D6AD65]/18 shrink-0 mt-0.5"
                  />
                ) : (
                  <div className="w-12 h-8 rounded-md bg-[#F6F0E5] dark:bg-[#161411] flex items-center justify-center text-[10px] font-bold">
                    {country.code}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65] font-semibold">
                    {country.continent}
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#292722] dark:text-[#F3EFE8] truncate">
                    {country.name}
                  </h3>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D8C5A5]/40 dark:border-[#D6AD65]/16 text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75">
                <span className="truncate">Capital: {country.capital}</span>
                <span className="shrink-0 font-semibold text-[#8A6D3B] dark:text-[#D6AD65]">
                  Explore →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
