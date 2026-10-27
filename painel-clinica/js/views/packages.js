import { state } from '../state.js';
import { escape, dateLabel, money, localDate, notify } from '../utils.js';
import { modal, field } from '../ui.js';

export function renderPackages() {
  const models = state.data.packages || [];
  const clientPkgs = state.data.client_packages || [];

  return `
    <div class="grid-two">
      <div class="card">
        <div class="section-title-row">
          <h2>Pacotes Vendidos para Clientes</h2>
          <span class="badge concluido">${clientPkgs.length} pacote(s)</span>
        </div>
        ${clientPkgs.length ? `
          <div class="table-wrap responsive-table">
            <table>
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Pacote / Sessões</th>
                  <th>Progresso</th>
                  <th>Valor Pago</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                ${clientPkgs.map(cp => {
                  const percent = Math.min(100, Math.round((cp.used_sessions / cp.total_sessions) * 100));
                  const isDone = cp.used_sessions >= cp.total_sessions;
                  return `
                  <tr class="package-client-card-row">
                    <td class="col-pkg-client">
                      <div class="mobile-card-header">
                        <strong>${escape(cp.client_name)}</strong>
                        <span class="badge ${isDone ? 'concluido' : 'agendado'} mobile-only-badge">${isDone ? 'Concluído' : 'Em andamento'}</span>
                      </div>
                      <small class="muted">Comprado em: ${dateLabel(cp.purchased_at)}</small>
                    </td>
                    <td class="col-pkg-name" data-label="Pacote">
                      <span class="mobile-label">🎁 Pacote: </span><strong>${escape(cp.package_name)}</strong>
                    </td>
                    <td class="col-pkg-progress" data-label="Progresso">
                      <div style="font-weight:600; font-size:13px; margin-bottom: 4px;">${cp.used_sessions} de ${cp.total_sessions} sessões</div>
                      <div style="background:var(--line); border-radius:4px; height:8px; width:100%; max-width:140px; overflow:hidden;">
                        <div style="background:var(--gold); width:${percent}%; height:100%;"></div>
                      </div>
                    </td>
                    <td class="col-pkg-paid" data-label="Valor Pago">
                      <span class="mobile-label">💰 Valor: </span><strong class="stat-gold">${money(cp.paid)}</strong>
                    </td>
                    <td class="col-pkg-status desktop-only">
                      <span class="badge ${isDone ? 'concluido' : 'agendado'}">${isDone ? 'Concluído' : 'Em andamento'}</span>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : '<div class="empty">Nenhum pacote vendido no momento. Clique em "+ Vender Pacote".</div>'}
      </div>

      <div class="card">
        <div class="section-title-row">
          <h2>Modelos de Pacotes Disponíveis</h2>
          <span class="badge concluido">${models.length} modelo(s)</span>
        </div>
        ${models.length ? `
          <div class="table-wrap responsive-table">
            <table>
              <thead>
                <tr>
                  <th>Nome do Pacote</th>
                  <th>Sessões</th>
                  <th>Preço Sugerido</th>
                  <th style="text-align: right;">Ações</th>
                </tr>
              </thead>
              <tbody>
                ${models.map(m => `
                  <tr class="package-model-card-row">
                    <td class="col-model-name">
                      <strong>${escape(m.name)}</strong>
                    </td>
                    <td class="col-model-sessions" data-label="Sessões">
                      <span class="mobile-label">🔢 Sessões: </span><span>${m.total_sessions} sessões</span>
                    </td>
                    <td class="col-model-price" data-label="Preço">
                      <span class="mobile-label">💰 Preço: </span><strong class="stat-gold">${money(m.price)}</strong>
                    </td>
                    <td class="col-actions">
                      <div class="table-actions">
                        <button class="btn btn-secondary small" data-action="edit-package-model" data-id="${m.id}">Editar</button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>` : '<div class="empty">Nenhum modelo cadastrado. Cadastre pacotes como "5x Drenagem Linfática" ou "3x Limpeza de Pele".</div>'}
      </div>
    </div>`;
}

export function editPackageModel(id = 0) {
  const model = (state.data.packages || []).find(m => m.id === id);
  modal(
    id ? 'Editar Modelo de Pacote' : 'Novo Modelo de Pacote',
    'package-model-form',
    `<input type="hidden" name="active" value="${model?.active ?? 1}"><div class="fields">
      <div class="full">
        ${field('Nome do Pacote', 'name', model?.name || '', 'text', 'required maxlength="100" placeholder="Ex: Pacote 5x Drenagem Linfática"')}
      </div>
      ${field('Total de Sessões', 'total_sessions', model?.total_sessions || 5, 'number', 'required min="1" max="100" step="1"')}
      ${field('Preço do Pacote Fechado (R$)', 'price', ((model?.price || 0) / 100).toFixed(2), 'number', 'required min="0" max="1000000" step="0.01"')}
      <label class="full">Procedimento Associado (Opcional)
        <select name="procedure_id">
          <option value="">Qualquer procedimento / Personalizado</option>
          ${state.data.procedures.filter(p => !p.deleted || p.id === model?.procedure_id).map(p => `
            <option value="${p.id}" ${model?.procedure_id === p.id ? 'selected' : ''}>${escape(p.name)}</option>
          `).join('')}
        </select>
      </label>
      <label class="full">Observações / Detalhes
        <textarea name="notes" maxlength="500" placeholder="Validade, regras de cancelamento...">${escape(model?.notes || '')}</textarea>
      </label>
    </div>`,
    id
  );
}

export function newClientPackage() {
  if (!state.data.clients.length) {
    notify('Cadastre ao menos uma cliente antes de vender um pacote.');
    return;
  }
  const packagesList = state.data.packages || [];
  if (!packagesList.length) {
    notify('Cadastre ao menos um modelo de pacote antes de realizar a venda.');
    return;
  }

  modal(
    'Vender Pacote de Tratamento',
    'client-package-form',
    `<div class="fields">
      <label class="full">Cliente
        <select name="client_id" required>
          ${state.data.clients.map(c => `
            <option value="${c.id}">${escape(c.name)} · ${escape(c.phone)}</option>
          `).join('')}
        </select>
      </label>
      <label class="full">Modelo do Pacote
        <select name="package_id" required id="sale-pkg-select">
          ${packagesList.map(p => `
            <option value="${p.id}" data-price="${p.price}">${escape(p.name)} (${p.total_sessions} sessões · ${money(p.price)})</option>
          `).join('')}
        </select>
      </label>
      ${field('Valor Recebido / Entrada (R$)', 'paid', ((packagesList[0]?.price || 0) / 100).toFixed(2), 'number', 'required min="0" max="1000000" step="0.01" id="sale-pkg-paid"')}
      ${field('Data da Compra', 'purchased_at', localDate(new Date()), 'date', 'required')}
      <label class="full">Anotações da Venda
        <textarea name="notes" maxlength="500" placeholder="Ex: Pago no Pix, validade de 90 dias..."></textarea>
      </label>
    </div>`
  );
}
