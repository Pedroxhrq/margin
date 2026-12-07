import test from 'node:test';
import assert from 'node:assert/strict';
import { convertCurrency, parseQuote, createExchangeRates, ratePair, RATE_URL, RATE_STORAGE_KEY, RATE_REFRESH_MS } from '../exchange-rates.mjs';
import { initialWorkspace, validateWorkspace } from '../model.mjs';

const time = Date.parse('2026-11-18T18:00:00Z');
const payload = (bid = '5.99', ask = '6.01', quotedAt = time - 10000) => ({ USDBRL: { code: 'USD', codein: 'BRL', bid, ask, timestamp: String(quotedAt / 1000) } });
const response = data => ({ ok: true, json: async () => data });
const memory = value => {
  const items = new Map(value ? [[RATE_STORAGE_KEY, JSON.stringify(value)]] : []);
  return { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value) };
};

test('BRL/USD conversion uses one reciprocal rate without intermediate rounding', () => {
  assert.equal(convertCurrency(600, 'BRL', 'USD', 6), 100);
  assert.equal(convertCurrency(100, 'USD', 'BRL', 6), 600);
  assert.equal(convertCurrency(-9, 'USD', 'BRL', 5.5), -49.5);
  assert.equal(convertCurrency(0, 'BRL', 'USD', 5.5), 0);
  assert.equal(convertCurrency(1, 'BRL', 'USD', 3), 1 / 3);
  for (const rate of [0, -1, Infinity, NaN, '6']) assert.throws(() => convertCurrency(1, 'USD', 'BRL', rate));
  assert.throws(() => convertCurrency(10, 'EUR', 'BRL', 6));
  assert.throws(() => convertCurrency(Infinity, 'BRL', 'USD', 6));
  assert.throws(() => convertCurrency(Number.MAX_VALUE, 'USD', 'BRL', 6));
});

test('quotes validate the pair, prices and UTC timestamp and use the bid/ask midpoint', () => {
  const quote = parseQuote(payload(), time);
  assert.deepEqual(quote, { base: 'USD', quote: 'BRL', rate: 6, quotedAt: time - 10000, checkedAt: time });
  for (const data of [null, {}, payload('0', '6'), payload('7', '6'), payload('', '6'), payload('Infinity', '6'), payload(null, '6'), payload('5', '6', time + 86400000), payload('5', '6', 0), { USDBRL: { ...payload().USDBRL, code: 'EUR' } }]) assert.throws(() => parseQuote(data, time));
});

test('yuan quotes use the direct market pair in both directions and keep separate offline caches', async () => {
  const storage = memory(parseQuote(payload(), time));
  for (const [base, quote, rate] of [['USD', 'CNY', 7.25], ['CNY', 'BRL', .8]]) {
    const pair = ratePair(quote, base);
    assert.deepEqual(pair, { base, quote });
    assert.equal(ratePair(base, quote), pair);
    assert.equal(convertCurrency(100, base, quote, rate), 100 * rate);
    assert.equal(convertCurrency(100 * rate, quote, base, rate), 100);
    assert.throws(() => parseQuote(payload(), time, pair));
    const data = { [base + quote]: { ...payload().USDBRL, code: base, codein: quote, bid: String(rate), ask: String(rate) } };
    const rates = createExchangeRates({ pair, now: () => time, storage: () => storage, fetchImpl: async url => {
      assert.equal(url, 'https://economia.awesomeapi.com.br/json/last/' + base + '-' + quote);
      return response(data);
    } });
    assert.equal(rates.current().quote, null);
    assert.equal((await rates.refresh()).quote.rate, rate);
  }
  for (const [from, to, rate] of [['USD', 'BRL', 6], ['BRL', 'CNY', .8], ['CNY', 'USD', 7.25]]) {
    const rates = createExchangeRates({ pair: ratePair(from, to), now: () => time, storage: () => storage, fetchImpl: async () => response({}) });
    const offline = await rates.refresh();
    assert.equal(offline.error, true);
    assert.equal(offline.quote.rate, rate);
  }
  for (const currency of ['CNY', 'JPY', 'number']) assert.throws(() => convertCurrency(10, 'CNY', currency, 1));
});

test('requests are shared, refreshed after five minutes, and never include workspace amounts', async () => {
  let now = time, calls = 0, release;
  const gate = new Promise(resolve => { release = resolve; });
  const storage = memory();
  const rates = createExchangeRates({ now: () => now, storage: () => storage, fetchImpl: async (url, options) => {
    calls++; assert.equal(url, RATE_URL); assert.equal(options.credentials, 'omit'); assert.equal(options.body, undefined);
    await gate; return response(payload());
  } });
  const first = rates.refresh(), second = rates.refresh({ force: true });
  assert.equal(first, second);
  release(); await first;
  assert.equal(calls, 1); assert.equal(rates.current().verified, true);
  await rates.refresh(); assert.equal(calls, 1);
  now += RATE_REFRESH_MS; await rates.refresh(); assert.equal(calls, 2);
  await rates.refresh({ force: true }); assert.equal(calls, 3);
  assert.equal(JSON.parse(storage.getItem(RATE_STORAGE_KEY)).checkedAt, now);
});

test('a new Brasília calendar day invalidates the refresh window', async () => {
  let now = Date.parse('2026-11-19T02:59:50Z'), calls = 0;
  const rates = createExchangeRates({ now: () => now, storage: () => memory(), fetchImpl: async () => { calls++; return response(payload('5', '6', now - 1000)); } });
  await rates.refresh(); now += 20000; await rates.refresh();
  assert.equal(calls, 2);
});

test('offline, HTTP and invalid responses retain a clearly unverified saved quote', async () => {
  const cached = parseQuote(payload(), time);
  for (const fetchImpl of [async () => { throw new Error('Offline'); }, async () => ({ ok: false, status: 429 }), async () => response(payload('5', '6', time - 20000)), async () => response({})]) {
    const storage = memory(cached);
    const rates = createExchangeRates({ now: () => time, storage: () => storage, fetchImpl });
    assert.equal(rates.current().verified, false);
    await rates.refresh();
    assert.equal(rates.current().error, true); assert.equal(rates.current().verified, false);
    assert.deepEqual(rates.current().quote, cached);
    assert.deepEqual(JSON.parse(storage.getItem(RATE_STORAGE_KEY)), cached);
  }
});

test('timeouts end loading, and storage failures do not discard a successful live quote', async () => {
  const timed = createExchangeRates({ now: () => time, storage: () => memory(), timeoutMs: 10, fetchImpl: (_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('Aborted')))) });
  await timed.refresh();
  assert.equal(timed.current().loading, false); assert.equal(timed.current().error, true); assert.equal(timed.current().quote, null);
  const rates = createExchangeRates({ now: () => time, storage: () => { throw new Error('Quota'); }, fetchImpl: async () => response(payload()) });
  await rates.refresh();
  assert.equal(rates.current().quote.rate, 6); assert.equal(rates.current().verified, true);
});

test('malformed or future-dated rate caches are ignored and a reload still checks the network', async () => {
  for (const cached of [{ rate: 6 }, { ...parseQuote(payload(), time), checkedAt: time + 86400000 }, { ...parseQuote(payload(), time), rate: -5 }]) {
    const rates = createExchangeRates({ now: () => time, storage: () => memory(cached), fetchImpl: async () => response(payload()) });
    assert.equal(rates.current().quote, null);
  }
  let calls = 0;
  const rates = createExchangeRates({ now: () => time, storage: () => memory(parseQuote(payload(), time)), fetchImpl: async () => { calls++; return response(payload()); } });
  await rates.refresh(); assert.equal(calls, 1);
});

test('conversion preferences survive backups while legacy and unsupported currencies stay unconverted', () => {
  const workspace = initialWorkspace();
  const cards = workspace.boards[0].cards;
  cards[0].conversion = true; cards[0].height = 240;
  cards[1].conversion = true; cards[1].currency = 'BRL';
  cards[2].conversion = true; cards[2].currency = 'EUR';
  const imported = validateWorkspace(JSON.parse(JSON.stringify(workspace)), { freshIds: true });
  assert.deepEqual(imported.boards[0].cards.map(card => card.conversion), [true, true, false, false]);
  assert.deepEqual(imported.boards[0].cards.map(card => card.conversionTarget), ['BRL', 'USD', null, null]);
  assert.equal(imported.boards[0].cards[0].height, 360);
  assert.equal(imported.boards[0].cards[1].currency, 'BRL');
  delete cards[0].conversion;
  assert.equal(validateWorkspace(workspace).boards[0].cards[0].conversion, false);
  cards[0].currency = 'BRL'; cards[0].conversion = true; cards[0].conversionTarget = 'CNY';
  cards[1].currency = 'CNY'; cards[1].conversionTarget = 'USD';
  const restored = validateWorkspace(JSON.parse(JSON.stringify(workspace)), { freshIds: true }).boards[0].cards;
  assert.deepEqual(restored.slice(0, 2).map(card => [card.currency, card.conversionTarget]), [['BRL', 'CNY'], ['CNY', 'USD']]);
  for (const invalid of ['CNY', 'JPY']) {
    cards[1].conversionTarget = invalid;
    assert.equal(validateWorkspace(workspace).boards[0].cards[1].conversion, false);
  }
});
