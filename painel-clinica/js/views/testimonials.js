import { state } from '../state.js';
import { escape, notify } from '../utils.js';
import { api } from '../api.js';

export function renderTestimonials() {
  const testimonials = state.data.testimonials || [];
  const filter = state.testimonialFilter || 'todos';
  const search = (state.testimonialSearch || '').trim().toLowerCase();

  const totalCount = testimonials.length;
  const pendingCount = testimonials.filter(t => !t.approved).length;
  const approvedCount = testimonials.filter(t => !!t.approved).length;
  const rejectedCount = testimonials.filter(t => t.approved === 0).length;

  const avgRating = totalCount > 0
    ? (testimonials.reduce((acc, t) => acc + (Number(t.rating) || 5), 0) / totalCount).toFixed(1)
    : '5.0';

  const filtered = testimonials.filter(t => {
    if (filter === 'pendentes' && t.approved) return false;
    if (filter === 'aprovados' && !t.approved) return false;
    if (search) {
      const nameMatch = (t.client_name || '').toLowerCase().includes(search);
      const commentMatch = (t.comment || '').toLowerCase().includes(search);
      const procMatch = (t.procedure_name || '').toLowerCase().includes(search);
      if (!nameMatch && !commentMatch && !procMatch) return false;
    }
    return true;
  });

  return `
    <div class="testimonials-view">
      <!-- Painel de Métricas -->
      <div class="metrics-grid">
        <div class="card metric-card">
          <small class="muted">Total de Avaliações</small>
          <strong>${totalCount}</strong>
          <span class="metric-help">Depoimentos recebidos</span>
        </div>
        <div class="card metric-card ${pendingCount > 0 ? 'metric-alert' : ''}">
          <small class="muted">Aguardando Aprovação</small>
          <strong style="${pendingCount > 0 ? 'color: var(--gold-dark, #b8860b);' : ''}">${pendingCount}</strong>
          <span class="metric-help">${pendingCount > 0 ? 'Requer atenção da clínica' : 'Nenhuma pendente'}</span>
        </div>
        <div class="card metric-card">
          <small class="muted">Aprovados no Site</small>
          <strong style="color: var(--success, #15803d);">${approvedCount}</strong>
          <span class="metric-help">Visíveis no site institucional</span>
        </div>
        <div class="card metric-card">
          <small class="muted">Média de Satisfação</small>
          <strong style="color: #b8860b;">${avgRating} <span style="font-size: 16px;">★</span></strong>
          <span class="metric-help">Média geral das notas (1 a 5)</span>
        </div>
      </div>

      <!-- Filtros e Ações da Tela -->
      <div class="card testimonials-toolbar">
        <div class="testimonials-filters">
          <button type="button" class="tab-btn ${filter === 'todos' ? 'active' : ''}" data-testimonial-filter="todos">
            Todos (${totalCount})
          </button>
          <button type="button" class="tab-btn ${filter === 'pendentes' ? 'active' : ''}" data-testimonial-filter="pendentes">
            ⏳ Pendentes (${pendingCount})
          </button>
          <button type="button" class="tab-btn ${filter === 'aprovados' ? 'active' : ''}" data-testimonial-filter="aprovados">
            ✅ Aprovados (${approvedCount})
          </button>
        </div>

        <div class="testimonials-search-wrap">
          <input 
            type="search" 
            id="testimonial-search-input" 
            placeholder="Buscar por paciente, texto ou procedimento..." 
            value="${escape(state.testimonialSearch || '')}"
            class="input-search"
          />
          <a href="/avaliar" target="_blank" class="btn btn-secondary small" title="Abrir página pública de avaliação para pacientes">
            ⭐ Página de Avaliação
          </a>
        </div>
      </div>

      <!-- Lista / Grid de Depoimentos -->
      <div class="testimonials-content">
        ${filtered.length === 0 ? `
          <div class="card empty-state-card" style="text-align: center; padding: 48px 24px;">
            <div style="font-size: 40px; margin-bottom: 12px;">💬</div>
            <h3>Nenhum depoimento encontrado</h3>
            <p class="muted" style="max-width: 500px; margin: 8px auto 20px;">
              ${search ? 'Nenhum resultado corresponde à sua pesquisa.' : 'Depoimentos enviados pelas pacientes através do site institucional ou da página de avaliação aparecerão aqui para sua moderação.'}
            </p>
            <div style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;">
              <a href="/avaliar" target="_blank" class="btn btn-primary small">
                🔗 Abrir Formulário de Avaliação (/avaliar)
              </a>
              ${search ? `<button class="btn btn-secondary small" data-action="clear-testimonial-search">Limpar Busca</button>` : ''}
            </div>
          </div>
        ` : `
          <div class="testimonials-grid-cards">
            ${filtered.map(t => {
              const rating = Math.max(1, Math.min(5, Number(t.rating) || 5));
              const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
              const isApproved = !!t.approved;
              const formattedDate = t.created_at ? t.created_at.slice(0, 10).split('-').reverse().join('/') : '';

              return `
                <div class="card testimonial-admin-card ${isApproved ? 'status-approved' : 'status-pending'}" data-testimonial-id="${t.id}">
                  <div class="testimonial-admin-header">
                    <div class="testimonial-author-wrap">
                      <div class="testimonial-avatar">
                        ${t.avatar_url ? `<img src="${escape(t.avatar_url)}" alt="${escape(t.client_name)}">` : escape((t.client_name || 'P').charAt(0).toUpperCase())}
                      </div>
                      <div class="testimonial-author-meta">
                        <strong class="testimonial-client-name">${escape(t.client_name)}</strong>
                        <div class="testimonial-submeta">
                          ${t.procedure_name ? `<span class="badge-neutral">${escape(t.procedure_name)}</span>` : '<span class="muted" style="font-size: 12px;">Procedimento não especificado</span>'}
                          ${formattedDate ? `<span class="muted" style="font-size: 12px;">· ${formattedDate}</span>` : ''}
                        </div>
                      </div>
                    </div>
                    <div>
                      ${isApproved ? `
                        <span class="badge concluido" title="Depoimento aprovado e visível publicamente no site institucional">
                          Aprovado
                        </span>
                      ` : `
                        <span class="badge agendado" style="background: #fffbeb; color: #b45309; border: 1px solid #fef3c7;" title="Aguardando aprovação da dona da clínica">
                          Pendente
                        </span>
                      `}
                    </div>
                  </div>

                  <!-- Estrelas -->
                  <div class="testimonial-rating-row">
                    <span class="testimonial-stars" aria-label="${rating} de 5 estrelas">${stars}</span>
                    <span class="testimonial-rating-num">${rating}.0</span>
                  </div>

                  <!-- Comentário -->
                  <div class="testimonial-comment-box">
                    <p class="testimonial-comment-text">"${escape(t.comment)}"</p>
                  </div>

                  ${(t.photos || []).length ? `<p class="muted">Fotos autorizadas pela cliente. Ao aprovar, texto e imagens serão publicados.</p><div class="testimonial-review-photos">${t.photos.map(photo => `<a href="${escape(photo.url)}" target="_blank" rel="noopener"><img src="${escape(photo.url)}" alt="${photo.stage === 'before' ? 'Antes' : 'Depois'} do procedimento" loading="lazy"><span>${photo.stage === 'before' ? 'Antes' : 'Depois'}</span></a>`).join('')}</div>` : ''}
                  <!-- Barra de Ações com Proteção Contra Duplo Clique -->
                  <div class="testimonial-admin-actions">
                    <div class="testimonial-main-action">
                      ${!isApproved ? `
                        <button 
                          type="button" 
                          class="btn btn-primary small btn-approve" 
                          data-action="approve-testimonial" 
                          data-id="${t.id}"
                        >
                          <span class="btn-text">✓ Aprovar para o Site</span>
                          <span class="btn-spinner" hidden>⏳ Aprovando...</span>
                        </button>
                      ` : `
                        <button 
                          type="button" 
                          class="btn btn-secondary small btn-reject" 
                          data-action="reject-testimonial" 
                          data-id="${t.id}"
                        >
                          <span class="btn-text">✕ Ocultar do Site</span>
                          <span class="btn-spinner" hidden>⏳ Atualizando...</span>
                        </button>
                      `}
                    </div>

                    <button 
                      type="button" 
                      class="btn btn-danger small btn-delete" 
                      data-action="delete-testimonial" 
                      data-id="${t.id}"
                      title="Excluir este depoimento permanentemente"
                    >
                      <span class="btn-text">🗑️ Excluir</span>
                      <span class="btn-spinner" hidden>⏳</span>
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

/**
 * Modera um depoimento (aprova ou reprova) com bloqueio de múltiplos cliques e feedback amigável
 */
export async function moderateTestimonial(id, approved, btnEl, onUpdate) {
  if (!btnEl || btnEl.disabled) return;

  const btnText = btnEl.querySelector('.btn-text');
  const btnSpinner = btnEl.querySelector('.btn-spinner');

  try {
    // Bloqueio de múltiplos cliques e estado de loading
    btnEl.disabled = true;
    if (btnText) btnText.hidden = true;
    if (btnSpinner) btnSpinner.hidden = false;

    await api('testimonials/moderate', { id: Number(id), approved: approved ? 1 : 0 });

    // Atualiza estado local
    const item = (state.data.testimonials || []).find(t => t.id === Number(id));
    if (item) {
      item.approved = approved ? 1 : 0;
    }

    notify(approved 
      ? '✓ Depoimento aprovado com sucesso! Já está visível no site institucional.' 
      : 'Depoimento ocultado do site institucional.'
    );

    if (typeof onUpdate === 'function') {
      onUpdate();
    }
  } catch (error) {
    notify('Não foi possível atualizar o depoimento: ' + (error.message || 'Erro inesperado.'));
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      if (btnText) btnText.hidden = false;
      if (btnSpinner) btnSpinner.hidden = true;
    }
  }
}

/**
 * Exclui um depoimento com confirmação, bloqueio de múltiplos cliques e feedback amigável
 */
export async function deleteTestimonial(id, btnEl, onUpdate) {
  if (!btnEl || btnEl.disabled) return;

  const confirmDelete = window.confirm('Deseja realmente excluir este depoimento permanentemente?');
  if (!confirmDelete) return;

  const btnText = btnEl.querySelector('.btn-text');
  const btnSpinner = btnEl.querySelector('.btn-spinner');

  try {
    // Bloqueio de cliques e feedback
    btnEl.disabled = true;
    if (btnText) btnText.hidden = true;
    if (btnSpinner) btnSpinner.hidden = false;

    await api('testimonials/delete', { id: Number(id) });

    // Remove do estado local
    state.data.testimonials = (state.data.testimonials || []).filter(t => t.id !== Number(id));

    notify('Depoimento excluído com sucesso.');

    if (typeof onUpdate === 'function') {
      onUpdate();
    }
  } catch (error) {
    notify('Não foi possível excluir o depoimento: ' + (error.message || 'Erro inesperado.'));
    if (btnEl) {
      btnEl.disabled = false;
      if (btnText) btnText.hidden = false;
      if (btnSpinner) btnSpinner.hidden = true;
    }
  }
}
