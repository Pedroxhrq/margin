import { createExchangeRates, convertCurrency, oppositeCurrency, quoteDay, RATE_SOURCE_URL } from './exchange-rates.mjs';
import { formatInputNumber, formatNumber } from './math.mjs';
import { $, escape } from './dom.mjs';
import { icon } from './icons.mjs';
import { t, getLocale } from './i18n.mjs';

const h = text => escape(t(text));
const dateTime = time => new Intl.DateTimeFormat(getLocale(), { timeZone: 'America/Sao_Paulo', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(time);

export function conversionButton() {
  return `<button class="conversion-button" data-action="conversion-menu" aria-label="${h('Convert currency')}" title="${h('Convert currency · R$ / US$')}" aria-haspopup="dialog">${icon('exchange')}<span>${h('Convert')}</span></button>`;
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
  const rates = createExchangeRates();
  const snapshots = new Map(), pending = new Map();
  function result(card, calculation = calculationFor(card)) {
    const saved = snapshots.get(card.id);
    return card.conversion && !calculation.hasError && saved?.amount === calculation.total && saved.from === card.currency && Number.isFinite(saved.value)
      ? { value: saved.value, currency: oppositeCurrency(saved.from) } : null;
  }
  function update(card, calculation = calculationFor(card)) {
    const element = cardElement(card.id);
    if (!element) return;
    const panel = $('.card-conversion', element);
    const enabled = Boolean(card.conversion && oppositeCurrency(card.currency));
    panel.hidden = !enabled;
    element.classList.toggle('has-conversion', enabled);
    $('.conversion-button', element).classList.toggle('active', enabled);
    if (!enabled) return;
    const saved = snapshots.get(card.id), loading = pending.has(card.id);
    const converted = result(card, calculation), quote = saved?.quote;
    $('.conversion-direction span', panel).textContent = `${card.currency} → ${oppositeCurrency(card.currency)}`;
    const output = $('.converted-value', panel);
    output.textContent = calculation.hasError ? t('Check a line') : converted ? formatNumber(converted.value, converted.currency, board().inputLocale) : '—';
    output.classList.toggle('long-total', Boolean(converted) && output.textContent.length > 12);
    output.title = converted ? t('Full-precision total: {total}', { total: formatInputNumber(converted.value, board().inputLocale) }) : '';
    output.classList.toggle('conversion-error', calculation.hasError);
    $('[data-action="copy-converted"]', panel).disabled = !converted || loading;
    $('[data-action="convert-currency"]', panel).disabled = loading || calculation.hasError;
    panel.setAttribute('aria-busy', String(loading));
    $('.conversion-rate', panel).textContent = quote ? `US$ 1 = R$ ${new Intl.NumberFormat(board().inputLocale, { maximumFractionDigits: 6 }).format(quote.rate)}` : '';
    $('.conversion-rate', panel).title = t('Market midpoint · fees and taxes not included');
    const date = $('.conversion-date', panel);
    date.textContent = quote ? t('Quote: {date}', { date: dateTime(quote.quotedAt) }) : '';
    date.dateTime = quote ? new Date(quote.quotedAt).toISOString() : '';
    date.title = quote ? t('Times in Brasília. Last checked: {date}', { date: dateTime(quote.checkedAt) }) : '';
    const message = loading ? 'Checking the latest rate…'
      : calculation.hasError ? 'Fix the expression before converting.'
      : saved && (saved.amount !== calculation.total || saved.from !== card.currency) ? 'Total changed. Click Convert to update.'
      : saved?.overflow ? 'Amount too large'
      : saved?.error ? (quote ? 'Saved rate · could not refresh.' : 'Could not load the rate. Click Convert to retry.')
      : !saved ? 'Click Convert to check the latest rate.'
      : quote && quoteDay(quote.quotedAt) !== quoteDay(Date.now()) ? 'Latest available quote; no quote for today yet.' : '';
    const status = $('.conversion-status', panel);
    status.textContent = t(message); status.hidden = !message;
    status.classList.toggle('rate-warning', Boolean(saved?.error));
  }
  async function convert(card) {
    const calculation = calculationFor(card);
    if (!card.conversion || !oppositeCurrency(card.currency) || calculation.hasError || pending.has(card.id)) return;
    const request = { amount: calculation.total, from: card.currency };
    pending.set(card.id, request); update(card, calculation);
    const { quote, error } = await rates.refresh({ force: true });
    if (pending.get(card.id) !== request) return;
    pending.delete(card.id);
    let value, overflow = false;
    if (quote) try { value = convertCurrency(request.amount, request.from, oppositeCurrency(request.from), quote.rate); } catch { overflow = true; }
    snapshots.set(card.id, { ...request, quote, error, value, overflow });
    const current = board().cards.find(item => item.id === card.id);
    if (current) update(current);
  }
  function clear(id) { snapshots.delete(id); pending.delete(id); }
  return { update, result, convert, clear };
}
