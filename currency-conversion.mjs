import { createExchangeRates, convertCurrency, exchangeSymbols, ratePair, quoteDay, RATE_SOURCE_URL } from './exchange-rates.mjs';
import { formatInputNumber, formatNumber } from './math.mjs';
import { $, escape } from './dom.mjs';
import { icon } from './icons.mjs';
import { t, getLocale } from './i18n.mjs';

const h = text => escape(t(text));
const dateTime = time => new Intl.DateTimeFormat(getLocale(), { timeZone: 'America/Sao_Paulo', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(time);

export function conversionButton() {
  return `<button class="conversion-button" data-action="conversion-menu" aria-label="${h('Convert currency')}" title="${h('Convert currency · BRL / USD / CNY')}" aria-haspopup="dialog">${icon('exchange')}<span>${h('Convert')}</span></button>`;
}
export function conversionPanel() {
  return `<section class="card-conversion" aria-label="${h('Currency conversion')}" hidden>
    <div class="conversion-heading"><button class="conversion-direction" data-action="conversion-menu" aria-label="${h('Conversion options')}" aria-haspopup="dialog"><span></span>${icon('chevron-down')}</button><div class="conversion-actions"><button class="button convert-now" data-action="convert-currency">${icon('exchange')}<span>${h('Convert')}</span></button><button class="icon-button" data-action="remove-conversion" aria-label="${h('Remove conversion')}" title="${h('Remove conversion')}">${icon('close')}</button></div></div>
    <div class="conversion-result"><output class="converted-value" aria-label="${h('Converted total')}">—</output><button class="icon-button" data-action="copy-converted" aria-label="${h('Copy converted total')}" title="${h('Copy converted total')}">${icon('copy')}</button></div>
    <div class="conversion-rate"></div><div class="conversion-details"><time class="conversion-date"></time><a href="${RATE_SOURCE_URL}" target="_blank" rel="noopener noreferrer">AwesomeAPI</a></div>
    <p class="conversion-status" role="status" hidden></p>
  </section>`;
}

/** A quote and amount are captured only by an explicit Convert action. */
export function createCurrencyConversion({ board, cardElement, calculationFor }) {
  const ratesByPair = new Map();
  const snapshots = new Map(), pending = new Map();
  const matchesDirection = (record, card) => record?.from === card.currency && record.to === card.conversionTarget;
  function result(card, calculation = calculationFor(card)) {
    const saved = snapshots.get(card.id);
    return card.conversion && !calculation.hasError && matchesDirection(saved, card) && saved.amount === calculation.total && Number.isFinite(saved.value)
      ? { value: saved.value, currency: saved.to } : null;
  }
  function update(card, calculation = calculationFor(card)) {
    const element = cardElement(card.id);
    if (!element) return;
    const panel = $('.card-conversion', element);
    const enabled = card.conversion;
    panel.hidden = !enabled;
    element.classList.toggle('has-conversion', enabled);
    $('.conversion-button', element).classList.toggle('active', enabled);
    if (!enabled) return;
    const snapshot = snapshots.get(card.id);
    const saved = matchesDirection(snapshot, card) ? snapshot : null;
    const loading = matchesDirection(pending.get(card.id), card);
    const converted = result(card, calculation), quote = saved?.quote;
    $('.conversion-direction span', panel).textContent = `${card.currency} → ${card.conversionTarget}`;
    const output = $('.converted-value', panel);
    output.textContent = calculation.hasError ? t('Check a line') : converted ? formatNumber(converted.value, converted.currency, board().inputLocale) : '—';
    output.classList.toggle('long-total', Boolean(converted) && output.textContent.length > 12);
    output.title = converted ? t('Full-precision total: {total}', { total: formatInputNumber(converted.value, board().inputLocale) }) : '';
    output.classList.toggle('conversion-error', calculation.hasError);
    $('[data-action="copy-converted"]', panel).disabled = !converted || loading;
    $('[data-action="convert-currency"]', panel).disabled = loading || calculation.hasError;
    panel.setAttribute('aria-busy', String(loading));
    $('.conversion-rate', panel).textContent = quote ? `${exchangeSymbols[quote.base]} 1 = ${exchangeSymbols[quote.quote]} ${new Intl.NumberFormat(board().inputLocale, { maximumFractionDigits: 6 }).format(quote.rate)}` : '';
    $('.conversion-rate', panel).title = t('Market midpoint · fees and taxes not included');
    const date = $('.conversion-date', panel);
    date.textContent = quote ? t('Quote: {date}', { date: dateTime(quote.quotedAt) }) : '';
    date.dateTime = quote ? new Date(quote.quotedAt).toISOString() : '';
    date.title = quote ? t('Times in Brasília. Last checked: {date}', { date: dateTime(quote.checkedAt) }) : '';
    const message = loading ? 'Checking the latest rate…'
      : calculation.hasError ? 'Fix the expression before converting.'
      : saved && saved.amount !== calculation.total ? 'Total changed. Click Convert to update.'
      : saved?.overflow ? 'Amount too large'
      : saved?.error ? (quote ? 'Saved rate · could not refresh.' : 'Could not load the rate. Click Convert to retry.')
      : !saved ? 'Click Convert to check the latest rate.'
      : quote && quoteDay(quote.quotedAt) !== quoteDay(Date.now()) ? 'Latest available quote; no quote for today yet.' : '';
    const status = $('.conversion-status', panel);
    status.textContent = t(message); status.hidden = !message;
    status.classList.toggle('rate-warning', Boolean(saved?.error));
  }
  async function convert(card) {
    if (!card?.conversion) return;
    const pair = ratePair(card.currency, card.conversionTarget);
    const calculation = calculationFor(card);
    if (!pair || calculation.hasError || matchesDirection(pending.get(card.id), card)) return;
    const request = { amount: calculation.total, from: card.currency, to: card.conversionTarget };
    pending.set(card.id, request); update(card, calculation);
    if (!ratesByPair.has(pair)) ratesByPair.set(pair, createExchangeRates({ pair }));
    const { quote, error } = await ratesByPair.get(pair).refresh({ force: true });
    if (pending.get(card.id) !== request) return;
    pending.delete(card.id);
    let value, overflow = false;
    if (quote) try { value = convertCurrency(request.amount, request.from, request.to, quote.rate); } catch { overflow = true; }
    snapshots.set(card.id, { ...request, quote, error, value, overflow });
    const current = board().cards.find(item => item.id === card.id);
    if (current) update(current);
  }
  function clear(id) { snapshots.delete(id); pending.delete(id); }
  return { update, result, convert, clear };
}
