/** A small arithmetic parser. User input is never executed as JavaScript. */
export class MathInputError extends Error {
  constructor(message) { super(message); this.name = 'MathInputError'; }
}

const numberPatterns = {
  'en-US': /^(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/,
  'pt-BR': /^(?:(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d*)?|,\d+)(?:[eE][+-]?\d+)?/
};
const canonicalNumber = (value, locale) => locale === 'pt-BR' ? value.replaceAll('.', '').replace(',', '.') : value.replaceAll(',', '');
const groupDigits = (digits, separator) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
export const FORMAT_REVIEW_MESSAGE = 'Review the number separators, then edit the expression or use it as written.';
export const mentions = source => [...source.matchAll(/@\[(?:\\.|[^\]\\])*\]/g)];

// A generated calculator name can grow after the user has finished writing a formula.
// Allow its label in addition to the formula budget, including escapes and a duplicate-name suffix.
const formulaBudget = 1000;
const maxLabelLength = 2 * 100 + ' · 200'.length;
const maxExpandedLength = formulaBudget + Math.floor(formulaBudget / 3) * maxLabelLength;
export function expressionLimit(source) {
  if (source.length > maxExpandedLength) return maxExpandedLength;
  if (!source.includes('@[') || !source.includes(']')) return formulaBudget;
  return mentions(source).reduce((limit, [token]) => limit + Math.min(token.length - 3, maxLabelLength), formulaBudget);
}
export const expressionFits = source => source.length <= formulaBudget || source.length <= expressionLimit(source);

/** Group a single pasted literal as text so fractions, exponents and long integers keep every digit. */
export function formatPastedNumber(text, locale = 'en-US') {
  const parts = text.match(/^(\s*)([+\-−]?)([\d.,]+)([eE][+-]?\d+)?(\s*)$/);
  if (!parts) return text;
  const [, before, sign, mantissa, exponent = '', after] = parts;
  const source = [locale, locale === 'pt-BR' ? 'en-US' : 'pt-BR']
    .find(candidate => numberPatterns[candidate].exec(mantissa)?.[0] === mantissa);
  if (!source) return text;
  const [integer, fraction] = canonicalNumber(mantissa, source).split('.');
  const grouped = groupDigits(integer, locale === 'pt-BR' ? '.' : ',');
  const decimal = locale === 'pt-BR' ? ',' : '.';
  return before + sign + grouped + (fraction === undefined ? '' : decimal + fraction) + exponent + after;
}

/** The replacement range can include existing thousands separators on either side of the caret. */
export function numberPasteEdit(value, start, end, text, locale) {
  const before = value.slice(0, start);
  if (/@\[(?:\\.|[^\]\\])*$|@[^@\[\]\n]*$/.test(before)) return null;
  const left = before.match(/[\d.,]+$/)?.[0] || '';
  const right = value.slice(end).match(/^[\d.,]+/)?.[0] || '';
  const from = start - left.length;
  if (/[eE][+-]?$/.test(before.slice(0, from))) return null;
  if (!left && !right) {
    const insert = formatPastedNumber(text, locale);
    return insert === text ? null : { start, end, insert, caret: start + insert.length };
  }
  // Digits inserted into a fraction or an exponent must never acquire grouping.
  const decimal = locale === 'pt-BR' ? ',' : '.';
  if (!/^\d+$/.test(text) || left.includes(decimal)) return null;
  const separator = locale === 'pt-BR' ? '.' : ',';
  const rightInteger = right.split(decimal)[0];
  const remaining = rightInteger.replaceAll(separator, '');
  const digits = left.replaceAll(separator, '') + text + remaining;
  const insert = groupDigits(digits, separator);
  if (insert === left + text + rightInteger) return null;
  const suffixLength = remaining.length + Math.floor(remaining.length / 3);
  return { start: from, end: end + rightInteger.length, insert, caret: from + insert.length - suffixLength };
}

export function convertExpression(source, from, to) {
  if (from === to || !source.trim()) return source;
  let converted = '', offset = 0;
  while (offset < source.length) {
    const mention = source.slice(offset).match(/^@\[(?:\\.|[^\]\\])*\]/);
    if (mention) { converted += mention[0]; offset += mention[0].length; continue; }
    const number = source.slice(offset).match(numberPatterns[from]);
    if (!number) {
      if ('.,'.includes(source[offset])) throw new MathInputError('Invalid number separator.');
      converted += source[offset++]; continue;
    }
    if (/^[\d.,]/.test(source.slice(offset + number[0].length))) throw new MathInputError('Invalid number separator.');
    // Swap only literal separators, preserving all digits, grouping, and exponents.
    converted += number[0].replace(/[.,]/g, separator => separator === '.' ? ',' : '.');
    offset += number[0].length;
  }
  return converted;
}

export function convertRowFormat(row, from, to) {
  if (row.needsFormatReview) return 'review';
  try {
    row.expression = convertExpression(row.expression, from, to);
    return 'converted';
  } catch {
    // A lone literal which only parses in the new format has one possible reading.
    const unsigned = row.expression.trim().replace(/^[+−-]/, '');
    if (unsigned && numberPatterns[to].exec(unsigned)?.[0] === unsigned) return 'retained';
    row.needsFormatReview = true;
    return 'review';
  }
}

export function evaluateExpression(source, inputLocale = 'en-US', resolveReference) {
  if (typeof source !== 'string') throw new MathInputError('Enter a number or expression.');
  const input = source.trim();
  if (!input) return null;
  if (!expressionFits(input)) throw new MathInputError('This expression is too long.');
  const tokens = [];
  let offset = 0;
  let referenceIndex = 0;
  while (offset < input.length) {
    if (/\s/.test(input[offset])) { offset++; continue; }
    const rest = input.slice(offset);
    const reference = rest.match(/^@\[(?:\\.|[^\]\\])*\]/);
    const number = rest.match(numberPatterns[inputLocale] || numberPatterns['en-US']);
    if (reference) {
      if (!resolveReference) throw new MathInputError('Choose a calculator from the @ suggestions.');
      tokens.push({ type: 'number', value: resolveReference(reference[0], referenceIndex++) });
      offset += reference[0].length;
    } else if (number) {
      tokens.push({ type: 'number', value: Number(canonicalNumber(number[0], inputLocale)) });
      offset += number[0].length;
    } else if ('+-*/^()%×÷−'.includes(input[offset])) {
      const symbol = input[offset++];
      tokens.push({ type: ({ '×': '*', '÷': '/', '−': '-' })[symbol] || symbol });
    } else {
      throw new MathInputError('.,'.includes(input[offset]) ? (inputLocale === 'pt-BR' ? 'Use a comma for decimals and periods for thousands: 1.500,25.' : 'Use a period for decimals and commas for thousands: 1,500.25.') : 'Use numbers, + − × ÷ ^, %, and parentheses.');
    }
    if (tokens.length > 300) throw new MathInputError('Try a shorter expression.');
  }
  tokens.push({ type: 'end' });
  let cursor = 0;
  let depth = 0;
  const finite = (value) => {
    if (!Number.isFinite(value)) throw new MathInputError('This result is outside the supported range.');
    return value;
  };
  function expression(minimum = 0) {
    if (++depth > 60) throw new MathInputError('Too many nested operations.');
    const token = tokens[cursor++];
    let value;
    if (token.type === 'number') value = finite(token.value);
    else if (token.type === '+' || token.type === '-') value = (token.type === '-' ? -1 : 1) * expression(3);
    else if (token.type === '(') {
      value = expression();
      if (tokens[cursor]?.type !== ')') throw new MathInputError('Close the parentheses to finish this line.');
      cursor++;
    } else throw new MathInputError('Add a number to finish this line.');
    while (true) {
      const op = tokens[cursor]?.type;
      if (op === '%') { value = finite(value / 100); cursor++; continue; }
      const precedence = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 }[op];
      if (precedence === undefined || precedence < minimum) break;
      cursor++;
      const right = expression(op === '^' ? precedence : precedence + 1);
      if (op === '/' && right === 0) throw new MathInputError('A number cannot be divided by zero.');
      value = finite(op === '+' ? value + right : op === '-' ? value - right : op === '*' ? value * right : op === '/' ? value / right : value ** right);
    }
    depth--;
    return value;
  }
  const result = expression();
  if (tokens[cursor].type !== 'end') throw new MathInputError(tokens[cursor].type === ')' ? 'There is an extra closing parenthesis.' : 'Add an operator between numbers.');
  return Object.is(result, -0) ? 0 : result;
}

/** Resolve each expression first, then apply its left-hand operator top to bottom. */
export function calculateRows(rows, inputLocale = 'en-US', resolveReference) {
  let total = 0;
  let hasError = false;
  let count = 0;
  const results = rows.map((row) => {
    if (row.excluded) return { value: null, error: null };
    try {
      if (row.needsFormatReview) throw new MathInputError(FORMAT_REVIEW_MESSAGE);
      const value = evaluateExpression(row.expression, inputLocale, resolveReference && ((token, index) => resolveReference(token, row, index)));
      if (value === null) return { value: null, error: null };
      count++;
      if (!['=', '+', '-', '*', '/'].includes(row.operator)) throw new MathInputError('Choose a valid line operation.');
      if (row.operator === '/' && value === 0) throw new MathInputError('A number cannot be divided by zero.');
      total = row.operator === '=' ? value : row.operator === '+' ? total + value : row.operator === '-' ? total - value : row.operator === '*' ? total * value : total / value;
      if (!Number.isFinite(total)) throw new MathInputError('The total is outside the supported range.');
      return { value, error: null };
    } catch (error) {
      hasError = true;
      return { value: null, error: error.message };
    }
  });
  return { total: hasError ? null : Object.is(total, -0) ? 0 : total, results, count, hasError };
}

const decimalSeparator = (text, locale) => locale === 'pt-BR' ? text.replace('.', ',') : text;
export const formatInputNumber = (value, locale = 'en-US') => decimalSeparator(String(value), locale);

export function formatClipboardNumber(value, locale = 'en-US') {
  // A fourth fractional digit distinguishes 1.234 from a grouped integer in the other format.
  return formatInputNumber(value, locale).replace(/^-?\d{1,3}[.,]\d{3}(?=e|$)/, '$&0');
}

const formatters = new Map();
export function formatNumber(value, currency = 'number', locale = 'en-US') {
  if (value === null || !Number.isFinite(value)) return '—';
  if (currency === 'number' && value !== 0 && (Math.abs(value) < 0.000001 || Math.abs(value) >= 1e15)) {
    return decimalSeparator(value.toExponential(5).replace(/\.?0+e/, 'e'), locale);
  }
  const key = `${locale}:${currency}`;
  if (!formatters.has(key)) {
    formatters.set(key, new Intl.NumberFormat(locale, currency === 'number'
      ? { maximumFractionDigits: 6 }
      : { style: 'currency', currency, minimumFractionDigits: currency === 'JPY' ? 0 : 2, maximumFractionDigits: currency === 'JPY' ? 0 : 2 }));
  }
  return formatters.get(key).format(value);
}
