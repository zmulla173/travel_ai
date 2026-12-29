import { auth } from '../../lib/firebase';
import { SupportedCurrency } from '../../types/account';
import { ChatLanguage, ChatUsageSnapshot } from '../../types/chat';
import { KnowledgeCitation } from '../../types/knowledge';

const GUEST_SESSION_STORAGE_KEY = 'taverse_guest_session_id';

export function getGuestSessionId(): string {
  try {
    const existing = sessionStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `g-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(GUEST_SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'anon-session';
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const currentUser = auth.currentUser;
    if (currentUser && !currentUser.isAnonymous) {
      const token = await currentUser.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Fall back to guest tier
  }
  return headers;
}

export async function fetchChatLimits(): Promise<ChatUsageSnapshot | null> {
  try {
    const guestId = getGuestSessionId();
    const headers = await getAuthHeaders();
    const resp = await fetch(`/api/chat/limits?guestSessionId=${encodeURIComponent(guestId)}`, {
      method: 'GET',
      headers,
    });
    if (!resp.ok) return null;
    return (await resp.json()) as ChatUsageSnapshot;
  } catch {
    return null;
  }
}

export interface StreamChatRequest {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: ChatLanguage;
  currency: SupportedCurrency;
  memoryNotes: string[];
  signal?: AbortSignal;
  onMeta?: (usage: ChatUsageSnapshot, model: string) => void;
  onCitations?: (citations: KnowledgeCitation[]) => void;
  onDelta: (text: string) => void;
  onDone?: (usage?: ChatUsageSnapshot) => void;
  onError: (message: string, usage?: ChatUsageSnapshot) => void;
}

export async function streamChatReply(req: StreamChatRequest): Promise<void> {
  const headers = await getAuthHeaders();

  let response: Response;
  try {
    response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: req.message,
        history: req.history,
        language: req.language,
        currency: req.currency,
        memoryNotes: req.memoryNotes,
        guestSessionId: getGuestSessionId(),
      }),
      signal: req.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return;
    }
    req.onError('Could not reach the AI server. Please check your connection and try again.');
    return;
  }

  if (!response.ok) {
    try {
      const payload = (await response.json()) as { error?: string; usage?: ChatUsageSnapshot };
      req.onError(payload.error || 'Request failed.', payload.usage);
    } catch {
      req.onError(`Server returned error (${response.status}).`);
    }
    return;
  }

  if (!response.body) {
    req.onError('Streaming response was empty.');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const processBlock = (block: string) => {
    const lines = block.split('\n');
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');

    try {
      const parsed = JSON.parse(rawData) as Record<string, unknown>;
      if (eventName === 'meta' && parsed.usage) {
        req.onMeta?.(parsed.usage as ChatUsageSnapshot, String(parsed.model || ''));
      } else if (eventName === 'citations' && Array.isArray(parsed.citations)) {
        req.onCitations?.(parsed.citations as KnowledgeCitation[]);
      } else if (eventName === 'delta' && typeof parsed.text === 'string') {
        req.onDelta(parsed.text);
      } else if (eventName === 'done') {
        req.onDone?.(parsed.usage as ChatUsageSnapshot | undefined);
      } else if (eventName === 'error') {
        req.onError(
          typeof parsed.message === 'string' ? parsed.message : 'The AI stream ended with an error.',
          parsed.usage as ChatUsageSnapshot | undefined,
        );
      }
    } catch {
      // Ignore malformed SSE chunk
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sepIndex = buffer.indexOf('\n\n');
      while (sepIndex !== -1) {
        const block = buffer.slice(0, sepIndex).trim();
        buffer = buffer.slice(sepIndex + 2);
        if (block) processBlock(block);
        sepIndex = buffer.indexOf('\n\n');
      }
    }
    const tail = buffer.trim();
    if (tail) processBlock(tail);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return;
    }
    req.onError('The connection dropped while receiving the reply. Please try again.');
  }
}
