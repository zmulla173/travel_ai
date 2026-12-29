import {
  type PineconeDocType,
  fetchApprovedFirestoreRecord,
  getPineconeConfigState,
  searchPineconeVectors,
} from '../pinecone/pineconeClient.ts';
import {
  type RetrievedChunk,
  retrieveRelevantKnowledge,
} from './knowledgeRetriever.ts';
import { recordMonitoringError } from '../../monitoring/errorStore.ts';

export type RetrievalMode = 'pinecone' | 'firestore_fallback';

export interface GroundedRetrievalResult {
  chunks: RetrievedChunk[];
  retrievalMode: RetrievalMode;
  notice?: string;
}

const EMERGENCY_PATTERN =
  /\b(danger|emergency|urgent|sos|police|ambulance|hospital|threat|attack|accident|help me|save me|112)\b/i;

const DEFAULT_MIN_PINECONE_SCORE = 0.45;

export function getMinPineconeScore(): number {
  const raw = Number(process.env.PINECONE_MIN_SCORE);
  if (Number.isFinite(raw) && raw >= 0 && raw <= 1) {
    return raw;
  }
  return DEFAULT_MIN_PINECONE_SCORE;
}

export function isEmergencyQuery(text: string): boolean {
  return EMERGENCY_PATTERN.test(text.trim());
}

/**
 * Stage C Retrieval Pipeline:
 * 1. If Pinecone is configured: query Pinecone -> filter by similarity threshold
 *    -> hydrate EVERY hit from Firestore REST (unauthenticated, so security rules
 *    guarantee only live approved/published docs can ever reach Gemini).
 * 2. If Pinecone is not configured yet (or errors transiently): fall back ONLY
 *    to live approved Firestore keyword search — never general AI knowledge.
 */
export async function retrieveGroundedContext(
  queryText: string,
  preferredLanguage = 'en',
  topK = 5,
): Promise<GroundedRetrievalResult> {
  const cleanQuery = queryText.trim();
  if (cleanQuery.length < 2) {
    return {
      chunks: [],
      retrievalMode: getPineconeConfigState().configured ? 'pinecone' : 'firestore_fallback',
    };
  }

  const emergency = isEmergencyQuery(cleanQuery);
  const pcConfig = getPineconeConfigState();

  if (pcConfig.configured) {
    try {
      const minScore = getMinPineconeScore();
      const hits = await searchPineconeVectors(cleanQuery, Math.max(topK + 3, 6));
      const candidateHits = hits.filter(
        (h) =>
          (h.docType === 'destination' || h.docType === 'faq' || h.docType === 'knowledge') &&
          Boolean(h.docId) &&
          h.score >= minScore,
      );

      // Hydrate strictly from Firestore so edited/unapproved/deleted entries never leak
      const seen = new Set<string>();
      const hydrated: RetrievedChunk[] = [];

      const fetched = await Promise.all(
        candidateHits.map(async (hit) => {
          const key = `${hit.docType}:${hit.docId}`;
          if (seen.has(key)) return null;
          seen.add(key);
          const rec = await fetchApprovedFirestoreRecord(hit.docType as PineconeDocType, hit.docId).catch(
            () => null,
          );
          if (!rec) return null;
          return { hit, rec };
        }),
      );

      for (const entry of fetched) {
        if (!entry) continue;
        const { hit, rec } = entry;
        const district =
          typeof rec.metadata.district === 'string'
            ? rec.metadata.district
            : typeof rec.metadata.stateOrRegion === 'string'
            ? rec.metadata.stateOrRegion
            : '';
        const topic =
          typeof rec.metadata.category === 'string'
            ? rec.metadata.category
            : rec.docType;
        const sourceName =
          typeof rec.metadata.sourceName === 'string'
            ? rec.metadata.sourceName
            : rec.docType === 'faq'
            ? 'Taverse FAQ'
            : 'Approved Taverse Guide';
        const reviewDate =
          typeof rec.metadata.reviewDate === 'string' ? rec.metadata.reviewDate : '';

        hydrated.push({
          index: hydrated.length + 1,
          docId: rec.docId,
          title: rec.title,
          heading:
            rec.docType === 'destination'
              ? `Approved Place${district ? ` · ${district}` : ''}`
              : rec.docType === 'faq'
              ? `Approved FAQ · ${topic}`
              : 'Approved Knowledge Guide',
          place: district,
          topic,
          sourceName,
          sourceUrl: '',
          reviewDate,
          text: rec.text,
          snippet: rec.text.length > 220 ? `${rec.text.slice(0, 220).trim()}...` : rec.text,
          score: hit.score,
          docKind: rec.docType,
        });
      }

      // Guarantee approved emergency FAQ (faq-22) is loaded during danger/emergency messages
      if (emergency && !hydrated.some((c) => c.docId === 'faq-22')) {
        const faq22 = await fetchApprovedFirestoreRecord('faq', 'faq-22').catch(() => null);
        if (faq22) {
          hydrated.unshift({
            index: 1,
            docId: faq22.docId,
            title: faq22.title,
            heading: 'Approved Emergency FAQ',
            place: '',
            topic: 'Travel',
            sourceName:
              typeof faq22.metadata.sourceName === 'string'
                ? faq22.metadata.sourceName
                : 'Taverse FAQ (Travel)',
            sourceUrl: '',
            reviewDate: '',
            text: faq22.text,
            snippet: faq22.text,
            score: 1.0,
            docKind: 'faq',
          });
        }
      }

      const finalChunks = hydrated.slice(0, topK).map((c, idx) => ({
        ...c,
        index: idx + 1,
      }));

      return {
        chunks: finalChunks,
        retrievalMode: 'pinecone',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Pinecone search failed';
      const isMissingEmbeddingKey = msg === 'GEMINI_EMBEDDING_KEY_MISSING';
      if (!isMissingEmbeddingKey) {
        recordMonitoringError({
          source: 'server',
          route: 'retrieveGroundedContext',
          name: err instanceof Error ? err.name : 'PineconeRetrievalError',
          message: msg,
        });
      }
      const fallback = await retrieveRelevantKnowledge(cleanQuery, preferredLanguage, topK).catch(
        () => [],
      );
      return {
        chunks: fallback,
        retrievalMode: 'firestore_fallback',
        notice: isMissingEmbeddingKey
          ? 'Pinecone dense vector search needs GEMINI_API_KEY for embeddings; searched approved Firestore entries directly.'
          : 'Pinecone search was temporarily unavailable; searched approved Firestore entries directly.',
      };
    }
  }

  const fallback = await retrieveRelevantKnowledge(cleanQuery, preferredLanguage, topK).catch(
    () => [],
  );
  return {
    chunks: fallback,
    retrievalMode: 'firestore_fallback',
    notice: 'Pinecone is not configured yet; searched approved Firestore entries directly.',
  };
}
