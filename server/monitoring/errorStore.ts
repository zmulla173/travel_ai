export type MonitoringSource = 'client' | 'server';

export interface MonitoringErrorEntry {
  id: string;
  timestamp: string;
  source: MonitoringSource;
  route: string;
  name: string;
  message: string;
}

const MAX_STORED_ERRORS = 50;
const recentErrors: MonitoringErrorEntry[] = [];

export function scrubMonitoringText(raw: unknown, maxLength = 240): string {
  if (typeof raw !== 'string') return '';
  return raw
    // Strip bearer/JWT-like tokens
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]*)?/g, '[redacted-token]')
    // Strip Google/Gemini/Pinecone API keys and Api-Key headers
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-api-key]')
    .replace(/pcsk_[0-9A-Za-z_-]{10,}/g, '[redacted-api-key]')
    .replace(/(api[-_]?key|x-goog-api-key|key)\s*[:=]\s*[^\s&"',;]+/gi, '$1=[redacted]')
    // Strip email addresses
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]')
    // Strip URL query strings and hashes
    .replace(/([/?][^\s?#]+)\?[^\s#]*/g, '$1')
    .replace(/#[^\s]*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function scrubServerLog(raw: unknown): string {
  const text = raw instanceof Error ? `${raw.name}: ${raw.message}` : String(raw || '');
  return scrubMonitoringText(text, 320);
}

export function scrubRoutePath(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const clean = raw.split('?')[0].split('#')[0].trim();
  if (!clean.startsWith('/')) return '/';
  return clean.slice(0, 80) || '/';
}

export function recordMonitoringError(input: {
  source: MonitoringSource;
  route?: unknown;
  name?: unknown;
  message: unknown;
}): MonitoringErrorEntry | null {
  const message = scrubMonitoringText(input.message, 240);
  if (!message) return null;

  const entry: MonitoringErrorEntry = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    source: input.source,
    route: scrubRoutePath(input.route),
    name: scrubMonitoringText(input.name, 48) || 'Error',
    message,
  };

  recentErrors.unshift(entry);
  if (recentErrors.length > MAX_STORED_ERRORS) {
    recentErrors.length = MAX_STORED_ERRORS;
  }
  return entry;
}

export function getRecentMonitoringErrors(limit = 20): MonitoringErrorEntry[] {
  const safeLimit = Math.max(1, Math.min(limit, MAX_STORED_ERRORS));
  return recentErrors.slice(0, safeLimit);
}
