export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

export function imageUrl(raw, base = window.location.href) {
  try {
    const url = new URL(raw, base);
    return ['http:', 'https:', 'blob:'].includes(url.protocol) ? url.href : '';
  } catch (_) { return ''; }
}

export function orderedPhotos(photos = []) {
  const before = photos.filter(p => p.stage === 'before');
  const after = photos.filter(p => p.stage === 'after');
  const result = [];
  for (let i = 0; i < Math.max(before.length, after.length); i++) {
    if (before[i]) result.push(before[i]);
    if (after[i]) result.push(after[i]);
  }
  return result;
}

export function cardHtml(item, index) {
  const photos = orderedPhotos(item.photos || []);
  const rating = Math.max(1, Math.min(5, Number(item.rating) || 5));
  const tag = Number.isInteger(index) ? 'button' : 'article';
  const attrs = tag === 'button' ? `type="button" data-testimonial-index="${index}" aria-haspopup="dialog" aria-label="Ver depoimento de ${escapeHtml(item.client_name)}"` : '';
  return `<${tag} ${attrs} class="testimonial-card">
    <span class="testimonial-stars" aria-label="${rating} de 5 estrelas">${'★'.repeat(rating)}</span>
    <p class="testimonial-excerpt">“${escapeHtml(item.comment || 'Seu depoimento aparecerá aqui.')}”</p>
    ${photos.length ? `<div class="testimonial-thumbnails">${photos.slice(0, 3).map((photo, i) => `<div class="testimonial-thumbnail"><img src="${escapeHtml(imageUrl(photo.url))}" alt="${photo.stage === 'before' ? 'Antes' : 'Depois'} do procedimento" loading="lazy"><span>${photo.stage === 'before' ? 'Antes' : 'Depois'}</span>${i === 2 && photos.length > 3 ? `<b>+${photos.length - 3}</b>` : ''}</div>`).join('')}</div>` : ''}
    <div class="testimonial-author"><span class="testimonial-initial" aria-hidden="true">${escapeHtml((item.client_name || 'Você').charAt(0))}</span><div><strong>${escapeHtml(item.client_name || 'Seu nome')}</strong><small>${escapeHtml(item.procedure_name || 'Seu procedimento')}</small></div></div>
    ${tag === 'button' ? '<span class="testimonial-view font-semibold">Ver depoimento completo</span>' : ''}
  </${tag}>`;
}
