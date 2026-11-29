import { autosizeCard } from './card-layout.mjs';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const escape = (value) => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

/** Reuse unchanged cards so structural changes do not rebuild every input. */
export function createCardRenderer(world, markup) {
  const cache = new Map();
  const widths = new WeakMap();
  const pendingSizes = new Set();
  let sizingFrame;
  const observer = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      if (widths.get(target) === contentRect.width) continue;
      widths.set(target, contentRect.width);
      pendingSizes.add(target.closest('.calculator'));
    }
    if (!pendingSizes.size || sizingFrame) return;
    // Resize after observer delivery so changing text heights cannot loop within it.
    sizingFrame = requestAnimationFrame(() => {
      sizingFrame = null;
      for (const element of pendingSizes) if (element?.isConnected) autosizeCard(element);
      pendingSizes.clear();
    });
  });
  const render = (cards, context) => {
    const ids = new Set(cards.map(card => card.id));
    for (const [id, entry] of cache) if (!ids.has(id)) { observer.unobserve($('.card-content', entry.element)); entry.element.remove(); cache.delete(id); }
    cards.forEach((card, index) => {
      const signature = `${context}:${index}:${JSON.stringify(card)}`;
      let entry = cache.get(card.id);
      if (entry?.signature !== signature) {
        const template = document.createElement('template');
        template.innerHTML = markup(card, index);
        const element = template.content.firstElementChild;
        if (entry) { observer.unobserve($('.card-content', entry.element)); element.style.zIndex = entry.element.style.zIndex; entry.element.replaceWith(element); }
        else world.append(element);
        entry = { element, signature };
        cache.set(card.id, entry);
        autosizeCard(element);
        observer.observe($('.card-content', element));
      }
      if (world.children[index] !== entry.element) world.insertBefore(entry.element, world.children[index] || null);
    });
  };
  render.invalidate = id => { if (cache.has(id)) cache.get(id).signature = null; };
  return render;
}
