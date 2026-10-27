import { state, whatsappIcon } from '../state.js';
import { escape, formatBrazilianPhone, money } from '../utils.js';
import { desktopActionMenu, modal, field, formGrid } from '../ui.js';
import { table } from './agenda.js';

export function renderClients() {
  return `
    <div class="card">
      ${state.data.clients.length ? `
        <div class="table-wrap responsive-table">
          <table>
            <thead>
              <tr>
                <th>Nome da Cliente</th>
                <th>Telefone / WhatsApp</th>
                <th>Aniversário</th>
                <th>Pacotes Ativos</th>
                <th>Histórico</th>
                <th style="text-align: right;">Ações</th>
              </tr>
            </thead>
            <tbody>
              ${state.data.clients.map(client => {
                const clientPkgs = (state.data.client_packages || []).filter(cp => cp.client_id === client.id);
                const activePkgs = clientPkgs.filter(cp => cp.used_sessions < cp.total_sessions);
                const bdayFormatted = client.birth_date ? (client.birth_date.length === 10 ? client.birth_date.split('-').reverse().join('/') : client.birth_date.split('-').reverse().join('/')) : '-';
                const phoneDigits = (client.phone || '').replace(/\D/g, '');
                const completedCount = state.data.appointments.filter(item => item.client_id === client.id && item.status === 'concluido').length;
                const whatsapp = phoneDigits ? `<a href="https://wa.me/55${phoneDigits}" target="_blank" rel="noopener" title="Abrir conversa no WhatsApp" class="btn btn-secondary client-whatsapp-icon" aria-label="Abrir conversa com ${escape(client.name)} no WhatsApp">${whatsappIcon}</a>` : '';
                return `
                <tr class="client-card-row">
                  <td class="col-client-main">
                    <div class="mobile-card-header">
                      <div class="client-name-contact"><strong>${escape(client.name)}</strong></div>

                      <span class="badge ${completedCount ? 'concluido' : ''} mobile-only-badge">${completedCount} concluído(s)</span>
                    </div>
                  </td>
                  <td class="col-phone">
                    <div class="contact-line">
                      <span class="contact-phone">${escape(formatBrazilianPhone(client.phone))}</span>

                    </div>
                  </td>
                  <td class="col-bday" data-label="Aniversário">
                    <span class="mobile-label">🎂 Aniversário: </span><span>${bdayFormatted}</span>
                  </td>
                  <td class="col-packages" data-label="Pacotes Ativos">
                    <span class="mobile-label">🎁 Pacotes: </span>
                    ${activePkgs.length ? activePkgs.map(ap => `<span class="badge concluido" style="margin-right: 4px;">${escape(ap.package_name)} (${ap.used_sessions}/${ap.total_sessions})</span>`).join('') : '<span class="muted">Nenhum</span>'}
                  </td>
                  <td class="col-history desktop-only">
                    <span class="badge ${completedCount ? 'concluido' : ''}">${completedCount} concluído(s)</span>
                  </td>
                  <td class="col-actions">
                    <div class="table-actions actions-desktop-end">
                      ${desktopActionMenu(`<button class="btn btn-secondary small" data-action="view-client" data-id="${client.id}">Visualizar</button>
                      <button class="btn btn-secondary small" data-action="client" data-id="${client.id}">Editar</button>
                      <button class="btn btn-danger small" data-action="delete-client" data-id="${client.id}">Remover</button>`, 'Opções da cliente', true)}
                      <button class="btn btn-secondary small" data-action="client-history" data-id="${client.id}">Histórico</button>
                      ${whatsapp}
                    </div>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>` : '<div class="empty">Cadastre sua primeira cliente para iniciar os atendimentos.</div>'}
    </div>`;
}

export function editClient(id = 0) {
  const client = state.data.clients.find(item => item.id === id);
  const clientPkgs = (state.data.client_packages || []).filter(cp => cp.client_id === id);

  modal(
    id ? 'Cadastro da Cliente' : 'Cadastrar Nova Cliente',
    'client-form',
    formGrid(`
      ${field('Nome Completo', 'name', client?.name || '', 'text', 'required maxlength="100" placeholder="Nome da cliente"')}
      ${field('Telefone / WhatsApp', 'phone', formatBrazilianPhone(client?.phone), 'tel', 'required maxlength="19" inputmode="tel" autocomplete="tel" pattern="[(][0-9]{2}[)] ?[0-9]{4,5}-[0-9]{4}|[0-9]{10,11}" title="Digite um telefone com DDD: (11) 99999-9999 ou (11) 3333-3333" placeholder="(11) 99999-9999"')}
      ${field('Data de Nascimento (para parabenizar)', 'birth_date', client?.birth_date || '', 'date')}
      <label class="full">Observações & Anamnese
        <textarea name="notes" maxlength="1000" placeholder="Histórico da pele, sensibilidades, restrições e preferências...">${escape(client?.notes || '')}</textarea>
      </label>
    `),
    id,
    id ? `
      ${clientPkgs.length ? `
        <hr><h3 style="margin-top:16px;">Pacotes da Cliente</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Pacote</th><th>Progresso</th><th>Valor</th></tr></thead>
            <tbody>
              ${clientPkgs.map(cp => `<tr><td>${escape(cp.package_name)}</td><td>${cp.used_sessions}/${cp.total_sessions} sessões</td><td>${money(cp.paid)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
      <hr><h3 style="margin-top:16px;">Histórico de Atendimentos</h3>${table(state.data.appointments.filter(item => item.client_id === id))}` : ''
  );
}

export function viewClient(id, historyOnly = false) {
  const client = state.data.clients.find(item => item.id === id);
  if (!client) return;
  const appointments = state.data.appointments.filter(item => item.client_id === id);
  modal(historyOnly ? 'Histórico da Cliente' : 'Detalhes da Cliente', 'client-view', `
    <h3>${escape(client.name)}</h3>
    ${historyOnly ? '' : `<p>${escape(formatBrazilianPhone(client.phone))}</p><p>Nascimento: ${escape(client.birth_date ? client.birth_date.split('-').reverse().join('/') : 'Não informado')}</p><p>${escape(client.notes || 'Sem observações.')}</p>`}
    <h3>Procedimentos realizados</h3>
    ${table(appointments.filter(item => item.status === 'concluido'), false, false, true, historyOnly)}
    <h3>Todos os atendimentos</h3>${table(appointments, false, false, true, historyOnly)}
  `, id);
  document.querySelector('#client-view .btn-primary').remove();
}
