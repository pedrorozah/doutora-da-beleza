import { state, labels, navGroups, navIcons, configSections } from './state.js';
import { escape, localDate, parseDate, formatBrazilianPhone, cleanInstagramHandle, notify, money, moneyCents } from './utils.js';
import { api, setUnauthorizedHandler } from './api.js';
import { closeDesktopActionMenu, toggleDesktopActionMenu, closeDisplacedActionMenus } from './ui.js';

import { renderAuth } from './views/auth.js';
import { submitSecurity } from './views/security.js';
import { renderAgenda } from './views/agenda.js';
import { renderAppointments, editAppointment, confirmCancelAppointment, openAssistedReschedule, updateProcedureTotals } from './views/appointments.js';
import { renderClients, editClient, viewClient } from './views/clients.js';
import { renderProcedures, editProcedure, renderProcedurePhotos, addProcedurePhotos } from './views/procedures.js';
import { renderPackages, editPackageModel, newClientPackage } from './views/packages.js';
import { renderFinance, newPayment, newExpense } from './views/finance.js';
import { renderCRM } from './views/crm.js';
import { renderTestimonials, moderateTestimonial, deleteTestimonial } from './views/testimonials.js';
import { renderAvailability, availabilityFormHasChanges, editBlock, extractHorariosPayload, defaultWppTemplates } from './views/availability.js';
import { renderSummary } from './views/summary.js';
import { beginCompletion, reviewCompletion, updateCompletionTotal, completionPayload } from './views/appointment-completion.js';
import { initScheduleEditor, changeScheduleEditor, addScheduleBreak, removeScheduleBreak, editSchedulePauseDay, addSchedulePauseDay } from './views/schedule-editor.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#editor');
const homeIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8"/></svg>';
const bookingIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3M9 3h6v4H9zM12 12h9m-3-3 3 3-3 3"/></svg>';
const moonIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const sunIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
const siteUrl = document.body.dataset.siteUrl || (['localhost', '127.0.0.1'].includes(location.hostname) ? `${location.protocol}//${location.hostname}:4321/` : location.hostname.endsWith('.vercel.app') ? 'https://doutora-da-beleza.vercel.app/' : `${location.protocol}//${location.hostname.replace(/^app\./, '')}/`);

let appointmentDraft = null;
let pendingConflict = null;

function getPanelTheme() {
  try {
    const saved = localStorage.getItem('panel-color-scheme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  const meta = document.querySelector('meta[name="color-scheme"]');
  return meta?.content === 'dark' ? 'dark' : 'light';
}

function applyPanelTheme(scheme, persist = true) {
  const next = scheme === 'dark' ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = next;
  document.body.classList.toggle('panel-dark', next === 'dark');
  if (persist) {
    try { localStorage.setItem('panel-color-scheme', next); } catch {}
  }
}

applyPanelTheme(getPanelTheme(), false);

window.addEventListener('storage', event => {
  if (event.key === 'panel-color-scheme' && (event.newValue === 'dark' || event.newValue === 'light')) {
    applyPanelTheme(event.newValue, false);
    if (state.owner) render();
  }
});

function restoreAppointmentDraft(clientId = 0) {
  if (!appointmentDraft) return;
  const content = document.querySelector('#editor-content');
  content.replaceChildren(...appointmentDraft.nodes);
  dialog.setAttribute('aria-labelledby', 'editor-title');
  appointmentDraft = null;
  if (clientId) {
    const select = content.querySelector('[name="client_id"]');
    const client = state.data.clients.find(item => item.id === clientId);
    if (client) {
      select.add(new Option(`${client.name} · ${client.phone}`, client.id));
      select.value = String(client.id);
      content.querySelector('[name="client_package_id"]')?.closest('label').remove();
    }
  }
  if (!dialog.open) dialog.showModal();
}
dialog?.addEventListener('close', () => restoreAppointmentDraft());

function formatPixInput(form) {
  const input = form.elements.key, kind = form.elements.key_type.value;
  input.setCustomValidity('');
  input.inputMode = ['telefone', 'cpf', 'cnpj'].includes(kind) ? 'numeric' : 'text';
  if (kind === 'telefone') input.value = formatBrazilianPhone(input.value);
  if (kind === 'cpf' || kind === 'cnpj') {
    const d = input.value.replace(/\D/g, '').slice(0, kind === 'cpf' ? 11 : 14);
    input.value = kind === 'cpf' ? d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/(\d{3})(\d{1,2})$/, '$1-$2') : d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/(\d{3})(\d{1,4})$/, '$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
  }
  input.maxLength = ({telefone: 19, cpf: 14, cnpj: 18, email: 100, aleatoria: 36})[kind];
  input.placeholder = ({telefone: '(45) 99999-9999', cpf: '000.000.000-00', cnpj: '00.000.000/0000-00', email: 'nome@exemplo.com', aleatoria: 'xxxxxxxx-xxxx-4xxx-xxxx-xxxxxxxxxxxx'})[kind];
}

setUnauthorizedHandler(async () => {
  await start();
});

export async function start() {
  try {
    const session = await api('session');
    if (!session.authenticated) {
      renderAuth(session.setup);
      return;
    }
    state.owner = session.name;
    await reload();
  } catch (error) {
    if (app) {
      app.innerHTML = `
        <div class="auth card">
          <h1>Não foi possível abrir o painel</h1>
          <p>${escape(error.message)}</p>
          <button class="btn btn-primary" data-action="retry">Tentar novamente</button>
        </div>`;
    }
  }
}

export async function reload() {
  state.data = await api('data');
  render();
}

export function render() {
  if (!app) return;
  const isDark = getPanelTheme() === 'dark';
  const currentMonthStr = String(new Date().getMonth() + 1).padStart(2, '0');
  const monthBirthdaysCount = (state.data.clients || []).filter(c => {
    if (!c.birth_date) return false;
    const parts = c.birth_date.split('-');
    const m = parts.length === 3 ? parts[1] : parts[0];
    const hasCompleted = (state.data.appointments || []).some(a => a.client_id === c.id && a.status === 'concluido');
    return m === currentMonthStr && hasCompleted;
  }).length;
  const pendingTestimonialsCount = (state.data.testimonials || []).filter(t => !t.approved).length;
  const normalizedSiteUrl = siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`;

  app.innerHTML = `
    <div class="layout">
      <!-- Header Mobile Superior Fixo -->
      <header class="mobile-header">
        <div class="mobile-header-brand">
          <img src="/monograma-logo.png" alt="Monograma Doutoras da Beleza" class="mobile-header-logo" onerror="this.style.display='none'">
          <div class="mobile-header-text">
            <strong>Doutoras da Beleza</strong>
            <span class="mobile-header-page">${(state.page === 'configuracoes' || state.page === 'disponibilidade') ? (configSections.find(s => s.id === state.configTab)?.label || 'Configurações') : labels[state.page]}</span>
          </div>
        </div>
        <div class="mobile-header-actions"><button type="button" class="btn btn-secondary header-icon-link" data-action="toggle-panel-theme" aria-label="${isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}" title="${isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}">${isDark ? sunIcon : moonIcon}</button><a class="btn btn-secondary header-icon-link" href="${escape(normalizedSiteUrl)}" target="_blank" rel="noopener" aria-label="Abrir site institucional" title="Site institucional">${homeIcon}</a><a class="btn btn-dark header-icon-link" href="/agendar" target="_blank" rel="noopener" aria-label="Abrir agendamento online" title="Agendamento online">${bookingIcon}</a><button class="btn-menu-drawer" data-action="toggle-drawer" aria-label="Abrir menu de navegação" title="Abrir todas as abas">
          <span class="btn-menu-icon">☰</span>
          ${(monthBirthdaysCount || pendingTestimonialsCount) ? `<span class="badge-dot" title="${monthBirthdaysCount ? `${monthBirthdaysCount} aniversariante(s)` : ''}${pendingTestimonialsCount ? ` · ${pendingTestimonialsCount} depoimento(s) pendente(s)` : ''}"></span>` : ''}
        </button></div>
      </header>

      <!-- Fundo translúcido da gaveta no mobile -->
      <div class="drawer-backdrop" data-action="close-drawer"></div>

      <!-- Barra Lateral / Gaveta Vertical no Mobile -->
      <aside class="sidebar" id="app-sidebar">
        <div class="sidebar-header">
          <div class="brand">
            <img src="/monograma-logo.png" alt="Monograma Doutoras da Beleza" class="brand-logo" onerror="this.style.display='none'">
            <div class="brand-text">
              <strong>Doutoras da Beleza</strong>
              <small>PAINEL EXCLUSIVO</small>
            </div>
          </div>
          <button class="drawer-close-btn" data-action="close-drawer" aria-label="Fechar menu" title="Fechar menu">✕</button>
        </div>

        <nav class="nav" aria-label="Menu principal">
          <div class="nav-group public-navigation"><span class="nav-group-title">Links públicos</span>
            <a class="nav-item" href="${escape(normalizedSiteUrl)}" target="_blank" rel="noopener">${homeIcon}<span>Site institucional</span></a>
            <a class="nav-item" href="/agendar" target="_blank" rel="noopener">${bookingIcon}<span>Agendamento online</span></a>
          </div>
          ${navGroups.map(group => `
            <div class="nav-group">
              <span class="nav-group-title">${group.title}</span>
              ${group.items.map(key => {
                if (key === 'configuracoes') {
                  const isConfigActive = state.page === 'configuracoes' || state.page === 'disponibilidade';
                  return `
                    <div class="clinic-config-navigation">
                      <div class="clinic-config-items">
                        ${configSections.map(sec => `
                          <button type="button" data-config-nav="${sec.id}" class="nav-item ${isConfigActive && state.configTab === sec.id ? 'active' : ''}">
                            <span class="nav-subitem-icon">${sec.icon}</span>
                            <span>${sec.label}</span>
                          </button>
                        `).join('')}
                      </div>
                    </div>
                  `;
                }
                return `
                  <button data-page="${key}" class="nav-item ${state.page === key ? 'active' : ''}">
                    <span class="nav-item-icon">${navIcons[key] || ''}</span>
                    <span class="nav-item-label">${labels[key]}</span>
                    ${key === 'crm' && monthBirthdaysCount ? `<span class="badge concluido nav-badge" title="${monthBirthdaysCount} aniversariante(s) no mês">${monthBirthdaysCount}</span>` : ''}
                    ${key === 'depoimentos' && pendingTestimonialsCount ? `<span class="badge agendado nav-badge" style="background: #fffbeb; color: #b45309; border: 1px solid #fde68a;" title="${pendingTestimonialsCount} aguardando aprovação">${pendingTestimonialsCount}</span>` : ''}
                  </button>
                `;
              }).join('')}
            </div>
          `).join('')}
        </nav>

        <div class="sidebar-footer">
          <button type="button" class="btn btn-secondary small theme-toggle-btn" data-action="toggle-panel-theme" aria-pressed="${isDark}">
            ${isDark ? sunIcon : moonIcon}
            <span>${isDark ? 'Modo claro' : 'Modo escuro'}</span>
          </button>
          <div class="sidebar-footer-row">
            <div class="user-greeting">
              <span class="avatar-dot"></span>
              <div>
                <small class="muted">Conectada como</small>
                <p><strong>${escape(state.owner)}</strong></p>
              </div>
            </div>
            <button class="btn btn-secondary small" data-action="logout">Sair</button>
          </div>
        </div>
      </aside>

      <main class="main">
        <header class="heading">
          <div>
            <p class="eyebrow">Estúdio de Beleza · Estética, Cabelo, Unhas & Cílios</p>
            <h1>${(state.page === 'configuracoes' || state.page === 'disponibilidade') ? (configSections.find(s => s.id === state.configTab)?.title || 'Configurações do Estúdio') : labels[state.page]}</h1>
            <p class="muted">${(state.page === 'configuracoes' || state.page === 'disponibilidade') ? (configSections.find(s => s.id === state.configTab)?.description || 'Personalize horários, perfil do estúdio, aviso online, Pix e mensagens do WhatsApp.') : ({
              agenda: 'Calendário visual do estúdio com feriados, dias fechados e atendimentos do dia.',
              agendamentos: 'Acompanhe e gerencie todos os atendimentos do estúdio.',
              clientes: 'Cadastro de clientes, frequência por telefone, aniversários e histórico.',
              procedimentos: 'Catálogo por área (Estética, Cílios, Cabelo e Unhas), regras de bloqueio e valores.',
              pacotes: 'Planos de tratamento e pacotes de sessões das clientes.',
              financeiro: 'Fluxo de caixa detalhado, meios de pagamento (Pix, Cartão, Dinheiro) e controle de despesas.',
              crm: 'Alertas de retoque/retorno de procedimentos e aniversariantes do mês.',
              depoimentos: 'Modere e aprove os relatos e avaliações enviados pelas clientes para exibição no site institucional.',
              resumo: 'Relatório financeiro e visão executiva de resultados.'
            })[state.page]}</p>
          </div>
          <div class="header-actions">
            ${['agenda', 'agendamentos'].includes(state.page) ? '<button class="btn btn-primary" data-action="appointment">✨ + Novo Agendamento</button>' : ''}
            ${state.page === 'clientes' ? '<button class="btn btn-primary" data-action="client">👤 + Cadastrar Cliente</button>' : ''}
            ${state.page === 'procedimentos' ? '<button class="btn btn-primary" data-action="procedure">💆‍♀️ + Novo Procedimento</button>' : ''}
            ${state.page === 'pacotes' ? '<button class="btn btn-primary" data-action="new-client-package">🎁 + Vender Pacote</button> <button class="btn btn-secondary" data-action="new-package-model">+ Cadastrar Modelo de Pacote</button>' : ''}
            ${state.page === 'financeiro' ? '<button class="btn btn-primary" data-action="new-payment">💰 + Lançar Recebimento</button> <button class="btn btn-secondary" data-action="new-expense">📉 + Lançar Despesa</button>' : ''}
            ${state.page === 'depoimentos' ? `<a href="${escape(normalizedSiteUrl)}avaliar" target="_blank" rel="noopener" class="btn btn-secondary" title="Abrir página pública de avaliação para clientes">⭐ Link de Avaliação Pública</a>` : ''}
          </div>
        </header>

        <section id="content">
          ${({
            agenda: renderAgenda,
            agendamentos: renderAppointments,
            clientes: renderClients,
            procedimentos: renderProcedures,
            pacotes: renderPackages,
            financeiro: renderFinance,
            crm: renderCRM,
            depoimentos: renderTestimonials,
            configuracoes: renderAvailability,
            disponibilidade: renderAvailability,
            resumo: renderSummary
          })[state.page]()}
        </section>
        <p class="footer-note">Doutoras da Beleza · Estúdio de Beleza · Horário de Brasília</p>
      </main>

      <!-- Barra de Navegação Inferior Rápida (Mobile) -->
      <nav class="bottom-bar" aria-label="Navegação rápida no celular">
        <button data-page="agendamentos" class="bottom-bar-item ${state.page === 'agendamentos' ? 'active' : ''}">
          <span class="bottom-bar-icon">${navIcons.agendamentos}</span>
          <span class="bottom-bar-label">Atendimentos</span>
        </button>
        <button data-page="clientes" class="bottom-bar-item ${state.page === 'clientes' ? 'active' : ''}">
          <span class="bottom-bar-icon">${navIcons.clientes}</span>
          <span class="bottom-bar-label">Clientes</span>
        </button>
        <button data-page="agenda" class="bottom-bar-item ${state.page === 'agenda' ? 'active' : ''}">
          <span class="bottom-bar-icon">${navIcons.agenda}</span>
          <span class="bottom-bar-label">Agenda</span>
        </button>
        <button data-page="financeiro" class="bottom-bar-item ${state.page === 'financeiro' ? 'active' : ''}">
          <span class="bottom-bar-icon">${navIcons.financeiro}</span>
          <span class="bottom-bar-label">Financeiro</span>
        </button>
        <button data-action="toggle-drawer" class="bottom-bar-item ${!['agenda', 'agendamentos', 'clientes', 'financeiro'].includes(state.page) ? 'active' : ''}">
          <span class="bottom-bar-icon" style="position:relative;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
            ${(monthBirthdaysCount || pendingTestimonialsCount) ? `<span class="badge-dot" style="top:-2px; right:-2px;"></span>` : ''}
          </span>
          <span class="bottom-bar-label">${!['agenda', 'agendamentos', 'clientes', 'financeiro'].includes(state.page) ? labels[state.page].split(' ')[0] : 'Mais'}</span>
        </button>
      </nav>
    </div>`;
  const scheduleForm = document.querySelector('#settings-form');
  if (scheduleForm) { initScheduleEditor(scheduleForm, state.data.settings); try { scheduleForm.dataset.savedSchedule = JSON.stringify(extractHorariosPayload(scheduleForm)); } catch {} }
  const pixForm = document.querySelector('#pix-form');
  if (pixForm) formatPixInput(pixForm);
}

// Escuta global de eventos
document.addEventListener('click', async event => {
  document.querySelectorAll('.desktop-action-menu[open]').forEach(menu => {
    if (!menu.contains(event.target) || event.target.closest('[data-action]')) closeDesktopActionMenu(menu);
  });
  const menuTrigger = event.target.closest('.desktop-action-menu > summary');
  if (menuTrigger) {
    event.preventDefault();
    toggleDesktopActionMenu(menuTrigger.parentElement);
    return;
  }
  const drawerToggle = event.target.closest('[data-action="toggle-drawer"]');
  if (drawerToggle) {
    const layout = document.querySelector('.layout');
    if (layout) layout.classList.toggle('drawer-open');
    return;
  }

  const drawerClose = event.target.closest('[data-action="close-drawer"]') || (event.target.classList.contains('drawer-backdrop') ? event.target : null);
  if (drawerClose) {
    const layout = document.querySelector('.layout');
    if (layout) layout.classList.remove('drawer-open');
    return;
  }

  const appointmentAction = event.target.closest('.appointment-actions-menu a, .appointment-actions-menu button');
  if (appointmentAction) appointmentAction.closest('.mobile-appointment-actions').open = false;

  const tabBtn = event.target.closest('[data-tab]');
  if (tabBtn) {
    state.statusTab = tabBtn.dataset.tab;
    render();
    return;
  }

  const testFilterBtn = event.target.closest('[data-testimonial-filter]');
  if (testFilterBtn) {
    state.testimonialFilter = testFilterBtn.dataset.testimonialFilter;
    render();
    return;
  }

  const clearTestSearchBtn = event.target.closest('[data-action="clear-testimonial-search"]');
  if (clearTestSearchBtn) {
    state.testimonialSearch = '';
    render();
    return;
  }

  const approveTestBtn = event.target.closest('[data-action="approve-testimonial"]');
  if (approveTestBtn) {
    await moderateTestimonial(approveTestBtn.dataset.id, true, approveTestBtn, () => render());
    return;
  }

  const rejectTestBtn = event.target.closest('[data-action="reject-testimonial"]');
  if (rejectTestBtn) {
    await moderateTestimonial(rejectTestBtn.dataset.id, false, rejectTestBtn, () => render());
    return;
  }

  const deleteTestBtn = event.target.closest('[data-action="delete-testimonial"]');
  if (deleteTestBtn) {
    await deleteTestimonial(deleteTestBtn.dataset.id, deleteTestBtn, () => render());
    return;
  }

  const toggleConfigMenuBtn = event.target.closest('[data-action="toggle-config-menu"]');
  if (toggleConfigMenuBtn) {
    const isConfigActive = state.page === 'configuracoes' || state.page === 'disponibilidade';
    const wasOpen = state.configMenuOpen !== undefined ? state.configMenuOpen : isConfigActive;
    state.configMenuOpen = !wasOpen;
    if (state.configMenuOpen && !isConfigActive) {
      state.page = 'configuracoes';
    }
    render();
    return;
  }

  const configNavBtn = event.target.closest('[data-config-nav], [data-config-tab]');
  if (configNavBtn) {
    const targetSection = configNavBtn.dataset.configNav || configNavBtn.dataset.configTab;
    const layout = document.querySelector('.layout');
    if (layout) layout.classList.remove('drawer-open');

    if ((state.page === 'disponibilidade' || state.page === 'configuracoes') && state.configTab === 'horarios' && targetSection !== 'horarios') {
      const form = document.querySelector('#settings-form');
      if (form && availabilityFormHasChanges(form)) {
        if (!confirm('Sair sem salvar as alterações de horários?')) return;
      }
    }

    state.page = 'configuracoes';
    state.configTab = targetSection;
    state.configMenuOpen = true;
    render();
    return;
  }

  const pageBtn = event.target.closest('[data-page]');
  if (pageBtn) {
    const layout = document.querySelector('.layout');
    if (layout) layout.classList.remove('drawer-open');
    const targetPage = pageBtn.dataset.page;
    if ((state.page === 'disponibilidade' || state.page === 'configuracoes') && targetPage !== 'disponibilidade' && targetPage !== 'configuracoes') {
      const form = document.querySelector('#settings-form');
      if (form && availabilityFormHasChanges(form)) {
        if (!confirm('Sair sem salvar as alterações de horários?')) return;
      }
    }
    state.page = targetPage;
    if (targetPage !== 'configuracoes' && targetPage !== 'disponibilidade') {
      state.configMenuOpen = false;
    }
    render();
    return;
  }

  const insertTagBtn = event.target.closest('[data-insert-tag]');
  if (insertTagBtn) {
    const tag = insertTagBtn.dataset.insertTag;
    const targetId = insertTagBtn.dataset.target;
    const textarea = document.getElementById(targetId);
    if (textarea) {
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? textarea.value.length;
      const val = textarea.value;
      textarea.value = val.substring(0, start) + tag + val.substring(end);
      textarea.focus();
      textarea.selectionStart = textarea.selectionEnd = start + tag.length;
    }
    return;
  }

  const resetWppBtn = event.target.closest('[data-reset-wpp]');
  if (resetWppBtn) {
    const key = resetWppBtn.dataset.resetWpp;
    const textarea = document.getElementById(`wpp_${key}`);
    if (textarea && defaultWppTemplates[key]) {
      textarea.value = defaultWppTemplates[key];
      notify('Modelo restaurado para o padrão.');
    }
    return;
  }

  const modeBtn = event.target.closest('[data-mode]');
  if (modeBtn) {
    state.mode = modeBtn.dataset.mode;
    state.agendaStart = '';
    state.agendaEnd = '';
    render();
    return;
  }

  const dateBtn = event.target.closest('[data-date]');
  if (dateBtn) {
    state.selectedDate = dateBtn.dataset.date;
    state.agendaStart = '';
    state.agendaEnd = '';
    render();
    return;
  }

  const target = event.target.closest('button');
  if (!target) return;

  try {
    const action = target.dataset.action;
    const id = Number(target.dataset.id || 0);
    if (action === 'toggle-panel-theme') {
      const next = getPanelTheme() === 'dark' ? 'light' : 'dark';
      applyPanelTheme(next, true);
      render();
      return;
    }
    if (action === 'clear-agenda-filter') {
      state.agendaStart = '';
      state.agendaEnd = '';
      render();
      return;
    }
    if (action === 'assist-reschedule-conflict') {
      if (pendingConflict) openAssistedReschedule(pendingConflict.conflict, pendingConflict.newPayload);
      return;
    }
    if (action === 'reactivate-appointment') {
      await api('appointments/reactivate', {id});
      await reload();
      notify('Agendamento reativado com sucesso.');
      return;
    }
    if (action === 'appointment-new-client') {
      appointmentDraft = {clientIds: state.data.clients.map(client => client.id), nodes: [...document.querySelector('#editor-content').childNodes]};
      editClient();
    }
    if (action === 'view-appointment') editAppointment(id, false, true);
    if (action === 'appointment-client') { dialog.close(); state.page = 'clientes'; render(); editClient(id); }
    if (action === 'complete-appointment') {
      beginCompletion(id);
    }
    if (action === 'completion-yes') reviewCompletion(id, true);
    if (action === 'completion-no') reviewCompletion(id, false);
    if (action === 'add-schedule-break') await addScheduleBreak(target.closest('form'));
    if (action === 'remove-schedule-break') removeScheduleBreak(target);
    if (action === 'edit-schedule-pause-day') editSchedulePauseDay(target);
    if (action === 'add-schedule-pause-day') addSchedulePauseDay(target);

    if (action === 'appointment') { pendingConflict = null; editAppointment(id); }
    if (action === 'reschedule-appointment') { pendingConflict = null; editAppointment(id, true); }
    if (action === 'cancel-appointment') confirmCancelAppointment(id);
    if (action === 'client') editClient(id);
    if (action === 'view-client') viewClient(id);
    if (action === 'client-history') viewClient(id, true);
    if (action === 'delete-client') {
      const client = state.data.clients.find(item => item.id === id);
      if (client && confirm(`Remover o cadastro de ${client.name}? Cadastros com histórico serão preservados.`)) {
        await api('clients/delete', {id});
        await reload();
        notify('Cliente removida.');
      }
    }
    if (action === 'procedure') editProcedure(id);
    if (action === 'new-package-model') editPackageModel();
    if (action === 'edit-package-model') editPackageModel(id);
    if (action === 'new-client-package') newClientPackage();
    if (action === 'new-payment') newPayment();
    if (action === 'edit-payment') newPayment(id);
    if (action === 'edit-expense') newExpense(id);
    if (action === 'new-expense') newExpense();
    if (action === 'add-procedure-photos') document.querySelector('#procedure-photo-input').click();
    if (action === 'remove-procedure-photo') {
      const form = target.closest('form');
      form.procedurePhotos.splice(Number(target.dataset.index), 1);
      renderProcedurePhotos(form);
    }
    if (action === 'delete-expense') {
      const expense = (state.data.expenses || []).find(e => e.id === id);
      if (expense && confirm(`Deseja realmente excluir a despesa "${expense.description}"?`)) {
        await api('expenses/delete', {id});
        await reload();
        notify('Despesa excluída com sucesso.');
      }
    }
    if (action === 'delete-procedure') {
      const procedure = state.data.procedures.find(item => item.id === id);
      if (procedure && confirm(`Deseja realmente excluir o procedimento "${procedure.name}"? Esta ação também excluirá as fotos cadastradas.`)) {
        await api('procedures/delete', {id});
        await reload();
        notify('Procedimento excluído com sucesso.');
      }
    }
    if (action === 'block') editBlock();
    if (action === 'close') dialog.close();
    if (action === 'retry') await start();
    if (action === 'logout') {
      await api('logout', {});
      await start();
    }
    if (action === 'remove-block' && confirm('Deseja realmente remover este bloqueio e liberar o período na agenda?')) {
      await api('blocks/remove', {id});
      await reload();
      notify('Bloqueio removido com sucesso.');
    }
    if (action === 'today') {
      state.selectedDate = localDate(new Date());
      state.agendaStart = '';
      state.agendaEnd = '';
      render();
    }
    if (action === 'prev' || action === 'next') {
      const date = parseDate(state.selectedDate);
      const step = action === 'prev' ? -1 : 1;
      if (state.mode === 'mes') {
        date.setDate(1);
        date.setMonth(date.getMonth() + step);
      } else {
        date.setDate(date.getDate() + step * (state.mode === 'semana' ? 7 : 1));
      }
      state.selectedDate = localDate(date);
      state.agendaStart = '';
      state.agendaEnd = '';
      render();
    }
  } catch (error) {
    notify(error.message);
  }
});

document.addEventListener('input', event => {
  if (event.target.matches('[data-money]')) {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 9);
    event.target.value = digits ? money(Number(digits)) : '';
  }
  if (event.target.matches('#pix-form [name="key"]')) formatPixInput(event.target.form);
  if (event.target.matches('#profile-form [name="postal_code"]')) {
    const d = event.target.value.replace(/\D/g, '').slice(0, 8);
    event.target.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
  }
  if (event.target.matches('#client-form [name="phone"], #profile-form [name="phone"]')) {
    event.target.value = formatBrazilianPhone(event.target.value);
  }
  if (event.target.matches('#profile-form [name="instagram"]')) {
    event.target.value = cleanInstagramHandle(event.target.value);
  }
  if (event.target.id === 'testimonial-search-input') {
    state.testimonialSearch = event.target.value;
    const pos = event.target.selectionStart;
    render();
    const el = document.getElementById('testimonial-search-input');
    if (el) {
      el.focus();
      el.setSelectionRange(pos, pos);
    }
  }
});

document.addEventListener('change', event => {
  const target = event.target;
  if (target.matches('#completion-appointment-form [name="method"], #completion-appointment-form [name="installments"]')) updateCompletionTotal(target.form);
  if (target.matches('#pix-form [name="key_type"]')) { target.form.elements.key.value = ''; formatPixInput(target.form); }
  if (target.id === 'procedure-photo-input') {
    addProcedurePhotos(target);
    return;
  }
  if (target.id === 'proc-category-select') {
    const wrap = target.form?.querySelector('#aesthetic-block-flag-wrap');
    const flagInput = target.form?.elements.blocks_other_areas;
    const isEstetica = target.value === 'estetica';
    if (wrap) wrap.hidden = !isEstetica;
    if (flagInput && !isEstetica) flagInput.checked = false;
  }
  if (target.id === 'agenda-date' && target.value) {
    state.selectedDate = target.value;
    state.agendaStart = '';
    state.agendaEnd = '';
    render();
  }
  if (target.id === 'agenda-start') {
    state.agendaStart = target.value;
    if (state.agendaEnd && state.agendaStart && state.agendaEnd < state.agendaStart) state.agendaEnd = state.agendaStart;
    render();
  }
  if (target.id === 'agenda-end') {
    state.agendaEnd = target.value;
    if (state.agendaEnd && state.agendaStart && state.agendaStart > state.agendaEnd) state.agendaStart = state.agendaEnd;
    render();
  }
  if (target.id === 'client-sort-select') {
    state.clientSort = target.value;
    render();
  }
  if (target.id === 'search') {
    state.search = target.value;
    render();
  }
  if (target.id === 'report-start' && target.value) {
    state.reportStart = target.value;
    if (state.reportEnd < state.reportStart) state.reportEnd = state.reportStart;
    render();
  }
  if (target.id === 'report-end' && target.value) {
    state.reportEnd = target.value;
    if (state.reportStart > state.reportEnd) state.reportStart = state.reportEnd;
    render();
  }
  if (target.id === 'appointments-start') {
    state.appointmentsStart = target.value;
    if (state.appointmentsEnd && state.appointmentsEnd < state.appointmentsStart) state.appointmentsEnd = state.appointmentsStart;
    render();
  }
  if (target.id === 'appointments-end') {
    state.appointmentsEnd = target.value;
    if (state.appointmentsEnd && state.appointmentsStart && state.appointmentsStart > state.appointmentsEnd) state.appointmentsStart = state.appointmentsEnd;
    render();
  }

  if (target.id === 'sale-pkg-select') {
    const selectedOpt = target.options[target.selectedIndex];
    const price = selectedOpt ? Number(selectedOpt.dataset.price || 0) : 0;
    const paidInput = document.getElementById('sale-pkg-paid');
    if (paidInput) paidInput.value = money(price);
  }

  if (target.name === 'procedure_ids') {
    const card = target.closest('.proc-select-card');
    if (card) {
      if (target.checked) card.classList.add('selected');
      else card.classList.remove('selected');
    }
    if (target.form.id === 'completion-appointment-form') updateCompletionTotal(target.form);
    else updateProcedureTotals(target.form, true);
  }

  if (target.matches('[data-edit-day]')) changeScheduleEditor(target);

});

document.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  if (['recover-form', 'change-password-form', 'recovery-code-form'].includes(form.id)) {
    await submitSecurity(form);
    return;
  }
  if (form.photosLoading) return;
  let payload = Object.fromEntries(new FormData(form));
  const errorBox = form.querySelector('.error');
  const conflictBox = form.querySelector('#appointment-conflict-box');
  if (conflictBox) { conflictBox.hidden = true; conflictBox.innerHTML = ''; }
  const button = form.querySelector('button:not([type="button"])');
  if (!button || button.disabled) return;
  const shouldNotify = form.id === 'cancel-appointment-form' && form.querySelector('[name="notify_client"]')?.checked;
  const whatsappWindow = shouldNotify ? window.open('about:blank', '_blank') : null;

  const originalButtonText = button.textContent;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = 'Salvando...';
  errorBox.hidden = true;

  try {
    let endpoint;
    if (form.id === 'reschedule-conflict-form') {
      if (!pendingConflict) throw new Error('Os dados do reagendamento expiraram. Tente novamente.');
      endpoint = 'appointments/reschedule-and-create';
      payload = {
        existing_appointment_id: pendingConflict.conflict.id,
        existing_new_start: form.elements.existing_new_start.value,
        new_appointment: pendingConflict.newPayload
      };
    } else if (form.id === 'completion-appointment-form') {
      endpoint = 'appointments/complete';
      payload = completionPayload(form);
    } else if (form.id === 'cancel-appointment-form') {
      const item = state.data.appointments.find(appointment => appointment.id === Number(form.dataset.id));
      if (!item || item.status !== 'agendado') throw new Error('Este atendimento não está mais agendado. Atualize a tela e tente novamente.');
      endpoint = 'appointments';
      payload = {
        id: item.id,
        client_id: item.client_id,
        procedure_ids: item.procedure_ids || [item.procedure_id],
        start: item.start,
        status: 'cancelado',
        price: item.price,
        received: item.received,
        notes: item.notes || ''
      };
    } else if (form.id === 'auth-form') {
      endpoint = form.dataset.setup === 'true' ? 'setup' : 'login';
    } else {
      payload.id = Number(form.dataset.id || 0);
      endpoint = ({
        'appointment-form': 'appointments',
        'client-form': 'clients',
        'procedure-form': 'procedures',
        'settings-form': 'settings',
        'profile-form': 'settings',
        'banner-form': 'settings',
        'pix-form': 'settings',
        'card-fees-form': 'settings',
        'whatsapp-form': 'settings',
        'block-form': 'blocks',
        'package-model-form': 'packages',
        'client-package-form': 'client-packages',
        'payment-form': 'payments',
        'expense-form': 'expenses'
      })[form.id];

      for (const key of ['client_id', 'duration', 'active', 'return_days', 'total_sessions', 'package_id', 'procedure_id', 'appointment_id', 'installments', 'client_package_id']) {
        if (key in payload && payload[key] !== '') payload[key] = Number(payload[key]);
      }
      for (const key of ['price', 'received', 'amount', 'paid', 'promo_price']) {
        if (key in payload && payload[key] !== '') payload[key] = moneyCents(payload[key]);
      }

      if (form.id === 'appointment-form') {
        payload.status = form.dataset.status;
        payload.received = Number(form.dataset.received || 0);
        if (form.dataset.clientId) payload.client_id = Number(form.dataset.clientId);
        const procIds = [...form.querySelectorAll('[name="procedure_ids"]:checked')].map(input => Number(input.value));
        if (!procIds.length) throw new Error('Selecione pelo menos um procedimento para a cliente.');
        payload.procedure_ids = procIds;
        delete payload.procedure_id;
      }

      if (form.id === 'procedure-form') {
        payload.return_days = Number(payload.return_days || 0);
        payload.is_featured = form.elements.is_featured?.checked ? 1 : 0;
        payload.category = form.elements.category?.value || 'estetica';
        payload.blocks_other_areas = (payload.category === 'estetica' && form.elements.blocks_other_areas?.checked) ? 1 : 0;
        payload.promo_price = payload.promo_price ? Number(payload.promo_price) : 0;
        payload.photos = form.procedurePhotos.map(photo => photo.id ? {id: photo.id} : {name: photo.name, data: photo.data});
      }

      if (form.id === 'settings-form') {
        Object.assign(payload, extractHorariosPayload(form));
      }

      if (form.id === 'profile-form') {
        const rawPhone = form.elements.phone.value.trim();
        const phoneDigits = rawPhone.replace(/\D/g, '');
        if (!phoneDigits) {
          throw new Error('Informe o WhatsApp Oficial de Atendimento com DDD.');
        }
        if (phoneDigits.length < 10 || phoneDigits.length > 11) {
          throw new Error('Informe um WhatsApp válido com DDD (10 ou 11 dígitos).');
        }

        const rawInsta = form.elements.instagram.value.trim();
        const cleanInsta = cleanInstagramHandle(rawInsta);

        payload = {
          profile: {
            clinic_name: form.elements.clinic_name.value.trim(),
            tagline: form.elements.tagline.value.trim(),
            phone: phoneDigits,
            instagram: cleanInsta,
            ...Object.fromEntries(['street', 'number', 'neighborhood', 'city', 'state', 'postal_code'].map(key => [key, form.elements[key].value.trim()])),
            maps_url: form.elements.maps_url.value.trim()
          }
        };
      }

      if (form.id === 'banner-form') {
        payload = {
          banner: {
            active: form.elements.active?.checked ? 1 : 0,
            type: form.elements.type.value,
            text: form.elements.text.value.trim()
          }
        };
      }

      if (form.id === 'card-fees-form') {
        payload = {card_fees: Object.fromEntries(['debit_bps', 'credit_bps', 'installment_bps', 'fixed_fee'].map(key => [key, moneyCents(form.elements[key].value)]))};
        payload.card_fees.max_installments = Number(form.elements.max_installments.value);
      }

      if (form.id === 'pix-form') {
        payload = {
          pix: {
            key: form.elements.key.value.trim(),
            key_type: form.elements.key_type.value,
            receiver: form.elements.receiver.value.trim(),
            bank: form.elements.bank.value.trim(),
            instructions: form.elements.instructions.value.trim()
          }
        };
      }

      if (form.id === 'whatsapp-form') {
        payload = {
          wpp_templates: {
            completed_appt: form.elements.completed_appt.value.trim(),
            confirm_appt: form.elements.confirm_appt.value.trim(),
            cancel_appt: form.elements.cancel_appt.value.trim(),
            crm_return: form.elements.crm_return.value.trim(),
            crm_birthday: form.elements.crm_birthday.value.trim(),
            public_confirmation: form.elements.public_confirmation.value.trim()
          }
        };
      }
    }

    await api(endpoint, payload);
    if (form.id === 'auth-form') {
      await start();
    } else {
      if (form.id === 'client-form' && appointmentDraft) {
        await reload();
        restoreAppointmentDraft(state.data.clients.find(client => !appointmentDraft.clientIds.includes(client.id) && client.name === payload.name && client.phone === payload.phone.replace(/\D/g, ''))?.id || 0);
        notify('Cliente cadastrada. Continue o agendamento.');
        return;
      }
      if (form.id === 'reschedule-conflict-form') pendingConflict = null;
      dialog.close();
      if (form.dataset.reschedule === 'true') state.statusTab = 'agendado';
      await reload();
      if (form.id === 'cancel-appointment-form') {
        if (whatsappWindow && form.dataset.whatsappUrl) whatsappWindow.location.href = form.dataset.whatsappUrl;
        else if (whatsappWindow) whatsappWindow.close();
        notify('Atendimento cancelado.');
      } else if (form.id === 'reschedule-conflict-form') {
        notify('Atendimento anterior reagendado e novo agendamento criado!');
      } else {
        notify(form.id === 'completion-appointment-form' ? 'Atendimento concluído e recebimento atualizado.' : form.dataset.reschedule === 'true' ? 'Atendimento reagendado.' : 'Salvo com sucesso!');
      }
    }
  } catch (error) {
    if (whatsappWindow) whatsappWindow.close();
    if (form.id === 'appointment-form' && !Number(form.dataset.id) && error.data?.code === 'appointment_conflict' && Array.isArray(error.data?.conflicts) && error.data.conflicts.length && conflictBox) {
      pendingConflict = { conflict: error.data.conflicts[0], newPayload: payload };
      conflictBox.innerHTML = `
        <p class="conflict-assist-title">Horário em conflito com atendimento existente</p>
        <ul class="conflict-assist-list">
          ${error.data.conflicts.map(c => `<li><strong>${escape(c.client_name)}</strong> · ${escape(c.procedure_name)} (${escape(c.start.slice(11))}–${escape(c.end.slice(11))})</li>`).join('')}
        </ul>
        <p class="help" style="margin: 6px 0 10px;">Altere o horário acima ou reagende o atendimento existente para encaixar esta cliente:</p>
        <button type="button" class="btn btn-dark small" data-action="assist-reschedule-conflict">Reagendar atendimento existente</button>`;
      conflictBox.hidden = false;
    }
    errorBox.textContent = error.message || 'Não foi possível salvar. Verifique sua conexão e tente novamente.';
    errorBox.hidden = false;
    errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = originalButtonText;
  }
});

app?.addEventListener('input', (event) => {
  if (event.target.matches('[data-schedule-time], [data-pause-time]')) changeScheduleEditor(event.target);
  if (event.target.id === 'banner-text-input' || event.target.id === 'banner-type-select') {
    const textInput = document.getElementById('banner-text-input');
    const typeSelect = document.getElementById('banner-type-select');
    const previewBox = document.getElementById('banner-preview');
    const previewText = document.getElementById('banner-preview-text');
    if (previewBox && previewText && textInput && typeSelect) {
      previewText.textContent = textInput.value || 'Sua mensagem de aviso aparecerá aqui.';
      previewBox.className = `banner-preview-box type-${typeSelect.value}`;
      previewBox.firstElementChild.textContent = typeSelect.value === 'alerta' ? '⚠️' : typeSelect.value === 'promocao' ? '🎉' : 'ℹ️';
    }
  }
});

start();

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  document.querySelectorAll('.desktop-action-menu[open]').forEach(menu => {
    closeDesktopActionMenu(menu, true);
  });
});

window.addEventListener('resize', closeDisplacedActionMenus);
document.addEventListener('scroll', event => {
  if (event.target.closest?.('.desktop-action-options')) return;
  closeDisplacedActionMenus();
}, true);
