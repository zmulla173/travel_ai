import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export interface ApprovedKnowledgeDoc {
  id: string;
  title: string;
  place: string;
  topic: string;
  language: string;
  content: string;
  sourceName: string;
  sourceUrl: string;
  reviewDate: string;
  status: 'approved';
}

export interface RetrievedChunk {
  index: number;
  docId: string;
  title: string;
  heading: string;
  place: string;
  topic: string;
  sourceName: string;
  sourceUrl: string;
  reviewDate: string;
  text: string;
  snippet: string;
  score: number;
}

interface RawChunk {
  docId: string;
  title: string;
  heading: string;
  place: string;
  topic: string;
  language: string;
  sourceName: string;
  sourceUrl: string;
  reviewDate: string;
  text: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_PATH = path.resolve(__dirname, '../../../firebase-applet-config.json');

const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes so admin approvals apply quickly while protecting quota
const MAX_CHUNK_CHARS = 1100;
const CHUNK_OVERLAP_CHARS = 160;
const MIN_SCORE_THRESHOLD = 1.0;

// Only filter purely grammatical noise; keep semantic question and travel terms
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'was', 'were',
  'have', 'has', 'had', 'into', 'over', 'after', 'before', 'between', 'under',
  'in', 'to', 'of', 'on', 'at', 'is', 'it', 'a', 'an', 'par', 'ke', 'ki', 'ka', 'se', 'hai', 'aur',
]);

const SYNONYM_MAP: Record<string, string[]> = {
  cost: ['free', 'price', 'pricing', 'charge', 'charges', 'fee', 'paid', 'subscription', 'pay'],
  pricing: ['free', 'cost', 'price', 'charge', 'subscription', 'paid'],
  price: ['free', 'cost', 'pricing', 'charge', 'fee', 'paid'],
  free: ['cost', 'price', 'pricing', 'subscription', 'paid', 'charge'],
  charge: ['cost', 'price', 'free', 'fee', 'pricing'],
  pay: ['cost', 'free', 'charge', 'fee', 'payment'],
  subscription: ['free', 'cost', 'paid', 'pricing'],
  paid: ['free', 'cost', 'subscription', 'price'],

  who: ['identity', 'creator', 'created', 'maker', 'made', 'built', 'developer', 'human', 'bot', 'assistant'],
  created: ['who', 'made', 'built', 'developer', 'creator', 'maker'],
  creator: ['who', 'created', 'maker', 'built', 'developer'],
  maker: ['who', 'created', 'made', 'developer'],
  built: ['who', 'created', 'made', 'developer'],
  bot: ['assistant', 'ai', 'who', 'you'],

  book: ['booking', 'bookings', 'hotels', 'flights', 'tickets', 'reservation'],
  booking: ['book', 'hotels', 'flights', 'tickets', 'reservation'],
  flight: ['flights', 'book', 'booking', 'tickets'],
  flights: ['flight', 'book', 'booking', 'tickets'],
  hotel: ['hotels', 'book', 'booking', 'stay'],
  hotels: ['hotel', 'book', 'booking', 'stay'],
  ticket: ['tickets', 'flight', 'book', 'train'],
  tickets: ['ticket', 'flights', 'book', 'trains'],

  wrong: ['report', 'information', 'mistake', 'error', 'incorrect', 'inaccuracy', 'feedback', 'contact'],
  mistake: ['wrong', 'information', 'report', 'error', 'incorrect'],
  error: ['wrong', 'information', 'report', 'mistake', 'incorrect'],
  incorrect: ['wrong', 'information', 'report', 'mistake', 'error'],
  report: ['wrong', 'information', 'mistake', 'error', 'contact', 'feedback'],

  emergency: ['112', 'danger', 'urgent', 'help', 'safety', 'police', 'ambulance', 'hospital', 'accident', 'sos'],
  danger: ['112', 'emergency', 'urgent', 'help', 'safety', 'police'],
  urgent: ['112', 'emergency', 'danger', 'help', 'police', 'ambulance'],
  police: ['112', 'emergency', 'safety', 'help', 'danger'],
  ambulance: ['112', 'emergency', 'medical', 'hospital', 'help'],
  hospital: ['112', 'emergency', 'ambulance', 'medical'],
  sos: ['112', 'emergency', 'danger', 'urgent', 'help'],

  password: ['forgot', 'reset', 'login', 'sign', 'account'],
  forgot: ['password', 'reset', 'recover'],
  reset: ['password', 'forgot', 'login'],
  login: ['sign', 'in', 'account', 'password', 'google'],
  signin: ['sign', 'in', 'account', 'google', 'password'],
  account: ['sign', 'login', 'guest', 'register'],

  pack: ['packing', 'clothes', 'luggage', 'baggage', 'carry', 'shoes', 'medicines'],
  packing: ['pack', 'clothes', 'luggage', 'baggage', 'carry'],
  luggage: ['pack', 'packing', 'clothes', 'carry'],
  scam: ['scams', 'fraud', 'avoid', 'touts'],
  scams: ['scam', 'fraud', 'avoid', 'touts'],
  solo: ['alone', 'single', 'independent', 'safety'],
  alone: ['solo', 'single', 'travel'],
  temple: ['temples', 'religious', 'dress', 'modestly', 'worship', 'mandir', 'shoes', 'footwear'],
  temples: ['temple', 'religious', 'dress', 'modestly', 'worship', 'mandir'],
  responsible: ['responsibly', 'litter', 'customs', 'wildlife', 'save', 'water'],
  responsibly: ['responsible', 'litter', 'customs', 'wildlife', 'water'],
};

let cachedChunks: RawChunk[] = [];
let cachedDocCount = 0;
let lastLoadedAt: string | null = null;
let cacheExpiresAt = 0;

function readFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } | null {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
    if (!parsed.projectId || !parsed.firestoreDatabaseId) return null;
    return {
      projectId: parsed.projectId,
      firestoreDatabaseId: parsed.firestoreDatabaseId,
    };
  } catch {
    return null;
  }
}

function extractStringField(fields: Record<string, unknown>, key: string): string {
  const field = fields[key] as { stringValue?: unknown } | undefined;
  return typeof field?.stringValue === 'string' ? field.stringValue.trim() : '';
}

function extractStringArrayField(fields: Record<string, unknown>, key: string): string[] {
  const field = fields[key] as {
    arrayValue?: { values?: Array<{ stringValue?: unknown }> };
  } | undefined;
  if (!field?.arrayValue?.values || !Array.isArray(field.arrayValue.values)) return [];
  return field.arrayValue.values
    .map((v) => (typeof v?.stringValue === 'string' ? v.stringValue.trim() : ''))
    .filter(Boolean);
}

function extractAttractionNamesField(fields: Record<string, unknown>): string[] {
  const field = fields.attractions as {
    arrayValue?: {
      values?: Array<{ stringValue?: unknown; mapValue?: { fields?: Record<string, unknown> } }>;
    };
  } | undefined;
  if (!field?.arrayValue?.values || !Array.isArray(field.arrayValue.values)) return [];
  const out: string[] = [];
  for (const item of field.arrayValue.values) {
    if (typeof item?.stringValue === 'string' && item.stringValue.trim()) {
      out.push(item.stringValue.trim());
    } else if (item?.mapValue?.fields) {
      const n = extractStringField(item.mapValue.fields, 'name');
      const d = extractStringField(item.mapValue.fields, 'description');
      if (n) out.push(d ? `${n} (${d})` : n);
    }
  }
  return out;
}

function tokenize(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
  return cleaned;
}

function chunkMarkdownByHeading(doc: ApprovedKnowledgeDoc): RawChunk[] {
  const lines = doc.content.split(/\r?\n/);
  const sections: Array<{ heading: string; body: string }> = [];
  let currentHeading = doc.title;
  let buffer: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      const text = buffer.join('\n').trim();
      if (text) sections.push({ heading: currentHeading, body: text });
      currentHeading = headingMatch[1].trim().slice(0, 120);
      buffer = [];
    } else {
      buffer.push(line);
    }
  }

  const tail = buffer.join('\n').trim();
  if (tail) sections.push({ heading: currentHeading, body: tail });

  const chunks: RawChunk[] = [];
  for (const sec of sections) {
    if (sec.body.length <= MAX_CHUNK_CHARS) {
      chunks.push({
        docId: doc.id,
        title: doc.title,
        heading: sec.heading,
        place: doc.place,
        topic: doc.topic,
        language: doc.language,
        sourceName: doc.sourceName,
        sourceUrl: doc.sourceUrl,
        reviewDate: doc.reviewDate,
        text: sec.body,
      });
      continue;
    }

    let start = 0;
    while (start < sec.body.length) {
      const end = Math.min(start + MAX_CHUNK_CHARS, sec.body.length);
      const slice = sec.body.slice(start, end).trim();
      if (slice.length > 0) {
        chunks.push({
          docId: doc.id,
          title: doc.title,
          heading: sec.heading,
          place: doc.place,
          topic: doc.topic,
          language: doc.language,
          sourceName: doc.sourceName,
          sourceUrl: doc.sourceUrl,
          reviewDate: doc.reviewDate,
          text: slice,
        });
      }
      if (end >= sec.body.length) break;
      start = Math.max(start + 1, end - CHUNK_OVERLAP_CHARS);
    }
  }

  return chunks;
}

/**
 * Fetches ONLY status == 'approved' knowledge documents via unauthenticated
 * Firestore REST runQuery. Because no admin token is sent, Firestore Security
 * Rules strictly enforce that draft and archived documents can never be returned.
 */
async function loadApprovedChunks(forceRefresh = false): Promise<RawChunk[]> {
  const now = Date.now();
  if (!forceRefresh && cachedChunks.length > 0 && now < cacheExpiresAt) {
    return cachedChunks;
  }

  const cfg = readFirebaseConfig();
  if (!cfg) return [];

  const queryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId,
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:runQuery`;

  try {
    const [knowResp, destResp, faqResp] = await Promise.all([
      fetch(queryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'knowledgeDocs' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'approved' },
              },
            },
            limit: 50,
          },
        }),
        signal: AbortSignal.timeout(5000),
      }),
      fetch(queryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'destinations' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'published' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
            limit: 100,
          },
        }),
        signal: AbortSignal.timeout(5000),
      }),
      fetch(queryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'faqs' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'approved' },
              },
            },
            limit: 100,
          },
        }),
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    const docs: ApprovedKnowledgeDoc[] = [];

    if (knowResp.ok) {
      const rows = (await knowResp.json()) as Array<{
        document?: { name?: string; fields?: Record<string, unknown> };
      }>;
      for (const row of rows) {
        const fields = row.document?.fields;
        if (!fields) continue;
        if (extractStringField(fields, 'status') !== 'approved') continue;
        const docPath = row.document?.name || '';
        const id = extractStringField(fields, 'id') || docPath.split('/').pop() || '';
        const title = extractStringField(fields, 'title');
        const content = extractStringField(fields, 'content');
        if (!id || !title || !content) continue;

        const rawUrl = extractStringField(fields, 'sourceUrl');
        docs.push({
          id,
          title,
          place: extractStringField(fields, 'place'),
          topic: extractStringField(fields, 'topic') || 'guide',
          language: extractStringField(fields, 'language') || 'en',
          content,
          sourceName: extractStringField(fields, 'sourceName') || 'Taverse Editorial Guide',
          sourceUrl: rawUrl.startsWith('https://') ? rawUrl : '',
          reviewDate: extractStringField(fields, 'reviewDate') || '',
          status: 'approved',
        });
      }
    }

    if (destResp.ok) {
      const rows = (await destResp.json()) as Array<{
        document?: { name?: string; fields?: Record<string, unknown> };
      }>;
      for (const row of rows) {
        const fields = row.document?.fields;
        if (!fields) continue;
        const publishedField = fields['published'] as { booleanValue?: boolean } | undefined;
        if (publishedField?.booleanValue !== true) continue;
        const statusVal = extractStringField(fields, 'status');
        if (statusVal && statusVal !== 'approved') continue;

        const slug = extractStringField(fields, 'slug') || row.document?.name?.split('/').pop() || '';
        const name = extractStringField(fields, 'name');
        if (!slug || !name) continue;

        const district = extractStringField(fields, 'district');
        const region = extractStringField(fields, 'stateOrRegion');
        const category = extractStringField(fields, 'category');
        const interestTags = extractStringArrayField(fields, 'interestTags');
        const overview = extractStringField(fields, 'overview');
        const highlights = extractStringArrayField(fields, 'highlights');
        const attractions = extractAttractionNamesField(fields);
        const foodItems = extractStringArrayField(fields, 'foodItems');
        const foodNotes = extractStringField(fields, 'foodNotes');
        const nearbyPlaces = extractStringArrayField(fields, 'nearbyPlaces');
        const bestTime = extractStringField(fields, 'bestTime');
        const daysNeeded = extractStringField(fields, 'daysNeeded');
        const costs = extractStringField(fields, 'costs');
        const budgetLevel = extractStringField(fields, 'budgetLevel');
        const cultureNotes = extractStringField(fields, 'cultureNotes');
        const transportNotes = extractStringField(fields, 'transportNotes');
        const stayNotes = extractStringField(fields, 'stayNotes');
        const tips = extractStringArrayField(fields, 'tips');

        const lines: string[] = [`Place: ${name}`];
        if (district) lines.push(`District: ${district}`);
        if (region) lines.push(`State/Region: ${region}`);
        if (category) lines.push(`Category: ${category}`);
        if (interestTags.length > 0) lines.push(`Interests: ${interestTags.join(', ')}`);
        if (overview) lines.push(`Overview: ${overview}`);
        if (highlights.length > 0) lines.push(`Highlights: ${highlights.join('; ')}`);
        if (attractions.length > 0) lines.push(`Attractions: ${attractions.join('; ')}`);
        if (foodItems.length > 0) lines.push(`Food: ${foodItems.join('; ')}`);
        else if (foodNotes) lines.push(`Food: ${foodNotes}`);
        if (nearbyPlaces.length > 0) lines.push(`Nearby places: ${nearbyPlaces.join('; ')}`);
        if (bestTime) lines.push(`Best time: ${bestTime}`);
        if (daysNeeded) lines.push(`Days needed: ${daysNeeded}`);
        if (costs) lines.push(`Costs: ${costs}`);
        if (budgetLevel) lines.push(`Budget Level: ${budgetLevel}`);
        if (cultureNotes) lines.push(`Culture: ${cultureNotes}`);
        if (transportNotes) lines.push(`Getting there: ${transportNotes}`);
        if (stayNotes) lines.push(`Stay: ${stayNotes}`);
        if (tips.length > 0) lines.push(`Tips: ${tips.join('; ')}`);

        const placeLabel = district || region;
        docs.push({
          id: slug,
          title: placeLabel ? `${name}, ${placeLabel}` : name,
          place: placeLabel,
          topic: [category, ...interestTags].filter(Boolean).join(', ') || 'guide',
          language: 'en',
          content: lines.join('\n'),
          sourceName: extractStringField(fields, 'source') || 'Approved Destination Guide',
          sourceUrl: '',
          reviewDate: extractStringField(fields, 'reviewDate') || '',
          status: 'approved',
        });
      }
    }

    if (faqResp.ok) {
      const rows = (await faqResp.json()) as Array<{
        document?: { name?: string; fields?: Record<string, unknown> };
      }>;
      for (const row of rows) {
        const fields = row.document?.fields;
        if (!fields) continue;
        if (extractStringField(fields, 'status') !== 'approved') continue;
        const docPath = row.document?.name || '';
        const id = extractStringField(fields, 'id') || docPath.split('/').pop() || '';
        const question = extractStringField(fields, 'question');
        const answer = extractStringField(fields, 'answer');
        const category = extractStringField(fields, 'category') || 'General';
        if (!id || !question || !answer) continue;

        docs.push({
          id,
          title: question,
          place: '',
          topic: category,
          language: 'en',
          content: answer,
          sourceName: `Taverse FAQ (${category})`,
          sourceUrl: '',
          reviewDate: '',
          status: 'approved',
        });
      }
    }

    const nextChunks: RawChunk[] = [];
    for (const d of docs) {
      nextChunks.push(...chunkMarkdownByHeading(d));
    }

    cachedChunks = nextChunks;
    cachedDocCount = docs.length;
    lastLoadedAt = new Date(now).toISOString();
    cacheExpiresAt = now + CACHE_TTL_MS;
    return cachedChunks;
  } catch {
    return cachedChunks;
  }
}

export function clearKnowledgeCache(): void {
  cacheExpiresAt = 0;
}

export function getKnowledgeCacheStatus(): {
  docCount: number;
  chunkCount: number;
  cacheActive: boolean;
  lastLoadedAt: string | null;
  expiresAt: string | null;
} {
  const now = Date.now();
  return {
    docCount: cachedDocCount,
    chunkCount: cachedChunks.length,
    cacheActive: now < cacheExpiresAt,
    lastLoadedAt,
    expiresAt: cacheExpiresAt > 0 ? new Date(cacheExpiresAt).toISOString() : null,
  };
}

function expandTokens(tokens: string[]): string[] {
  const expanded = new Set<string>(tokens);
  for (const tok of tokens) {
    const syns = SYNONYM_MAP[tok];
    if (syns) {
      for (const s of syns) {
        expanded.add(s);
      }
    }
  }
  return Array.from(expanded);
}

/**
 * Deterministic BM25-inspired retrieval + heading/place/topic reranking.
 * Zero embedding API cost, instant latency, and Unicode-safe for Indian scripts.
 */
export async function retrieveRelevantKnowledge(
  queryText: string,
  preferredLanguage = 'en',
  topK = 3,
): Promise<RetrievedChunk[]> {
  const cleanQuery = queryText.trim();
  if (cleanQuery.length < 2) return [];

  const chunks = await loadApprovedChunks();
  if (chunks.length === 0) return [];

  const baseTokens = tokenize(cleanQuery);
  const queryTokens = Array.from(new Set(expandTokens(baseTokens)));
  if (queryTokens.length === 0) return [];

  const lowerQuery = cleanQuery.toLowerCase();
  const isEmergencyQuery = /\b(danger|emergency|urgent|sos|police|ambulance|hospital|threat|attack|accident|112)\b/i.test(lowerQuery);

  const scored = chunks.map((chunk) => {
    const titleTokens = new Set(tokenize(chunk.title));
    const headingTokens = new Set(tokenize(chunk.heading));
    const placeTokens = new Set(tokenize(chunk.place));
    const topicTokens = new Set(tokenize(chunk.topic));
    const bodyTokens = tokenize(chunk.text);

    const bodyCounts = new Map<string, number>();
    for (const tok of bodyTokens) {
      bodyCounts.set(tok, (bodyCounts.get(tok) || 0) + 1);
    }

    let score = 0;
    let matchedCount = 0;

    for (const qTok of queryTokens) {
      let termScore = 0;
      if (titleTokens.has(qTok)) termScore += 2.8;
      if (headingTokens.has(qTok)) termScore += 2.0;
      if (placeTokens.has(qTok)) termScore += 2.2;
      if (topicTokens.has(qTok)) termScore += 1.4;

      const tf = bodyCounts.get(qTok) || 0;
      if (tf > 0) {
        // Diminishing returns TF weight
        termScore += (1.4 * tf) / (tf + 1.5);
      }

      if (termScore > 0) {
        matchedCount += 1;
        score += termScore;
      }
    }

    // Direct title / question match bonus (e.g., FAQ question asked closely)
    const lowerTitle = chunk.title.toLowerCase();
    if (lowerTitle.length > 3 && (lowerQuery.includes(lowerTitle) || lowerTitle.includes(lowerQuery))) {
      score += 4.5;
    }

    // Place name exact containment bonus
    if (chunk.place && lowerQuery.includes(chunk.place.split(',')[0].toLowerCase().trim())) {
      score += 2.5;
    }

    // High coverage bonus
    if (matchedCount >= 2) {
      score += 0.8 * (matchedCount / Math.max(1, baseTokens.length));
    }

    // Language match bonus
    if (preferredLanguage !== 'auto' && chunk.language === preferredLanguage && score > 0) {
      score += 0.25;
    }

    // Emergency boost: ensure FAQ-22 is prominently retrieved during emergencies
    if (isEmergencyQuery && (chunk.docId === 'faq-22' || lowerTitle.includes('emergency') || chunk.text.includes('112'))) {
      score += 20.0;
    }

    return { chunk, score };
  });

  // Sort by score descending and pick at most one best chunk per heading, max topK overall
  const ranked = scored
    .filter((entry) => entry.score >= MIN_SCORE_THRESHOLD)
    .sort((a, b) => b.score - a.score);

  const selected: RetrievedChunk[] = [];
  const seenKeys = new Set<string>();

  for (const entry of ranked) {
    const key = `${entry.chunk.docId}::${entry.chunk.heading}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    selected.push({
      index: selected.length + 1,
      docId: entry.chunk.docId,
      title: entry.chunk.title,
      heading: entry.chunk.heading,
      place: entry.chunk.place,
      topic: entry.chunk.topic,
      sourceName: entry.chunk.sourceName,
      sourceUrl: entry.chunk.sourceUrl,
      reviewDate: entry.chunk.reviewDate,
      text: entry.chunk.text,
      snippet:
        entry.chunk.text.length > 220
          ? `${entry.chunk.text.slice(0, 220).trim()}...`
          : entry.chunk.text,
      score: Math.round(entry.score * 100) / 100,
    });

    if (selected.length >= topK) break;
  }

  return selected;
}

export async function getApprovedKnowledgeSummary(): Promise<{ places: string[]; faqQuestions: string[] }> {
  const chunks = await loadApprovedChunks();
  const places = Array.from(
    new Set(
      chunks
        .filter((c) => !c.docId.startsWith('faq-') && c.sourceName !== 'Taverse Editorial Guide')
        .map((c) => c.title.split(',')[0].trim())
        .filter(Boolean),
    ),
  );
  const faqQuestions = Array.from(
    new Set(chunks.filter((c) => c.docId.startsWith('faq-')).map((c) => c.title)),
  );
  return { places, faqQuestions };
}

