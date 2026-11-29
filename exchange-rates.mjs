export const RATE_URL = 'https://economia.awesomeapi.com.br/json/last/USD-BRL';
export const RATE_STORAGE_KEY = 'margin.exchange-rate.v1';
export const RATE_REFRESH_MS = 5 * 60 * 1000;
export const RATE_SOURCE_URL = 'https://docs.awesomeapi.com.br/api-de-moedas';
const CLOCK_TOLERANCE = 5 * 60 * 1000;
const marketDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
export const quoteDay = time => marketDate.format(new Date(time));
export const oppositeCurrency = currency => currency === 'BRL' ? 'USD' : currency === 'USD' ? 'BRL' : null;

/** The same midpoint is used in both directions; amounts never leave the browser. */
export function convertCurrency(amount, from, to, brlPerUsd) {
  if (!Number.isFinite(amount) || !Number.isFinite(brlPerUsd) || brlPerUsd <= 0 || oppositeCurrency(from) !== to) throw new Error('Invalid currency conversion.');
  const converted = from === 'USD' ? amount * brlPerUsd : amount / brlPerUsd;
  if (!Number.isFinite(converted)) throw new Error('The converted amount is too large.');
  return converted;
}

function validQuote(quote, now) {
  return quote?.base === 'USD' && quote.quote === 'BRL' && Number.isFinite(quote.rate) && quote.rate > 0
    && Number.isFinite(quote.quotedAt) && quote.quotedAt > 0 && quote.quotedAt <= quote.checkedAt + CLOCK_TOLERANCE
    && Number.isFinite(quote.checkedAt) && quote.checkedAt > 0 && quote.checkedAt <= now + CLOCK_TOLERANCE;
}

export function parseQuote(data, checkedAt = Date.now()) {
  const item = data?.USDBRL;
  const numeric = value => typeof value === 'number' || (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value));
  if (item?.code !== 'USD' || item.codein !== 'BRL' || ![item.bid, item.ask, item.timestamp].every(numeric)) throw new Error('Invalid exchange-rate response.');
  const bid = Number(item.bid), ask = Number(item.ask);
  const quote = { base: 'USD', quote: 'BRL', rate: bid + (ask - bid) / 2, quotedAt: Number(item.timestamp) * 1000, checkedAt };
  if (bid <= 0 || ask < bid || !validQuote(quote, checkedAt)) throw new Error('Invalid exchange-rate response.');
  return quote;
}

/** One in-flight request per page. Cached quotes are never marked as freshly checked. */
export function createExchangeRates({ fetchImpl = globalThis.fetch, storage = () => globalThis.localStorage, now = Date.now, onChange = () => {}, timeoutMs = 8000 } = {}) {
  let quote = null;
  try {
    const cached = JSON.parse(storage()?.getItem(RATE_STORAGE_KEY) ?? 'null');
    if (validQuote(cached, now())) quote = cached;
  } catch { /* A missing or unreadable rate cache must not affect the workspace. */ }
  let loading = false, verified = false, error = false, pending, lastAttempt = null;
  const current = () => ({ quote, loading, verified, error });
  const refreshDelay = () => lastAttempt === null || quoteDay(now()) !== quoteDay(lastAttempt) ? 0 : Math.max(0, lastAttempt + RATE_REFRESH_MS - now());
  function refresh({ force = false } = {}) {
    if (pending) return pending;
    const started = now();
    if (!force && lastAttempt !== null && started >= lastAttempt && started - lastAttempt < RATE_REFRESH_MS && quoteDay(started) === quoteDay(lastAttempt)) return Promise.resolve(current());
    lastAttempt = started;
    loading = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    pending = Promise.resolve().then(async () => {
      try {
        const response = await fetchImpl(RATE_URL, { signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!response.ok) throw new Error(`Exchange-rate request failed: ${response.status}`);
        const next = parseQuote(await response.json(), now());
        // An older intermediary response must not replace a more recent quote.
        if (quote && next.quotedAt < quote.quotedAt) throw new Error('An older exchange rate was returned.');
        quote = next;
        verified = true;
        error = false;
        try { storage()?.setItem(RATE_STORAGE_KEY, JSON.stringify(quote)); } catch { /* Keep the live rate usable when browser storage is full. */ }
      } catch {
        error = true;
        verified = false;
      } finally {
        clearTimeout(timer);
        pending = null;
        loading = false;
        onChange(current());
      }
      return current();
    });
    onChange(current());
    return pending;
  }
  return { current, refresh, refreshDelay };
}
