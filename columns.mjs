import { $ } from './dom.mjs';
import { autosizeCard, columnLayout } from './card-layout.mjs';
import { DEFAULT_COLUMN_RATIO, MAX_COLUMN_RATIO } from './model.mjs';

export function createColumnResizer({ world, cardById, snapshot, finishEdit, pushHistory, saveSoon, closePopover, afterGesture }) {
  let gesture;
  function apply(card, element, ratio) {
    if (card.columnRatio === ratio) return;
    card.columnRatio = ratio;
    element.dataset.columnRatio = ratio;
    autosizeCard(element);
  }
  function clamp(ratio, minimum) {
    return Math.max(minimum, Math.min(MAX_COLUMN_RATIO, Math.round(ratio * 1000) / 1000));
  }
  function end(cancel = false) {
    if (!gesture) return;
    const current = gesture; gesture = null;
    if (current.handle.hasPointerCapture(current.pointerId)) current.handle.releasePointerCapture(current.pointerId);
    document.body.classList.remove('is-column-resizing');
    if (cancel) apply(current.card, current.element, current.preferred);
    else if (snapshot() !== current.before) { pushHistory(current.before); saveSoon(); }
    afterGesture();
  }
  world.addEventListener('pointerdown', event => {
    const handle = event.target.closest('[data-column-resize]');
    if (!handle || event.button !== 0 || gesture) return;
    event.preventDefault(); event.stopPropagation(); finishEdit(); closePopover();
    const element = handle.closest('[data-card]'), card = cardById(element.dataset.card);
    const header = $('.column-labels', element);
    const width = header.children[1].getBoundingClientRect().width + header.children[3].getBoundingClientRect().width;
    if (!width) return;
    gesture = { handle, element, card, ...columnLayout(element), screenWidth: width, pointerId: event.pointerId, x: event.clientX, before: snapshot() };
    $('.column-resizer', element).focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add('is-column-resizing');
  });
  world.addEventListener('pointermove', event => {
    if (event.pointerId !== gesture?.pointerId) return;
    const ratio = gesture.ratio + (event.clientX - gesture.x) / gesture.screenWidth;
    apply(gesture.card, gesture.element, clamp(ratio, gesture.minimum));
  });
  world.addEventListener('pointerup', event => { if (event.pointerId === gesture?.pointerId) end(); });
  for (const name of ['pointercancel', 'lostpointercapture']) world.addEventListener(name, event => { if (event.pointerId === gesture?.pointerId) end(true); });
  window.addEventListener('blur', () => end(true));
  window.addEventListener('resize', () => end(true));
  world.addEventListener('dblclick', event => {
    const handle = event.target.closest('[data-column-resize]');
    if (!handle) return;
    finishEdit(); const before = snapshot(), element = handle.closest('[data-card]');
    apply(cardById(element.dataset.card), element, DEFAULT_COLUMN_RATIO);
    if (snapshot() !== before) { pushHistory(before); saveSoon(); }
  });
  function handleKey(event) {
    if (gesture && event.key === 'Escape') { event.preventDefault(); end(true); return true; }
    if (!event.target.matches('.column-resizer') || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return false;
    event.preventDefault(); finishEdit();
    const before = snapshot(), element = event.target.closest('[data-card]'), card = cardById(element.dataset.card);
    const { minimum, ratio } = columnLayout(element);
    const next = event.key === 'Home' ? minimum : event.key === 'End' ? MAX_COLUMN_RATIO : ratio + (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? .1 : .02);
    apply(card, element, clamp(next, minimum));
    if (snapshot() !== before) { pushHistory(before); saveSoon(); }
    return true;
  }
  return { handleKey, end, get active() { return Boolean(gesture); } };
}
