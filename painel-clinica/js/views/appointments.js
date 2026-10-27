import { state, statuses, clientObj, clientName } from '../state.js';
import { escape, money, dateLabel, formatBrazilianPhone, notify, formatTemplate } from '../utils.js';
import { modal, field, periodFilter } from '../ui.js';
import { table } from './agenda.js';

export function appointmentPeriodInputs() {
  return periodFilter('appointments', state.appointmentsStart, state.appointmentsEnd, 'Período dos atendimentos');
}

export function renderAppointments() {
  const baseList = state.data.appointments.filter(item => {
    const matchesSearch = !state.search || `${clientName(item.client_id)} ${item.procedure_name}`.toLowerCase().includes(state.search.toLowerCase());
    const date = item.start.slice(0, 10);
    const matchesPeriod = (!state.appointmentsStart || date >= state.appointmentsStart) && (!state.appointmentsEnd || date <= state.appointmentsEnd);
    return matchesSearch && matchesPeriod;
  });

  const counts = {
    agendado: baseList.filter(item => item.status === 'agendado').length,
    concluido: baseList.filter(item => item.status === 'concluido').length,
    cancelado: baseList.filter(item => item.status === 'cancelado').length
  };

  const filteredList = baseList.filter(item => item.status === state.statusTab);

  return `
    <div class="appointments-view">
      <div class="status-tabs-container">
        <div class="status-tabs">
          <button class="tab-btn ${state.statusTab === 'agendado' ? 'active tab-agendado' : ''}" data-tab="agendado">
            <span class="tab-indicator agendado-dot"></span>
            Agendados
            <span class="tab-count">${counts.agendado}</span>
          </button>
          <button class="tab-btn ${state.statusTab === 'concluido' ? 'active tab-concluido' : ''}" data-tab="concluido">
            <span class="tab-indicator concluido-dot"></span>
            Concluídos
            <span class="tab-count">${counts.concluido}</span>
          </button>
          <button class="tab-btn ${state.statusTab === 'cancelado' ? 'active tab-cancelado' : ''}" data-tab="cancelado">
            <span class="tab-indicator cancelado-dot"></span>
            Cancelados
            <span class="tab-count">${counts.cancelado}</span>
          </button>
        </div>
      </div>

      <div class="toolbar card-toolbar">
        <div class="search-box">
          <input id="search" placeholder="🔍 Buscar por cliente ou procedimento..." value="${escape(state.search)}" aria-label="Buscar agendamentos">
        </div>
        ${appointmentPeriodInputs()}
      </div>

      <div class="card">
        <div class="section-title-row">
          <h2>Atendimentos: ${statuses[state.statusTab]}</h2>
          <span class="badge ${state.statusTab}">${filteredList.length} registro(s)</span>
        </div>
        ${table(filteredList, state.statusTab === 'cancelado', true)}
      </div>
    </div>`;
}

export function confirmCancelAppointment(id) {
  const item = state.data.appointments.find(appointment => appointment.id === id);
  if (!item || item.status !== 'agendado') return;
  const client = clientObj(item.client_id);
  const phoneDigits = (client?.phone || '').replace(/\D/g, '');
  const templates = state.data.settings?.wpp_templates || {};
  const clinicName = state.data.settings?.profile?.clinic_name || 'Doutora da Beleza';
  const tpl = templates.cancel_appt || 'Olá {cliente}! Estamos entrando em contato para avisar que seu atendimento na {clinica} foi cancelado.\n\n📅 {data} às {horario}\n💆 Tratamento: {procedimento}';
  const message = formatTemplate(tpl, {
    cliente: client?.name || 'tudo bem',
    procedimento: item.procedure_name,
    clinica: clinicName,
    data: dateLabel(item.start.slice(0, 10)),
    horario: item.start.slice(11),
    valor: money(item.price),
    chave_pix: state.data.settings?.pix?.key || ''
  });
  const whatsappUrl = phoneDigits ? `https://wa.me/55${phoneDigits}?text=${encodeURIComponent(message)}` : '';

  modal(
    'Cancelar atendimento',
    'cancel-appointment-form',
    `<p>Confirma o cancelamento do atendimento de <strong>${escape(client?.name || 'cliente')}</strong> em ${escape(dateLabel(item.start.slice(0, 10)))}, às ${escape(item.start.slice(11))}?</p>
      ${item.received > 0 ? `<p class="help">Este atendimento tem ${money(item.received)} recebidos. Para cancelar, primeiro ajuste os recebimentos no Financeiro.</p>` : ''}
      <label style="display:flex; align-items:flex-start; gap:8px; font-weight:600;">
        <input type="checkbox" name="notify_client" ${phoneDigits ? '' : 'disabled'} style="width:auto; flex:0 0 auto; margin:2px 0 0;">
        <span>Abrir o WhatsApp com uma mensagem avisando a cliente</span>
      </label>
      ${phoneDigits ? '<p class="help">A mensagem será preparada no WhatsApp; você poderá revisar e enviar por lá.</p>' : '<p class="help">Esta cliente não tem telefone cadastrado para contato pelo WhatsApp.</p>'}`,
    item.id
  );
  const form = document.getElementById('cancel-appointment-form');
  form.dataset.whatsappUrl = whatsappUrl;
  const submitButton = form.querySelector('button:not([type="button"])');
  submitButton.textContent = 'Confirmar cancelamento';
  submitButton.classList.remove('btn-primary');
  submitButton.classList.add('btn-danger');
}

export function editAppointment(id = 0, reschedule = false, readonly = false) {
  const item = state.data.appointments.find(item => item.id === id);
  if ((!state.data.procedures.some(procedure => procedure.active && !procedure.deleted) && !reschedule)) {
    notify('Cadastre ao menos um procedimento ativo antes de agendar.');
    return;
  }
  const originalIds = item?.procedure_ids || (item ? [item.procedure_id] : []);
  const activeProcedures = state.data.procedures.filter(p => (!p.deleted && p.active) || originalIds.includes(p.id));

  let selectedProcIds = item ? originalIds : (activeProcedures[0] ? [activeProcedures[0].id] : []);

  const proceduresSelectionHTML = `
    <div class="full">
      <label>Procedimentos:</label>
      <div class="procedures-selector-grid">
        ${activeProcedures.map(proc => {
          const isChecked = selectedProcIds.includes(proc.id);
          return `
            <label class="proc-select-card ${isChecked ? 'selected' : ''}" data-proc-id="${proc.id}">
              <input type="checkbox" name="procedure_ids" value="${proc.id}" ${isChecked ? 'checked' : ''} class="proc-check-input">
              <div class="proc-info-main">
                <span class="proc-title">${escape(proc.name)}</span>
                <span class="proc-details">${proc.duration} min · ${money(proc.price)}</span>
              </div>
              <span class="proc-check-indicator">✓</span>
            </label>
          `;
        }).join('')}
      </div>
      <div class="procedures-summary-bar">
        <span>Duração estimada: <strong id="proc-sum-duration">0 min</strong></span>
        <span>Soma sugerida: <strong id="proc-sum-price" class="stat-gold">R$ 0,00</strong></span>
      </div>
    </div>`;

  const currentClientId = item ? item.client_id : (state.data.clients[0]?.id || 0);
  const clientPkgs = (state.data.client_packages || []).filter(cp => cp.client_id === currentClientId && cp.used_sessions < cp.total_sessions);

  modal(
    reschedule ? 'Reagendar Atendimento' : id ? (readonly ? 'Detalhes do Atendimento' : 'Editar Atendimento') : 'Novo Agendamento',
    'appointment-form',
    `<div class="fields">
      <div class="full appointment-client-field"><label>Cliente
        <select name="client_id" required id="appt-client-select" ${item ? 'disabled' : ''}>
          ${!state.data.clients.length ? '<option value="">Cadastre uma cliente</option>' : ''}
          ${state.data.clients.map(client => `
            <option value="${client.id}" ${item?.client_id === client.id ? 'selected' : ''}>
              ${escape(client.name)} · ${escape(client.phone)}
            </option>
          `).join('')}
        </select>
      </label>
        ${item && !readonly ? `<div class="appointment-client-actions"><button type="button" class="btn btn-dark small" data-action="appointment-client" data-id="${item.client_id}">Editar cadastro da cliente</button></div>` : (!item ? '<div class="appointment-client-actions"><button type="button" class="btn btn-dark" data-action="appointment-new-client">Cadastrar cliente</button></div>' : '')}
      </div>

      ${clientPkgs.length ? `
        <label class="full" style="background: var(--gold-light); padding: 10px; border-radius: 8px; border: 1px solid var(--gold-border);">
          Abater de Pacote Ativo da Cliente (Opcional)
          <select name="client_package_id">
            <option value="">Não abater de pacote (Cobrança avulsa)</option>
            ${clientPkgs.map(cp => `
              <option value="${cp.id}">${escape(cp.package_name)} (${cp.used_sessions}/${cp.total_sessions} sessões usadas)</option>
            `).join('')}
          </select>
        </label>
      ` : ''}

      ${proceduresSelectionHTML}

      ${field('Data e Horário de Início', 'start', reschedule ? '' : item?.start || state.selectedDate + 'T09:00', 'datetime-local', 'required')}
      
      ${item ? `<label>Situação
        <select name="status" disabled>
          ${Object.entries(statuses).map(([key, label]) => `
            <option value="${key}" ${(reschedule ? key === 'agendado' : item?.status === key) ? 'selected' : ''}>${label}</option>
          `).join('')}
        </select>
      </label>` : ''}

      ${field('Valor Total do Atendimento (R$)', 'price', ((item?.price ?? activeProcedures[0]?.price ?? 0) / 100).toFixed(2), 'number', 'required min="0" max="1000000" step="0.01" id="appt-price-input"')}

      <label class="full">Observações / Anotações da Sessão
        <textarea name="notes" maxlength="1000" placeholder="Ex: Preferência por produtos sem fragrância, sessão 1 de 4...">${escape(reschedule ? ('[Reagendamento] ' + (item?.notes || '')).slice(0, 1000) : item?.notes || '')}</textarea>
      </label>
    </div>
    <p class="help">${reschedule ? 'Escolha a nova data e horário. O atendimento será atualizado para agendado.' : 'A duração total é somada automaticamente pelos procedimentos selecionados para reserva de horário.'}</p>`,
    id
  );

  if (reschedule) document.querySelector('#appointment-form').dataset.reschedule = 'true';

  updateProcedureTotals(document.querySelector('#appointment-form'), !id);
  const form = document.querySelector('#appointment-form');
  if (item) form.dataset.clientId = item.client_id;
  form.dataset.received = item?.received || 0;
  form.dataset.status = reschedule ? 'agendado' : item?.status || 'agendado';
  if (readonly) {
    form.classList.add('appointment-readonly');
    form.querySelectorAll('input, select, textarea').forEach(el => el.disabled = true);
    form.querySelector('.actions .btn-primary').remove();
  }
}

export function updateProcedureTotals(form, autoUpdatePrice = false) {
  if (!form) return;
  const checkedBoxes = form.querySelectorAll('input[name="procedure_ids"]:checked');
  let totalDuration = 0;
  let totalPrice = 0;

  checkedBoxes.forEach(box => {
    const id = Number(box.value);
    const proc = state.data.procedures.find(p => p.id === id);
    if (proc) {
      totalDuration += proc.duration;
      totalPrice += (proc.promo_price > 0 ? proc.promo_price : proc.price);
    }
  });

  const durEl = form.querySelector('#proc-sum-duration');
  const priceEl = form.querySelector('#proc-sum-price');
  if (durEl) durEl.textContent = `${totalDuration} min`;
  if (priceEl) priceEl.textContent = money(totalPrice);

  if (autoUpdatePrice) {
    const priceInput = form.querySelector('#appt-price-input');
    if (priceInput) priceInput.value = money(totalPrice);
  }
}
