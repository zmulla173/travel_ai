const WINDOW_MS = 60_000;
const MAX_REPORTS_PER_WINDOW = 5;
const reportTimestamps: number[] = [];
let listenersAttached = false;

function scrubClientText(raw: string, maxLen = 220): string {
  return raw
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/\?[^\s]*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function reportClientError(err: unknown, sourceHint = 'Runtime'): void {
  const now = Date.now();
  while (reportTimestamps.length > 0 && now - reportTimestamps[0] > WINDOW_MS) {
    reportTimestamps.shift();
  }
  if (reportTimestamps.length >= MAX_REPORTS_PER_WINDOW) {
    return;
  }
  reportTimestamps.push(now);

  const name =
    err instanceof Error && err.name
      ? scrubClientText(err.name, 48)
      : scrubClientText(sourceHint, 48);
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Unexpected client error';
  const message = scrubClientText(rawMessage, 220);
  if (!message) return;

  const route =
    typeof window !== 'undefined' && window.location?.pathname
      ? window.location.pathname.slice(0, 80)
      : '/';

  void fetch('/api/monitoring/error', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({ name, message, route }),
  }).catch(() => {
    // Never throw inside error monitor
  });
}

export function initGlobalErrorMonitoring(): void {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  window.addEventListener('error', (event) => {
    if (event.error) {
      reportClientError(event.error, 'WindowError');
    } else if (event.message) {
      reportClientError(event.message, 'WindowError');
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, 'UnhandledRejection');
  });
}
