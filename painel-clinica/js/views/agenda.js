import { desktopActionMenu, tableRegion } from '../ui.js';
import { state, statuses, whatsappIcon, clientName, clientObj } from '../state.js';
import { money, escape, dateLabel, intervalLabel, parseDate, localDate, formatBrazilianPhone, formatTemplate } from '../utils.js';

function agendaOrder(a, b) {
  const priority = {agendado: 0, concluido: 1, cancelado: 2};
  return a.start.slice(0, 10).localeCompare(b.start.slice(0, 10)) ||
    (priority[a.status] ?? 3) - (priority[b.status] ?? 3) || a.start.localeCompare(b.start) || a.id - b.id;
}

export function stats(list) {
  const active = list.filter(item => item.status !== 'cancelado');
  const complete = active.filter(item => item.status === 'concluido');
  const scheduled = active.filter(item => item.status === 'agendado');
  return `
    <div class="stats">
      <div class="stat">
        <span>Atendimentos Ativos</span>
        <strong>${active.length}</strong>
      </div>
      <div class="stat">
        <span>Concluídos</span>
        <strong>${complete.length}</strong>
      </div>
      <div class="stat">
        <span>Valor Previsto</span>
        <strong class="stat-highlight">${money(scheduled.reduce((total, item) => total + item.price, 0))}</strong>
      </div>
      <div class="stat">
        <span>Total Recebido</span>
        <strong class="stat-gold">${money(active.reduce((total, item) => total + item.received, 0))}</strong>
      </div>
    </div>`;
}

export function table(list, showReschedule = false, mobileActions = false, readonly = false, hideActions = false) {
  if (!list.length) return '<div class="empty">Nenhum agendamento encontrado nesta seção.</div>';
  const templates = state.data.settings?.wpp_templates || {};
  const clinicName = state.data.settings?.profile?.clinic_name || 'Doutora da Beleza';
  const pixKey = state.data.settings?.pix?.key || '';

  return tableRegion(`
      <table>
        <thead>
          <tr>
            <th>Data e Horário</th>
            <th>Cliente / Procedimento(s)</th>
            <th>Situação</th>
            <th>Valor / Recebido</th>
            ${hideActions ? '' : '<th style="text-align: right;">Ações</th>'}
          </tr>
        </thead>
        <tbody>
          ${list.map(item => {
            const client = clientObj(item.client_id);
            const phoneDigits = (client?.phone || '').replace(/\D/g, '');
            const tpl = item.status === 'cancelado'
              ? (templates.cancel_appt || 'Olá {cliente}! Vimos que seu atendimento de {procedimento} na {clinica} foi cancelado. Gostaríamos de ajudar você a encontrar um novo horário. Você gostaria de reagendar? Qual dia e período ficam melhores?')
              : item.status === 'concluido'
                ? (templates.completed_appt || 'Olá {cliente}! Obrigada por realizar seu tratamento de {procedimento} na {clinica}. Como você está se sentindo após o atendimento? Se tiver alguma dúvida, estamos à disposição!')
              : (templates.confirm_appt || 'Olá {cliente}! ✨ Passando para confirmar seu horário na {clinica}:\n📅 {data} às {horario}\n💆‍♀️ Tratamento: {procedimento}\n\nPodemos confirmar seu atendimento? Estamos te esperando!');
            const whatsappMessage = formatTemplate(tpl, {
              cliente: client?.name || 'tudo bem',
              procedimento: item.procedure_name,
              clinica: clinicName,
              data: dateLabel(item.start.slice(0, 10)),
              horario: item.start.slice(11),
              valor: money(item.price),
              chave_pix: pixKey
            });
            const wppUrl = phoneDigits ? `https://wa.me/55${phoneDigits}?text=${encodeURIComponent(whatsappMessage)}` : '#';
            const whatsappTitle = item.status === 'cancelado' ? 'Solicitar reagendamento pelo WhatsApp' : item.status === 'concluido' ? 'Enviar mensagem pós-atendimento pelo WhatsApp' : 'Enviar confirmação no WhatsApp';
            const whatsappLabel = item.status === 'cancelado' ? 'Solicitar reagendamento' : item.status === 'concluido' ? 'Enviar mensagem pós-atendimento' : 'Enviar confirmação';
            return `
            <tr class="appointment-card-row">
              <td class="col-datetime">
                <span class="appointment-date">${escape(dateLabel(item.start.slice(0, 10)))}</span>
                <small class="time-range">${item.start.slice(11)} – ${item.end.slice(11)} (${item.duration} min)</small>
              </td>
              <td class="col-client-proc">
                <div class="mobile-card-header">
                  <strong>${escape(clientName(item.client_id))}</strong>
                </div>
                <small class="procedure-tag">${escape(item.procedure_name)}</small>
              </td>
              <td class="col-status">
                <span class="mobile-label">Situação: </span>
                <span class="badge ${item.status}">${statuses[item.status]}</span>
              </td>
              <td class="col-price-received">
                <div class="financial-block">
                  <span class="price-val"><small class="mobile-label">Valor: </small>${money(item.price)}</span>
                  <small class="received-val"><span class="mobile-label">Recebido: </span>${money(item.received)}</small>
                </div>
              </td>
              ${hideActions ? '' : `<td class="col-actions">
                <div class="table-actions${mobileActions ? ' appointment-desktop-actions actions-desktop-end' : readonly ? ' readonly-desktop-actions actions-desktop-end' : ''}">
                  ${phoneDigits ? `<a href="${wppUrl}" target="_blank" class="btn btn-secondary small btn-whatsapp" title="${whatsappTitle}" aria-label="${whatsappLabel} pelo WhatsApp" style="color: #25d366;">${whatsappIcon} <span class="btn-text-mobile">WhatsApp</span></a>` : ''}
                  ${mobileActions ? desktopActionMenu(`${!readonly && item.status === 'agendado' ? `<button class="btn btn-danger small" data-action="cancel-appointment" data-id="${item.id}">Cancelar</button>` : ''}
                  ${!readonly && showReschedule && item.status === 'cancelado' ? `<button class="btn btn-primary small" data-action="reschedule-appointment" data-id="${item.id}">Reagendar</button>` : ''}
                  ${readonly ? '' : `<button class="btn btn-dark small" data-action="appointment" data-id="${item.id}">Editar</button>`}
                  <button class="btn btn-secondary small" data-action="view-appointment" data-id="${item.id}">Visualizar</button>`, 'Opções do atendimento', true) : `${!readonly && item.status === 'agendado' ? `<button class="btn btn-danger small" data-action="cancel-appointment" data-id="${item.id}">Cancelar</button>` : ''}
                  ${!readonly && showReschedule && item.status === 'cancelado' ? `<button class="btn btn-primary small" data-action="reschedule-appointment" data-id="${item.id}">Reagendar</button>` : ''}
                  ${readonly ? '' : `<button class="btn btn-dark small" data-action="appointment" data-id="${item.id}">Editar</button>`}
                  <button class="btn btn-secondary small" data-action="view-appointment" data-id="${item.id}">Visualizar</button>`}
                  ${!readonly && item.status === 'agendado' ? `<button class="btn btn-primary small" data-action="complete-appointment" data-id="${item.id}">Concluir</button>` : ''}
                </div>
              </td>`}
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    `, 'Atendimentos', true);
}

export function agendaRange() {
  const base = parseDate(state.selectedDate), first = new Date(base);
  if (state.mode === 'semana') first.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  if (state.mode === 'mes') {first.setDate(1); first.setDate(1 - ((first.getDay() + 6) % 7));}
  const days = state.mode === 'dia' ? 1 : state.mode === 'semana' ? 7 : 42;
  return Array.from({length: days}, (_, index) => {
    const date = new Date(first);
    date.setDate(first.getDate() + index);
    return localDate(date);
  });
}

export function renderAgenda() {
  const dates = agendaRange();
  const list = state.data.appointments.filter(item => dates.includes(item.start.slice(0, 10)) && (state.mode !== 'mes' || item.start.slice(0, 7) === state.selectedDate.slice(0, 7))).sort(agendaOrder);
  
  const currentMonthYear = parseDate(state.selectedDate).toLocaleDateString('pt-BR', {month: 'long', year: 'numeric'});
  const formattedMonth = currentMonthYear.charAt(0).toUpperCase() + currentMonthYear.slice(1);

  const todayParts = localDate(new Date()).split('-');
  const todayBirthdays = (state.data.clients || []).filter(c => {
    if (!c.birth_date) return false;
    const parts = c.birth_date.split('-');
    const m = parts.length === 3 ? parts[1] : parts[0];
    const d = parts.length === 3 ? parts[2] : parts[1];
    const hasCompleted = (state.data.appointments || []).some(a => a.client_id === c.id && a.status === 'concluido');
    return m === todayParts[1] && d === todayParts[2] && hasCompleted;
  });

  const birthdayBanner = todayBirthdays.length ? `
    <div class="card" style="background: var(--gold-light); border: 1.5px solid var(--gold); border-radius: 12px; padding: 14px 18px; margin-bottom: 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
      <div style="display: flex; align-items: center; gap: 12px;">
        <span style="font-size: 26px;">🎂</span>
        <div>
          <strong style="color: #8b5a2b; font-size: 15px;">Aniversariante do Dia!</strong>
          <p style="margin: 2px 0 0; font-size: 13.5px; color: var(--ink);">
            ${todayBirthdays.map(c => `<strong>${escape(c.name)}</strong> (${escape(formatBrazilianPhone(c.phone))})`).join(', ')} tem atendimento concluído na clínica e faz aniversário hoje!
          </p>
        </div>
      </div>
      <button class="btn btn-primary small" data-page="crm">Ver no CRM & Parabenizar</button>
    </div>` : '';

  const controls = `
    <div class="toolbar">
      <div class="agenda-controls">
        <div class="calendar-nav-buttons">
          <button class="btn btn-nav" data-action="prev" title="Período anterior" aria-label="Período anterior">
            ◀ Anterior
          </button>
          <div class="period-display">
            <strong>${formattedMonth}</strong>
          </div>
          <button class="btn btn-nav" data-action="next" title="Próximo período" aria-label="Próximo período">
            Próximo ▶
          </button>
        </div>
        <input id="agenda-date" class="date-picker-styled" type="date" value="${state.selectedDate}" aria-label="Data da agenda">
        <button class="btn btn-secondary" data-action="today">Hoje</button>
      </div>
      <div class="segmented" aria-label="Visualização da agenda">
        ${['dia', 'semana', 'mes'].map(value => `
          <button data-mode="${value}" class="${state.mode === value ? 'active' : ''}">
            ${{dia: 'Dia', semana: 'Semana', mes: 'Mês'}[value]}
          </button>
        `).join('')}
      </div>
    </div>`;

  if (state.mode === 'dia') {
    return birthdayBanner + controls + stats(list) + `
      <div class="card">
        <h2>${escape(dateLabel(state.selectedDate))}</h2>
        ${state.data.blocks.filter(block => block.start.slice(0, 10) <= state.selectedDate && block.end.slice(0, 10) >= state.selectedDate).map(block => `
          <p class="block-label">Bloqueio: ${escape(block.reason)} · ${escape(intervalLabel(block))}</p>
        `).join('')}
        ${table(list, false, true)}
      </div>`;
  }

  const selectedDayAppts = state.data.appointments.filter(a => a.start.slice(0, 10) === state.selectedDate).sort(agendaOrder);
  const selectedDayBlocks = state.data.blocks.filter(block => block.start.slice(0, 10) <= state.selectedDate && block.end.slice(0, 10) >= state.selectedDate);

  return birthdayBanner + controls + stats(list) + `
    <!-- Visão Desktop: Grade ampla de 7 colunas -->
    <div class="calendar-scroll desktop-calendar">
      <div class="calendar">
        ${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(day => `
          <div class="weekday">${day}</div>
        `).join('')}
        ${dates.map(date => `
          <div class="day-cell ${date === localDate(new Date()) ? 'today' : ''} ${state.mode === 'mes' && date.slice(0, 7) !== state.selectedDate.slice(0, 7) ? 'outside' : ''}">
            <button class="day-number" data-date="${date}" aria-label="Abrir ${dateLabel(date)}">
              ${parseDate(date).getDate()}${state.mode === 'semana' ? ' / ' + parseDate(date).toLocaleDateString('pt-BR', {month: 'short'}) : ''}
            </button>
            ${state.data.blocks.filter(block => block.start < date + 'T23:59' && block.end > date + 'T00:00').map(block => `
              <div class="block-label">${escape(block.reason)}</div>
            `).join('')}
            ${state.data.appointments.filter(item => item.start.slice(0, 10) === date).sort(agendaOrder).map(item => `
              <div class="calendar-event-actions">
                <button class="calendar-event ${item.status}" data-action="appointment" data-id="${item.id}">
                  <strong>${item.start.slice(11)}</strong> ${escape(clientName(item.client_id))}
                  <div class="cal-proc">${escape(item.procedure_name)}</div>
                </button>
                ${desktopActionMenu(`<button class="btn btn-secondary small" data-action="view-appointment" data-id="${item.id}">Visualizar</button>
                  <button class="btn btn-dark small" data-action="appointment" data-id="${item.id}">Editar</button>
                  ${item.status === 'agendado' ? `<button class="btn btn-danger small" data-action="cancel-appointment" data-id="${item.id}">Cancelar</button>` : ''}`, `Opções do atendimento de ${clientName(item.client_id)}`, true)}
              </div>
            `).join('')}
          </div>
        `).join('')}
      </div>
    </div>

    <!-- Visão Mobile: Faixa de dias compacta + Detalhes do Dia Selecionado abaixo (Sem scroll horizontal) -->
    <div class="mobile-calendar-view">
      ${state.mode === 'semana' ? `
        <div class="week-strip">
          ${dates.map(date => {
            const dt = parseDate(date);
            const dayName = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][(dt.getDay() + 6) % 7];
            const isSelected = date === state.selectedDate;
            const isToday = date === localDate(new Date());
            const dayAppts = state.data.appointments.filter(a => a.start.slice(0, 10) === date && a.status !== 'cancelado');
            return `
              <button class="week-strip-day ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}" data-date="${date}">
                <span class="ws-dayname">${dayName}</span>
                <span class="ws-daynum">${dt.getDate()}</span>
                ${dayAppts.length ? `<span class="ws-dot" title="${dayAppts.length} atendimento(s)"></span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
        <div class="card week-day-details">
          <div class="section-title-row">
            <h2>${escape(dateLabel(state.selectedDate))}</h2>
            <span class="badge concluido">${selectedDayAppts.filter(a => a.status !== 'cancelado').length} ativo(s)</span>
          </div>
          ${selectedDayBlocks.map(block => `
            <p class="block-label">Bloqueio: ${escape(block.reason)} · ${escape(intervalLabel(block))}</p>
          `).join('')}
          ${table(selectedDayAppts, false, true)}
        </div>
      ` : `
        <div class="card month-mobile-card">
          <div class="month-compact-grid">
            ${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(day => `<div class="weekday-compact">${day}</div>`).join('')}
            ${dates.map(date => {
              const dt = parseDate(date);
              const isSelected = date === state.selectedDate;
              const isToday = date === localDate(new Date());
              const isOutside = date.slice(0, 7) !== state.selectedDate.slice(0, 7);
              const dayAppts = state.data.appointments.filter(a => a.start.slice(0, 10) === date && a.status !== 'cancelado');
              return `
                <button class="month-day-btn ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${isOutside ? 'outside' : ''}" data-date="${date}">
                  <span class="month-day-num">${dt.getDate()}</span>
                  ${dayAppts.length ? `<span class="ws-dot"></span>` : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
        <div class="card month-day-details" style="margin-top: 14px;">
          <div class="section-title-row">
            <h2>${escape(dateLabel(state.selectedDate))}</h2>
            <span class="badge concluido">${selectedDayAppts.filter(a => a.status !== 'cancelado').length} ativo(s)</span>
          </div>
          ${selectedDayBlocks.map(block => `
            <p class="block-label">Bloqueio: ${escape(block.reason)} · ${escape(intervalLabel(block))}</p>
          `).join('')}
          ${table(selectedDayAppts, false, true)}
        </div>
      `}
    </div>`;
}
