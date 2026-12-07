import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateExpression as evaluate, calculateRows, convertExpression, convertRowFormat, formatClipboardNumber, formatNumber, formatInputNumber, formatPastedNumber, MathInputError } from '../math.mjs';
import { calculateBoard } from '../references.mjs';
import { initialWorkspace } from '../model.mjs';

test('ordinary precedence, parentheses, signed numbers, and right-associative powers', () => {
  for (const [expression, expected] of [
    ['24 * 8 + 50', 242], ['(24 + 8) * 3', 96], ['3 × 95', 285], ['36 ÷ 3', 12],
    ['4 − 7', -3], ['-3 * -2', 6], ['-2^2', -4], ['(-2)^2', 4], ['2^3^2', 512],
    ['2^-3', 0.125], ['4 / 2 * 3', 6], ['1 - 2 - 3', -4], ['+12 + .5', 12.5]
  ]) assert.equal(evaluate(expression), expected, expression);
});

test('percentages are explicit fractions; thousands and exponents are accepted', () => {
  assert.equal(evaluate('20%'), 0.2);
  assert.equal(evaluate('150 × 20%'), 30);
  assert.equal(evaluate('(30 + 20)%'), 0.5);
  assert.equal(evaluate('1,234,567.89 + 0.11'), 1234568);
  assert.equal(evaluate('1e3 + 2.5e-1'), 1000.25);
});

test('incomplete expressions, division by zero, and unsupported syntax produce errors', () => {
  for (const expression of ['1 +', '2 / 0', '2/(3-3)', '(2+3', '2+3)', '4 5', '1,5', '12,34', '1e', 'NaN', 'Infinity', '1e999', '1+alert(1)', 'globalThis', '2**3', '2(3)', 'sqrt(9)', '<script>']) {
    assert.throws(() => evaluate(expression), MathInputError, expression);
  }
  assert.throws(() => evaluate('('.repeat(70) + '1' + ')'.repeat(70)), MathInputError);
  assert.throws(() => evaluate('1'.repeat(1001)), MathInputError);
  assert.equal(evaluate('  '), null);
  assert.equal(evaluate('-0'), 0);
});

test('left operators fold top to bottom after evaluating individual expressions', () => {
  const result = calculateRows([
    { operator: '=', expression: '100' }, { operator: '+', expression: '2 * 5' },
    { operator: '*', expression: '1.2' }, { operator: '-', expression: '12' },
    { operator: '/', expression: '3' }
  ]);
  assert.equal(result.total, 40);
  assert.equal(result.count, 5);
  assert.equal(result.hasError, false);
  assert.equal(calculateRows([{ operator: '=', expression: '0.1 + 0.2' }]).total, 0.1 + 0.2);
  assert.equal(calculateRows([{ operator: '+', expression: '7' }, { operator: '=', expression: '3' }]).total, 3);
});

test('calculation and copying retain representable digits; rounding belongs to display', () => {
  for (const input of ['123456789012345', '9007199254740991', '1.2345678901234567']) {
    assert.equal(calculateRows([{ operator: '=', expression: input }]).total, Number(input));
  }
  assert.equal(formatNumber(123456789012345), '123,456,789,012,345');
  assert.equal(formatNumber(0.1 + 0.2), '0.3');
});

test('explicit Brazilian input syntax supports grouping, decimals, powers, and percentages', () => {
  for (const [input, expected] of [['1.234', 1234], ['1.234,56', 1234.56], [',5 + 1,5', 2], ['(1.000 + 500) × 20%', 300], ['2,5e-1', 0.25]]) {
    assert.equal(evaluate(input, 'pt-BR'), expected);
  }
  for (const input of ['1,234.56', '1.23', '1.23.456']) assert.throws(() => evaluate(input, 'pt-BR'), MathInputError);
  assert.equal(calculateRows([{ operator: '=', expression: '1.234,56' }, { operator: '+', expression: ',44' }], 'pt-BR').total, 1235);
});

test('input format conversion preserves digits and values, including unfinished expressions', () => {
  for (const source of ['1,234.56 + .44', '123456789012345', '1.25e-12 × 20%', '-(1,234 + 50.25)']) {
    const converted = convertExpression(source, 'en-US', 'pt-BR');
    assert.equal(evaluate(source), evaluate(converted, 'pt-BR'));
    assert.equal(convertExpression(converted, 'pt-BR', 'en-US'), source);
  }
  assert.equal(convertExpression('', 'en-US', 'pt-BR'), '');
  assert.equal(convertExpression('1,234 +', 'en-US', 'pt-BR'), '1.234 +');
  assert.equal(convertExpression('1.25 / 0', 'en-US', 'pt-BR'), '1,25 / 0');
  assert.throws(() => convertExpression('1,25', 'en-US', 'pt-BR'));
});

test('empty lines are ignored but invalid lines never produce a misleading total', () => {
  assert.equal(calculateRows([{ operator: '/', expression: '' }, { operator: '+', expression: '2' }]).total, 2);
  for (const row of [{ operator: '/', expression: '0' }, { operator: '+', expression: '2+' }, { operator: '?', expression: '2' }]) {
    const result = calculateRows([{ operator: '=', expression: '100' }, row]);
    assert.equal(result.total, null);
    assert.equal(result.hasError, true);
    assert.ok(result.results[1].error);
  }
});

test('pasted numbers group only integer digits and retain the board convention for ambiguous separators', () => {
  for (const [input, english, brazilian] of [
    ['1234567', '1,234,567', '1.234.567'],
    ['−1234567.8900', '−1,234,567.8900', '−1.234.567,8900'],
    ['+1234567,8900', '+1,234,567.8900', '+1.234.567,8900'],
    ['1.234,50', '1,234.50', '1.234,50'],
    ['1,234.50', '1,234.50', '1.234,50'],
    ['1.234', '1.234', '1.234'], ['1,234', '1,234', '1,234'],
    [' -12345678901234567890.00e-12 ', ' -12,345,678,901,234,567,890.00e-12 ', ' -12.345.678.901.234.567.890,00e-12 '],
    ['.125', '.125', ',125'], ['12345.', '12,345.', '12.345,'],
    ['@[FY 1234] + 12345', '@[FY 1234] + 12345', '@[FY 1234] + 12345'],
    ['1,2,34', '1,2,34', '1,2,34']
  ]) {
    assert.equal(formatPastedNumber(input, 'en-US'), english);
    assert.equal(formatPastedNumber(input, 'pt-BR'), brazilian);
  }
});

test('the starter scenarios have correct totals', () => {
  const board = initialWorkspace().boards[0];
  const totals = calculateBoard(board);
  assert.deepEqual(board.cards.map(card => totals.get(card.id).total), [1360, 760, 600, 3144]);
  board.cards[1].rows[1].expression = '3 × 110';
  assert.equal(calculateBoard(board).get(board.cards[2].id).total, 555);
});

test('copied totals keep their value when pasted into either board format', () => {
  const locales = ['en-US', 'pt-BR'];
  for (const source of locales) {
    for (const value of [1.234, -98.765, 0.001, 999.123, 1234.567, 1234, -1.2345678901234567, 0.1 + 0.2, 1.234e-27, 1.234e25, Number.MIN_VALUE, Number.MAX_VALUE, 0]) {
      const copied = formatClipboardNumber(value, source);
      for (const destination of locales) {
        assert.equal(evaluate(formatPastedNumber(copied, destination), destination), value);
      }
    }
  }
  assert.equal(formatClipboardNumber(1.234, 'en-US'), '1.2340');
  assert.equal(formatClipboardNumber(1.234, 'pt-BR'), '1,2340');
  assert.equal(formatClipboardNumber(-1.234e-27, 'pt-BR'), '-1,2340e-27');
  assert.equal(formatClipboardNumber(1234.567, 'en-US'), '1234.567');
  assert.equal(formatClipboardNumber(1234, 'pt-BR'), '1234');
  assert.equal(formatClipboardNumber(12.34, 'pt-BR'), '12,34');
  assert.equal(formatInputNumber(1.234, 'en-US'), '1.234');
  assert.equal(formatInputNumber(1.234, 'pt-BR'), '1,234');
  assert.equal(formatInputNumber(1234567.89, 'pt-BR'), '1234567,89');
  assert.equal(formatNumber(1.25e-7, 'number', 'pt-BR'), '1,25e-7');
});

test('retained mixed-format rows require review even when the destination could parse them', () => {
  const row = { operator: '=', expression: '1,000 + 2,50' };
  assert.equal(convertRowFormat(row, 'en-US', 'pt-BR'), 'review');
  assert.equal(row.expression, '1,000 + 2,50');
  assert.equal(calculateRows([row], 'pt-BR').total, null);
  assert.equal(calculateRows([{ ...row, excluded: true }], 'pt-BR').total, 0);
  assert.equal(convertRowFormat(row, 'pt-BR', 'en-US'), 'review');
  assert.equal(row.expression, '1,000 + 2,50');
  assert.equal(calculateRows([{ ...row, needsFormatReview: false }], 'pt-BR').total, 3.5);
  const decimal = { operator: '=', expression: '-2,50e2' };
  assert.equal(convertRowFormat(decimal, 'en-US', 'pt-BR'), 'retained');
  assert.equal(calculateRows([decimal], 'pt-BR').total, -250);
});

test('display formatting rounds consistently, preserves small values, and supports currency', () => {
  assert.equal(formatNumber(0.1 + 0.2), '0.3');
  assert.equal(formatNumber(1360, 'USD'), '$1,360.00');
  assert.equal(formatNumber(1360.4, 'JPY'), '¥1,360');
  assert.equal(formatNumber(null), '—');
  assert.equal(formatNumber(0.00000001), '1e-8');
  assert.equal(formatNumber(123456.78901234), '123,456.789012');
});

test('Brazilian Portuguese formatting changes display without changing expression parsing', () => {
  assert.equal(formatNumber(3160.5, 'BRL', 'pt-BR'), 'R$\u00a03.160,50');
  assert.equal(formatNumber(1500.25, 'number', 'pt-BR'), '1.500,25');
  assert.equal(formatNumber(1360, 'USD', 'pt-BR'), 'US$\u00a01.360,00');
  assert.equal(formatNumber(3160.5, 'BRL', 'en-US'), 'R$3,160.50');
  assert.equal(evaluate('1,500.25 + 0.75'), 1501);
});
