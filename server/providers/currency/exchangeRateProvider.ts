export type SupportedCurrency = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';

export interface ExchangeRatesResult {
  base: SupportedCurrency;
  rates: Record<SupportedCurrency, number>;
  source: string;
  date: string;
  fetchedAt: string;
  cached: boolean;
}

const SUPPORTED: SupportedCurrency[] = ['INR', 'USD', 'EUR', 'GBP', 'JPY'];
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let cache: { data: ExchangeRatesResult; expiresAt: number } | null = null;

/**
 * Fetches live reference exchange rates (base INR) from Frankfurter API (ECB data).
 * Never invents fallback rates — throws an honest error if upstream is unreachable.
 */
export async function getExchangeRates(): Promise<ExchangeRatesResult> {
  const now = Date.now();
  if (cache && now < cache.expiresAt) {
    return { ...cache.data, cached: true };
  }

  const targets = SUPPORTED.filter((c) => c !== 'INR').join(',');
  const url = `https://api.frankfurter.app/latest?from=INR&to=${targets}`;

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Exchange rate provider returned HTTP ${response.status}.`);
  }

  const payload = (await response.json()) as {
    base?: string;
    date?: string;
    rates?: Record<string, number>;
  };

  if (!payload.rates || !payload.date) {
    throw new Error('Exchange rate provider returned an incomplete response.');
  }

  const rates: Record<SupportedCurrency, number> = {
    INR: 1,
    USD: Number(payload.rates.USD),
    EUR: Number(payload.rates.EUR),
    GBP: Number(payload.rates.GBP),
    JPY: Number(payload.rates.JPY),
  };

  for (const code of SUPPORTED) {
    if (!Number.isFinite(rates[code]) || rates[code] <= 0) {
      throw new Error(`Missing valid exchange rate for ${code}.`);
    }
  }

  const result: ExchangeRatesResult = {
    base: 'INR',
    rates,
    source: 'European Central Bank via Frankfurter API',
    date: payload.date,
    fetchedAt: new Date().toISOString(),
    cached: false,
  };

  cache = { data: result, expiresAt: now + CACHE_TTL_MS };
  return result;
}
