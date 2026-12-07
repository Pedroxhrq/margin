import { convertExpression, expressionFits } from './math.mjs';
import { mentions, mentionToken, refreshReferenceLabels } from './references.mjs';
import { defaultConversionTarget, ratePair } from './exchange-rates.mjs';
export const STORAGE_KEY = 'margin.workspace.v1';
export const COLORS = ['green', 'lavender', 'peach', 'blue', 'pink', 'yellow'];
export const CURRENCIES = ['number', 'USD', 'EUR', 'GBP', 'BRL', 'JPY', 'CNY'];
export const CARD_WIDTH = 354;
export const DEFAULT_COLUMN_RATIO = .46;
export const MAX_COLUMN_RATIO = .75;
export const MIN_CARD_WIDTH = 300;
export const MAX_CARD_WIDTH = 1000;
export const MIN_CARD_HEIGHT = 240;
export const minimumCardHeight = card => card.conversion ? 360 : MIN_CARD_HEIGHT;
export const MAX_CARD_HEIGHT = 1600;
// The board's displayed 100% uses the compact layout formerly shown at 90%.
export const BASE_CANVAS_SCALE = 0.9;
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2;
export const uid = () => globalThis.crypto.randomUUID();
export const newRow = (operator = '+', expression = '', annotation = '') => ({ id: uid(), operator, expression, annotation, references: {}, excluded: false, needsFormatReview: false });
export const newCard = (options = {}) => ({ id: uid(), title: 'Untitled calculation', description: '', color: 'lavender', currency: 'number', x: 0, y: 0, conversion: false, conversionTarget: options.conversion ? defaultConversionTarget(options.currency) : null, columnRatio: DEFAULT_COLUMN_RATIO, width: CARD_WIDTH, height: null, rows: [newRow('='), newRow()], ...options });
export const newBoard = (title = 'Untitled board', description = '', inputLocale = 'en-US') => ({ id: uid(), title, description, inputLocale, view: 'canvas', camera: { x: 28, y: 28, zoom: 1 }, cards: [] });

export function initialWorkspace(translate = (value) => value, inputLocale = 'en-US') {
  const board = newBoard('My scratchpad', 'A little space for your everyday what-ifs.');
  board.cards = [
    newCard({ title: 'Monthly rhythm', description: 'The essentials, with room to breathe.', color: 'green', currency: 'USD', x: 0, y: 18, rows: [newRow('=', '3,200', 'The monthly income'), newRow('-', '1,150', 'A place to call home'), newRow('-', '240 + 85', 'Groceries + coffee'), newRow('-', '65', 'The subscriptions'), newRow('-', '300', 'A gift to future me')] }),
    newCard({ title: 'A weekend away', description: 'Two people. Three days. No alarm clocks.', color: 'lavender', currency: 'USD', x: 378, y: 42, rows: [newRow('=', '2 × 180', 'Flights for two'), newRow('+', '3 × 95', 'A cozy little stay'), newRow('+', '160', 'Good food, of course'), newRow('+', '75', 'A little wandering'), newRow('-', '120', 'That travel credit')] }),
    newCard({ title: 'The side project', description: 'Good work deserves a little working out.', color: 'peach', currency: 'USD', x: 836, y: 445, width: 400, height: 286, rows: [newRow('=', '48 × 75', 'Design · 48 hours'), newRow('+', '450', 'Development'), newRow('-', '120', 'Tools & resources'), newRow('-', '3,930 × 20%', 'Set aside for later')] })
  ];
  board.title = translate(board.title);
  board.description = translate(board.description);
  for (const card of board.cards) {
    card.title = translate(card.title);
    card.description = translate(card.description);
    for (const row of card.rows) {
      row.annotation = translate(row.annotation);
      row.expression = convertExpression(row.expression, 'en-US', inputLocale);
    }
  }
  const linkedRow = (operator, source, annotation) => {
    const token = mentionToken(source.title);
    return { ...newRow(operator, token, translate(annotation)), references: { [token]: source.id } };
  };
  board.cards.splice(2, 0, newCard({
    title: translate('After the trip'), description: translate('Change the hotel price to see what you’ll have left.'),
    color: 'blue', currency: 'USD', x: 756, y: 0, width: 420,
    rows: [linkedRow('=', board.cards[0], 'Monthly balance'), linkedRow('-', board.cards[1], 'Trip cost')]
  }));
  board.inputLocale = inputLocale;
  return { version: 1, activeBoardId: board.id, boards: [board] };
}

/** Validate storage and import files; only explicitly supported fields survive. */
export function validateWorkspace(input, { freshIds = false } = {}) {
  const fail = () => { throw new Error('This is not a valid Margin workspace. Choose a JSON backup exported from Margin.'); };
  if (!input || input.version !== 1 || !Array.isArray(input.boards) || input.boards.length < 1 || input.boards.length > 50) fail();
  const ids = new Set();
  const id = (value) => {
    if (freshIds || typeof value !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value) || ids.has(value)) value = uid();
    ids.add(value);
    return value;
  };
  const string = (value, max) => typeof value === 'string' && value.length <= max ? value : fail();
  const coordinate = (value, fallback = 0) => Number.isFinite(value) ? Math.max(-100000, Math.min(100000, value)) : fallback;
  let activeBoardId;
  const boards = input.boards.map((board) => {
    if (!board || !Array.isArray(board.cards) || board.cards.length > 200) fail();
    const boardId = id(board.id);
    if (board.id === input.activeBoardId) activeBoardId = boardId;
    const cardIds = new Map();
    const validated = {
      id: boardId, title: string(board.title, 100), description: string(board.description ?? '', 300), inputLocale: board.inputLocale === 'pt-BR' ? 'pt-BR' : 'en-US', view: board.view === 'list' ? 'list' : 'canvas',
      camera: { x: coordinate(board.camera?.x, 28), y: coordinate(board.camera?.y, 28), zoom: Number.isFinite(board.camera?.zoom) ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, board.camera.zoom)) : 1 },
      cards: board.cards.map((card) => {
        if (!card || !Array.isArray(card.rows) || card.rows.length < 1 || card.rows.length > 200) fail();
        const target = card.conversionTarget ?? defaultConversionTarget(card.currency);
        const conversion = card.conversion === true && Boolean(ratePair(card.currency, target));
        const cardId = id(card.id);
        if (!cardIds.has(card.id)) cardIds.set(card.id, cardId);
        return {
          id: cardId, title: string(card.title, 100), description: string(card.description ?? '', 300), color: COLORS.includes(card.color) ? card.color : 'lavender', currency: CURRENCIES.includes(card.currency) ? card.currency : 'number', x: coordinate(card.x), y: coordinate(card.y),
          conversion, conversionTarget: conversion ? target : null,
          columnRatio: Number.isFinite(card.columnRatio) ? Math.max(0, Math.min(MAX_COLUMN_RATIO, card.columnRatio)) : DEFAULT_COLUMN_RATIO,
          width: Number.isFinite(card.width) ? Math.max(MIN_CARD_WIDTH, Math.min(MAX_CARD_WIDTH, Math.round(card.width))) : CARD_WIDTH,
          height: Number.isFinite(card.height) ? Math.max(minimumCardHeight({ conversion }), Math.min(MAX_CARD_HEIGHT, Math.round(card.height))) : null,
          rows: card.rows.map((row) => {
            if (!row || !['=', '+', '-', '*', '/'].includes(row.operator)) fail();
            const expression = row.expression;
            if (typeof expression !== 'string' || !expressionFits(expression)) fail();
            const entries = Object.entries(row.references || {});
            if (entries.length > 300) fail();
            const counts = new Map();
            if (entries.length) for (const [token] of mentions(expression)) counts.set(token, (counts.get(token) || 0) + 1);
            const references = {};
            const validId = value => typeof value === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(value);
            for (const [token, target] of entries) {
              if (token.length > 1000 || !/^@\[(?:\\.|[^\]\\])*\]$/.test(token)) fail();
              if (Array.isArray(target)) {
                if (target.length !== counts.get(token) || !target.every(value => value === null || validId(value))) fail();
              } else if (!validId(target)) fail();
              if (counts.has(token)) references[token] = target;
            }
            return { id: id(row.id), operator: row.operator, expression, annotation: string(row.annotation, 300), references, excluded: row.excluded === true, needsFormatReview: row.needsFormatReview === true };
          })
        };
      })
    };
    for (const card of validated.cards) for (const row of card.rows) {
      const remap = target => target === null ? null : cardIds.get(target) || target;
      for (const [token, target] of Object.entries(row.references)) row.references[token] = Array.isArray(target) ? target.map(remap) : remap(target);
    }
    refreshReferenceLabels(validated);
    return validated;
  });
  return { version: 1, activeBoardId: activeBoardId ?? boards[0].id, boards };
}
