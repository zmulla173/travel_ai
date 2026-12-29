import { SupportedLanguage } from '../../types/account';
import { KnowledgeStatus, KnowledgeTopic } from '../../types/knowledge';
import { isValidSlug, slugifyDestination } from '../../lib/validation';

export const ALLOWED_KNOWLEDGE_EXTENSIONS = ['.md', '.markdown', '.txt'] as const;
export const MAX_KNOWLEDGE_FILE_BYTES = 500 * 1024; // 500 KB guard for browser text imports
export const MAX_KNOWLEDGE_DOC_CHARS = 15000; // Matches firestore.rules isValidKnowledgeDoc limit
export const MAX_KNOWLEDGE_PARTS = 25;

export interface UploadedKnowledgePart {
  partNumber: number;
  id: string;
  title: string;
  content: string;
  hasConflict: boolean;
}

export interface KnowledgeFileImportDraft {
  fileName: string;
  fileSizeBytes: number;
  totalChars: number;
  baseTitle: string;
  baseSlug: string;
  slugManuallyEdited: boolean;
  place: string;
  topic: KnowledgeTopic;
  language: SupportedLanguage;
  sourceName: string;
  sourceUrl: string;
  reviewDate: string;
  status: KnowledgeStatus; // Locked to 'draft' on import
  parts: UploadedKnowledgePart[];
}

export function hasAllowedKnowledgeExtension(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return ALLOWED_KNOWLEDGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function validateKnowledgeFileMeta(file: { name: string; size: number }): string | null {
  if (!file.name || !hasAllowedKnowledgeExtension(file.name)) {
    return 'Unsupported file type. Please upload a Markdown (.md, .markdown) or plain text (.txt) file.';
  }
  if (file.size <= 0) {
    return 'This file is empty. Please choose a file with knowledge content.';
  }
  if (file.size > MAX_KNOWLEDGE_FILE_BYTES) {
    const kb = Math.round(file.size / 1024);
    return `File is too large (${kb} KB). Maximum supported size is 500 KB.`;
  }
  return null;
}

export function normalizeUploadedKnowledgeText(raw: string): {
  text: string;
  error?: string;
} {
  if (raw.includes('\u0000')) {
    return {
      text: '',
      error: 'This file appears to be binary rather than readable Markdown or plain text.',
    };
  }
  const cleaned = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!cleaned) {
    return {
      text: '',
      error: 'This file contains only blank whitespace. Add content before uploading.',
    };
  }
  return { text: cleaned };
}

export function cleanFileNameToTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.(md|markdown|txt)$/i, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!spaced) return 'Uploaded Knowledge Guide';
  return spaced
    .split(' ')
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ')
    .slice(0, 140);
}

export function extractTitleFromMarkdown(content: string, fileName: string): string {
  const lines = content.split('\n').slice(0, 12);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const h1Match = trimmed.match(/^#\s+(.+)$/);
    if (h1Match) {
      const clean = h1Match[1]
        .replace(/[*_`~]/g, '')
        .replace(/\s+#*$/, '')
        .trim();
      if (clean) return clean.slice(0, 140);
    }
    break;
  }
  return cleanFileNameToTitle(fileName);
}

export function buildPartSlug(baseSlug: string, partNumber: number, totalParts: number): string {
  const cleanBase = slugifyDestination(baseSlug) || 'uploaded-guide';
  if (totalParts <= 1) {
    return cleanBase.slice(0, 120);
  }
  const suffix = `-part-${partNumber}`;
  const maxBaseLen = Math.max(1, 120 - suffix.length);
  const trimmedBase = cleanBase.slice(0, maxBaseLen).replace(/-+$/, '') || 'guide';
  return `${trimmedBase}${suffix}`;
}

export function buildPartTitle(baseTitle: string, partNumber: number, totalParts: number): string {
  const clean = baseTitle.trim() || 'Uploaded Knowledge Guide';
  if (totalParts <= 1) {
    return clean.slice(0, 160);
  }
  const suffix = ` (Part ${partNumber} of ${totalParts})`;
  const maxBaseLen = Math.max(1, 160 - suffix.length);
  return `${clean.slice(0, maxBaseLen).trim()}${suffix}`;
}

/**
 * Splits long knowledge content into parts <= maxChars each, preferring natural
 * boundaries in order: Markdown headings -> blank-line paragraphs -> newlines -> spaces.
 */
export function splitContentIntoParts(
  content: string,
  maxChars = MAX_KNOWLEDGE_DOC_CHARS,
): string[] {
  const normalized = content.trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const parts: string[] = [];
  let cursor = 0;

  while (cursor < normalized.length) {
    const remaining = normalized.length - cursor;
    if (remaining <= maxChars) {
      const tail = normalized.slice(cursor).trim();
      if (tail) parts.push(tail);
      break;
    }

    const windowText = normalized.slice(cursor, cursor + maxChars);
    const minSearchIdx = Math.floor(maxChars * 0.35);

    let splitAt = -1;

    // 1. Prefer splitting right before a Markdown heading (## or ### or #)
    const headingRegex = /\n(?=#{1,3}\s+[^\n]+)/g;
    let match: RegExpExecArray | null;
    while ((match = headingRegex.exec(windowText)) !== null) {
      if (match.index >= minSearchIdx) {
        splitAt = match.index;
      }
    }

    // 2. Next prefer paragraph break (\n\n)
    if (splitAt === -1) {
      const paraIdx = windowText.lastIndexOf('\n\n');
      if (paraIdx >= minSearchIdx) {
        splitAt = paraIdx;
      }
    }

    // 3. Next prefer single line break (\n)
    if (splitAt === -1) {
      const lineIdx = windowText.lastIndexOf('\n');
      if (lineIdx >= minSearchIdx) {
        splitAt = lineIdx;
      }
    }

    // 4. Next prefer word boundary (space/tab)
    if (splitAt === -1) {
      const spaceIdx = windowText.lastIndexOf(' ');
      if (spaceIdx >= minSearchIdx) {
        splitAt = spaceIdx;
      }
    }

    // 5. Absolute fallback if a continuous non-whitespace token exceeds maxChars
    if (splitAt <= 0) {
      splitAt = maxChars;
    }

    const chunk = normalized.slice(cursor, cursor + splitAt).trim();
    if (chunk) {
      parts.push(chunk);
    }

    cursor += splitAt;
    while (cursor < normalized.length && /\s/.test(normalized[cursor])) {
      cursor += 1;
    }
  }

  return parts;
}

export function refreshImportDraftParts(
  draft: KnowledgeFileImportDraft,
  existingIds: Set<string>,
): KnowledgeFileImportDraft {
  const totalParts = draft.parts.length;
  const cleanBase = slugifyDestination(draft.baseSlug);
  const nextParts = draft.parts.map((part, idx) => {
    const partNumber = idx + 1;
    const nextId = buildPartSlug(cleanBase || 'uploaded-guide', partNumber, totalParts);
    const nextTitle = buildPartTitle(draft.baseTitle, partNumber, totalParts);
    return {
      ...part,
      partNumber,
      id: nextId,
      title: nextTitle,
      hasConflict: existingIds.has(nextId) || !isValidSlug(nextId),
    };
  });

  return {
    ...draft,
    parts: nextParts,
  };
}

export function parseKnowledgeFileContent(params: {
  fileName: string;
  fileSizeBytes: number;
  rawText: string;
  existingIds: Set<string>;
}): { draft?: KnowledgeFileImportDraft; error?: string } {
  const metaError = validateKnowledgeFileMeta({
    name: params.fileName,
    size: params.fileSizeBytes,
  });
  if (metaError) return { error: metaError };

  const normalized = normalizeUploadedKnowledgeText(params.rawText);
  if (normalized.error || !normalized.text) {
    return { error: normalized.error || 'Could not read content from this file.' };
  }

  const rawParts = splitContentIntoParts(normalized.text, MAX_KNOWLEDGE_DOC_CHARS);
  if (rawParts.length === 0) {
    return { error: 'No readable text content found in this file.' };
  }
  if (rawParts.length > MAX_KNOWLEDGE_PARTS) {
    return {
      error: `This file splits into ${rawParts.length} parts (limit is ${MAX_KNOWLEDGE_PARTS} parts per upload). Please split it into smaller files first.`,
    };
  }

  const baseTitle = extractTitleFromMarkdown(normalized.text, params.fileName);
  const baseSlug = slugifyDestination(baseTitle) || 'uploaded-guide';
  const totalParts = rawParts.length;

  const initialDraft: KnowledgeFileImportDraft = {
    fileName: params.fileName,
    fileSizeBytes: params.fileSizeBytes,
    totalChars: normalized.text.length,
    baseTitle,
    baseSlug,
    slugManuallyEdited: false,
    place: 'India',
    topic: 'guide',
    language: 'en',
    sourceName: `Uploaded File (${params.fileName.slice(0, 80)})`,
    sourceUrl: '',
    reviewDate: new Date().toISOString().slice(0, 10),
    status: 'draft',
    parts: rawParts.map((content, idx) => {
      const partNumber = idx + 1;
      const id = buildPartSlug(baseSlug, partNumber, totalParts);
      return {
        partNumber,
        id,
        title: buildPartTitle(baseTitle, partNumber, totalParts),
        content,
        hasConflict: params.existingIds.has(id) || !isValidSlug(id),
      };
    }),
  };

  return { draft: initialDraft };
}
