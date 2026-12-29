import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { trackUnsplashPhotosOnce } from '../../features/discovery/discoveryApi';
import { DestinationImage } from '../discovery/DestinationImage';
import { DestinationImageProvider } from '../../types/destination';

export interface SelectedPhotoPayload {
  imageUrl: string;
  imageCredits: string;
  imageAuthor: string;
  imageLicense: string;
  imageLicenseUrl: string;
  imageSourcePage: string;
  imageProvider: DestinationImageProvider;
}

type SearchMode = 'auto' | 'wikimedia' | 'pixabay' | 'unsplash';

interface PhotoResultItem {
  id: string;
  provider: 'wikimedia' | 'pixabay' | 'unsplash';
  imageUrl: string;
  thumbUrl: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourcePage: string;
  creditText: string;
  width: number;
  height: number;
  downloadLocation?: string;
  ephemeralUrl?: boolean;
}

interface PhotoSearchApiResponse {
  query: string;
  providerRequested: SearchMode;
  providersUsed: string[];
  providersAvailable: {
    wikimedia: boolean;
    pixabay: boolean;
    unsplash: boolean;
  };
  results: PhotoResultItem[];
  notice?: string;
  error?: string;
}

interface PhotoPickerModalProps {
  open: boolean;
  initialQuery: string;
  placeName: string;
  onClose: () => void;
  onSelect: (photo: SelectedPhotoPayload) => void;
}

export function PhotoPickerModal({
  open,
  initialQuery,
  placeName,
  onClose,
  onSelect,
}: PhotoPickerModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [provider, setProvider] = useState<SearchMode>('auto');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [results, setResults] = useState<PhotoResultItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [availability, setAvailability] = useState({
    wikimedia: true,
    pixabay: false,
    unsplash: false,
  });

  const runSearch = async (searchText: string, selectedProvider: SearchMode) => {
    const trimmed = searchText.trim();
    if (!trimmed) {
      setError('Enter a search term such as "Hampi Karnataka".');
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    setHasSearched(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setError('Please sign in again with your admin account to search photos.');
        return;
      }
      const params = new URLSearchParams({
        q: trimmed,
        provider: selectedProvider,
      });
      const resp = await fetch(`/api/admin/photos/search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await resp.json()) as PhotoSearchApiResponse;
      if (!resp.ok) {
        setError(data.error || 'Photo search failed.');
        setResults([]);
        return;
      }
      setResults(Array.isArray(data.results) ? data.results : []);
      if (data.providersAvailable) {
        setAvailability(data.providersAvailable);
      }
      if (data.notice) {
        setNotice(data.notice);
      }
    } catch {
      setError('Unable to reach photo search right now. Please try again.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setProvider('auto');
    setError(null);
    setNotice(null);
    setResults([]);
    setHasSearched(false);
    if (initialQuery.trim()) {
      void runSearch(initialQuery, 'auto');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialQuery]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Find photo for ${placeName || 'destination'}`}
      className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 max-w-4xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="font-serif text-2xl font-bold">
              Find photo{placeName ? `: ${placeName}` : ''}
            </h3>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-0.5">
              Searches Wikimedia Commons first (free, no API key), with optional Pixabay and Unsplash backups if configured. Author, licence, and source page are saved automatically for display credit. No AI-generated photos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo picker"
            className="p-1.5 rounded-lg hover:bg-[#D8C5A5]/25"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query, provider);
          }}
          className="flex flex-col sm:flex-row gap-2 shrink-0"
        >
          <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16">
            <Search className="w-4 h-4 text-[#C5A46D] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Virupaksha Temple Hampi Karnataka"
              className="w-full bg-transparent text-sm focus:outline-none"
            />
          </div>
          <select
            aria-label="Photo provider"
            value={provider}
            onChange={(e) => {
              const next = e.target.value as SearchMode;
              setProvider(next);
              if (query.trim()) {
                void runSearch(query, next);
              }
            }}
            className="px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
          >
            <option value="auto">Auto (Wikimedia Commons first)</option>
            <option value="wikimedia">Wikimedia Commons (free, no key)</option>
            <option value="pixabay">
              Pixabay {availability.pixabay ? '(optional)' : '(optional · key not set)'}
            </option>
            <option value="unsplash">
              Unsplash {availability.unsplash ? '(optional)' : '(optional · key not set)'}
            </option>
          </select>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Search</span>
          </button>
        </form>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 shrink-0">
            {notice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto pr-1">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 py-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 overflow-hidden"
                >
                  <div className="aspect-[4/3] bg-[#F6F0E5] dark:bg-[#11100E]/86 animate-pulse" />
                  <div className="p-3 space-y-2">
                    <div className="h-3 w-3/4 rounded bg-[#F6F0E5] dark:bg-[#11100E]/86 animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-[#F6F0E5] dark:bg-[#11100E]/86 animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-[#292722]/70 dark:text-[#F6F0E5]/70">
              <ImageIcon className="w-8 h-8 mx-auto text-[#C5A46D]" />
              <p className="text-sm font-medium">
                {hasSearched
                  ? 'No matching photos found for that search.'
                  : 'Enter a destination name to search licensed photos.'}
              </p>
              <p className="text-xs">
                Try broader terms (for example, the monument or district name).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 py-2">
              {results.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 bg-[#F6F0E5]/40 dark:bg-[#11100E]/86 overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#EFE6D5] dark:bg-[#161411] relative overflow-hidden">
                    <DestinationImage
                      src={item.thumbUrl}
                      fallbackUrls={[item.imageUrl]}
                      alt={item.title}
                      className="w-full h-full object-cover"
                      placeholderTitle={item.title}
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-medium capitalize">
                      {item.provider}
                    </span>
                    {item.ephemeralUrl && (
                      <span
                        title="Pixabay image URLs refresh every 24h; live pages auto-refresh them"
                        className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-amber-900/80 text-amber-100 text-[10px] font-medium"
                      >
                        24h CDN URL
                      </span>
                    )}
                  </div>
                  <div className="p-3 flex flex-col flex-1 justify-between gap-2 text-[11px]">
                    <div className="space-y-1">
                      <div className="font-semibold line-clamp-1" title={item.title}>
                        {item.title}
                      </div>
                      <div className="text-[#292722]/70 dark:text-[#F6F0E5]/70 line-clamp-1">
                        Author: {item.author}
                      </div>
                      <div className="text-[#292722]/70 dark:text-[#F6F0E5]/70 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {item.licenseUrl ? (
                          <a
                            href={item.licenseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-[#8A6D3B] dark:hover:text-[#F6D18A]"
                          >
                            {item.license}
                          </a>
                        ) : (
                          <span>{item.license}</span>
                        )}
                        {item.sourcePage && (
                          <a
                            href={item.sourcePage}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 underline hover:text-[#8A6D3B] dark:hover:text-[#F6D18A]"
                          >
                            <span>Source</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.provider === 'unsplash' && item.downloadLocation) {
                          trackUnsplashPhotosOnce([
                            {
                              ...item,
                              downloadLocation: item.downloadLocation,
                            },
                          ]);
                        }
                        onSelect({
                          imageUrl: item.imageUrl,
                          imageCredits: item.creditText,
                          imageAuthor: item.author,
                          imageLicense: item.license,
                          imageLicenseUrl: item.licenseUrl,
                          imageSourcePage: item.sourcePage,
                          imageProvider: item.provider,
                        });
                      }}
                      className="w-full py-1.5 rounded-lg bg-[#C5A46D] text-[#171612] font-semibold hover:bg-[#b08f5a] transition-colors"
                    >
                      Use this photo
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
