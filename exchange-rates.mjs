const usdBrl = { base: 'USD', quote: 'BRL' };
const pairs = [usdBrl, { base: 'CNY', quote: 'BRL' }, { base: 'USD', quote: 'CNY' }];
export const exchangeSymbols = { BRL: 'R$', USD: 'US$', CNY: 'CN¥' };
export const rateUrl = ({ base, quote } = usdBrl) => `https://economia.awesomeapi.com.br/json/last/${base}-${quote}`;
export const RATE_URL = rateUrl();
export const RATE_STORAGE_KEY = 'margin.exchange-rate.v1';
export const RATE_REFRESH_MS = 5 * 60 * 1000;
export const RATE_SOURCE_URL = 'https://docs.awesomeapi.com.br/api-de-moedas';
const CLOCK_TOLERANCE = 5 * 60 * 1000;
const marketDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
export const quoteDay = time => marketDate.format(new Date(time));
export const ratePair = (from, to) => pairs.find(({ base, quote }) =>
  (from === base && to === quote) || (from === quote && to === base));

export function defaultConversionTarget(from) {
  const pair = pairs.find(({ base, quote }) => from === base || from === quote);
  if (!pair) return null;
  return from === pair.base ? pair.quote : pair.base;
}

/** The same midpoint is used in both directions; amounts never leave the browser. */
export function convertCurrency(amount, from, to, rate) {
  const pair = ratePair(from, to);
  if (!pair || !Number.isFinite(amount) || !Number.isFinite(rate) || rate <= 0) throw new Error('Invalid currency conversion.');
  const converted = from === pair.base ? amount * rate : amount / rate;
  if (!Number.isFinite(converted)) throw new Error('The converted amount is too large.');
  return converted;
}

function validQuote(quote, now, pair) {
  return quote?.base === pair.base && quote.quote === pair.quote && Number.isFinite(quote.rate) && quote.rate > 0
    && Number.isFinite(quote.quotedAt) && quote.quotedAt > 0 && quote.quotedAt <= quote.checkedAt + CLOCK_TOLERANCE
    && Number.isFinite(quote.checkedAt) && quote.checkedAt > 0 && quote.checkedAt <= now + CLOCK_TOLERANCE;
}

export function parseQuote(data, checkedAt = Date.now(), pair = usdBrl) {
  const item = data?.[pair.base + pair.quote];
  const numeric = value => typeof value === 'number' || (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value));
  if (item?.code !== pair.base || item.codein !== pair.quote || ![item.bid, item.ask, item.timestamp].every(numeric)) throw new Error('Invalid exchange-rate response.');
  const bid = Number(item.bid), ask = Number(item.ask);
  const quote = { ...pair, rate: bid + (ask - bid) / 2, quotedAt: Number(item.timestamp) * 1000, checkedAt };
  if (bid <= 0 || ask < bid || !validQuote(quote, checkedAt, pair)) throw new Error('Invalid exchange-rate response.');
  return quote;
}

/** Both directions of a pair share its pending request and last usable quote. */
export function createExchangeRates({ pair = usdBrl, fetchImpl = globalThis.fetch, storage = () => globalThis.localStorage, now = Date.now, onChange = () => {}, timeoutMs = 8000 } = {}) {
  // Keep the original USD/BRL cache available to existing boards.
  const storageKey = pair.base === 'USD' && pair.quote === 'BRL' ? RATE_STORAGE_KEY : `${RATE_STORAGE_KEY}.${pair.base}-${pair.quote}`;
  let quote = null;
  try {
    const cached = JSON.parse(storage()?.getItem(storageKey) ?? 'null');
    if (validQuote(cached, now(), pair)) quote = cached;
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
        const response = await fetchImpl(rateUrl(pair), { signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!response.ok) throw new Error(`Exchange-rate request failed: ${response.status}`);
        const next = parseQuote(await response.json(), now(), pair);
        // An older intermediary response must not replace a more recent quote.
        if (quote && next.quotedAt < quote.quotedAt) throw new Error('An older exchange rate was returned.');
        quote = next;
        verified = true;
        error = false;
        try { storage()?.setItem(storageKey, JSON.stringify(quote)); } catch { /* Keep the live rate usable when browser storage is full. */ }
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
