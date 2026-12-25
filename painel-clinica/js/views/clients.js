import { state, whatsappIcon, phoneIcon } from '../state.js';
import { escape, formatBrazilianPhone, money, dateLabel } from '../utils.js';
import { desktopActionMenu, modal, field, formGrid } from '../ui.js';
import { table } from './agenda.js';

export function renderClients() {
  const enriched = state.data.clients.map(client => {
    const appts = state.data.appointments.filter(item => item.client_id === client.id);
    const activeAppts = appts.filter(item => item.status !== 'cancelado');
    const completed = appts.filter(item => item.status === 'concluido');
    const lastVisit = activeAppts.length ? activeAppts.map(a => a.start).sort().pop() : '';
    const totalSpent = completed.reduce((sum, a) => sum + (a.received || a.price || 0), 0);
    return { client, totalBookings: activeAppts.length, completedCount: completed.length, lastVisit, totalSpent };
  });

  const recurrentCount = enriched.filter(x => x.totalBookings >= 2).length;
  const topClient = [...enriched].sort((a, b) => b.totalBookings - a.totalBookings || b.completedCount - a.completedCount)[0];

  const sorted = [...enriched].sort((a, b) => {
    if (state.clientSort === 'name') return a.client.name.localeCompare(b.client.name);
    if (state.clientSort === 'recent') return (b.lastVisit || '').localeCompare(a.lastVisit || '') || a.client.name.localeCompare(b.client.name);
    return b.totalBookings - a.totalBookings || b.completedCount - a.completedCount || a.client.name.localeCompare(b.client.name);
  });

  return `
    <div class="stats" style="margin-bottom: 18px;">
      <div class="stat">
        <span>Total de Clientes</span>
        <strong>${enriched.length}</strong>
      </div>
      <div class="stat">
        <span>Recorrentes (2+ visitas)</span>
        <strong class="stat-gold">${recurrentCount}</strong>
      </div>
      <div class="stat">
        <span>Mais Frequente</span>
        <strong style="font-size: 17px;">${topClient && topClient.totalBookings ? `${escape(topClient.client.name)} (${topClient.totalBookings}x)` : '—'}</strong>
      </div>
    </div>

    <div class="toolbar card-toolbar" style="margin-bottom: 14px;">
      <label style="display:flex; align-items:center; gap:8px; font-weight:600; margin:0;">
        <span>Ordenar ranking:</span>
        <select id="client-sort-select" style="width:auto; min-width:190px;">
          <option value="frequency" ${state.clientSort === 'frequency' ? 'selected' : ''}>Mais frequentes (agendamentos)</option>
          <option value="recent" ${state.clientSort === 'recent' ? 'selected' : ''}>Visita mais recente</option>
          <option value="name" ${state.clientSort === 'name' ? 'selected' : ''}>Nome (A–Z)</option>
        </select>
      </label>
    </div>

    <div class="card">
      ${sorted.length ? `
        <div class="table-wrap responsive-table">
          <table>
            <thead>
              <tr>
                <th>Nome da Cliente</th>
                <th>Telefone / Contato</th>
                <th>Frequência</th>
                <th>Pacotes Ativos</th>
                <th>Aniversário</th>
                <th style="text-align: right;">Ações</th>
              </tr>
            </thead>
            <tbody>
              ${sorted.map(({ client, totalBookings, completedCount, lastVisit, totalSpent }) => {
                const clientPkgs = (state.data.client_packages || []).filter(cp => cp.client_id === client.id);
                const activePkgs = clientPkgs.filter(cp => cp.used_sessions < cp.total_sessions);
                const bdayFormatted = client.birth_date ? client.birth_date.split('-').reverse().join('/') : '-';
                const phoneDigits = (client.phone || '').replace(/\D/g, '');
                const whatsapp = phoneDigits ? `<a href="https://wa.me/55${phoneDigits}" target="_blank" rel="noopener" title="Abrir conversa no WhatsApp" class="btn btn-secondary client-whatsapp-icon" aria-label="Abrir conversa com ${escape(client.name)} no WhatsApp">${whatsappIcon}</a>` : '';
                const callBtn = phoneDigits ? `<a href="tel:+55${phoneDigits}" title="Ligar para ${escape(client.name)}" class="btn btn-secondary small btn-call" aria-label="Ligar para ${escape(client.name)}">${phoneIcon}</a>` : '';
                return `
                <tr class="client-card-row">
                  <td class="col-client-main">
                    <div class="mobile-card-header">
                      <div class="client-name-contact"><strong>${escape(client.name)}</strong></div>
                      <span class="badge ${totalBookings >= 2 ? 'concluido' : ''} mobile-only-badge">${totalBookings} visita(s)</span>
                    </div>
                  </td>
                  <td class="col-phone">
                    <div class="contact-line">
                      <span class="contact-phone">${escape(formatBrazilianPhone(client.phone))}</span>
                    </div>
                  </td>
                  <td class="col-history" data-label="Frequência">
                    <span class="mobile-label">📊 Frequência: </span>
                    <div>
                      <span class="badge ${totalBookings >= 2 ? 'concluido' : ''}">${totalBookings} agendamento(s)</span>
                      <small class="muted" style="display:block; margin-top:3px;">${completedCount} concluído(s)${totalSpent ? ` · ${money(totalSpent)}` : ''}${lastVisit ? ` · Última: ${dateLabel(lastVisit.slice(0, 10))}` : ''}</small>
                    </div>
                  </td>
                  <td class="col-packages" data-label="Pacotes Ativos">
                    <span class="mobile-label">🎁 Pacotes: </span>
                    ${activePkgs.length ? activePkgs.map(ap => `<span class="badge concluido" style="margin-right: 4px;">${escape(ap.package_name)} (${ap.used_sessions}/${ap.total_sessions})</span>`).join('') : '<span class="muted">Nenhum</span>'}
                  </td>
                  <td class="col-bday" data-label="Aniversário">
                    <span class="mobile-label">🎂 Aniversário: </span><span>${bdayFormatted}</span>
                  </td>
                  <td class="col-actions">
                    <div class="table-actions actions-desktop-end">
                      ${desktopActionMenu(`<button class="btn btn-secondary small" data-action="view-client" data-id="${client.id}">Visualizar</button>
                      <button class="btn btn-secondary small" data-action="client" data-id="${client.id}">Editar</button>
                      <button class="btn btn-danger small" data-action="delete-client" data-id="${client.id}">Remover</button>`, 'Opções da cliente', true)}
                      <button class="btn btn-secondary small" data-action="client-history" data-id="${client.id}">Histórico</button>
                      ${callBtn}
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
