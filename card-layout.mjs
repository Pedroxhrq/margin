import { DEFAULT_COLUMN_RATIO, MAX_COLUMN_RATIO } from './model.mjs';

let ruler;

// Measure the actual field text with its loaded font, including the brackets in @ mentions.
function widestText(fields, emptyValue = '') {
  if (!fields.length) return 0;
  if (!ruler) {
    const container = document.createElement('div');
    container.className = 'field-measure';
    container.setAttribute('aria-hidden', 'true');
    ruler = document.createElement('span');
    container.append(ruler);
    document.body.append(container);
  }
  const style = getComputedStyle(fields[0]);
  ruler.parentElement.style.zoom = getComputedStyle(fields[0].closest('.board-world')).zoom;
  ruler.style.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ruler.style.letterSpacing = style.letterSpacing;
  ruler.style.tabSize = style.tabSize;
  ruler.textContent = Array.from(fields, field => (field.value ?? field.textContent) || emptyValue).join('\n');
  return ruler.offsetWidth + 2; // Leave room for the caret and subpixel rounding.
}

export function columnLayout(element) {
  const header = element.querySelector('.column-labels');
  const tracks = getComputedStyle(header).gridTemplateColumns.split(' ').map(parseFloat);
  const width = tracks[1] + tracks[3];
  const label = header.children[1];
  const labelWidth = widestText([label]) + parseFloat(getComputedStyle(label).paddingRight);
  const expressionWidth = Math.max(labelWidth, widestText(element.querySelectorAll('.expression-input'), '0'));
  const minimum = width > 0 ? Math.min(MAX_COLUMN_RATIO, Math.ceil(expressionWidth / width * 1000) / 1000) : 0;
  const preferred = Number(element.dataset.columnRatio ?? DEFAULT_COLUMN_RATIO);
  const ratio = Math.min(MAX_COLUMN_RATIO, Math.max(minimum, preferred));
  return { width, expressionWidth, minimum, preferred, ratio };
}

export function fitContentWidth(element) {
  const layout = columnLayout(element);
  const labels = element.querySelector('.column-labels').children;
  const expression = layout.expressionWidth;
  const annotation = Math.max(widestText(element.querySelectorAll('.annotation-input')), widestText([labels[3]]));
  const fieldsWidth = Math.max(expression + annotation, expression / MAX_COLUMN_RATIO, annotation / (1 - layout.preferred));
  const fixedWidth = Math.round(element.offsetWidth - layout.width);
  const title = element.querySelector('.card-title');
  const headingWidth = Math.max(widestText([title]), widestText([element.querySelector('.card-description')]));
  const footer = element.querySelector('.card-total');
  footer.style.width = 'max-content';
  const footerWidth = footer.offsetWidth + element.offsetWidth - element.clientWidth;
  footer.style.removeProperty('width');
  return Math.ceil(Math.max(fixedWidth + fieldsWidth, element.offsetWidth - title.offsetWidth + headingWidth, footerWidth));
}

export function autosize(field) {
  field.style.height = '0px';
  field.style.height = `${Math.max(22, field.scrollHeight)}px`;
}

export function autosizeCard(element) {
  const { minimum, ratio } = columnLayout(element);
  element.style.setProperty('--expression-fr', `${ratio}fr`);
  element.style.setProperty('--annotation-fr', `${1 - ratio}fr`);
  const divider = element.querySelector('.column-resizer');
  divider.setAttribute('aria-valuemin', Math.round(minimum * 100));
  divider.setAttribute('aria-valuenow', Math.round(ratio * 100));
  const fields = [...element.querySelectorAll('.card-description,.annotation-input,.expression-input')];
  fields.forEach(field => { field.style.height = '0px'; });
  const heights = fields.map(field => Math.max(22, field.scrollHeight));
  fields.forEach((field, index) => { field.style.height = `${heights[index]}px`; });
}
