import { state, whatsappIcon, clientObj } from '../state.js';
import { escape, dateLabel, parseDate, localDate, formatTemplate } from '../utils.js';

export function renderCRM() {
  const now = new Date();
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');

  // Aniversariantes do mês (apenas clientes com ao menos 1 atendimento concluído)
  const birthdays = (state.data.clients || []).filter(c => {
    if (!c.birth_date) return false;
    const parts = c.birth_date.split('-');
    const m = parts.length === 3 ? parts[1] : parts[0];
    const hasCompleted = (state.data.appointments || []).some(a => a.client_id === c.id && a.status === 'concluido');
    return m === currentMonth && hasCompleted;
  });

  // Alertas de Retorno
  const returnAlerts = [];
  const completedAppts = (state.data.appointments || []).filter(a => a.status === 'concluido');
  
  (state.data.procedures || []).filter(p => p.return_days > 0).forEach(proc => {
    const clientsDone = {};
    completedAppts.filter(a => a.procedure_id === proc.id).forEach(a => {
      if (!clientsDone[a.client_id] || a.start > clientsDone[a.client_id].start) {
        clientsDone[a.client_id] = a;
      }
    });

    Object.entries(clientsDone).forEach(([clientId, lastAppt]) => {
      const client = clientObj(Number(clientId));
      if (!client) return;

      const apptDate = parseDate(lastAppt.start.slice(0, 10));
      const daysSince = Math.floor((now - apptDate) / (1000 * 60 * 60 * 24));
      
      const hasFuture = (state.data.appointments || []).some(a => a.client_id === client.id && a.status === 'agendado' && a.start.slice(0, 10) >= localDate(now));
      
      if (daysSince >= proc.return_days && !hasFuture) {
        returnAlerts.push({
          client,
          procedure: proc,
          lastDate: lastAppt.start.slice(0, 10),
          daysSince
        });
      }
    });
  });

  return `
    <div class="grid-two">
      <!-- Retornos Recomendados -->
      <div class="card">
        <div class="section-title-row">
          <h2>Clientes com Retorno Recomendado</h2>
          <span class="badge ${returnAlerts.length ? 'cancelado' : 'concluido'}">${returnAlerts.length} alerta(s)</span>
        </div>
        <p class="muted">Clientes que realizaram procedimentos com prazo de manutenção sugerido e ainda não têm novo agendamento marcado.</p>
        ${returnAlerts.length ? `
          <div class="table-wrap responsive-table">
            <table>
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Procedimento</th>
                  <th>Última Sessão</th>
                  <th style="text-align: right;">Ação</th>
                </tr>
              </thead>
              <tbody>
                ${returnAlerts.map(alert => {
                  const phoneDigits = (alert.client.phone || '').replace(/\D/g, '');
                  const templates = state.data.settings?.wpp_templates || {};
                  const clinicName = state.data.settings?.profile?.clinic_name || 'Doutoras da Beleza';
                  const tplReturn = templates.crm_return || 'Olá {cliente}! ✨ Já faz {dias_retorno} dias desde o seu procedimento de {procedimento} na {clinica}. Está no momento ideal para manter seus resultados com um retoque/revisão. Vamos agendar seu horário?';
                  const wppMsg = formatTemplate(tplReturn, {
                    cliente: alert.client.name,
                    procedimento: alert.procedure.name,
                    clinica: clinicName,
                    dias_retorno: alert.daysSince,
                    chave_pix: state.data.settings?.pix?.key || ''
                  });
                  return `
                  <tr class="crm-card-row">
                    <td class="col-crm-client">
                      <div class="mobile-card-header">
                        <strong>${escape(alert.client.name)}</strong>
                        <span class="badge cancelado mobile-only-badge">Há ${alert.daysSince} dias</span>
                      </div>
                    </td>
                    <td class="col-crm-proc" data-label="Procedimento">
                      <span class="mobile-label">💆‍♀️ Tratamento: </span>
                      <span>${escape(alert.procedure.name)}</span>
                      <small class="muted" style="display:block;">Intervalo ideal: ${alert.procedure.return_days} dias</small>
                    </td>
                    <td class="col-crm-lastdate" data-label="Última Sessão">
                      <span class="mobile-label">📅 Última Sessão: </span>
                      <span>${dateLabel(alert.lastDate)}</span>
                      <small class="desktop-only" style="color: var(--danger); font-weight: 600; display:block;">Há ${alert.daysSince} dias</small>
                    </td>
                    <td class="col-actions">
                      <div class="table-actions">
                        ${phoneDigits ? `<a href="https://wa.me/55${phoneDigits}?text=${encodeURIComponent(wppMsg)}" target="_blank" class="btn btn-secondary small btn-whatsapp" title="Chamar pelo WhatsApp" aria-label="Chamar ${escape(alert.client.name)} pelo WhatsApp" style="color:#25d366;">${whatsappIcon} <span class="btn-text-mobile">Convidar via WhatsApp</span></a>` : ''}
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : '<div class="empty">Nenhum retorno pendente no momento! Todas as clientes estão em dia.</div>'}
      </div>

      <!-- Aniversariantes do Mês -->
      <div class="card">
        <div class="section-title-row">
          <h2>Aniversariantes do Mês de ${now.toLocaleDateString('pt-BR', {month: 'long'})}</h2>
          <span class="badge concluido">${birthdays.length} aniversariante(s)</span>
        </div>
        <p class="muted">Aproveite para parabenizar e oferecer um carinho ou condição especial de tratamento (notificando clientes com ao menos 1 atendimento concluído).</p>
        ${birthdays.length ? `
          <div class="table-wrap responsive-table">
            <table>
              <thead>
                <tr>
                  <th>Nome da Cliente</th>
                  <th>Dia</th>
                  <th>Telefone</th>
                  <th style="text-align: right;">Ação</th>
                </tr>
              </thead>
              <tbody>
                ${birthdays.map(c => {
                  const parts = c.birth_date.split('-');
                  const day = parts.length === 3 ? parts[2] : parts[1];
                  const phoneDigits = (c.phone || '').replace(/\D/g, '');
                  const templates = state.data.settings?.wpp_templates || {};
                  const clinicName = state.data.settings?.profile?.clinic_name || 'Doutoras da Beleza';
                  const tplBday = templates.crm_birthday || 'Parabéns {cliente}! 🎉 A equipe da {clinica} te deseja um ano maravilhoso, cheio de saúde, luz e momentos especiais de autocuidado! Preparamos um presente especial para o seu mês de aniversário: venha comemorar cuidando de você! ✨';
                  const wppMsg = formatTemplate(tplBday, {
                    cliente: c.name,
                    clinica: clinicName,
                    chave_pix: state.data.settings?.pix?.key || ''
                  });
                  return `
                  <tr class="crm-card-row">
                    <td class="col-crm-client">
                      <div class="mobile-card-header">
                        <strong>${escape(c.name)}</strong>
                        <span class="badge concluido mobile-only-badge">Dia ${day}</span>
                      </div>
                    </td>
                    <td class="col-crm-day desktop-only">
                      <span class="badge concluido">Dia ${day}</span>
                    </td>
                    <td class="col-crm-phone" data-label="Telefone">
                      <span class="mobile-label">📞 Contato: </span><span>${escape(c.phone)}</span>
                    </td>
                    <td class="col-actions">
                      <div class="table-actions">
                        ${phoneDigits ? `<a href="https://wa.me/55${phoneDigits}?text=${encodeURIComponent(wppMsg)}" target="_blank" class="btn btn-secondary small btn-whatsapp" title="Parabenizar pelo WhatsApp" aria-label="Parabenizar ${escape(c.name)} pelo WhatsApp" style="color:#25d366;">${whatsappIcon} <span class="btn-text-mobile">Parabenizar no WhatsApp</span></a>` : ''}
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : '<div class="empty">Nenhuma cliente aniversariante com atendimentos concluídos neste mês.</div>'}
      </div>
    </div>`;
}
