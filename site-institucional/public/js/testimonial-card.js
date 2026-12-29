export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
export function imageUrl(raw,base=window.location.href){
  try{const url=new URL(raw,base);return ['http:','https:','blob:'].includes(url.protocol)?url.href:''}catch{return ''}
}
export function orderedPhotos(photos=[]){return photos.filter(p=>p.url)}
export function cardHtml(item,index){
  const photos=orderedPhotos(item.photos||[]).map(p=>({...p,url:imageUrl(p.url)})).filter(p=>p.url);
  const name=item.client_name||'Avaliação anônima',rating=Math.max(1,Math.min(5,Number(item.rating)||5));
  return `<article class="story-card">
    <button class="story-open" type="button" data-testimonial-index="${index}" aria-label="Abrir depoimento de ${escapeHtml(name)}" aria-haspopup="dialog"></button>
    <div class="story-visual">
      ${photos.map((p,i)=>'<img class="story-image '+(i===0?'is-active':'')+'" src="'+escapeHtml(p.url)+'" loading="lazy" alt="'+(p.stage==='before'?'Antes':p.stage==='after'?'Depois':'Foto')+' do procedimento" data-story-image="'+i+'">').join('')}
      <div class="story-shade"></div><h3>${escapeHtml(name)}</h3>
      ${photos.length>1?'<div class="story-dots" role="group" aria-label="Fotos do depoimento">'+photos.map((_,i)=>'<button type="button" data-story-photo="'+i+'" aria-label="Mostrar foto '+(i+1)+'" aria-current="'+(i===0)+'"></button>').join('')+'</div>':''}
    </div>
    <p class="story-comment"><strong>${escapeHtml(name)}</strong> “${escapeHtml(item.comment||'')}”</p>
    <div class="story-meta"><span class="story-stars" role="img" aria-label="${rating} de 5 estrelas">${'★'.repeat(rating)}</span><span>${escapeHtml(item.procedure_name||'')}</span></div>
  </article>`;
}
