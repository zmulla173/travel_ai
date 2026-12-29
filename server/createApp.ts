import express, { type NextFunction, type Request, type Response } from 'express';
import { getClientIp, isAdminCaller, resolveCallerIdentity } from './auth/verifyToken.ts';
import {
  getAIProvider,
  type ProviderChatMessage,
  type StructuredDayDraft,
  type TripPlanInputForAI,
} from './providers/ai/geminiProvider.ts';
import { getExchangeRates } from './providers/currency/exchangeRateProvider.ts';
import { getWeatherForPlace } from './providers/weather/openMeteoProvider.ts';
import { geocodePlace } from './providers/maps/geocodingProvider.ts';
import {
  getRouteBetweenPlaces,
  RouteError,
  type RouteProfile,
} from './providers/routes/osrmProvider.ts';
import {
  clearKnowledgeCache,
  getApprovedKnowledgeSummary,
  getKnowledgeCacheStatus,
} from './providers/rag/knowledgeRetriever.ts';
import { retrieveGroundedContext } from './providers/rag/groundedRetriever.ts';
import { buildGreetingReply, detectPureGreeting } from './providers/rag/greetings.ts';
import {
  KB_MISSING_REFUSAL,
  OFF_TOPIC_REFUSAL,
  evaluateAssistantRequest,
  findRecentApprovedPlaceContext,
  normalizeAssistantInput,
  sanitizeConversationHistory,
  validateModelResponse,
} from './providers/rag/assistantPolicy.ts';
import { composeDirectKbAnswer } from './providers/rag/directKbComposer.ts';
import {
  deletePineconeVectorsById,
  describePineconeIndexStats,
  getPineconeConfigState,
  getPineconeLastSync,
  isValidPineconeDocId,
  isValidPineconeDocType,
  makeVectorId,
  resyncAllApprovedToPinecone,
  searchPineconeVectors,
  syncSingleDocToPinecone,
} from './providers/pinecone/pineconeClient.ts';
import {
  getPhotoProvidersAvailability,
  searchDestinationPhotos,
  searchPlacePhotos,
  trackUnsplashDownload,
  type PhotoSearchMode,
} from './providers/photos/photoSearchProvider.ts';
import { getVibeQuizPhotos } from './providers/photos/vibePhotosProvider.ts';
import { getKarnatakaDestinationPhotos } from './providers/photos/karnatakaDestinationPhotos.ts';
import {
  getCountryDiscoveryProfile,
  listCountries,
} from './providers/discovery/countryDiscoveryProvider.ts';
import { getPlaceDiscoveryProfile } from './providers/discovery/placeDiscoveryProvider.ts';
import {
  getTokenUsageSummary,
  getUsageSnapshot,
  recordTokenUsage,
  refundItineraryQuota,
  refundMessageQuota,
  tryConsumeItineraryQuota,
  tryConsumeMessageQuota,
  tryConsumePublicApiQuota,
} from './rateLimits/usageLimiter.ts';
import {
  getRecentMonitoringErrors,
  recordMonitoringError,
  scrubServerLog,
} from './monitoring/errorStore.ts';

const ALLOWED_LANGUAGES = new Set(['auto', 'en', 'hi', 'ta', 'kn', 'te', 'bn', 'mr']);
const ALLOWED_CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'JPY']);
const ALLOWED_SLOTS = new Set(['morning', 'afternoon', 'evening', 'food', 'transport']);
const ALLOWED_CATEGORIES = new Set([
  'stay',
  'food',
  'localTransport',
  'intercityTransport',
  'activities',
  'attractions',
  'shopping',
  'other',
]);
const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_ITEMS = 16;
const MAX_HISTORY_CONTENT_LENGTH = 4000;
const MAX_DAYS = 14;
const MAX_ACTIVITIES_PER_DAY = 12;

interface ChatStreamRequestBody {
  message?: unknown;
  history?: unknown;
  language?: unknown;
  currency?: unknown;
  memoryNotes?: unknown;
  guestSessionId?: unknown;
}

function makeSafeId(prefix: string, index: number): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${index}-${rand}`;
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function clampNonNegativeNumber(value: unknown, max: number, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.min(num, max);
}

function sanitizeTripInput(raw: Record<string, unknown>): {
  input?: TripPlanInputForAI;
  error?: string;
} {
  const destination = clampString(raw.destination, 120);
  if (!destination) {
    return { error: 'Please enter a destination.' };
  }

  const durationDays = Math.round(clampNonNegativeNumber(raw.durationDays, MAX_DAYS, 0));
  if (durationDays < 1 || durationDays > MAX_DAYS) {
    return { error: `Trip duration must be between 1 and ${MAX_DAYS} days.` };
  }

  const travellers = Math.round(clampNonNegativeNumber(raw.travellers, 20, 0));
  if (travellers < 1 || travellers > 20) {
    return { error: 'Travellers must be between 1 and 20.' };
  }

  const currency =
    typeof raw.currency === 'string' && ALLOWED_CURRENCIES.has(raw.currency)
      ? raw.currency
      : 'INR';
  const language =
    typeof raw.language === 'string' && ALLOWED_LANGUAGES.has(raw.language)
      ? raw.language
      : 'en';

  const budgetRaw = raw.budgetAmount;
  const budgetAmount =
    budgetRaw !== undefined && budgetRaw !== null && budgetRaw !== ''
      ? Math.round(clampNonNegativeNumber(budgetRaw, 100000000, 0))
      : undefined;

  return {
    input: {
      origin: clampString(raw.origin, 120) || undefined,
      destination,
      startDate: clampString(raw.startDate, 32) || undefined,
      durationDays,
      travellers,
      budgetAmount: budgetAmount && budgetAmount > 0 ? budgetAmount : undefined,
      currency,
      interests: clampString(raw.interests, 240) || undefined,
      transport: clampString(raw.transport, 80) || undefined,
      stayStyle: clampString(raw.stayStyle, 80) || undefined,
      pace: clampString(raw.pace, 60) || undefined,
      specialNeeds: clampString(raw.specialNeeds, 240) || undefined,
      language,
    },
  };
}

function normalizeDayDraft(raw: StructuredDayDraft, fallbackDayNumber: number) {
  const dayNumber = Math.max(
    1,
    Math.min(
      MAX_DAYS,
      Math.round(clampNonNegativeNumber(raw?.dayNumber, MAX_DAYS, fallbackDayNumber)) ||
        fallbackDayNumber,
    ),
  );
  const rawActivities = Array.isArray(raw?.activities)
    ? raw.activities.slice(0, MAX_ACTIVITIES_PER_DAY)
    : [];
  const activities = rawActivities.map((act, idx) => {
    const slot = ALLOWED_SLOTS.has(act?.slot) ? act.slot : 'morning';
    const category = ALLOWED_CATEGORIES.has(act?.category) ? act.category : 'other';
    return {
      id: makeSafeId(`d${dayNumber}-a`, idx + 1),
      slot,
      title: clampString(act?.title, 120, 'Planned activity'),
      place: clampString(act?.place, 120, 'Local area'),
      durationMinutes: Math.round(clampNonNegativeNumber(act?.durationMinutes, 1440, 60)),
      distanceKm: Math.round(clampNonNegativeNumber(act?.distanceKm, 5000, 0) * 10) / 10,
      estimatedCost: Math.round(clampNonNegativeNumber(act?.estimatedCost, 50000000, 0)),
      category,
      // AI outputs are strictly labeled estimated — never verified
      costType: 'estimated' as const,
      source: clampString(act?.source, 160, 'General planning estimate — verify locally'),
      tips: clampString(act?.tips, 300, ''),
    };
  });

  return {
    dayNumber,
    title: clampString(raw?.title, 120, `Day ${dayNumber}`),
    summary: clampString(raw?.summary, 400, ''),
    activities,
  };
}

function sanitizeIncomingDays(raw: unknown): StructuredDayDraft[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_DAYS).map((day, idx) => {
    const d = (day || {}) as Record<string, unknown>;
    const rawActs = Array.isArray(d.activities) ? d.activities.slice(0, MAX_ACTIVITIES_PER_DAY) : [];
    return {
      dayNumber: Math.max(
        1,
        Math.min(MAX_DAYS, Math.round(clampNonNegativeNumber(d.dayNumber, MAX_DAYS, idx + 1)) || idx + 1),
      ),
      title: clampString(d.title, 120, `Day ${idx + 1}`),
      summary: clampString(d.summary, 400, ''),
      activities: rawActs.map((act) => {
        const a = (act || {}) as Record<string, unknown>;
        return {
          slot: (ALLOWED_SLOTS.has(String(a.slot))
            ? String(a.slot)
            : 'morning') as StructuredDayDraft['activities'][number]['slot'],
          title: clampString(a.title, 120, 'Activity'),
          place: clampString(a.place, 120, 'Local area'),
          durationMinutes: Math.round(clampNonNegativeNumber(a.durationMinutes, 1440, 60)),
          distanceKm: Math.round(clampNonNegativeNumber(a.distanceKm, 5000, 0) * 10) / 10,
          estimatedCost: Math.round(clampNonNegativeNumber(a.estimatedCost, 50000000, 0)),
          category: (ALLOWED_CATEGORIES.has(String(a.category))
            ? String(a.category)
            : 'other') as StructuredDayDraft['activities'][number]['category'],
          costType: 'estimated',
          source: clampString(a.source, 160, 'General planning estimate — verify locally'),
          tips: clampString(a.tips, 300, ''),
        };
      }),
    };
  });
}

function writeSseEvent(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function sanitizeHistory(raw: unknown): ProviderChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const items: ProviderChatMessage[] = [];
  for (const entry of raw.slice(-MAX_HISTORY_ITEMS)) {
    if (
      typeof entry === 'object' &&
      entry !== null &&
      'role' in entry &&
      'content' in entry &&
      (entry.role === 'user' || entry.role === 'assistant') &&
      typeof entry.content === 'string' &&
      entry.content.trim().length > 0
    ) {
      items.push({
        role: entry.role,
        content: entry.content.trim().slice(0, MAX_HISTORY_CONTENT_LENGTH),
      });
    }
  }
  return items;
}

function getFriendlyGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('gemini_api_key is not configured')) {
    return {
      status: 503,
      message:
        'GEMINI_API_KEY is not set on the server yet. Add it in Settings > Secrets, then retry.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 502,
      message:
        'The AI provider rejected the server API key. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'The AI provider is temporarily rate-limited or out of quota. Please wait a moment and try again.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 502,
      message: 'The configured AI model could not be found. Check GEMINI_CHAT_MODEL on the server.',
    };
  }
  if (error instanceof SyntaxError) {
    return {
      status: 502,
      message: 'The AI returned a malformed itinerary draft. Please try generating again.',
    };
  }
  return {
    status: 502,
    message: 'Unable to get a response from the AI assistant right now. Please try again shortly.',
  };
}

export function attachErrorHandler(app: express.Express): void {
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (status >= 500) {
      const safeMsg = scrubServerLog(err);
      console.error('[server error]', req.path, safeMsg);
      recordMonitoringError({
        source: 'server',
        route: req.path,
        name: err instanceof Error ? err.name : 'ServerError',
        message: safeMsg || 'Unexpected server error',
      });
    }
    if (!res.headersSent) {
      res.status(status).json({
        error: status < 500 ? 'Invalid request payload.' : 'Unexpected server error.',
      });
    }
  });
}

export function createApp(options?: { withErrorHandler?: boolean }): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(), payment=(), usb=()');
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  const enforcePublicIpRateLimit = (req: Request, res: Response, next: NextFunction): void => {
    const check = tryConsumePublicApiQuota(getClientIp(req));
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSec));
      res.status(429).json({
        error: 'Too many lookup requests from this connection. Please wait a moment and try again.',
      });
      return;
    }
    next();
  };

  app.get('/api/chat/limits', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const guestSessionId =
      typeof req.query.guestSessionId === 'string' ? req.query.guestSessionId : undefined;
    const caller = await resolveCallerIdentity(req, guestSessionId);
    const snapshot = getUsageSnapshot(caller.key, caller.tier);
    const provider = getAIProvider();
    res.json({
      ...snapshot,
      model: provider.modelName,
    });
  });

  app.get('/api/currency/rates', enforcePublicIpRateLimit, async (_req: Request, res: Response) => {
    try {
      const rates = await getExchangeRates();
      res.json(rates);
    } catch (error) {
      console.error('Exchange rate fetch failed:', scrubServerLog(error));
      res.status(502).json({
        error: 'Live exchange rates are temporarily unavailable. Showing original amounts only.',
      });
    }
  });

  app.get('/api/weather', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const place = typeof req.query.place === 'string' ? req.query.place.trim() : '';
    if (!place) {
      res.status(400).json({ error: 'Please specify a place query parameter.' });
      return;
    }
    try {
      const forecast = await getWeatherForPlace(place);
      res.json(forecast);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to fetch live weather right now.';
      const status = message.includes('Could not find') ? 404 : 502;
      if (status >= 500) {
        console.error('Weather fetch failed:', scrubServerLog(error));
      }
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/geo/search', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.status(400).json({ error: 'Please provide a q query parameter.' });
      return;
    }
    try {
      const result = await geocodePlace(q);
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to locate place right now.';
      const status = message.includes('Could not find coordinates') ? 404 : 502;
      console.error('Geocode fetch failed:', scrubServerLog(error));
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/routes', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
    const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';
    const rawProfile = typeof req.query.profile === 'string' ? req.query.profile.trim().toLowerCase() : 'driving';

    if (!from || !to) {
      res.status(400).json({ error: 'Please provide both from and to query parameters.' });
      return;
    }

    const allowedProfiles = new Set<RouteProfile>(['driving', 'walking', 'cycling']);
    const profile: RouteProfile = allowedProfiles.has(rawProfile as RouteProfile)
      ? (rawProfile as RouteProfile)
      : 'driving';

    if (rawProfile && !allowedProfiles.has(rawProfile as RouteProfile)) {
      res.status(400).json({ error: 'Profile must be driving, walking, or cycling.' });
      return;
    }

    try {
      const route = await getRouteBetweenPlaces(from, to, profile);
      res.json(route);
    } catch (error) {
      if (error instanceof RouteError) {
        res.status(error.statusCode).json({
          error: error.message,
          osmDirectionsUrl: error.osmDirectionsUrl,
        });
        return;
      }
      console.error('Route fetch failed:', scrubServerLog(error));
      res.status(502).json({
        error: 'Unable to calculate route right now. Please try again shortly.',
      });
    }
  });

  app.get('/api/knowledge/search', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const lang = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'en';
    if (!q) {
      res.status(400).json({ error: 'Please provide a q query parameter.' });
      return;
    }
    try {
      const result = await retrieveGroundedContext(q, lang, 5);
      res.json({
        query: q,
        count: result.chunks.length,
        retrievalMode: result.retrievalMode,
        notice: result.notice,
        citations: result.chunks.map(({ text: _text, score: _score, ...meta }) => meta),
      });
    } catch (error) {
      console.error('Knowledge search failed:', scrubServerLog(error));
      res.status(502).json({ error: 'Unable to search the knowledge base right now.' });
    }
  });

  app.post('/api/knowledge/refresh', async (req: Request, res: Response) => {
    const { ok } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required to refresh knowledge cache.' });
      return;
    }
    clearKnowledgeCache();
    res.json({ refreshed: true });
  });

  app.get('/api/pinecone/status', async (req: Request, res: Response) => {
    const { ok } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required.' });
      return;
    }
    const config = getPineconeConfigState();
    const { lastSyncedAt, lastSyncSummary } = getPineconeLastSync();
    if (!config.configured) {
      res.json({
        ...config,
        indexStats: null,
        lastSyncedAt,
        lastSyncSummary,
      });
      return;
    }
    try {
      const indexStats = await describePineconeIndexStats();
      res.json({
        ...config,
        indexStats,
        lastSyncedAt,
        lastSyncSummary,
      });
    } catch (error) {
      res.json({
        ...config,
        indexStats: null,
        lastSyncedAt,
        lastSyncSummary,
        statsError: scrubServerLog(error) || 'Unable to reach Pinecone.',
      });
    }
  });

  app.post('/api/pinecone/upsert', async (req: Request, res: Response) => {
    const { ok } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required.' });
      return;
    }
    const body = (req.body || {}) as { docType?: unknown; docId?: unknown };
    if (!isValidPineconeDocType(body.docType) || !isValidPineconeDocId(body.docId)) {
      res.status(400).json({ error: 'Valid docType (destination|faq|knowledge) and docId are required.' });
      return;
    }
    const config = getPineconeConfigState();
    if (!config.configured) {
      res.json({
        configured: false,
        synced: false,
        message: config.reason || 'Pinecone is not configured yet.',
      });
      return;
    }
    try {
      const result = await syncSingleDocToPinecone(body.docType, body.docId);
      clearKnowledgeCache();
      res.json({ configured: true, synced: true, ...result });
    } catch (error) {
      console.error('Pinecone upsert error:', scrubServerLog(error));
      res.status(502).json({
        configured: true,
        synced: false,
        error: scrubServerLog(error) || 'Failed to sync record to Pinecone.',
      });
    }
  });

  app.post('/api/pinecone/delete', async (req: Request, res: Response) => {
    const { ok } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required.' });
      return;
    }
    const body = (req.body || {}) as { docType?: unknown; docId?: unknown };
    if (!isValidPineconeDocType(body.docType) || !isValidPineconeDocId(body.docId)) {
      res.status(400).json({ error: 'Valid docType (destination|faq|knowledge) and docId are required.' });
      return;
    }
    const config = getPineconeConfigState();
    if (!config.configured) {
      res.json({
        configured: false,
        synced: false,
        message: config.reason || 'Pinecone is not configured yet.',
      });
      return;
    }
    try {
      const vectorId = makeVectorId(body.docType, body.docId);
      await deletePineconeVectorsById([vectorId]);
      clearKnowledgeCache();
      res.json({ configured: true, synced: true, action: 'deleted', vectorId });
    } catch (error) {
      console.error('Pinecone delete error:', scrubServerLog(error));
      res.status(502).json({
        configured: true,
        synced: false,
        error: scrubServerLog(error) || 'Failed to delete record from Pinecone.',
      });
    }
  });

  app.post('/api/pinecone/sync', async (req: Request, res: Response) => {
    const { ok } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required.' });
      return;
    }
    try {
      const result = await resyncAllApprovedToPinecone();
      clearKnowledgeCache();
      res.json(result);
    } catch (error) {
      console.error('Pinecone full re-sync error:', scrubServerLog(error));
      res.status(502).json({
        configured: getPineconeConfigState().configured,
        error: scrubServerLog(error) || 'Failed to re-sync approved content to Pinecone.',
      });
    }
  });

  app.get('/api/pinecone/search', async (req: Request, res: Response) => {
    const { ok } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required.' });
      return;
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.status(400).json({ error: 'Please provide a q query parameter.' });
      return;
    }
    const config = getPineconeConfigState();
    if (!config.configured) {
      res.json({ configured: false, hits: [], message: config.reason });
      return;
    }
    const rawTopK = Number(req.query.topK);
    const topK = Number.isFinite(rawTopK) ? Math.max(1, Math.min(20, Math.round(rawTopK))) : 5;
    const rawDocType = typeof req.query.docType === 'string' ? req.query.docType.trim() : '';
    const docTypeFilter = isValidPineconeDocType(rawDocType) ? rawDocType : undefined;
    try {
      const hits = await searchPineconeVectors(q, topK, docTypeFilter);
      res.json({ configured: true, query: q, hits });
    } catch (error) {
      console.error('Pinecone search error:', scrubServerLog(error));
      res.status(502).json({
        configured: true,
        error: scrubServerLog(error) || 'Pinecone search failed.',
      });
    }
  });

  app.get('/api/explore/vibe-photos', enforcePublicIpRateLimit, async (_req: Request, res: Response) => {
    try {
      const result = await getVibeQuizPhotos();
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(result);
    } catch (error) {
      const safeMsg = scrubServerLog(error);
      console.error('Vibe photos lookup error:', safeMsg);
      recordMonitoringError({
        source: 'server',
        route: '/api/explore/vibe-photos',
        name: error instanceof Error ? error.name : 'VibePhotosError',
        message: safeMsg || 'Vibe photos lookup failed',
      });
      res.status(502).json({
        error: 'Unable to load travel-vibe photos right now.',
        photos: {},
      });
    }
  });

  app.get(
    '/api/explore/destination-photos',
    enforcePublicIpRateLimit,
    async (_req: Request, res: Response) => {
      try {
        const result = await getKarnatakaDestinationPhotos();
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.json(result);
      } catch (error) {
        const safeMsg = scrubServerLog(error);
        console.error('Karnataka destination photos lookup error:', safeMsg);
        recordMonitoringError({
          source: 'server',
          route: '/api/explore/destination-photos',
          name: error instanceof Error ? error.name : 'DestinationPhotosError',
          message: safeMsg || 'Destination photos lookup failed',
        });
        res.status(502).json({
          error: 'Unable to load destination photos right now.',
          photos: {},
        });
      }
    },
  );

  app.get('/api/discover/countries', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const continent =
      typeof req.query.continent === 'string' ? req.query.continent.trim().slice(0, 40) : '';
    try {
      const result = await listCountries(q, continent);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(result);
    } catch (error) {
      const safeMsg = scrubServerLog(error);
      console.error('Discover countries failed:', safeMsg);
      res.status(502).json({
        error: 'Unable to load country directory right now. Please try again shortly.',
      });
    }
  });

  app.get('/api/discover/country', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (!q) {
      res.status(400).json({ error: 'Please specify a country name or code (q).' });
      return;
    }
    try {
      const profile = await getCountryDiscoveryProfile(q);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(profile);
    } catch (error) {
      const safeMsg = scrubServerLog(error);
      console.error('Discover country detail failed:', safeMsg);
      res.status(502).json({
        error: 'Unable to load country details right now. Please try again shortly.',
      });
    }
  });

  app.get('/api/discover/place', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (!q) {
      res.status(400).json({ error: 'Please specify a city or destination name (q).' });
      return;
    }
    try {
      const profile = await getPlaceDiscoveryProfile(q);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(profile);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to discover destination details right now.';
      const status = message.includes('Could not find coordinates') ? 404 : 502;
      if (status >= 500) {
        console.error('Discover place failed:', scrubServerLog(error));
      }
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/discover/photos', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const category =
      typeof req.query.category === 'string' ? req.query.category.trim().slice(0, 40) : '';
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(12, Math.round(rawLimit))) : 8;
    const rawProvider =
      typeof req.query.provider === 'string' ? req.query.provider.trim().toLowerCase() : 'auto';
    const allowedModes = new Set<PhotoSearchMode>(['auto', 'wikimedia', 'pixabay', 'unsplash']);
    const mode: PhotoSearchMode = allowedModes.has(rawProvider as PhotoSearchMode)
      ? (rawProvider as PhotoSearchMode)
      : 'auto';

    if (!q) {
      res.status(400).json({ error: 'Please provide a destination query (q).' });
      return;
    }
    try {
      const result = await searchPlacePhotos(q, {
        categoryHint: category || undefined,
        limit,
        mode,
      });
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(result);
    } catch (error) {
      const safeMsg = scrubServerLog(error);
      console.error('Public photo discovery failed:', safeMsg);
      res.status(502).json({
        error: 'Unable to load destination photos right now.',
        results: [],
      });
    }
  });

  app.post(
    '/api/discover/photos/unsplash-track',
    enforcePublicIpRateLimit,
    async (req: Request, res: Response) => {
      const body = (req.body || {}) as { downloadLocation?: unknown };
      const downloadLocation =
        typeof body.downloadLocation === 'string' ? body.downloadLocation.trim() : '';
      if (!downloadLocation) {
        res.status(400).json({ tracked: false });
        return;
      }
      const tracked = await trackUnsplashDownload(downloadLocation);
      res.json({ tracked });
    },
  );

  app.get('/api/admin/photos/search', async (req: Request, res: Response) => {
    const { ok } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required.' });
      return;
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawProvider =
      typeof req.query.provider === 'string' ? req.query.provider.trim().toLowerCase() : 'auto';
    const allowedModes = new Set<PhotoSearchMode>(['auto', 'wikimedia', 'pixabay', 'unsplash']);
    const provider: PhotoSearchMode = allowedModes.has(rawProvider as PhotoSearchMode)
      ? (rawProvider as PhotoSearchMode)
      : 'auto';

    if (!q) {
      res.json({
        query: '',
        providerRequested: provider,
        providersUsed: [],
        providersAvailable: getPhotoProvidersAvailability(),
        results: [],
        notice: 'Enter a place name to search for photos.',
      });
      return;
    }
    if (q.length > 120) {
      res.status(400).json({ error: 'Search query must be 120 characters or fewer.' });
      return;
    }
    try {
      const result = await searchDestinationPhotos(q, provider, 9);
      res.json(result);
    } catch (error) {
      const safeMsg = scrubServerLog(error);
      console.error('Photo search error:', safeMsg);
      recordMonitoringError({
        source: 'server',
        route: '/api/admin/photos/search',
        name: error instanceof Error ? error.name : 'PhotoSearchError',
        message: safeMsg || 'Photo search failed',
      });
      res.status(502).json({
        error: 'Unable to search photos right now. Please try again shortly.',
      });
    }
  });

  app.get('/api/admin/token-usage', async (req: Request, res: Response) => {
    const { ok } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required.' });
      return;
    }
    const userKey = typeof req.query.userKey === 'string' ? req.query.userKey.trim().slice(0, 160) : '';
    res.json(getTokenUsageSummary(userKey || undefined));
  });

  app.get('/api/admin/status', async (req: Request, res: Response) => {
    const { ok, caller } = await isAdminCaller(req);
    if (!ok) {
      res.status(403).json({ error: 'Verified admin access required.' });
      return;
    }
    const provider = getAIProvider();
    const usage = getUsageSnapshot(caller.key, caller.tier);
    res.json({
      ai: {
        model: provider.modelName,
        keyConfigured: Boolean(
          process.env.GEMINI_API_KEY &&
            process.env.GEMINI_API_KEY.trim().length > 0 &&
            process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY',
        ),
        globalUsed: usage.globalUsed,
        globalLimit: usage.globalLimit,
        resetsAt: usage.resetsAt,
      },
      knowledgeCache: getKnowledgeCacheStatus(),
      serverUptimeSeconds: Math.round(process.uptime()),
      recentErrors: getRecentMonitoringErrors(20),
      providers: [
        { name: 'Gemini API', role: 'AI Chat & Trip Drafts', tier: 'Server API Key' },
        { name: 'Open-Meteo', role: 'Live 7-Day Weather', tier: 'Free (non-commercial)' },
        { name: 'OSM Nominatim + Leaflet', role: 'Maps & Geocoding', tier: 'Free / Open-source' },
        { name: 'OSRM Demo Server', role: 'Routes & Travel Time', tier: 'Free best-effort' },
        { name: 'Frankfurter (ECB)', role: 'FX Rates', tier: 'Free / Verified rates' },
        { name: 'Web Speech API', role: 'Voice Input & Playback', tier: 'Free browser native' },
      ],
    });
  });

  app.post('/api/monitoring/error', enforcePublicIpRateLimit, (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const recorded = recordMonitoringError({
      source: 'client',
      route: body.route,
      name: body.name,
      message: body.message,
    });
    if (!recorded) {
      res.status(400).json({ error: 'A valid error message is required.' });
      return;
    }
    res.json({ recorded: true, id: recorded.id });
  });

  app.post('/api/trips/generate', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const { input, error: validationError } = sanitizeTripInput(body);
    if (!input || validationError) {
      res.status(400).json({ error: validationError || 'Invalid trip details.' });
      return;
    }

    const guestSessionId = typeof body.guestSessionId === 'string' ? body.guestSessionId : undefined;
    const caller = await resolveCallerIdentity(req, guestSessionId);
    const quota = tryConsumeItineraryQuota(caller.key, caller.tier);
    if (!quota.allowed) {
      res.status(429).json({
        error: quota.reason || 'Daily itinerary limit reached.',
        usage: quota.snapshot,
      });
      return;
    }

    const provider = getAIProvider();
    try {
      const draft = await provider.generateStructuredItinerary(input, (tokenUsage) => {
        recordTokenUsage({
          key: caller.key,
          tier: caller.tier,
          uid: caller.uid,
          email: caller.email,
          model: provider.modelName,
          route: 'itinerary_generate',
          ...tokenUsage,
        });
      });
      const rawDays = Array.isArray(draft.days) ? draft.days.slice(0, input.durationDays) : [];
      if (rawDays.length === 0) {
        throw new Error('AI returned an itinerary with no days.');
      }
      const days = rawDays.map((day, idx) => normalizeDayDraft(day, idx + 1));
      const assumptions = Array.isArray(draft.assumptions)
        ? draft.assumptions
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 8)
            .map((item) => item.trim().slice(0, 240))
        : [];

      res.json({
        itinerary: {
          title: clampString(draft.title, 120, `${input.destination} — ${input.durationDays} Day Plan`),
          summary: clampString(draft.summary, 500, ''),
          assumptions,
          days,
        },
        usage: getUsageSnapshot(caller.key, caller.tier),
        model: provider.modelName,
      });
    } catch (error) {
      refundItineraryQuota(caller.key);
      const safeMsg = scrubServerLog(error);
      console.error('Generate itinerary error:', safeMsg);
      recordMonitoringError({
        source: 'server',
        route: '/api/trips/generate',
        name: error instanceof Error ? error.name : 'TripGenerateError',
        message: safeMsg || 'Generate itinerary failed',
      });
      const mapped = getFriendlyGeminiError(error);
      res.status(mapped.status).json({
        error: mapped.message,
        usage: getUsageSnapshot(caller.key, caller.tier),
      });
    }
  });

  app.post('/api/trips/regenerate-day', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const { input, error: validationError } = sanitizeTripInput(body);
    if (!input || validationError) {
      res.status(400).json({ error: validationError || 'Invalid trip details.' });
      return;
    }

    const dayNumber = Math.round(clampNonNegativeNumber(body.dayNumber, MAX_DAYS, 0));
    if (dayNumber < 1 || dayNumber > input.durationDays) {
      res.status(400).json({ error: 'Invalid day number for this trip.' });
      return;
    }

    const existingDaysSummary = clampString(body.existingDaysSummary, 3000, 'No other days provided.');
    const instruction = clampString(body.instruction, 400) || undefined;
    const guestSessionId = typeof body.guestSessionId === 'string' ? body.guestSessionId : undefined;

    const caller = await resolveCallerIdentity(req, guestSessionId);
    const quota = tryConsumeMessageQuota(caller.key, caller.tier);
    if (!quota.allowed) {
      res.status(429).json({
        error: quota.reason || 'Daily usage limit reached.',
        usage: quota.snapshot,
      });
      return;
    }

    const provider = getAIProvider();
    try {
      const draftDay = await provider.regenerateItineraryDay(
        input,
        dayNumber,
        existingDaysSummary,
        instruction,
        (tokenUsage) => {
          recordTokenUsage({
            key: caller.key,
            tier: caller.tier,
            uid: caller.uid,
            email: caller.email,
            model: provider.modelName,
            route: 'itinerary_day',
            ...tokenUsage,
          });
        },
      );
      const normalized = normalizeDayDraft({ ...draftDay, dayNumber }, dayNumber);
      res.json({
        day: normalized,
        usage: getUsageSnapshot(caller.key, caller.tier),
        model: provider.modelName,
      });
    } catch (error) {
      refundMessageQuota(caller.key);
      const safeMsg = scrubServerLog(error);
      console.error('Regenerate day error:', safeMsg);
      recordMonitoringError({
        source: 'server',
        route: '/api/trips/regenerate-day',
        name: error instanceof Error ? error.name : 'RegenerateDayError',
        message: safeMsg || 'Regenerate day failed',
      });
      const mapped = getFriendlyGeminiError(error);
      res.status(mapped.status).json({
        error: mapped.message,
        usage: getUsageSnapshot(caller.key, caller.tier),
      });
    }
  });

  app.post('/api/trips/propose-change', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const { input, error: validationError } = sanitizeTripInput(body);
    if (!input || validationError) {
      res.status(400).json({ error: validationError || 'Invalid trip details.' });
      return;
    }

    const instruction = clampString(body.instruction, 600);
    if (!instruction) {
      res.status(400).json({ error: 'Please describe the change you want to explore.' });
      return;
    }

    const currentDays = sanitizeIncomingDays(body.currentDays);
    if (currentDays.length === 0) {
      res.status(400).json({ error: 'Cannot propose edits on an empty itinerary.' });
      return;
    }

    const guestSessionId = typeof body.guestSessionId === 'string' ? body.guestSessionId : undefined;
    const caller = await resolveCallerIdentity(req, guestSessionId);
    const quota = tryConsumeMessageQuota(caller.key, caller.tier);
    if (!quota.allowed) {
      res.status(429).json({
        error: quota.reason || 'Daily usage limit reached.',
        usage: quota.snapshot,
      });
      return;
    }

    const provider = getAIProvider();
    try {
      const proposal = await provider.proposeItineraryChange(
        input,
        currentDays,
        instruction,
        (tokenUsage) => {
          recordTokenUsage({
            key: caller.key,
            tier: caller.tier,
            uid: caller.uid,
            email: caller.email,
            model: provider.modelName,
            route: 'itinerary_change',
            ...tokenUsage,
          });
        },
      );
      const rawDays = Array.isArray(proposal.days) ? proposal.days.slice(0, MAX_DAYS) : [];
      if (rawDays.length === 0) {
        throw new Error('AI proposal returned no days.');
      }
      const days = rawDays.map((day, idx) => normalizeDayDraft(day, idx + 1));
      res.json({
        proposal: {
          summary: clampString(proposal.summary, 500, 'Proposed itinerary adjustment ready to review.'),
          days,
        },
        usage: getUsageSnapshot(caller.key, caller.tier),
        model: provider.modelName,
      });
    } catch (error) {
      refundMessageQuota(caller.key);
      const safeMsg = scrubServerLog(error);
      console.error('Propose change error:', safeMsg);
      recordMonitoringError({
        source: 'server',
        route: '/api/trips/propose-change',
        name: error instanceof Error ? error.name : 'ProposeChangeError',
        message: safeMsg || 'Propose change failed',
      });
      const mapped = getFriendlyGeminiError(error);
      res.status(mapped.status).json({
        error: mapped.message,
        usage: getUsageSnapshot(caller.key, caller.tier),
      });
    }
  });

  app.post('/api/chat/stream', enforcePublicIpRateLimit, async (req: Request, res: Response) => {
    const body = (req.body || {}) as ChatStreamRequestBody;
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

    if (!rawMessage) {
      res.status(400).json({ error: 'Please enter a message before sending.' });
      return;
    }
    if (rawMessage.length > MAX_MESSAGE_LENGTH) {
      res.status(400).json({
        error: `Please keep your message under ${MAX_MESSAGE_LENGTH} characters.`,
      });
      return;
    }

    const language =
      typeof body.language === 'string' && ALLOWED_LANGUAGES.has(body.language)
        ? body.language
        : 'auto';
    const currency =
      typeof body.currency === 'string' && ALLOWED_CURRENCIES.has(body.currency)
        ? body.currency
        : 'INR';
    const guestSessionId =
      typeof body.guestSessionId === 'string' ? body.guestSessionId : undefined;
    const history = sanitizeHistory(body.history);

    const caller = await resolveCallerIdentity(req, guestSessionId);

    const normalizedMessage = normalizeAssistantInput(rawMessage);
    if (!normalizedMessage) {
      res.status(400).json({ error: 'Please enter a message before sending.' });
      return;
    }

    const sendImmediateSseReply = (reply: string, retrievalMode: string) => {
      const snapshot = getUsageSnapshot(caller.key, caller.tier);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      writeSseEvent(res, 'meta', {
        usage: snapshot,
        model: 'kb-direct',
        tier: caller.tier,
        retrievalMode,
      });
      writeSseEvent(res, 'delta', { text: reply });
      writeSseEvent(res, 'done', {
        length: reply.length,
        usage: snapshot,
      });
      res.end();
    };

    // Pure greeting/thanks fast path: respond warmly without needing a KB/Pinecone match
    const pureGreeting = detectPureGreeting(normalizedMessage);
    if (pureGreeting) {
      sendImmediateSseReply(buildGreetingReply(pureGreeting, language), 'greeting_fastpath');
      return;
    }

    // Load approved KB summary + sanitize prior conversation turns BEFORE policy gate
    const approvedSummary = await getApprovedKnowledgeSummary().catch(() => ({
      places: [],
      faqQuestions: [],
    }));
    const safeHistory = sanitizeConversationHistory(history);

    // Backend Enforcement Layer 1 & 2: Prompt-injection defense + strict domain gating
    const policy = evaluateAssistantRequest(
      normalizedMessage,
      approvedSummary.places,
      safeHistory,
    );
    if (policy.decision === 'prompt_injection' || policy.decision === 'off_topic') {
      sendImmediateSseReply(OFF_TOPIC_REFUSAL, `policy_blocked_${policy.decision}`);
      return;
    }

    const quota = tryConsumeMessageQuota(caller.key, caller.tier);
    if (!quota.allowed) {
      res.status(429).json({
        error: quota.reason || 'Daily usage limit reached.',
        usage: quota.snapshot,
      });
      return;
    }

    // Backend Enforcement Layer 3: Strict approved-KB retrieval (zero drafts, zero general AI fallback)
    let grounded = await retrieveGroundedContext(policy.normalizedQuery, language, 5).catch(
      () => ({
        chunks: [],
        retrievalMode: 'firestore_fallback' as const,
        notice: undefined,
      }),
    );

    // For short contextual follow-ups (e.g. "what about food there?"), retry anchored ONLY
    // to an approved place name from prior safe user history.
    const isDeicticFollowUp =
      policy.reason === 'travel_follow_up' ||
      /\b(there|it|that place|this place)\b/i.test(policy.normalizedQuery);
    if (grounded.chunks.length === 0 && isDeicticFollowUp) {
      const recentPlace = findRecentApprovedPlaceContext(safeHistory, approvedSummary.places);
      if (recentPlace) {
        const cleanedFollowUp = policy.normalizedQuery.replace(/\b(there|it|that place|this place)\b/gi, ' ').trim();
        grounded = await retrieveGroundedContext(
          `${recentPlace} ${cleanedFollowUp}`,
          language,
          5,
        ).catch(() => ({
          chunks: [],
          retrievalMode: 'firestore_fallback' as const,
          notice: undefined,
        }));
      }
    }

    const retrievedChunks = grounded.chunks;
    const hasCoveredPlacesIndex =
      policy.isCoveredPlacesQuery && approvedSummary.places.length > 0;

    // HARD KB GATE: If NO approved KB passage matches (and it isn't a covered-places query with live approved places),
    // return exact KB_MISSING_REFUSAL immediately.
    if (retrievedChunks.length === 0 && !hasCoveredPlacesIndex) {
      refundMessageQuota(caller.key);
      sendImmediateSseReply(KB_MISSING_REFUSAL, 'kb_missing_refusal');
      return;
    }

    // Compose answer strictly from approved Pinecone / Firestore excerpts — NEVER calls Gemini for chat answers.
    const composed = composeDirectKbAnswer({
      query: policy.normalizedQuery,
      chunks: retrievedChunks,
      approvedPlaces: approvedSummary.places,
      isEmergency: policy.isEmergency,
      isCoveredPlacesQuery: policy.isCoveredPlacesQuery,
    });

    if (!composed) {
      refundMessageQuota(caller.key);
      sendImmediateSseReply(KB_MISSING_REFUSAL, 'kb_missing_refusal');
      return;
    }

    const validated = validateModelResponse(composed.text);
    const usedCitations = validated.isRefusal
      ? []
      : composed.usedChunks.map(({ text: _text, score: _score, docKind: _docKind, ...meta }) => meta);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    writeSseEvent(res, 'meta', {
      usage: quota.snapshot,
      model: grounded.retrievalMode === 'pinecone' ? 'pinecone-kb-direct' : 'firestore-kb-direct',
      tier: caller.tier,
      retrievalMode: grounded.retrievalMode,
    });
    if (usedCitations.length > 0) {
      writeSseEvent(res, 'citations', { citations: usedCitations });
    }
    writeSseEvent(res, 'delta', { text: validated.text });
    writeSseEvent(res, 'done', {
      length: validated.text.length,
      usage: getUsageSnapshot(caller.key, caller.tier),
    });
    res.end();
  });

  app.all('/api/*', (req: Request, res: Response) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.path}` });
  });

  if (options?.withErrorHandler) {
    attachErrorHandler(app);
  }

  return app;
}
