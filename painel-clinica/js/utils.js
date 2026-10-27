export const money = value => (value / 100).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
export const moneyCents = value => {
  const text = String(value).replace(/R\$|\s/g, '');
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) throw new Error('Informe um valor monetário válido.');
  return Math.round(Number(normalized) * 100);
};

export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[char]));

export function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function formatBrazilianPhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (/^\s*\+55/.test(String(value)) && (digits.length === 12 || digits.length === 13)) digits = digits.slice(2);
  digits = digits.slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : '';
  const ddd = digits.slice(0, 2), local = digits.slice(2);
  if (!local) return `(${ddd}) `;
  const splitAt = digits.length === 11 ? 5 : 4;
  return `(${ddd}) ${local.slice(0, splitAt)}${local.length > splitAt ? `-${local.slice(splitAt)}` : ''}`;
}

export function parseDate(date) {
  return new Date(date + 'T12:00:00');
}

export function dateLabel(date) {
  return parseDate(date).toLocaleDateString('pt-BR', {day: '2-digit', month: 'short', year: 'numeric'});
}

export function intervalLabel(appointment) {
  return `${dateLabel(appointment.start.slice(0, 10))} · ${appointment.start.slice(11)}–${appointment.end.slice(11)}`;
}

export function notify(text) {
  const box = document.querySelector('#notice');
  if (!box) return;
  box.textContent = text;
  box.hidden = false;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { box.hidden = true; }, 5000);
}

export function formatTemplate(template, vars = {}) {
  if (!template || typeof template !== 'string') return '';
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    return vars[key] !== undefined && vars[key] !== null ? vars[key] : match;
  });
}

export function cleanInstagramHandle(value) {
  if (!value) return '';
  let clean = String(value).trim();
  clean = clean.replace(/^https?:\/\/(?:www\.)?instagram\.com\//i, '');
  clean = clean.replace(/^(?:www\.)?instagram\.com\//i, '');
  clean = clean.replace(/^@+/, '');
  clean = clean.split(/[/?#]/)[0].trim();
  clean = clean.replace(/[^a-zA-Z0-9._]/g, '');
  return clean.slice(0, 30);
}


