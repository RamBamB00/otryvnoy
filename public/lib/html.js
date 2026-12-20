// Шаблоны с экранированием по умолчанию: заголовки из чужих лент не могут вставить разметку.
class Html {
  constructor(text) { this.text = text; }
}
const ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const render = (value) => {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return value.map(render).join('');
  return value instanceof Html ? value.text : String(value).replace(/[&<>"']/g, (c) => ESCAPE[c]);
};

export const html = (strings, ...values) =>
  new Html(strings.reduce((out, part, i) => out + render(values[i - 1]) + part));

/** Меняет содержимое и возвращает фокус на тот же элемент управления (по data-key). */
export function mount(element, content) {
  const key = element.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  element.innerHTML = render(content);
  if (key) element.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}
