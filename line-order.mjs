/** The model changes once on drop. During the gesture a marker shows the insertion point. */
export function createLineReorder({ world, closePopover, moveLine, suppressNextClick, afterGesture }) {
  let drag;
  let frame;

  function markDestination() {
    const { rows, others, source, pointerY } = drag;
    const next = others.find(row => {
      const rect = row.getBoundingClientRect();
      return pointerY < rect.top + rect.height / 2;
    });
    const destination = next ? others.indexOf(next) : others.length;
    if (drag.destination === destination) return;
    drag.marker?.classList.remove('drop-before', 'drop-after');
    drag.destination = destination;
    if (destination === rows.indexOf(source)) return;
    drag.marker = next || others.at(-1);
    drag.marker.classList.add(next ? 'drop-before' : 'drop-after');
  }

  function scrollWhileDragging() {
    if (!drag?.moved) return;
    const { scroller, pointerY } = drag;
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      const top = Math.max(0, rect.top);
      const bottom = Math.min(innerHeight, rect.bottom);
      const edge = 32;
      const distance = pointerY < top + edge ? pointerY - top - edge : Math.max(0, pointerY - bottom + edge);
      if (distance) {
        const before = scroller.scrollTop;
        scroller.scrollTop += Math.sign(distance) * Math.min(18, Math.ceil(Math.abs(distance) / 3));
        if (scroller.scrollTop !== before) markDestination();
      }
    }
    frame = requestAnimationFrame(scrollWhileDragging);
  }

  function end(cancel = false) {
    if (!drag) return;
    const current = drag;
    drag = null;
    cancelAnimationFrame(frame);
    if (current.handle.hasPointerCapture(current.pointerId)) current.handle.releasePointerCapture(current.pointerId);
    current.source.classList.remove('moving-line');
    current.marker?.classList.remove('drop-before', 'drop-after');
    document.body.classList.remove('is-reordering');
    if (current.moved) {
      suppressNextClick();
      if (!cancel && current.destination !== undefined) moveLine(current.cardId, current.source.dataset.row, current.destination);
    }
    afterGesture();
  }

  world.addEventListener('pointerdown', event => {
    const handle = event.target.closest('.row-grip');
    if (!handle || handle.disabled || event.button !== 0 || !event.isPrimary || drag) return;
    event.stopPropagation();
    handle.focus({ preventScroll: true });
    const source = handle.closest('[data-row]');
    const rows = [...source.parentElement.children];
    const content = source.closest('.card-content');
    const scroller = [content, world.closest('#canvas')].find(el => el.scrollHeight > el.clientHeight + 1 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowY));
    drag = { handle, source, rows, others: rows.filter(row => row !== source), scroller,
      cardId: source.closest('[data-card]').dataset.card, pointerId: event.pointerId,
      startY: event.clientY, pointerY: event.clientY, moved: false };
    handle.setPointerCapture(event.pointerId);
  });
  world.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.pointerId) return;
    drag.pointerY = event.clientY;
    if (!drag.moved) {
      if (Math.abs(drag.pointerY - drag.startY) < 4) return;
      drag.moved = true;
      closePopover();
      drag.source.classList.add('moving-line');
      document.body.classList.add('is-reordering');
      frame = requestAnimationFrame(scrollWhileDragging);
    }
    markDestination();
  });
  world.addEventListener('pointerup', event => {
    if (event.pointerId !== drag?.pointerId) return;
    if (drag.moved) { drag.pointerY = event.clientY; markDestination(); }
    end();
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    world.addEventListener(type, event => { if (event.pointerId === drag?.pointerId) end(true); });
  }
  window.addEventListener('blur', () => end(true));
  window.addEventListener('resize', () => end(true));
  return { end, get active() { return Boolean(drag); } };
}
