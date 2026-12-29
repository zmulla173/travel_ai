import type { RetrievedChunk } from './knowledgeRetriever.ts';
import { neutralizeDelimiterTags } from './assistantPolicy.ts';

export interface DirectKbAnswerResult {
  text: string;
  usedChunks: RetrievedChunk[];
}

export interface ComposeDirectKbOptions {
  query: string;
  chunks: RetrievedChunk[];
  approvedPlaces: string[];
  isEmergency: boolean;
  isCoveredPlacesQuery: boolean;
}

const MAX_DESTINATION_COMPANION_CHUNKS = 2;

function cleanText(raw: string): string {
  return neutralizeDelimiterTags(raw).trim();
}

function formatSourceLine(chunk: RetrievedChunk, citationIndex: number): string {
  const source = cleanText(chunk.sourceName) || 'Approved Knowledge Base';
  const datePart = chunk.reviewDate ? ` · Reviewed ${chunk.reviewDate}` : '';
  return `[${citationIndex}] ${source}${datePart}`;
}

function extractKeyValues(raw: string): Array<{ key: string; value: string }> {
  const normalized = raw
    .replace(/\s+(Best time|Days|Days needed|Attractions|Highlights|Food|Reach|Getting there|Stay|Costs|Budget Level|Culture|Overview|Tips|Nearby places):/gi, '\n$1:')
    .replace(/\.\s+(Days|Days needed|Reach|Getting there|Tips):/gi, '.\n$1:');
  const entries: Array<{ key: string; value: string }> = [];
  for (const line of normalized.split(/\r?\n/)) {
    const trimmed = line.trim();
    const match = trimmed.match(/^([A-Za-z][A-Za-z /]{1,28}):\s*(.+)$/);
    if (match) {
      entries.push({
        key: match[1].trim(),
        value: cleanText(match[2].replace(/[.\s]+$/, '')),
      });
    }
  }
  return entries;
}

function normalizeFieldKey(key: string): string {
  const k = key.toLowerCase();
  if (k === 'days') return 'days needed';
  if (k === 'reach') return 'getting there';
  return k;
}

function prettyFieldLabel(normalizedKey: string): string {
  switch (normalizedKey) {
    case 'best time':
      return 'Best time';
    case 'days needed':
      return 'Days needed';
    case 'overview':
      return 'Overview';
    case 'highlights':
      return 'Highlights';
    case 'attractions':
      return 'Attractions';
    case 'food':
      return 'Food';
    case 'getting there':
      return 'Getting there';
    case 'stay':
      return 'Stay';
    case 'costs':
      return 'Costs';
    case 'budget level':
      return 'Budget level';
    case 'culture':
      return 'Culture';
    case 'nearby places':
      return 'Nearby places';
    case 'tips':
      return 'Tips';
    case 'state/region':
      return 'Region';
    case 'district':
      return 'District';
    default:
      return normalizedKey.charAt(0).toUpperCase() + normalizedKey.slice(1);
  }
}

function isDestinationChunk(chunk: RetrievedChunk): boolean {
  if (chunk.docKind === 'destination') return true;
  if (chunk.topic === 'Destinations Guide') return true;
  return /^(?:Place:|Overview:)/m.test(chunk.text);
}

function getPlaceStem(chunk: RetrievedChunk): string {
  if (chunk.docKind === 'destination') {
    return chunk.title.split(',')[0].trim().toLowerCase();
  }
  if (chunk.topic === 'Destinations Guide' && chunk.place) {
    return chunk.place.trim().toLowerCase();
  }
  const match = chunk.text.match(/^Place:\s*(.+)$/m);
  if (match) return match[1].trim().toLowerCase();
  return chunk.heading.trim().toLowerCase();
}

function pickFieldOrder(query: string): string[] {
  const q = query.toLowerCase();
  const baseOrder = [
    'overview',
    'best time',
    'days needed',
    'highlights',
    'attractions',
    'food',
    'getting there',
    'stay',
    'costs',
    'budget level',
    'culture',
    'nearby places',
    'tips',
  ];

  const boosted: string[] = [];
  if (/\b(best time|season|month|weather|when to|climate|rain|monsoon|summer|winter)\b/.test(q)) {
    boosted.push('best time', 'days needed');
  }
  if (/\b(food|eat|dish|cuisine|restaurant|cafe)\b/.test(q)) {
    boosted.push('food');
  }
  if (/\b(reach|transport|train|bus|flight|road|getting there|how to go|drive|distance)\b/.test(q)) {
    boosted.push('getting there');
  }
  if (/\b(stay|hotel|homestay|resort|hostel)\b/.test(q)) {
    boosted.push('stay');
  }
  if (/\b(cost|budget|price|fare|spend|inr|rupee)\b/.test(q)) {
    boosted.push('costs', 'budget level');
  }
  if (/\b(attraction|see|visit|place|highlight|sightseeing|temple|palace|fort|beach|hill|waterfall)\b/.test(q)) {
    boosted.push('highlights', 'attractions');
  }
  if (/\b(tip|tips|pack|etiquette|avoid|advice)\b/.test(q)) {
    boosted.push('tips');
  }

  return Array.from(new Set([...boosted, ...baseOrder]));
}

function composeDestinationAnswer(
  query: string,
  primary: RetrievedChunk,
  allChunks: RetrievedChunk[],
): DirectKbAnswerResult {
  const stem = getPlaceStem(primary);
  const matching = allChunks.filter((c) => {
    if (!isDestinationChunk(c)) return false;
    const otherStem = getPlaceStem(c);
    return (
      otherStem === stem ||
      (otherStem.length >= 4 && stem.includes(otherStem)) ||
      (stem.length >= 4 && otherStem.includes(stem))
    );
  });

  const usedRaw = [primary, ...matching.filter((c) => c !== primary)].slice(
    0,
    MAX_DESTINATION_COMPANION_CHUNKS,
  );
  const usedChunks = usedRaw.map((c, idx) => ({ ...c, index: idx + 1 }));

  const fieldMap = new Map<string, { value: string; cite: number }>();
  for (const chunk of usedChunks) {
    for (const kv of extractKeyValues(chunk.text)) {
      const nk = normalizeFieldKey(kv.key);
      if (nk === 'place') continue;
      if (!fieldMap.has(nk) && kv.value) {
        fieldMap.set(nk, { value: kv.value, cite: chunk.index });
      }
    }
  }

  // Fallback if a destination chunk had free-form prose without key:value pairs
  if (fieldMap.size === 0) {
    const body = cleanText(primary.text);
    const title = cleanText(primary.title.replace(/\s+—\s+Destinations$/i, ''));
    return {
      text: `**${title}**\n\n${body} [1]\n\nSources: ${formatSourceLine(usedChunks[0], 1)}`,
      usedChunks: [usedChunks[0]],
    };
  }

  const orderedKeys = pickFieldOrder(query);
  const headingTitle = cleanText(
    primary.docKind === 'destination'
      ? primary.title
      : primary.place || primary.heading,
  );
  const regionEntry = fieldMap.get('state/region') || fieldMap.get('district');
  const titleLine =
    regionEntry && !headingTitle.toLowerCase().includes(regionEntry.value.toLowerCase())
      ? `**${headingTitle}, ${regionEntry.value}**`
      : `**${headingTitle}**`;

  const lines: string[] = [titleLine, ''];
  const usedCites = new Set<number>();

  const highlightsNorm = (fieldMap.get('highlights')?.value || '')
    .toLowerCase()
    .replace(/[;,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const attractionsNorm = (fieldMap.get('attractions')?.value || '')
    .toLowerCase()
    .replace(/[;,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const key of orderedKeys) {
    if (key === 'highlights' && highlightsNorm && highlightsNorm === attractionsNorm) {
      continue;
    }
    const entry = fieldMap.get(key);
    if (!entry) continue;
    usedCites.add(entry.cite);
    lines.push(`- **${prettyFieldLabel(key)}:** ${entry.value} [${entry.cite}]`);
  }

  // Keep only chunks whose fields actually appeared in the reply
  const finalChunks = usedChunks.filter((c) => usedCites.has(c.index));
  const finalSources =
    finalChunks.length > 0 ? finalChunks : [usedChunks[0]];

  const sourceLine = finalSources
    .map((c) => formatSourceLine(c, c.index))
    .join(' · ');
  lines.push('', `Sources: ${sourceLine}`);

  return {
    text: lines.join('\n'),
    usedChunks: finalSources,
  };
}

function composeFaqAnswer(primary: RetrievedChunk): DirectKbAnswerResult {
  const chunk: RetrievedChunk = { ...primary, index: 1 };
  const question = cleanText(chunk.title);
  const answer = cleanText(chunk.text);
  const lines = [
    `**${question}**`,
    '',
    `${answer} [1]`,
    '',
    `Source: ${formatSourceLine(chunk, 1)}`,
  ];
  return {
    text: lines.join('\n'),
    usedChunks: [chunk],
  };
}

function composeGuideAnswer(chunks: RetrievedChunk[]): DirectKbAnswerResult {
  const selected = chunks.slice(0, 2).map((c, idx) => ({ ...c, index: idx + 1 }));
  const sections: string[] = [];

  for (const chunk of selected) {
    const title = cleanText(chunk.title);
    const heading = cleanText(chunk.heading);
    const header =
      heading && heading.toLowerCase() !== title.toLowerCase()
        ? `**${title} — ${heading}**`
        : `**${title}**`;
    const body = cleanText(chunk.text);
    sections.push(`${header}\n${body} [${chunk.index}]`);
  }

  const sourceLine = selected
    .map((c) => formatSourceLine(c, c.index))
    .join(' · ');

  return {
    text: `${sections.join('\n\n')}\n\n${selected.length === 1 ? 'Source' : 'Sources'}: ${sourceLine}`,
    usedChunks: selected,
  };
}

/**
 * Deterministic, zero-LLM answer builder.
 * Every sentence emitted comes directly from approved Pinecone/Firestore knowledge-base entries.
 */
export function composeDirectKbAnswer(options: ComposeDirectKbOptions): DirectKbAnswerResult | null {
  const { query, chunks, approvedPlaces, isEmergency, isCoveredPlacesQuery } = options;

  // 1. Live covered-places directory straight from approved Firestore destinations
  if (isCoveredPlacesQuery && approvedPlaces.length > 0) {
    const sorted = Array.from(new Set(approvedPlaces.map((p) => cleanText(p)).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b),
    );
    const faqChunk = chunks.find(
      (c) => c.docKind === 'faq' && /places do you cover/i.test(c.title),
    );
    const usedChunks: RetrievedChunk[] = faqChunk ? [{ ...faqChunk, index: 1 }] : [];
    const lines = [
      `**Approved places currently covered (${sorted.length}):**`,
      '',
      ...sorted.map((p) => `- ${p}`),
      '',
      faqChunk
        ? `${cleanText(faqChunk.text)} [1]\n\nSource: ${formatSourceLine(usedChunks[0], 1)}`
        : 'Source: Approved Firestore Destinations Directory',
    ];
    return {
      text: lines.join('\n'),
      usedChunks,
    };
  }

  if (chunks.length === 0) return null;

  // 2. Emergency queries always surface the approved emergency / 112 entry first
  if (isEmergency) {
    const emergencyChunk = chunks.find(
      (c) =>
        c.docId === 'faq-22' ||
        /emergency/i.test(c.title) ||
        /\b112\b/.test(c.text),
    );
    if (emergencyChunk) {
      return composeFaqAnswer(emergencyChunk);
    }
  }

  const primary = chunks[0];

  // 3. Exact FAQ entry
  if (primary.docKind === 'faq' || primary.topic === 'FAQ') {
    return composeFaqAnswer(primary);
  }

  // 4. Structured destination guide (merges complementary approved fields from same place)
  if (isDestinationChunk(primary)) {
    return composeDestinationAnswer(query, primary, chunks);
  }

  // 5. General approved editorial knowledge guide
  return composeGuideAnswer(chunks);
}
