import { $, $$ } from './dom.mjs';
import { autosizeCard, fitContentWidth } from './card-layout.mjs';
import { MIN_CARD_WIDTH, MAX_CARD_WIDTH, minimumCardHeight, MAX_CARD_HEIGHT, BASE_CANVAS_SCALE, MIN_ZOOM, MAX_ZOOM } from './model.mjs';
import { t } from './i18n.mjs';

export function createCanvasController({ canvas, world, board, cardElement, isStacked, zoomWithWheel, editingLayout, snapshot, finishEdit, closePopover, checkpoint, pushHistory, saveSoon, renderWorld, announce, toast, selectCard, suppressNextClick, afterGesture }) {
  let tool = 'select', spaceHeld = false, gesture;
  let wheelZoomDelta = 0, lastWheelZoomTime = 0, lastWheelDirection = 0;
  const cardById = id => board().cards.find(card => card.id === id);
function setCardSize(card, width, height) {
  width = Math.max(MIN_CARD_WIDTH, Math.min(MAX_CARD_WIDTH, Math.round(width)));
  height = height === null ? null : Math.max(minimumCardHeight(card), Math.min(MAX_CARD_HEIGHT, Math.round(height)));
  if (card.width === width && card.height === height) return false;
  card.width = width;
  card.height = height;
  const element = cardElement(card.id);
  element.style.setProperty('--card-width', `${width}px`);
  element.style.setProperty('--card-height', height === null ? 'auto' : `${height}px`);
  autosizeCard(element);
  return true;
}
function announceSize(card) {
  announce(t('{name} resized to {width} × {height}.', { name: card.title || t('Calculator'), width: card.width, height: cardElement(card.id).offsetHeight }));
}

function fitCardToContent(card) {
  if (!card || isStacked()) return;
  finishEdit();
  const before = snapshot();
  setCardSize(card, card.width, null);
  setCardSize(card, fitContentWidth(cardElement(card.id)), null);
  if (snapshot() !== before) { pushHistory(before); saveSoon(); }
  announceSize(card);
}

function applyCamera() {
  const { x, y, zoom } = board().camera;
  const scale = zoom * BASE_CANVAS_SCALE;
  // Layout zoom paints glyphs at their displayed size instead of scaling a cached bitmap.
  const pixels = window.devicePixelRatio || 1;
  const left = Math.round(x * pixels) / pixels;
  const top = Math.round(y * pixels) / pixels;
  world.style.zoom = scale;
  world.style.left = `${left / scale}px`;
  world.style.top = `${top / scale}px`;
  canvas.style.backgroundSize = `${20 * scale}px ${20 * scale}px`;
  canvas.style.backgroundPosition = `${left}px ${top}px`;
  $('.zoom-label').textContent = `${Math.round(zoom * 100)}%`;
  $('[data-action="zoom-in"]').disabled = zoom >= MAX_ZOOM;
  $('[data-action="zoom-out"]').disabled = zoom <= MIN_ZOOM;
}
function zoomTo(next, anchorX = canvas.clientWidth / 2, anchorY = canvas.clientHeight / 2) {
  if (isStacked()) return;
  const camera = board().camera;
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(next * 1000) / 1000));
  if (zoom === camera.zoom) return;
  camera.x = anchorX - ((anchorX - camera.x) / camera.zoom) * zoom;
  camera.y = anchorY - ((anchorY - camera.y) / camera.zoom) * zoom;
  camera.zoom = zoom;
  applyCamera();
  saveSoon();
}
function stepZoom(direction, anchorX, anchorY) {
  // Older saved views can have fractional zoom; step onto the next 10% mark.
  const current = board().camera.zoom * 10;
  const next = direction > 0 ? Math.floor(current + 1e-8) + 1 : Math.ceil(current - 1e-8) - 1;
  zoomTo(next / 10, anchorX, anchorY);
}
function fit() {
  if (isStacked() || !board().cards.length) return;
  const cards = board().cards;
  const minX = Math.min(...cards.map((item) => item.x));
  const minY = Math.min(...cards.map((item) => item.y));
  const maxX = Math.max(...cards.map((item) => item.x + item.width));
  const maxY = Math.max(...cards.map((item) => item.y + (cardElement(item.id)?.offsetHeight ?? 400)));
  const availableHeight = Math.max(100, canvas.clientHeight - 100);
  const fittingZoom = Math.min(1.1, (canvas.clientWidth - 64) / ((maxX - minX) * BASE_CANVAS_SCALE), availableHeight / ((maxY - minY) * BASE_CANVAS_SCALE));
  const zoom = Math.max(MIN_ZOOM, Math.floor(fittingZoom * 10) / 10);
  const scale = zoom * BASE_CANVAS_SCALE;
  board().camera = { x: (canvas.clientWidth - (maxX - minX) * scale) / 2 - minX * scale, y: 26 + (availableHeight - (maxY - minY) * scale) / 2 - minY * scale, zoom };
  applyCamera();
  saveSoon();
  announce('All calculators fitted to the canvas.');
}
function tidy() {
  if (!board().cards.length) return;
  checkpoint();
  const availableWidth = (canvas.clientWidth - 56) / BASE_CANVAS_SCALE;
  let x = 0, y = 0, rowHeight = 0;
  board().cards.forEach((card) => {
    if (x > 0 && x + card.width > availableWidth) { x = 0; y += rowHeight + 24; rowHeight = 0; }
    card.x = x;
    card.y = y;
    x += card.width + 24;
    rowHeight = Math.max(rowHeight, card.height ?? cardElement(card.id)?.offsetHeight ?? 400);
  });
  board().camera = { x: 28, y: 28, zoom: 1 };
  renderWorld();
  saveSoon();
  toast('A little order, a little breathing room.');
}


function setTool(next) {
  tool = next;
  canvas.classList.toggle('hand-tool', tool === 'hand');
  for (const name of ['select', 'hand']) {
    const button = $(`[data-action="tool-${name}"]`);
    button.classList.toggle('selected', tool === name);
    button.setAttribute('aria-pressed', String(tool === name));
  }
}


// Pointer capture keeps moving and resizing reliable outside a card or the canvas.
canvas.addEventListener('pointerdown', (event) => {
  if (isStacked() || gesture || event.button > 1 || event.target.closest('.canvas-controls')) return;
  const resizing = event.button === 0 && event.target.closest('.resize-handle');
  const dragging = event.target.closest('.card-topline');
  const pan = !resizing && (tool === 'hand' || spaceHeld || event.button === 1 || (event.target === canvas || event.target === world));
  if (!pan && !resizing && (!dragging || event.target.closest('button:not(.drag-handle)'))) return;
  finishEdit();
  closePopover();
  if (pan) {
    gesture = { kind: 'pan', pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, camera: { ...board().camera }, moved: false };
    canvas.classList.add('panning');
  } else {
    const element = (resizing || dragging).closest('[data-card]');
    const card = cardById(element.dataset.card);
    gesture = { kind: resizing ? 'resize' : 'card', pointerId: event.pointerId, card, before: snapshot(), startX: event.clientX, startY: event.clientY, x: card.x, y: card.y, width: card.width, height: card.height, renderedHeight: element.offsetHeight, moved: false };
    selectCard(card.id, element);
    $(resizing ? '.resize-handle' : '.drag-handle', element).focus({ preventScroll: true });
  }
  event.preventDefault();
  gesture.captureTarget = resizing || canvas;
  gesture.captureTarget.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!gesture || event.pointerId !== gesture.pointerId) return;
  const dx = event.clientX - gesture.startX;
  const dy = event.clientY - gesture.startY;
  if (!gesture.moved && Math.hypot(dx, dy) < 3) return;
  gesture.moved = true;
  if (gesture.kind === 'pan') {
    board().camera.x = Math.max(-100000, Math.min(100000, gesture.camera.x + dx));
    board().camera.y = Math.max(-100000, Math.min(100000, gesture.camera.y + dy));
    applyCamera();
  } else if (gesture.kind === 'resize') {
    const { card } = gesture;
    const scale = board().camera.zoom * BASE_CANVAS_SCALE;
    setCardSize(card, gesture.width + dx / scale, gesture.renderedHeight + dy / scale);
    cardElement(card.id).classList.add('resizing');
    document.body.classList.add('is-resizing');
  } else {
    const { card } = gesture;
    const scale = board().camera.zoom * BASE_CANVAS_SCALE;
    card.x = Math.max(-100000, Math.min(100000, Math.round(gesture.x + dx / scale)));
    card.y = Math.max(-100000, Math.min(100000, Math.round(gesture.y + dy / scale)));
    const element = cardElement(card.id);
    element.classList.add('dragging');
    document.body.classList.add('is-dragging');
    element.style.left = `${card.x}px`;
    element.style.top = `${card.y}px`;
  }
});
function endGesture(cancel = false) {
  if (!gesture) return;
  const current = gesture;
  gesture = null;
  if (current.captureTarget.hasPointerCapture(current.pointerId)) current.captureTarget.releasePointerCapture(current.pointerId);
  canvas.classList.remove('panning');
  document.body.classList.remove('is-dragging', 'is-resizing');
  if (current.kind === 'card' || current.kind === 'resize') {
    cardElement(current.card.id)?.classList.remove('dragging', 'resizing');
    if (cancel) {
      if (current.kind === 'resize') setCardSize(current.card, current.width, current.height);
      else { current.card.x = current.x; current.card.y = current.y; renderWorld(); }
    } else if (current.moved && snapshot() !== current.before) {
      pushHistory(current.before);
      if (current.kind === 'resize') announceSize(current.card);
      else announce(t('{name} moved.', { name: current.card.title || t('Calculator') }));
    }
  } else if (cancel) { board().camera = current.camera; applyCamera(); }
  if (current.moved && !cancel) {
    suppressNextClick();
  }
  if (current.moved) saveSoon();
  afterGesture();
}
canvas.addEventListener('pointerup', (event) => { if (event.pointerId === gesture?.pointerId) endGesture(); });
canvas.addEventListener('pointercancel', (event) => { if (event.pointerId === gesture?.pointerId) endGesture(true); });
canvas.addEventListener('lostpointercapture', (event) => { if (event.pointerId === gesture?.pointerId) endGesture(true); });
canvas.addEventListener('dblclick', event => {
  const handle = event.target.closest('.resize-handle');
  if (handle && event.button === 0) fitCardToContent(cardById(handle.closest('[data-card]').dataset.card));
});
canvas.addEventListener('wheel', (event) => {
  const modified = event.ctrlKey || event.metaKey;
  const stacked = isStacked();
  if (stacked && !modified) return;
  event.preventDefault();
  if (gesture || editingLayout()) return;
  closePopover();
  const mode = event.deltaMode;
  const horizontal = !modified && (event.shiftKey || !event.deltaY);
  const zoom = !stacked && !horizontal && (zoomWithWheel() ? !modified : modified);
  if (!zoom) {
    wheelZoomDelta = 0;
    lastWheelDirection = 0;
    const pageSize = horizontal ? canvas.clientWidth : canvas.clientHeight;
    const unit = mode === 1 ? 18 : mode === 2 ? pageSize : 1;
    // Some browsers already translate Shift + wheel into a horizontal delta.
    const distance = (horizontal ? event.deltaX || event.deltaY : event.deltaY) * unit;
    if (!distance) return;
    if (stacked) { canvas.scrollTop += distance; return; }
    const camera = board().camera;
    const content = !horizontal && event.target.closest('.card-content');
    if (content && (distance < 0 ? content.scrollTop > 0 : content.scrollTop + content.clientHeight < content.scrollHeight - 1)) {
      content.scrollTop += distance / (camera.zoom * BASE_CANVAS_SCALE);
      return;
    }
    const axis = horizontal ? 'x' : 'y';
    const position = Math.max(-100000, Math.min(100000, camera[axis] - distance));
    if (position !== camera[axis]) { camera[axis] = position; applyCamera(); saveSoon(); }
    return;
  }
  // Respond to the first notch even at low sensitivity, then accumulate smooth trackpad deltas.
  const delta = mode === 0 ? event.deltaY : event.deltaY * 40;
  if (!delta) return;
  const direction = Math.sign(delta);
  const newGesture = direction !== lastWheelDirection || event.timeStamp - lastWheelZoomTime > 180;
  if (newGesture) wheelZoomDelta = 0;
  lastWheelDirection = direction;
  lastWheelZoomTime = event.timeStamp;
  wheelZoomDelta += delta;
  if (newGesture || Math.abs(wheelZoomDelta) >= 40) {
    const rect = canvas.getBoundingClientRect();
    stepZoom(-direction, event.clientX - rect.left, event.clientY - rect.top);
    wheelZoomDelta = 0;
  }
}, { passive: false });


  function handleKey(event) {
    const target = event.target, mod = event.ctrlKey || event.metaKey;
  if (target.matches('.resize-handle') && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    fitCardToContent(cardById(target.closest('[data-card]').dataset.card));
    return true;
  }
  if (target.matches('.resize-handle') && event.key.startsWith('Arrow') && !isStacked() && !mod && !event.altKey) {
    event.preventDefault();
    finishEdit();
    const card = cardById(target.closest('[data-card]').dataset.card);
    const step = event.shiftKey ? 50 : 10;
    const before = snapshot();
    const width = card.width + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0);
    const height = cardElement(card.id).offsetHeight + (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0);
    if (setCardSize(card, width, height)) { pushHistory(before); announceSize(card); saveSoon(); }
    return true;
  }
  if (target.matches('.drag-handle') && event.key.startsWith('Arrow') && !isStacked()) {
    event.preventDefault();
    checkpoint();
    const card = cardById(target.closest('[data-card]').dataset.card);
    const step = event.shiftKey ? 50 : 10;
    card.x += event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0;
    card.y += event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0;
    const element = cardElement(card.id);
    element.style.left = `${card.x}px`;
    element.style.top = `${card.y}px`;
    saveSoon();
    return true;
  }

    return false;
  }
  return { setCardSize, fitCardToContent, announceSize, applyCamera, zoomTo, stepZoom, fit, tidy, setTool, endGesture, handleKey,
    get active() { return Boolean(gesture); },
    setSpace(value) { spaceHeld = value; canvas.classList.toggle('space-panning', value); }
  };
}
