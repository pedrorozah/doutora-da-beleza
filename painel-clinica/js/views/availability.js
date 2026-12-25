import { renderSecurity } from './security.js';
import { renderCardFees } from './card-fees.js';
import { state } from '../state.js';
import { escape, dateLabel, formatBrazilianPhone, cleanInstagramHandle } from '../utils.js';
import { modal, field } from '../ui.js';
import { schedulePayload } from './schedule-editor.js';

export const defaultWppTemplates = {
  completed_appt: 'Olá {cliente}! Obrigada por realizar seu tratamento de {procedimento} na {clinica}. Como você está se sentindo após o atendimento? Se tiver alguma dúvida, estamos à disposição!',
  confirm_appt: 'Olá {cliente}! ✨ Passando para confirmar seu horário na {clinica}:\n📅 {data} às {horario}\n💆‍♀️ Tratamento: {procedimento}\n\nPodemos confirmar seu atendimento? Estamos te esperando!',
  cancel_appt: 'Olá {cliente}! Vimos que seu atendimento de {procedimento} na {clinica} foi cancelado. Gostaríamos de ajudar você a encontrar um novo horário. Você gostaria de reagendar? Qual dia e período ficam melhores?',
  crm_return: 'Olá {cliente}! ✨ Já faz {dias_retorno} dias desde o seu procedimento de {procedimento} na {clinica}. Está no momento ideal para manter seus resultados com um retoque/revisão. Vamos agendar seu horário?',
  crm_birthday: 'Parabéns {cliente}! 🎉 A equipe da {clinica} te deseja um ano maravilhoso, cheio de saúde, luz e momentos especiais de autocuidado! Preparamos um presente especial para o seu mês de aniversário: venha comemorar cuidando de você! ✨',
  public_confirmation: 'Olá! Acabei de realizar um agendamento online na {clinica}:\n\n✨ *Cliente:* {cliente}\n💆‍♀️ *Tratamento:* {procedimento}\n📅 *Data:* {data} às {horario}\n💰 *Valor:* {valor}\n\nPoderia me confirmar?'
};

export const daysOfWeek = [
  {id: 0, label: 'Segunda-feira', short: 'Seg'},
  {id: 1, label: 'Terça-feira', short: 'Ter'},
  {id: 2, label: 'Quarta-feira', short: 'Qua'},
  {id: 3, label: 'Quinta-feira', short: 'Qui'},
  {id: 4, label: 'Sexta-feira', short: 'Sex'},
  {id: 5, label: 'Sábado', short: 'Sáb'},
  {id: 6, label: 'Domingo', short: 'Dom'}
];

export function renderAvailability() {
  const currentTab = state.configTab || 'horarios';
  const settings = state.data.settings || {};
  const profile = settings.profile || {};
  const banner = settings.banner || {};
  const pix = settings.pix || {};
  const wpp = settings.wpp_templates || {};

  return `
    <div class="config-section-container">
      ${currentTab === 'seguranca' ? renderSecurity() : ''}
      ${currentTab === 'horarios' ? renderHorariosTab(settings) : ''}
      ${currentTab === 'perfil' ? renderPerfilTab(profile) : ''}
      ${currentTab === 'banner' ? renderBannerTab(banner) : ''}
      ${currentTab === 'pix' ? renderPixTab(pix) : ''}
      ${currentTab === 'whatsapp' ? renderWhatsAppTab(wpp) : ''}
    </div>
  `;
}

function renderHorariosTab(settings) {
  return `
    <div class="grid-two">
      <div class="card">
        <h2>Dias e Horários de Trabalho</h2>
        <p class="muted">Selecione um ou mais dias para editar o expediente. Essa seleção não adiciona dias às pausas. Use o + de cada pausa para vincular um dia.</p>
        <form id="settings-form">
          <div class="availability-days-grid">
            ${daysOfWeek.map(day => `
              <label class="day-toggle-card ${day.id === 0 ? 'selected' : ''}">
                <input type="checkbox" value="${day.id}" ${day.id === 0 ? 'checked' : ''} data-edit-day class="day-toggle-input">
                <span class="day-tag">${day.short}</span><span class="day-title">${day.label}</span>
                <span class="day-status-pill">${day.id === 0 ? 'Selecionado' : 'Selecionar'}</span>
              </label>`).join('')}
          </div>
          <h3 class="schedule-editor-heading">Editar dias selecionados</h3>
          <p id="selected-schedule-label" class="muted"></p>
          <p id="schedule-mixed-help" class="help" hidden>Os dias têm horários diferentes. Altere um campo para aplicar o mesmo horário a todos os selecionados; campos não alterados serão preservados.</p>
          <div class="fields">
            <label>Início do expediente<input type="time" data-schedule-time="start"></label>
            <label>Fim do expediente (último atendimento)<input type="time" data-schedule-time="end" aria-describedby="schedule-end-help"></label>
            <small id="schedule-end-help" class="muted full">O fim é o último horário disponível para iniciar um atendimento.</small>
          </div>
          <h3 class="schedule-editor-heading">Pausas</h3>
          <div id="schedule-breaks" class="schedule-breaks"></div>
          <button type="button" class="btn btn-secondary small" data-action="add-schedule-break">+ Adicionar pausa</button>
          <p class="help">As alterações ficam pendentes até salvar. Editar um dia sem atendimento passa a disponibilizá-lo ao salvar. Para folgas, use Bloqueios de Agenda.</p>
          <details class="schedule-summary"><summary>Resumo dos horários</summary><div id="schedule-summary"></div></details>
          <div class="error" hidden></div>
          <div class="actions"><button class="btn btn-primary" type="submit">Salvar Horários da Clínica</button></div>
        </form>
      </div>

      <div class="card">
        <div class="section-title-row">
          <div>
            <h2>Bloqueios de Agenda</h2>
            <p class="muted">Bloqueie horários para folgas, compromissos pessoais, férias ou cursos.</p>
          </div>
          <button class="btn btn-secondary" data-action="block">+ Bloquear Período</button>
        </div>
        
        <div class="blocks-list" style="margin-top: 18px;">
          ${state.data.blocks.length ? state.data.blocks.map(block => `
            <div class="block-card">
              <div class="block-info">
                <strong>${escape(block.reason)}</strong>
                <p class="muted">${dateLabel(block.start.slice(0, 10))} às ${block.start.slice(11)} até ${dateLabel(block.end.slice(0, 10))} às ${block.end.slice(11)}</p>
              </div>
              <button class="btn btn-danger small" data-action="remove-block" data-id="${block.id}">Remover</button>
            </div>
          `).join('') : '<div class="empty">Nenhum bloqueio cadastrado.</div>'}
        </div>
      </div>
    </div>
  `;
}

function renderPerfilTab(profile) {
  return `
    <div class="card" style="max-width: 800px;">
      <h2>Perfil Público da Clínica e Redes Sociais</h2>
      <p class="muted">Estas informações são apresentadas na página pública de autoagendamento (<a href="/agendar" target="_blank">/agendar</a>) e utilizadas nas mensagens automáticas.</p>
      
      <form id="profile-form">
        <div class="fields">
          <div class="full">
            <label>Nome Fantasia da Clínica / Espaço
              <input name="clinic_name" type="text" required maxlength="100" value="${escape(profile.clinic_name || 'Doutoras da Beleza')}" placeholder="Ex: Doutoras da Beleza">
            </label>
          </div>
          <div class="full">
            <label>Slogan ou Especialidade
              <input name="tagline" type="text" maxlength="200" value="${escape(profile.tagline || '')}" placeholder="Ex: Excelência em Estética Facial, Corporal e Bem-Estar">
            </label>
          </div>
          <label>WhatsApp Oficial de Atendimento
            <input name="phone" type="tel" required maxlength="15" inputmode="tel" autocomplete="tel" pattern="[(][0-9]{2}[)] ?[0-9]{4,5}-[0-9]{4}|[0-9]{10,11}" title="Digite um telefone com DDD: (11) 99999-9999 ou (11) 3333-3333" value="${escape(formatBrazilianPhone(profile.phone) || '')}" placeholder="(11) 98765-4321">
            <small class="muted">Número com DDD (ex: (11) 98765-4321) para onde as clientes são direcionadas ao concluir agendamento.</small>
          </label>
          <label>Perfil do Instagram
            <div class="input-prefix-wrapper" style="position: relative; display: flex; align-items: center; margin-top: 6px;">
              <span class="input-prefix" style="position: absolute; left: 12px; font-weight: 700; color: var(--gold); pointer-events: none; user-select: none;">@</span>
              <input name="instagram" type="text" maxlength="30" pattern="[a-zA-Z0-9._]{1,30}" title="Digite apenas o nome do perfil no Instagram (ex: doutoras_da_beleza, sem @ e sem link)" value="${escape(cleanInstagramHandle(profile.instagram || ''))}" placeholder="doutoras_da_beleza" style="padding-left: 28px; margin-top: 0;" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">
            </div>
            <small class="muted">Apenas o nome do perfil no Instagram (sem "@" e sem link).</small>
          </label>
          ${[['street', 'Rua', 150], ['number', 'Número', 20], ['neighborhood', 'Bairro', 100], ['city', 'Cidade', 100], ['state', 'Estado (UF)', 2], ['postal_code', 'CEP', 9]].map(([key, label, max]) => field(label, key, profile[key] || '', 'text', `maxlength="${max}"`)).join('')}
          ${profile.address && !profile.street ? `<p class="help full">Endereço atual: ${escape(profile.address)}. Preencha os campos acima para atualizar o endereço; o texto antigo será preservado enquanto estiverem vazios.</p>` : ''}
          <div class="full">
            <label>Link de Localização no Google Maps
              <input name="maps_url" type="url" maxlength="500" value="${escape(profile.maps_url || '')}" placeholder="https://maps.app.goo.gl/...">
              <small class="muted">Facilita a cliente traçar rota até seu espaço pelo celular.</small>
            </label>
          </div>
        </div>

        <div class="error" hidden style="margin-top: 14px;"></div>
        <div class="actions" style="margin-top: 20px;">
          <button class="btn btn-primary" type="submit">Salvar Perfil da Clínica</button>
        </div>
      </form>
    </div>
  `;
}

function renderBannerTab(banner) {
  const isChecked = Boolean(banner.active);
  const type = banner.type || 'info';
  const text = banner.text || '';

  return `
    <div class="card" style="max-width: 800px;">
      <h2>Banner de Aviso Geral no Autoagendamento</h2>
      <p class="muted">Destaque comunicados importantes no topo da página de agendamento online (<a href="/agendar" target="_blank">/agendar</a>), como recessos, reformas, abertura de agenda de fim de ano ou promoções especiais.</p>
      
      <form id="banner-form">
        <label style="display: flex; align-items: center; gap: 8px; font-weight: 700; margin-bottom: 16px; cursor: pointer;">
          <input type="checkbox" name="active" value="1" ${isChecked ? 'checked' : ''} style="width: auto; margin: 0;">
          <span>Ativar exibição do banner no topo da página de agendamento</span>
        </label>

        <div class="fields">
          <label>Estilo do Destaque
            <select name="type" id="banner-type-select">
              <option value="info" ${type === 'info' ? 'selected' : ''}>ℹ️ Informativo (Azul / Neutro)</option>
              <option value="alerta" ${type === 'alerta' ? 'selected' : ''}>⚠️ Alerta / Atenção (Dourado / Âmbar)</option>
              <option value="promocao" ${type === 'promocao' ? 'selected' : ''}>🎉 Promocional / Novidade (Dourado / Rosa)</option>
            </select>
          </label>
          <div class="full">
            <label>Mensagem do Aviso
              <textarea name="text" id="banner-text-input" maxlength="500" rows="3" placeholder="Ex: Estamos com a agenda de final de ano aberta! Garanta seus horários com antecedência.">${escape(text)}</textarea>
            </label>
          </div>
        </div>

        <div style="margin-top: 16px;">
          <small class="muted" style="font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">Pré-visualização do Banner:</small>
          <div id="banner-preview" class="banner-preview-box type-${type}">
            <span>${type === 'alerta' ? '⚠️' : type === 'promocao' ? '🎉' : 'ℹ️'}</span>
            <span id="banner-preview-text">${escape(text || 'Sua mensagem de aviso aparecerá aqui.')}</span>
          </div>
        </div>

        <div class="error" hidden style="margin-top: 14px;"></div>
        <div class="actions" style="margin-top: 20px;">
          <button class="btn btn-primary" type="submit">Salvar Banner de Aviso</button>
        </div>
      </form>
    </div>
  `;
}

function renderPixTab(pix) {
  return `
    <div class="card" style="max-width: 800px;">
      <h2>Dados de Pagamento e Chave PIX da Clínica</h2>
      <p class="muted">Configure a chave PIX e as instruções para que clientes façam pagamentos ou depósitos de sinal ao realizarem agendamentos.</p>
      
      <form id="pix-form">
        <div class="fields">
          <label>Tipo de Chave PIX
            <select name="key_type">
              <option value="telefone" ${pix.key_type === 'telefone' ? 'selected' : ''}>Telefone / Celular</option>
              <option value="cpf" ${pix.key_type === 'cpf' ? 'selected' : ''}>CPF</option>
              <option value="cnpj" ${pix.key_type === 'cnpj' ? 'selected' : ''}>CNPJ</option>
              <option value="email" ${pix.key_type === 'email' ? 'selected' : ''}>E-mail</option>
              <option value="aleatoria" ${pix.key_type === 'aleatoria' ? 'selected' : ''}>Chave Aleatória (EVP)</option>
            </select>
          </label>
          <label>Chave PIX
            <input name="key" type="text" maxlength="100" value="${escape(pix.key || '')}" placeholder="Ex: 11987654321 ou clinica@gmail.com">
          </label>
          <label>Nome do Favorecido / Titular da Conta
            <input name="receiver" type="text" maxlength="100" value="${escape(pix.receiver || '')}" placeholder="Ex: Dra. Patrícia Alves">
          </label>
          <label>Instituição / Banco
            <input name="bank" type="text" maxlength="100" value="${escape(pix.bank || '')}" placeholder="Ex: Nubank, Itaú, Banco do Brasil">
          </label>
          <div class="full">
            <label>Orientações e Política de Pagamento
              <textarea name="instructions" maxlength="500" rows="3" placeholder="Ex: Para garantir seu horário com taxa de reserva ou pagamento antecipado, realize o PIX e envie o comprovante no WhatsApp.">${escape(pix.instructions || '')}</textarea>
            </label>
          </div>
        </div>

        <div class="error" hidden style="margin-top: 14px;"></div>
        <div class="actions" style="margin-top: 20px;">
          <button class="btn btn-primary" type="submit">Salvar Dados PIX</button>
        </div>
      </form>
    </div>
    ${renderCardFees()}
  `;
}

function renderWhatsAppTab(wpp) {
  const tpls = {
    completed_appt: wpp.completed_appt || defaultWppTemplates.completed_appt,
    confirm_appt: wpp.confirm_appt || defaultWppTemplates.confirm_appt,
    cancel_appt: wpp.cancel_appt || defaultWppTemplates.cancel_appt,
    crm_return: wpp.crm_return || defaultWppTemplates.crm_return,
    crm_birthday: wpp.crm_birthday || defaultWppTemplates.crm_birthday,
    public_confirmation: wpp.public_confirmation || defaultWppTemplates.public_confirmation
  };

  const tagList = [
    {tag: '{cliente}', label: 'Nome da Cliente'},
    {tag: '{procedimento}', label: 'Tratamento(s)'},
    {tag: '{data}', label: 'Data'},
    {tag: '{horario}', label: 'Horário'},
    {tag: '{valor}', label: 'Valor'},
    {tag: '{clinica}', label: 'Nome da Clínica'},
    {tag: '{chave_pix}', label: 'Chave PIX'}
  ];

  return `
    <div style="max-width: 860px;">
      <div class="card" style="margin-bottom: 20px;">
        <h2>Modelos de Mensagens do WhatsApp com Variáveis Dinâmicas</h2>
        <p class="muted">Personalize as mensagens prontas que o sistema gera para envio via WhatsApp. Você pode clicar nas tags dinâmicas abaixo para inseri-las no texto, e elas serão preenchidas automaticamente para cada atendimento.</p>
        
        <div style="background: var(--bg-subtle); padding: 12px 16px; border-radius: 8px; font-size: 13px;">
          <strong>Tags disponíveis:</strong>
          <span style="color: var(--muted);"> {cliente}, {procedimento}, {data}, {horario}, {valor}, {clinica}, {chave_pix}, {dias_retorno}</span>
        </div>
      </div>

      <form id="whatsapp-form">
        <!-- 1. Confirmação pelo Painel -->
        <div class="wpp-template-card">
          <div class="wpp-template-header">
            <div>
              <strong>1. Confirmação de Agendamento (Enviada pelo Painel)</strong>
              <p class="muted" style="font-size: 13px; margin: 0;">Disparada ao clicar em "WhatsApp" na Agenda ou Atendimentos agendados.</p>
            </div>
            <button type="button" class="btn btn-secondary small" data-reset-wpp="confirm_appt">Restaurar Padrão</button>
          </div>
          <div class="tag-chips-row">
            <span class="tag-chip-label">Inserir:</span>
            ${tagList.map(t => `<button type="button" class="tag-chip" data-insert-tag="${t.tag}" data-target="wpp_confirm_appt">${t.tag}</button>`).join('')}
          </div>
          <textarea id="wpp_confirm_appt" name="confirm_appt" rows="4" style="width: 100%;">${escape(tpls.confirm_appt)}</textarea>
        </div>

        <!-- 2. Cancelamento / Reagendamento -->
        <div class="wpp-template-card">
          <div class="wpp-template-header">
            <div>
              <strong>2. Cancelamento / Solicitar Reagendamento</strong>
              <p class="muted" style="font-size: 13px; margin: 0;">Disparada quando um atendimento é cancelado e se oferece novo horário.</p>
            </div>
            <button type="button" class="btn btn-secondary small" data-reset-wpp="cancel_appt">Restaurar Padrão</button>
          </div>
          <div class="tag-chips-row">
            <span class="tag-chip-label">Inserir:</span>
            ${tagList.map(t => `<button type="button" class="tag-chip" data-insert-tag="${t.tag}" data-target="wpp_cancel_appt">${t.tag}</button>`).join('')}
          </div>
          <textarea id="wpp_cancel_appt" name="cancel_appt" rows="4" style="width: 100%;">${escape(tpls.cancel_appt)}</textarea>
        </div>

        <div class="wpp-template-card">
          <div class="wpp-template-header">
            <div>
              <strong id="wpp_completed_appt_label">Pós-atendimento (Atendimentos Concluídos)</strong>
              <p class="muted">Mensagem preparada ao clicar em WhatsApp em um atendimento concluído.</p>
            </div>
            <button type="button" class="btn btn-secondary small" data-reset-wpp="completed_appt">Restaurar Padrão</button>
          </div>
          <div class="tag-chips-row">
            <span class="tag-chip-label">Inserir:</span>
            ${tagList.map(t => `<button type="button" class="tag-chip" data-insert-tag="${t.tag}" data-target="wpp_completed_appt">${t.tag}</button>`).join('')}
          </div>
          <textarea id="wpp_completed_appt" name="completed_appt" rows="4" maxlength="1000" aria-labelledby="wpp_completed_appt_label">${escape(tpls.completed_appt)}</textarea>
        </div>

        <!-- 3. Retorno CRM -->
        <div class="wpp-template-card">
          <div class="wpp-template-header">
            <div>
              <strong>3. Aviso de Retorno / Manutenção (CRM)</strong>
              <p class="muted" style="font-size: 13px; margin: 0;">Disparada no CRM quando vence o prazo ideal para retoque ou nova sessão.</p>
            </div>
            <button type="button" class="btn btn-secondary small" data-reset-wpp="crm_return">Restaurar Padrão</button>
          </div>
          <div class="tag-chips-row">
            <span class="tag-chip-label">Inserir:</span>
            ${tagList.concat([{tag: '{dias_retorno}', label: 'Dias'}]).map(t => `<button type="button" class="tag-chip" data-insert-tag="${t.tag}" data-target="wpp_crm_return">${t.tag}</button>`).join('')}
          </div>
          <textarea id="wpp_crm_return" name="crm_return" rows="4" style="width: 100%;">${escape(tpls.crm_return)}</textarea>
        </div>

        <!-- 4. Aniversariantes CRM -->
        <div class="wpp-template-card">
          <div class="wpp-template-header">
            <div>
              <strong>4. Felicitações de Aniversário (CRM)</strong>
              <p class="muted" style="font-size: 13px; margin: 0;">Disparada no CRM para homenagear clientes no mês do aniversário.</p>
            </div>
            <button type="button" class="btn btn-secondary small" data-reset-wpp="crm_birthday">Restaurar Padrão</button>
          </div>
          <div class="tag-chips-row">
            <span class="tag-chip-label">Inserir:</span>
            ${tagList.map(t => `<button type="button" class="tag-chip" data-insert-tag="${t.tag}" data-target="wpp_crm_birthday">${t.tag}</button>`).join('')}
          </div>
          <textarea id="wpp_crm_birthday" name="crm_birthday" rows="4" style="width: 100%;">${escape(tpls.crm_birthday)}</textarea>
        </div>

        <!-- 5. Confirmação do Cliente no Agendamento Online -->
        <div class="wpp-template-card">
          <div class="wpp-template-header">
            <div>
              <strong>5. Mensagem do Cliente no Autoagendamento (/agendar)</strong>
              <p class="muted" style="font-size: 13px; margin: 0;">Texto que a cliente envia pelo botão "Avisar via WhatsApp" na tela de sucesso.</p>
            </div>
            <button type="button" class="btn btn-secondary small" data-reset-wpp="public_confirmation">Restaurar Padrão</button>
          </div>
          <div class="tag-chips-row">
            <span class="tag-chip-label">Inserir:</span>
            ${tagList.map(t => `<button type="button" class="tag-chip" data-insert-tag="${t.tag}" data-target="wpp_public_confirmation">${t.tag}</button>`).join('')}
          </div>
          <textarea id="wpp_public_confirmation" name="public_confirmation" rows="4" style="width: 100%;">${escape(tpls.public_confirmation)}</textarea>
        </div>

        <div class="error" hidden style="margin-top: 14px;"></div>
        <div class="actions" style="margin-top: 20px;">
          <button class="btn btn-primary" type="submit">Salvar Modelos de WhatsApp</button>
        </div>
      </form>
    </div>
  `;
}

export function availabilityFormHasChanges(form) {
  if (!form) return false;
  try { return JSON.stringify(extractHorariosPayload(form)) !== form.dataset.savedSchedule; } catch { return true; }

}

export function extractHorariosPayload(form) {
  return schedulePayload(form);
}

export function editBlock() {
  modal(
    'Bloquear Período na Agenda',
    'block-form',
    `<div class="fields">
      ${field('Início do Bloqueio', 'start', state.selectedDate + 'T09:00', 'datetime-local', 'required')}
      ${field('Fim do Bloqueio', 'end', state.selectedDate + 'T18:00', 'datetime-local', 'required')}
      <div class="full">
        ${field('Motivo do Bloqueio', 'reason', '', 'text', 'required maxlength="200" placeholder="Ex: Viagem, Almoço de negócios, Manutenção do espaço"')}
      </div>
    </div>`
  );
}
