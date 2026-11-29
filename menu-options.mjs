import { escape } from './dom.mjs';
import { icon } from './icons.mjs';

// Labels may contain user text. Markup for the preview and attributes comes from UI controls.
export function menuOption({ label, description = '', preview = '', attributes = '', className = '', selected, listbox = false }) {
  const selectable = selected !== undefined;
  const state = selectable ? `aria-${listbox ? 'selected' : 'pressed'}="${selected}"` : '';
  return `<button type="button" class="menu-option ${className}" ${attributes} ${state}>
    ${preview}<span class="option-label">${escape(label)}${description ? `<small>${escape(description)}</small>` : ''}</span>
    ${selectable ? icon('check', 'option-check') : ''}
  </button>`;
}

export function symbolPreview(symbol) {
  return `<span class="option-symbol" aria-hidden="true">${escape(symbol)}</span>`;
}

export function positionPopover(popup, anchor, alignStart = false) {
  const rect = anchor.getBoundingClientRect();
  const width = popup.offsetWidth, height = popup.offsetHeight;
  const left = alignStart ? rect.left : rect.right - width;
  const top = rect.bottom + 8 + height <= innerHeight - 12 ? rect.bottom + 8 : rect.top - height - 8;
  popup.style.left = `${Math.max(12, Math.min(innerWidth - width - 12, left))}px`;
  popup.style.top = `${Math.max(12, Math.min(innerHeight - height - 12, top))}px`;
}
