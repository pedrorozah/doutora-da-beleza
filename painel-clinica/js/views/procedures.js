import { state, procedureCategories } from '../state.js';
import { escape, money } from '../utils.js';
import { modal, field } from '../ui.js';

export function renderProcedures() {
  const visibleProcedures = state.data.procedures.filter(procedure => !procedure.deleted);
  return `
    <div class="card">
      ${visibleProcedures.length ? `
        <div class="table-wrap responsive-table">
          <table>
            <thead>
              <tr>
                <th>Serviço / Área</th>
                <th>Duração</th>
                <th>Preço</th>
                <th>Retorno Sugerido</th>
                <th>Status</th>
                <th class="actions-heading">Ações</th>
              </tr>
            </thead>
            <tbody>
              ${visibleProcedures.map(procedure => {
                const cat = procedure.category || 'estetica';
                const catLabel = procedureCategories[cat] || 'Procedimentos Estéticos';
                const blocksOthers = cat === 'estetica' && Number(procedure.blocks_other_areas || 0) === 1;
                return `
                <tr class="procedure-card-row">
                  <td class="col-proc-main">
                    <div class="mobile-card-header">
                      <strong>${escape(procedure.name)}</strong>
                      <span class="badge" style="background: var(--bg-subtle); color: var(--ink); border: 1px solid var(--line-strong); margin-left: 6px;">${escape(catLabel)}</span>
                      ${blocksOthers ? '<span class="badge cancelado" style="margin-left: 6px;" title="Bloqueia atendimentos simultâneos de Cabelo e Unhas">🔒 Bloqueia outras áreas</span>' : ''}
                      ${procedure.is_featured ? '<span class="badge" style="background: var(--gold-light); color: var(--gold); border: 1px solid var(--gold-border); margin-left: 6px;">⭐ Destaque</span>' : ''}
                      <span class="badge ${procedure.active ? 'concluido' : 'cancelado'} mobile-only-badge">
                        ${procedure.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                    <small class="muted">${escape(procedure.description || 'Sem descrição')}</small>
                    ${(procedure.photos || []).length ? `
                      <div class="proc-photo-row" style="margin-top:6px;">
                        <img class="procedure-cover" src="${escape(procedure.photos[0].url)}" alt="Foto de ${escape(procedure.name)}" loading="lazy">
                        <small class="muted">${procedure.photos.length} foto(s)</small>
                      </div>` : ''}
                  </td>
                  <td class="col-proc-duration" data-label="Duração">
                    <span class="mobile-label">⏱ Duração: </span><span>${procedure.duration} min</span>
                  </td>
                  <td class="col-proc-price" data-label="Preço">
                    <span class="mobile-label">💰 Preço: </span>
                    ${procedure.promo_price > 0 ? `
                      <div>
                        <small class="muted" style="text-decoration: line-through; display: block; font-size: 11px;">De: ${money(procedure.price)}</small>
                        <strong class="stat-gold" style="font-size: 1.05rem;">${money(procedure.promo_price)}</strong>
                        <span class="badge" style="background: #edf7ef; color: #2e7d32; font-size: 11px; padding: 2px 6px; margin-left: 4px;">Promo</span>
                      </div>
                    ` : `<strong class="stat-gold">${money(procedure.price)}</strong>`}
                  </td>
                  <td class="col-proc-return" data-label="Retorno">
                    <span class="mobile-label">🔄 Retorno: </span><span>${procedure.return_days ? `${procedure.return_days} dias` : '<span class="muted">Livre</span>'}</span>
                  </td>
                  <td class="col-proc-status desktop-only">
                    <span class="badge ${procedure.active ? 'concluido' : 'cancelado'}">
                      ${procedure.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td class="col-actions">
                    <div class="table-actions">
                      <button class="btn btn-dark small" data-action="procedure" data-id="${procedure.id}">Editar</button>
                      <button class="btn btn-danger small" data-action="delete-procedure" data-id="${procedure.id}">Excluir</button>
                    </div>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>` : '<div class="empty">Cadastre os serviços oferecidos pelo estúdio.</div>'}
    </div>`;
}

export function editProcedure(id = 0) {
  const procedure = state.data.procedures.find(item => item.id === id);
  const currentCat = procedure?.category || 'estetica';
  const showBlockFlag = currentCat === 'estetica';
  const blocksChecked = showBlockFlag && Number(procedure?.blocks_other_areas || 0) === 1;

  modal(
    id ? 'Editar Procedimento' : 'Novo Procedimento',
    'procedure-form',
    `<div class="fields">
      <div class="full">
        ${field('Nome do Serviço / Procedimento', 'name', procedure?.name || '', 'text', 'required maxlength="100" placeholder="Ex: Limpeza de Pele Profunda"')}
      </div>
      <label class="full">Área / Categoria do Estúdio
        <select name="category" id="proc-category-select">
          <option value="estetica" ${currentCat === 'estetica' ? 'selected' : ''}>Procedimentos Estéticos (Estética Facial)</option>
          <option value="cilios" ${currentCat === 'cilios' ? 'selected' : ''}>Cílios (Estética Facial)</option>
          <option value="cabelo" ${currentCat === 'cabelo' ? 'selected' : ''}>Cabelo (Cabeleireira)</option>
          <option value="unhas" ${currentCat === 'unhas' ? 'selected' : ''}>Unhas (Manicure / Nail Designer)</option>
        </select>
      </label>
      <div class="full" id="aesthetic-block-flag-wrap" ${showBlockFlag ? '' : 'hidden'} style="background: var(--gold-light); border: 1px solid var(--gold-border); border-radius: 10px; padding: 10px 12px;">
        <label style="display: flex; align-items: flex-start; gap: 10px; font-weight: 700; cursor: pointer; margin: 0;">
          <input type="checkbox" name="blocks_other_areas" value="1" ${blocksChecked ? 'checked' : ''} style="width: auto; margin: 3px 0 0;">
          <span>
            🔒 Bloquear atendimentos simultâneos de outras áreas (Cabelo e Unhas)
            <small class="muted" style="display: block; font-weight: 400; margin-top: 2px;">Quando marcado, agendar este procedimento de estética impede reservas simultâneas de cabelo ou unhas no mesmo horário.</small>
          </span>
        </label>
      </div>
      ${field('Duração (minutos)', 'duration', procedure?.duration || 60, 'number', 'required min="1" max="720" step="1"')}
      ${field('Preço Padrão (R$)', 'price', ((procedure?.price || 0) / 100).toFixed(2), 'number', 'required min="0" max="1000000" step="0.01"')}
      ${field('Preço Promocional (R$)', 'promo_price', procedure?.promo_price ? ((procedure.promo_price) / 100).toFixed(2) : '', 'number', 'min="0" max="1000000" step="0.01" placeholder="Ex: 120.00 (deixe 0 para valor normal)"')}
      ${field('Retorno Sugerido (dias para alerta CRM)', 'return_days', procedure?.return_days || 0, 'number', 'min="0" max="365" step="1" placeholder="Ex: 30 para limpeza de pele"')}
      <label>Status
        <select name="active">
          <option value="1" ${procedure?.active !== 0 ? 'selected' : ''}>Ativo (Disponível)</option>
          <option value="0" ${procedure?.active === 0 ? 'selected' : ''}>Inativo (Pausado)</option>
        </select>
      </label>
      <div class="full">
        <label style="display: flex; align-items: center; gap: 8px; font-weight: 700; cursor: pointer; padding: 6px 0;">
          <input type="checkbox" name="is_featured" value="1" ${procedure?.is_featured ? 'checked' : ''} style="width: auto; margin: 0;">
          <span>⭐ Destacar este procedimento no topo do site e agendamento online</span>
        </label>
      </div>
      <label class="full">Descrição e Benefícios
        <textarea name="description" maxlength="1000" placeholder="Detalhes do serviço...">${escape(procedure?.description || '')}</textarea>
      </label>
      <div class="full">
        <label class="photo-upload-label" for="procedure-photo-input">Fotos do Procedimento</label>
        <div class="procedure-photo-upload">
          <input class="visually-hidden" id="procedure-photo-input" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="procedure-photo-help">
          <button class="photo-upload-button" type="button" data-action="add-procedure-photos" aria-label="Adicionar fotos do procedimento">
            <span class="photo-upload-icon" aria-hidden="true">＋</span>
            <span>Adicionar fotos</span>
          </button>
          <p class="photo-upload-hint" id="procedure-photo-help">JPG, PNG ou WebP · até 5 MB por foto</p>
          <p class="photo-upload-count" id="procedure-photo-count" aria-live="polite"></p>
        </div>
        <div id="procedure-photo-preview" class="procedure-photo-grid" aria-live="polite"></div>
      </div>
    </div>
    <p class="help">Alterações no preço ou duração não modificam atendimentos já marcados anteriormente.</p>`,
    id
  );
  const form = document.querySelector('#procedure-form');
  form.procedurePhotos = (procedure?.photos || []).map(photo => ({...photo}));
  renderProcedurePhotos(form);
}

export function renderProcedurePhotos(form) {
  const count = form.procedurePhotos.length;
  const addButton = form.querySelector('[data-action="add-procedure-photos"]');
  addButton.disabled = count >= 6 || form.photosLoading;
  addButton.querySelector('span:last-child').textContent = count >= 6 ? 'Limite de fotos atingido' : 'Adicionar fotos';
  form.querySelector('#procedure-photo-count').textContent = `${count} de 6 fotos adicionadas`;
  form.querySelector('#procedure-photo-preview').innerHTML = form.procedurePhotos.map((photo, index) => `
    <div class="procedure-photo">
      <img src="${escape(photo.url || photo.data)}" alt="${index === 0 ? 'Capa' : 'Imagem'} ${index + 1} do procedimento">
      <small>${index === 0 ? 'Capa' : 'Imagem'} ${index + 1}/6</small>
      <button class="btn btn-secondary small" type="button" data-action="remove-procedure-photo" data-index="${index}" aria-label="Remover foto ${index + 1}">Remover</button>
    </div>`).join('');
}

export async function addProcedurePhotos(input) {
  const form = input.form, files = [...input.files];
  const errorBox = form.querySelector('.error');
  const save = form.querySelector('button:not([type="button"])');
  form.photosLoading = true;
  input.disabled = save.disabled = true;
  form.querySelector('[data-action="add-procedure-photos"]').disabled = true;
  errorBox.hidden = true;
  try {
    if (form.procedurePhotos.length + files.length > 6) throw new Error('Selecione até 6 fotos por procedimento.');
    for (const file of files) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use fotos JPG, PNG ou WebP.');
      if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('Cada foto deve ter até 5 MB.');
    }
    const photos = await Promise.all(files.map(file => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const image = new Image();
          image.src = reader.result;
          await image.decode();
          resolve({name: file.name, data: reader.result});
        } catch {
          reject(new Error(`Não foi possível ler a imagem "${file.name}".`));
        }
      };
      reader.onerror = () => reject(new Error(`Não foi possível ler a imagem "${file.name}".`));
      reader.readAsDataURL(file);
    })));
    form.procedurePhotos.push(...photos);
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } finally {
    form.photosLoading = false;
    input.value = '';
    input.disabled = save.disabled = false;
    renderProcedurePhotos(form);
  }
}
