import { GoogleGenAI } from '@google/genai';
import { readFirebaseAppletConfig } from '../../config/firebaseConfig.ts';

export type PineconeDocType = 'destination' | 'faq' | 'knowledge';

export interface PineconeRecordPayload {
  id: string;
  docType: PineconeDocType;
  docId: string;
  title: string;
  text: string;
  metadata: Record<string, string | string[]>;
}

export interface PineconeConfigState {
  configured: boolean;
  keySet: boolean;
  hostSet: boolean;
  hostValid: boolean;
  embeddingKeySet: boolean;
  namespace: string;
  embeddingModel: string;
  dimensions: number;
  reason?: string;
}

export interface PineconeIndexStats {
  totalVectorCount: number;
  dimension?: number;
  namespaceVectorCount?: number;
}

export interface PineconeSyncResult {
  configured: boolean;
  totalApproved: number;
  upserted: number;
  deleted: number;
  failed: number;
  errors: string[];
  syncedAt: string;
}

export interface PineconeSearchHit {
  id: string;
  score: number;
  docType: PineconeDocType | string;
  docId: string;
  title: string;
  category: string;
  district: string;
  sourceName: string;
  metadata: Record<string, unknown>;
}

export const PINECONE_DIMENSIONS = 768;
export const DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-2';
const DOC_TYPE_PREFIXES: PineconeDocType[] = ['destination', 'faq', 'knowledge'];
const VALID_DOC_ID = /^[a-zA-Z0-9_\-]+$/;

let lastSyncedAt: string | null = null;
let lastSyncSummary: Omit<PineconeSyncResult, 'configured' | 'syncedAt'> | null = null;

export function normalizePineconeHost(rawHost: string | undefined): {
  valid: boolean;
  origin: string;
  error?: string;
} {
  const trimmed = (rawHost || '').trim();
  if (!trimmed || trimmed === 'MY_PINECONE_INDEX_HOST') {
    return { valid: false, origin: '', error: 'PINECONE_INDEX_HOST is not set.' };
  }

  const withScheme = trimmed.startsWith('http://') || trimmed.startsWith('https://')
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { valid: false, origin: '', error: 'PINECONE_INDEX_HOST is not a valid URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, origin: '', error: 'PINECONE_INDEX_HOST must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, origin: '', error: 'PINECONE_INDEX_HOST must not include credentials.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(hostname)
  ) {
    return { valid: false, origin: '', error: 'PINECONE_INDEX_HOST cannot point to a private or loopback host.' };
  }

  if (!hostname.endsWith('.pinecone.io')) {
    return { valid: false, origin: '', error: 'PINECONE_INDEX_HOST must be a *.pinecone.io index host.' };
  }

  return { valid: true, origin: parsed.origin };
}

export function isGeminiEmbeddingKeyConfigured(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export function getPineconeConfigState(): PineconeConfigState {
  const rawKey = (process.env.PINECONE_API_KEY || '').trim();
  const keySet = Boolean(rawKey && rawKey !== 'MY_PINECONE_API_KEY');
  const rawHost = (process.env.PINECONE_INDEX_HOST || '').trim();
  const hostSet = Boolean(rawHost && rawHost !== 'MY_PINECONE_INDEX_HOST');
  const hostCheck = normalizePineconeHost(rawHost);
  const embeddingKeySet = isGeminiEmbeddingKeyConfigured();
  const namespace = (process.env.PINECONE_NAMESPACE || '').trim().slice(0, 80);
  const embeddingModel = (process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL).trim();

  if (!keySet || !hostSet) {
    return {
      configured: false,
      keySet,
      hostSet,
      hostValid: hostCheck.valid,
      embeddingKeySet,
      namespace,
      embeddingModel,
      dimensions: PINECONE_DIMENSIONS,
      reason: 'Add PINECONE_API_KEY and PINECONE_INDEX_HOST in Settings -> Secrets.',
    };
  }
  if (!hostCheck.valid) {
    return {
      configured: false,
      keySet,
      hostSet,
      hostValid: false,
      embeddingKeySet,
      namespace,
      embeddingModel,
      dimensions: PINECONE_DIMENSIONS,
      reason: hostCheck.error,
    };
  }

  return {
    configured: true,
    keySet: true,
    hostSet: true,
    hostValid: true,
    embeddingKeySet,
    namespace,
    embeddingModel,
    dimensions: PINECONE_DIMENSIONS,
  };
}

export function getPineconeLastSync(): {
  lastSyncedAt: string | null;
  lastSyncSummary: Omit<PineconeSyncResult, 'configured' | 'syncedAt'> | null;
} {
  return { lastSyncedAt, lastSyncSummary };
}

export function makeVectorId(docType: PineconeDocType, docId: string): string {
  return `${docType}:${docId}`;
}

export function isValidPineconeDocType(value: unknown): value is PineconeDocType {
  return value === 'destination' || value === 'faq' || value === 'knowledge';
}

export function isValidPineconeDocId(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 128 && VALID_DOC_ID.test(value);
}

function getFirestoreString(fields: Record<string, unknown>, key: string): string {
  const val = fields[key] as { stringValue?: unknown } | undefined;
  return typeof val?.stringValue === 'string' ? val.stringValue.trim() : '';
}

function getFirestoreBool(fields: Record<string, unknown>, key: string): boolean {
  const val = fields[key] as { booleanValue?: unknown } | undefined;
  return val?.booleanValue === true;
}

function getFirestoreStringArray(fields: Record<string, unknown>, key: string): string[] {
  const val = fields[key] as { arrayValue?: { values?: Array<{ stringValue?: unknown }> } } | undefined;
  if (!val?.arrayValue?.values || !Array.isArray(val.arrayValue.values)) return [];
  return val.arrayValue.values
    .map((item) => (typeof item?.stringValue === 'string' ? item.stringValue.trim() : ''))
    .filter(Boolean);
}

function getFirestoreAttractionNames(fields: Record<string, unknown>): string[] {
  const val = fields.attractions as {
    arrayValue?: {
      values?: Array<{
        stringValue?: unknown;
        mapValue?: { fields?: Record<string, unknown> };
      }>;
    };
  } | undefined;
  if (!val?.arrayValue?.values || !Array.isArray(val.arrayValue.values)) return [];
  const names: string[] = [];
  for (const item of val.arrayValue.values) {
    if (typeof item?.stringValue === 'string' && item.stringValue.trim()) {
      names.push(item.stringValue.trim());
    } else if (item?.mapValue?.fields) {
      const n = getFirestoreString(item.mapValue.fields, 'name');
      const d = getFirestoreString(item.mapValue.fields, 'description');
      if (n) names.push(d ? `${n} (${d})` : n);
    }
  }
  return names;
}

/**
 * Builds a clean, blank-free search record from an approved Firestore entry.
 * Uses a documented fallback schema until pinecone-records.jsonl is supplied.
 */
export function buildRecordFromFirestoreFields(
  docType: PineconeDocType,
  fallbackId: string,
  fields: Record<string, unknown>,
): PineconeRecordPayload | null {
  if (docType === 'destination') {
    const published = getFirestoreBool(fields, 'published');
    const status = getFirestoreString(fields, 'status');
    // Only approved/published entries are eligible for Pinecone indexing
    if (!published || (status && status !== 'approved')) return null;

    const slug = getFirestoreString(fields, 'slug') || fallbackId;
    const name = getFirestoreString(fields, 'name');
    if (!slug || !name) return null;

    const district = getFirestoreString(fields, 'district');
    const stateOrRegion = getFirestoreString(fields, 'stateOrRegion');
    const country = getFirestoreString(fields, 'country');
    const category = getFirestoreString(fields, 'category');
    const categories = getFirestoreStringArray(fields, 'categories');
    const interestTags = getFirestoreStringArray(fields, 'interestTags');
    const tagline = getFirestoreString(fields, 'tagline');
    const overview = getFirestoreString(fields, 'overview');
    const bestTime = getFirestoreString(fields, 'bestTime');
    const bestMonths = getFirestoreStringArray(fields, 'bestMonths');
    const daysNeeded = getFirestoreString(fields, 'daysNeeded');
    const costs = getFirestoreString(fields, 'costs');
    const budgetLevel = getFirestoreString(fields, 'budgetLevel');
    const highlights = getFirestoreStringArray(fields, 'highlights');
    const attractions = getFirestoreAttractionNames(fields);
    const foodItems = getFirestoreStringArray(fields, 'foodItems');
    const foodNotes = getFirestoreString(fields, 'foodNotes');
    const cultureNotes = getFirestoreString(fields, 'cultureNotes');
    const transportNotes = getFirestoreString(fields, 'transportNotes');
    const nearbyPlaces = getFirestoreStringArray(fields, 'nearbyPlaces');
    const stayNotes = getFirestoreString(fields, 'stayNotes');
    const tips = getFirestoreStringArray(fields, 'tips');
    const sourceName = getFirestoreString(fields, 'source') || 'Approved Destination Guide';
    const reviewDate = getFirestoreString(fields, 'reviewDate');

    const lines: string[] = [`Place: ${name}`];
    if (district) lines.push(`District: ${district}`);
    if (stateOrRegion) lines.push(`State/Region: ${stateOrRegion}`);
    if (country) lines.push(`Country: ${country}`);
    if (category) lines.push(`Category: ${category}`);
    if (categories.length > 0) lines.push(`Categories: ${categories.join(', ')}`);
    if (interestTags.length > 0) lines.push(`Interests: ${interestTags.join(', ')}`);
    if (tagline) lines.push(`Summary: ${tagline}`);
    if (overview) lines.push(`Overview: ${overview}`);
    if (highlights.length > 0) lines.push(`Highlights: ${highlights.join('; ')}`);
    if (attractions.length > 0) lines.push(`Attractions: ${attractions.join('; ')}`);
    if (foodItems.length > 0) lines.push(`Food: ${foodItems.join('; ')}`);
    else if (foodNotes) lines.push(`Food: ${foodNotes}`);
    if (nearbyPlaces.length > 0) lines.push(`Nearby places: ${nearbyPlaces.join('; ')}`);
    if (bestTime) lines.push(`Best time: ${bestTime}`);
    else if (bestMonths.length > 0) lines.push(`Best months: ${bestMonths.join(', ')}`);
    if (daysNeeded) lines.push(`Days needed: ${daysNeeded}`);
    if (costs) lines.push(`Costs: ${costs}`);
    if (budgetLevel) lines.push(`Budget level: ${budgetLevel}`);
    if (cultureNotes) lines.push(`Culture: ${cultureNotes}`);
    if (transportNotes) lines.push(`Getting there: ${transportNotes}`);
    if (stayNotes) lines.push(`Stay: ${stayNotes}`);
    if (tips.length > 0) lines.push(`Tips: ${tips.join('; ')}`);

    const metadata: Record<string, string | string[]> = {
      docType: 'destination',
      docId: slug,
      title: name.slice(0, 160),
      status: 'approved',
      sourceName: sourceName.slice(0, 160),
      updatedAt: new Date().toISOString(),
    };
    if (category) metadata.category = category.slice(0, 80);
    if (district) metadata.district = district.slice(0, 80);
    if (stateOrRegion) metadata.stateOrRegion = stateOrRegion.slice(0, 80);
    if (interestTags.length > 0) metadata.interestTags = interestTags.slice(0, 20);
    if (reviewDate) metadata.reviewDate = reviewDate.slice(0, 32);

    return {
      id: makeVectorId('destination', slug),
      docType: 'destination',
      docId: slug,
      title: name,
      text: lines.join('\n').slice(0, 8000),
      metadata,
    };
  }

  if (docType === 'faq') {
    if (getFirestoreString(fields, 'status') !== 'approved') return null;
    const id = getFirestoreString(fields, 'id') || fallbackId;
    const question = getFirestoreString(fields, 'question');
    const answer = getFirestoreString(fields, 'answer');
    const category = getFirestoreString(fields, 'category') || 'General';
    if (!id || !question || !answer) return null;

    const metadata: Record<string, string | string[]> = {
      docType: 'faq',
      docId: id,
      title: question.slice(0, 200),
      category: category.slice(0, 60),
      status: 'approved',
      sourceName: `Taverse FAQ (${category})`.slice(0, 160),
      updatedAt: new Date().toISOString(),
    };

    return {
      id: makeVectorId('faq', id),
      docType: 'faq',
      docId: id,
      title: question,
      text: `FAQ Category: ${category}\nQuestion: ${question}\nAnswer: ${answer}`.slice(0, 4000),
      metadata,
    };
  }

  // knowledge
  if (getFirestoreString(fields, 'status') !== 'approved') return null;
  const id = getFirestoreString(fields, 'id') || fallbackId;
  const title = getFirestoreString(fields, 'title');
  const content = getFirestoreString(fields, 'content');
  const place = getFirestoreString(fields, 'place');
  const topic = getFirestoreString(fields, 'topic') || 'guide';
  const sourceName = getFirestoreString(fields, 'sourceName') || 'Taverse Editorial Guide';
  const reviewDate = getFirestoreString(fields, 'reviewDate');
  if (!id || !title || !content) return null;

  const lines = [`Guide: ${title}`];
  if (place) lines.push(`Place: ${place}`);
  if (topic) lines.push(`Topic: ${topic}`);
  lines.push(content);

  const metadata: Record<string, string | string[]> = {
    docType: 'knowledge',
    docId: id,
    title: title.slice(0, 160),
    category: topic.slice(0, 60),
    status: 'approved',
    sourceName: sourceName.slice(0, 160),
    updatedAt: new Date().toISOString(),
  };
  if (place) metadata.district = place.slice(0, 120);
  if (reviewDate) metadata.reviewDate = reviewDate.slice(0, 32);

  return {
    id: makeVectorId('knowledge', id),
    docType: 'knowledge',
    docId: id,
    title,
    text: lines.join('\n').slice(0, 8000),
    metadata,
  };
}

function collectionForDocType(docType: PineconeDocType): string {
  if (docType === 'destination') return 'destinations';
  if (docType === 'faq') return 'faqs';
  return 'knowledgeDocs';
}

/**
 * Fetches a single document from Firestore REST WITHOUT admin credentials.
 * Security rules guarantee drafts/archived docs return 403 and can never be indexed.
 */
export async function fetchApprovedFirestoreRecord(
  docType: PineconeDocType,
  docId: string,
): Promise<PineconeRecordPayload | null> {
  const cfg = readFirebaseAppletConfig();
  if (!cfg) throw new Error('Firebase configuration is missing on the server.');
  const col = collectionForDocType(docType);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId,
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/${col}/${encodeURIComponent(docId)}`;

  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (resp.status === 404 || resp.status === 403) {
    return null;
  }
  if (!resp.ok) {
    throw new Error(`Firestore read failed (${resp.status}).`);
  }
  const body = (await resp.json()) as { fields?: Record<string, unknown> };
  if (!body.fields) return null;
  return buildRecordFromFirestoreFields(docType, docId, body.fields);
}

/**
 * Fetches ALL approved records from Firestore REST (unauthenticated).
 */
export async function fetchAllApprovedFirestoreRecords(): Promise<PineconeRecordPayload[]> {
  const cfg = readFirebaseAppletConfig();
  if (!cfg) throw new Error('Firebase configuration is missing on the server.');
  const queryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId,
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:runQuery`;

  const runCollectionQuery = async (
    docType: PineconeDocType,
    collectionId: string,
    fieldPath: string,
    value: Record<string, unknown>,
  ): Promise<PineconeRecordPayload[]> => {
    const resp = await fetch(queryUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: 'EQUAL',
              value,
            },
          },
          limit: 200,
        },
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      throw new Error(`Firestore query for ${collectionId} failed (${resp.status}).`);
    }
    const rows = (await resp.json()) as Array<{
      document?: { name?: string; fields?: Record<string, unknown> };
    }>;
    const records: PineconeRecordPayload[] = [];
    for (const row of rows) {
      if (!row.document?.fields) continue;
      const fallbackId = row.document.name?.split('/').pop() || '';
      const built = buildRecordFromFirestoreFields(docType, fallbackId, row.document.fields);
      if (built) records.push(built);
    }
    return records;
  };

  const [dests, faqs, knowledge] = await Promise.all([
    runCollectionQuery('destination', 'destinations', 'published', { booleanValue: true }),
    runCollectionQuery('faq', 'faqs', 'status', { stringValue: 'approved' }),
    runCollectionQuery('knowledge', 'knowledgeDocs', 'status', { stringValue: 'approved' }),
  ]);

  return [...dests, ...faqs, ...knowledge];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function embedText768(text: string): Promise<number[]> {
  const ai = getGeminiClient();
  const model = (process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL).trim();
  const result = await ai.models.embedContent({
    model,
    contents: text,
    config: {
      outputDimensionality: PINECONE_DIMENSIONS,
    },
  });
  const values = result.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length !== PINECONE_DIMENSIONS) {
    throw new Error(
      `Expected ${PINECONE_DIMENSIONS}-dimensional embedding from ${model}, got ${
        Array.isArray(values) ? values.length : 0
      }.`,
    );
  }
  return values;
}

async function pineconeFetch<T>(
  pathname: string,
  init: RequestInit,
  apiVersion?: string,
): Promise<T> {
  const state = getPineconeConfigState();
  if (!state.configured) {
    throw new Error(state.reason || 'Pinecone is not configured.');
  }
  const { origin } = normalizePineconeHost(process.env.PINECONE_INDEX_HOST);
  const apiKey = (process.env.PINECONE_API_KEY || '').trim();
  const headers: Record<string, string> = {
    'Api-Key': apiKey,
    'Content-Type': 'application/json',
    ...(apiVersion ? { 'X-Pinecone-API-Version': apiVersion } : {}),
    ...((init.headers as Record<string, string>) || {}),
  };
  const resp = await fetch(`${origin}${pathname}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(15000),
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`Pinecone request failed (${resp.status}): ${text.slice(0, 320)}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export function getDocumentNamespace(raw?: string): string {
  const trimmed = (raw || '').trim();
  return trimmed ? encodeURIComponent(trimmed) : '__default__';
}

interface DiscoveredIndexSchema {
  isDocumentIndex: boolean;
  vectorFieldName?: string;
  textFieldName?: string;
  dimension?: number;
}

let cachedSchema: DiscoveredIndexSchema | null = null;
let isDocumentSchemaIndex = false;
let schemaDiscoveryPromise: Promise<DiscoveredIndexSchema | null> | null = null;

async function discoverIndexSchema(): Promise<DiscoveredIndexSchema | null> {
  const apiKey = (process.env.PINECONE_API_KEY || '').trim();
  const rawHost = (process.env.PINECONE_INDEX_HOST || '').trim();
  if (!apiKey || !rawHost || apiKey === 'MY_PINECONE_API_KEY') return null;

  const { origin } = normalizePineconeHost(rawHost);
  const hostClean = origin.replace(/^https?:\/\//, '').toLowerCase();

  try {
    const resp = await fetch('https://api.pinecone.io/indexes', {
      method: 'GET',
      headers: {
        'Api-Key': apiKey,
        'Content-Type': 'application/json',
        'X-Pinecone-API-Version': '2026-10',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      indexes?: Array<{
        name?: string;
        host?: string;
        dimension?: number;
        schema?: {
          fields?: Record<string, { type?: string; dimension?: number }>;
        };
      }>;
    };
    if (!data.indexes || !Array.isArray(data.indexes)) return null;

    const matched = data.indexes.find((idx) => {
      if (!idx.host) return false;
      const idxHost = idx.host.replace(/^https?:\/\//, '').toLowerCase();
      return idxHost === hostClean || hostClean.startsWith(idx.name?.toLowerCase() || '___');
    });

    if (!matched) return null;

    if (matched.schema?.fields) {
      const fields = matched.schema.fields;
      let vectorFieldName: string | undefined;
      let textFieldName: string | undefined;

      for (const [fieldName, fieldDef] of Object.entries(fields)) {
        if (fieldDef.type === 'dense_vector' && !vectorFieldName) {
          vectorFieldName = fieldName;
        } else if (fieldDef.type === 'string' && !textFieldName) {
          textFieldName = fieldName;
        }
      }

      return {
        isDocumentIndex: true,
        vectorFieldName,
        textFieldName: textFieldName || 'chunk_text',
        dimension: matched.dimension,
      };
    }

    return {
      isDocumentIndex: false,
      dimension: matched.dimension,
    };
  } catch {
    return null;
  }
}

async function getOrDiscoverSchema(): Promise<DiscoveredIndexSchema | null> {
  if (cachedSchema) return cachedSchema;
  if (!schemaDiscoveryPromise) {
    schemaDiscoveryPromise = discoverIndexSchema().then((res) => {
      cachedSchema = res;
      if (res?.isDocumentIndex) {
        isDocumentSchemaIndex = true;
      }
      return res;
    });
  }
  return schemaDiscoveryPromise;
}

export async function describePineconeIndexStats(): Promise<PineconeIndexStats> {
  const state = getPineconeConfigState();
  if (!state.configured) {
    throw new Error(state.reason || 'Pinecone is not configured.');
  }
  const data = await pineconeFetch<{
    totalVectorCount?: number;
    dimension?: number;
    namespaces?: Record<string, { vectorCount?: number }>;
  }>('/describe_index_stats', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  const nsKey = state.namespace || '';
  const nsCount =
    data.namespaces && typeof data.namespaces[nsKey]?.vectorCount === 'number'
      ? data.namespaces[nsKey].vectorCount
      : (data.namespaces && typeof data.namespaces['__default__']?.vectorCount === 'number'
        ? data.namespaces['__default__'].vectorCount
        : undefined);

  return {
    totalVectorCount: typeof data.totalVectorCount === 'number' ? data.totalVectorCount : 0,
    dimension: typeof data.dimension === 'number' ? data.dimension : undefined,
    namespaceVectorCount: nsCount,
  };
}

async function upsertVectorsRaw(
  vectors: Array<{ id: string; values: number[]; metadata: Record<string, string | string[]> }>,
): Promise<void> {
  if (vectors.length === 0) return;
  const { namespace } = getPineconeConfigState();
  const body: Record<string, unknown> = { vectors };
  if (namespace) body.namespace = namespace;
  await pineconeFetch('/vectors/upsert', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

async function upsertDocumentsRaw(
  items: Array<{ record: PineconeRecordPayload; values: number[] }>,
): Promise<void> {
  if (items.length === 0) return;
  const { namespace } = getPineconeConfigState();
  const ns = getDocumentNamespace(namespace);
  const schema = await getOrDiscoverSchema();
  const vectorField = schema?.vectorFieldName;
  const textField = schema?.textFieldName || 'chunk_text';

  const documents = items.map(({ record, values }) => {
    const doc: Record<string, unknown> = {
      _id: record.id,
      [textField]: record.text,
      chunk_text: record.text,
      text: record.text,
      body: record.text,
      title: record.title,
      docType: record.docType,
      docId: record.docId,
      category: String(record.metadata.category || ''),
      district: String(record.metadata.district || ''),
      sourceName: String(record.metadata.sourceName || ''),
    };

    for (const [k, v] of Object.entries(record.metadata)) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        doc[k] = v;
      } else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) {
        doc[k] = v;
      }
    }

    if (vectorField) {
      doc[vectorField] = values;
    }

    return doc;
  });

  await pineconeFetch(
    `/namespaces/${ns}/documents/upsert`,
    {
      method: 'POST',
      body: JSON.stringify({ documents }),
    },
    '2026-10',
  );
}

export async function upsertRecordsAdaptive(
  items: Array<{ record: PineconeRecordPayload; values: number[] }>,
): Promise<void> {
  if (items.length === 0) return;
  await getOrDiscoverSchema();

  if (isDocumentSchemaIndex) {
    await upsertDocumentsRaw(items);
    return;
  }

  try {
    const vectors = items.map(({ record, values }) => ({
      id: record.id,
      values,
      metadata: record.metadata,
    }));
    await upsertVectorsRaw(vectors);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('document schema') || msg.includes('documents API')) {
      isDocumentSchemaIndex = true;
      await upsertDocumentsRaw(items);
    } else {
      throw err;
    }
  }
}

async function deleteVectorsRaw(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { namespace } = getPineconeConfigState();
  const body: Record<string, unknown> = { ids };
  if (namespace) body.namespace = namespace;
  await pineconeFetch('/vectors/delete', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

async function deleteDocumentsRaw(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { namespace } = getPineconeConfigState();
  const ns = getDocumentNamespace(namespace);
  await pineconeFetch(
    `/namespaces/${ns}/documents/delete`,
    {
      method: 'POST',
      body: JSON.stringify({ ids }),
    },
    '2026-10',
  );
}

export async function deletePineconeVectorsById(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await getOrDiscoverSchema();

  if (isDocumentSchemaIndex) {
    await deleteDocumentsRaw(ids);
    return;
  }

  try {
    await deleteVectorsRaw(ids);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('document schema') || msg.includes('documents API')) {
      isDocumentSchemaIndex = true;
      await deleteDocumentsRaw(ids);
    } else {
      throw err;
    }
  }
}

async function listVectorsRaw(prefix: string): Promise<string[]> {
  const { namespace } = getPineconeConfigState();
  const ids: string[] = [];
  let paginationToken: string | undefined;

  for (let page = 0; page < 10; page++) {
    const params = new URLSearchParams({ prefix, limit: '100' });
    if (namespace) params.set('namespace', namespace);
    if (paginationToken) params.set('paginationToken', paginationToken);

    try {
      const data = await pineconeFetch<{
        vectors?: Array<{ id?: string }>;
        pagination?: { next?: string };
      }>(`/vectors/list?${params.toString()}`, { method: 'GET' });
      for (const v of data.vectors || []) {
        if (typeof v.id === 'string' && v.id) ids.push(v.id);
      }
      if (!data.pagination?.next) break;
      paginationToken = data.pagination.next;
    } catch {
      break;
    }
  }
  return ids;
}

async function listDocumentsRaw(prefix: string): Promise<string[]> {
  const { namespace } = getPineconeConfigState();
  const ns = getDocumentNamespace(namespace);
  const ids: string[] = [];
  let paginationToken: string | undefined;

  for (let page = 0; page < 10; page++) {
    const body: Record<string, unknown> = { limit: 100 };
    if (prefix) body.prefix = prefix;
    if (paginationToken) body.paginationToken = paginationToken;

    try {
      const data = await pineconeFetch<{
        documents?: Array<{ _id?: string; id?: string }>;
        pagination?: { next?: string };
      }>(
        `/namespaces/${ns}/documents/list`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
        '2026-10',
      );
      for (const d of data.documents || []) {
        const id = d._id || d.id;
        if (typeof id === 'string' && id) ids.push(id);
      }
      if (!data.pagination?.next) break;
      paginationToken = data.pagination.next;
    } catch {
      break;
    }
  }
  return ids;
}

async function listVectorIdsByPrefix(prefix: string): Promise<string[]> {
  await getOrDiscoverSchema();
  if (isDocumentSchemaIndex) {
    return listDocumentsRaw(prefix);
  }
  try {
    return await listVectorsRaw(prefix);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('document schema') || msg.includes('documents API')) {
      isDocumentSchemaIndex = true;
      return listDocumentsRaw(prefix);
    }
    return [];
  }
}

export async function syncSingleDocToPinecone(
  docType: PineconeDocType,
  docId: string,
): Promise<{ action: 'upserted' | 'deleted'; vectorId: string }> {
  const vectorId = makeVectorId(docType, docId);
  const record = await fetchApprovedFirestoreRecord(docType, docId);
  if (!record) {
    await deletePineconeVectorsById([vectorId]);
    return { action: 'deleted', vectorId };
  }
  const values = await embedText768(record.text);
  await upsertRecordsAdaptive([{ record, values }]);
  return { action: 'upserted', vectorId: record.id };
}

export async function resyncAllApprovedToPinecone(): Promise<PineconeSyncResult> {
  const state = getPineconeConfigState();
  const syncedAt = new Date().toISOString();
  if (!state.configured) {
    return {
      configured: false,
      totalApproved: 0,
      upserted: 0,
      deleted: 0,
      failed: 0,
      errors: [state.reason || 'Pinecone is not configured.'],
      syncedAt,
    };
  }

  const approvedRecords = await fetchAllApprovedFirestoreRecords();
  const approvedIdSet = new Set(approvedRecords.map((r) => r.id));

  let upserted = 0;
  let failed = 0;
  const errors: string[] = [];

  // Process in small batches to stay gentle on Gemini & Pinecone rate limits
  const batchSize = 5;
  for (let i = 0; i < approvedRecords.length; i += batchSize) {
    const batch = approvedRecords.slice(i, i + batchSize);
    const recordsWithEmbeddings: Array<{
      record: PineconeRecordPayload;
      values: number[];
    }> = [];

    for (const rec of batch) {
      try {
        const values = await embedText768(rec.text);
        recordsWithEmbeddings.push({ record: rec, values });
      } catch (err) {
        failed += 1;
        errors.push(`${rec.id}: ${err instanceof Error ? err.message : 'Embedding failed'}`);
      }
    }

    if (recordsWithEmbeddings.length > 0) {
      try {
        await upsertRecordsAdaptive(recordsWithEmbeddings);
        upserted += recordsWithEmbeddings.length;
      } catch (err) {
        failed += recordsWithEmbeddings.length;
        errors.push(
          `Batch upsert failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
        );
      }
    }
  }

  // Delete stale vectors that are no longer approved in Firestore
  let deleted = 0;
  const staleIds: string[] = [];
  for (const prefix of DOC_TYPE_PREFIXES) {
    const existingIds = await listVectorIdsByPrefix(`${prefix}:`);
    for (const id of existingIds) {
      if (!approvedIdSet.has(id)) staleIds.push(id);
    }
  }
  if (staleIds.length > 0) {
    try {
      await deletePineconeVectorsById(staleIds);
      deleted = staleIds.length;
    } catch (err) {
      errors.push(`Stale delete failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }

  lastSyncedAt = syncedAt;
  lastSyncSummary = { totalApproved: approvedRecords.length, upserted, deleted, failed, errors: errors.slice(0, 10) };

  return {
    configured: true,
    ...lastSyncSummary,
    syncedAt,
  };
}

async function searchVectorsRaw(
  vector: number[],
  topK: number,
  docTypeFilter?: PineconeDocType,
): Promise<PineconeSearchHit[]> {
  const state = getPineconeConfigState();
  const clampedK = Math.max(1, Math.min(20, Math.round(topK)));
  const body: Record<string, unknown> = {
    vector,
    topK: clampedK,
    includeMetadata: true,
  };
  if (state.namespace) body.namespace = state.namespace;
  if (docTypeFilter) body.filter = { docType: { $eq: docTypeFilter } };

  const data = await pineconeFetch<{
    matches?: Array<{
      id?: string;
      score?: number;
      metadata?: Record<string, unknown>;
    }>;
  }>('/query', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  const hits: PineconeSearchHit[] = [];
  for (const m of data.matches || []) {
    const meta = m.metadata || {};
    hits.push({
      id: m.id || '',
      score: typeof m.score === 'number' ? Math.round(m.score * 1000) / 1000 : 0,
      docType: typeof meta.docType === 'string' ? meta.docType : '',
      docId: typeof meta.docId === 'string' ? meta.docId : '',
      title: typeof meta.title === 'string' ? meta.title : m.id || '',
      category: typeof meta.category === 'string' ? meta.category : '',
      district: typeof meta.district === 'string' ? meta.district : '',
      sourceName: typeof meta.sourceName === 'string' ? meta.sourceName : '',
      metadata: meta,
    });
  }
  return hits;
}

async function searchDocumentsRaw(
  queryText: string,
  vector: number[],
  topK: number,
  docTypeFilter?: PineconeDocType,
): Promise<PineconeSearchHit[]> {
  const { namespace } = getPineconeConfigState();
  const ns = getDocumentNamespace(namespace);
  const clampedK = Math.max(1, Math.min(20, Math.round(topK)));

  const schema = await getOrDiscoverSchema();
  const vectorField = schema?.vectorFieldName;
  const textField = schema?.textFieldName || 'chunk_text';

  const scoreBy: Array<Record<string, unknown>> = [];
  if (vectorField) {
    scoreBy.push({
      type: 'dense_vector',
      field: vectorField,
      values: vector,
    });
  } else {
    scoreBy.push({
      type: 'text',
      fields: [textField, 'text', 'title'],
      query: queryText,
    });
  }

  const body: Record<string, unknown> = {
    top_k: clampedK,
    score_by: scoreBy,
  };
  if (docTypeFilter) {
    body.filter = { docType: { $eq: docTypeFilter } };
  }

  let data: {
    matches?: Array<{
      _id?: string;
      id?: string;
      _score?: number;
      score?: number;
      title?: string;
      docType?: string;
      docId?: string;
      category?: string;
      district?: string;
      sourceName?: string;
      metadata?: Record<string, unknown>;
      [key: string]: unknown;
    }>;
  };

  try {
    data = await pineconeFetch(
      `/namespaces/${ns}/documents/search`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      '2026-10',
    );
  } catch {
    const fallbackBody: Record<string, unknown> = {
      top_k: clampedK,
      score_by: [{ type: 'text', query: queryText }],
    };
    if (docTypeFilter) fallbackBody.filter = { docType: { $eq: docTypeFilter } };
    data = await pineconeFetch(
      `/namespaces/${ns}/documents/search`,
      {
        method: 'POST',
        body: JSON.stringify(fallbackBody),
      },
      '2026-10',
    );
  }

  const hits: PineconeSearchHit[] = [];
  for (const m of data.matches || []) {
    const id = m._id || m.id || '';
    const scoreVal = typeof m._score === 'number' ? m._score : (typeof m.score === 'number' ? m.score : 0);
    const meta = (m.metadata as Record<string, unknown>) || {};
    hits.push({
      id,
      score: Math.round(scoreVal * 1000) / 1000,
      docType: (m.docType || meta.docType || '') as string,
      docId: (m.docId || meta.docId || '') as string,
      title: (m.title || meta.title || id) as string,
      category: (m.category || meta.category || '') as string,
      district: (m.district || meta.district || '') as string,
      sourceName: (m.sourceName || meta.sourceName || '') as string,
      metadata: { ...meta, ...m },
    });
  }
  return hits;
}

export async function searchPineconeVectors(
  queryText: string,
  topK = 5,
  docTypeFilter?: PineconeDocType,
): Promise<PineconeSearchHit[]> {
  const cleanQuery = queryText.trim();
  if (!cleanQuery) return [];
  const state = getPineconeConfigState();
  if (!state.configured) {
    throw new Error(state.reason || 'Pinecone is not configured.');
  }

  const schema = await getOrDiscoverSchema();
  const hasEmbeddingKey = isGeminiEmbeddingKeyConfigured();

  // Auto-detected document/text-search index without a dense vector field:
  // search using plain text directly — no GEMINI_API_KEY needed.
  if (isDocumentSchemaIndex && !schema?.vectorFieldName) {
    return searchDocumentsRaw(cleanQuery, [], topK, docTypeFilter);
  }

  // Document-schema index with optional dense vector field:
  // prefer dense vector when embedding key is available, otherwise use text search.
  if (isDocumentSchemaIndex && !hasEmbeddingKey) {
    return searchDocumentsRaw(cleanQuery, [], topK, docTypeFilter);
  }

  // Classic dense vector index requires an embedding key to vectorize the query.
  if (!hasEmbeddingKey) {
    throw new Error('GEMINI_EMBEDDING_KEY_MISSING');
  }

  const vector = await embedText768(cleanQuery);

  if (isDocumentSchemaIndex) {
    return searchDocumentsRaw(cleanQuery, vector, topK, docTypeFilter);
  }

  try {
    return await searchVectorsRaw(vector, topK, docTypeFilter);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('document schema') || msg.includes('documents API')) {
      isDocumentSchemaIndex = true;
      return searchDocumentsRaw(cleanQuery, vector, topK, docTypeFilter);
    }
    throw err;
  }
}

