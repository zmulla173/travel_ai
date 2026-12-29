import { auth } from '../../lib/firebase';
import { getGuestSessionId } from '../chat/chatApi';
import {
  ExchangeRatesPayload,
  TripDay,
  TripInput,
  TripProposal,
  TripUsageSnapshot,
} from '../../types/trip';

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

export async function fetchTripLimits(): Promise<TripUsageSnapshot | null> {
  try {
    const guestId = getGuestSessionId();
    const headers = await getAuthHeaders();
    const resp = await fetch(`/api/chat/limits?guestSessionId=${encodeURIComponent(guestId)}`, {
      method: 'GET',
      headers,
    });
    if (!resp.ok) return null;
    return (await resp.json()) as TripUsageSnapshot;
  } catch {
    return null;
  }
}

export async function fetchExchangeRates(): Promise<ExchangeRatesPayload> {
  const resp = await fetch('/api/currency/rates', { method: 'GET' });
  const payload = (await resp.json().catch(() => ({}))) as ExchangeRatesPayload & { error?: string };
  if (!resp.ok || !payload.rates) {
    throw new Error(
      payload.error || 'Live exchange rates are temporarily unavailable. Showing original amounts only.',
    );
  }
  return payload;
}

export interface GenerateItineraryResponse {
  itinerary: {
    title: string;
    summary: string;
    assumptions: string[];
    days: TripDay[];
  };
  usage: TripUsageSnapshot;
  model: string;
}

export async function generateItineraryApi(input: TripInput): Promise<GenerateItineraryResponse> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/trips/generate', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...input,
      guestSessionId: getGuestSessionId(),
    }),
  });
  const payload = (await resp.json().catch(() => ({}))) as Partial<GenerateItineraryResponse> & {
    error?: string;
    usage?: TripUsageSnapshot;
  };
  if (!resp.ok || !payload.itinerary) {
    const err = new Error(payload.error || 'Unable to generate itinerary right now.') as Error & {
      usage?: TripUsageSnapshot;
    };
    err.usage = payload.usage;
    throw err;
  }
  return payload as GenerateItineraryResponse;
}

export async function regenerateDayApi(
  input: TripInput,
  dayNumber: number,
  existingDaysSummary: string,
  instruction?: string,
): Promise<{ day: TripDay; usage: TripUsageSnapshot; model: string }> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/trips/regenerate-day', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...input,
      dayNumber,
      existingDaysSummary,
      instruction,
      guestSessionId: getGuestSessionId(),
    }),
  });
  const payload = (await resp.json().catch(() => ({}))) as {
    day?: TripDay;
    usage?: TripUsageSnapshot;
    model?: string;
    error?: string;
  };
  if (!resp.ok || !payload.day) {
    const err = new Error(payload.error || 'Unable to regenerate that day right now.') as Error & {
      usage?: TripUsageSnapshot;
    };
    err.usage = payload.usage;
    throw err;
  }
  return {
    day: payload.day,
    usage: payload.usage as TripUsageSnapshot,
    model: payload.model || '',
  };
}

export async function proposeChangeApi(
  input: TripInput,
  currentDays: TripDay[],
  instruction: string,
): Promise<{ proposal: TripProposal; usage: TripUsageSnapshot; model: string }> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/trips/propose-change', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...input,
      currentDays,
      instruction,
      guestSessionId: getGuestSessionId(),
    }),
  });
  const payload = (await resp.json().catch(() => ({}))) as {
    proposal?: TripProposal;
    usage?: TripUsageSnapshot;
    model?: string;
    error?: string;
  };
  if (!resp.ok || !payload.proposal) {
    const err = new Error(payload.error || 'Unable to prepare a proposed change right now.') as Error & {
      usage?: TripUsageSnapshot;
    };
    err.usage = payload.usage;
    throw err;
  }
  return {
    proposal: payload.proposal,
    usage: payload.usage as TripUsageSnapshot,
    model: payload.model || '',
  };
}
