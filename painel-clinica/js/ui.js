import { escape, money } from './utils.js';

// Conteúdo HTML deve vir dos templates internos, com dados escapados na origem.
export function toolbar(content) {
  return `<div class="toolbar">${content}</div>`;
}

export function actionGroup(content) {
  return `<div class="actions">${content}</div>`;
}

export function formGrid(content) {
  return `<div class="fields">${content}</div>`;
}

export function tableRegion(content, label, cards = false) {
  return `<div class="table-wrap${cards ? ' responsive-table' : ''}" role="region" aria-label="${escape(label)}" tabindex="0">${content}</div>`;
}

export function periodFilter(prefix, start, end, label) {
  return `<div class="period-selectors">
    <label class="inline-date"><span>De</span><input type="date" id="${escape(prefix)}-start" value="${escape(start)}" aria-label="${escape(label)}: início"></label>
    <label class="inline-date"><span>Até</span><input type="date" id="${escape(prefix)}-end" value="${escape(end)}" aria-label="${escape(label)}: fim"></label>
  </div>`;
}

export function field(label, name, value = '', type = 'text', extra = '') {
  if (['price', 'received', 'amount', 'paid', 'promo_price'].includes(name)) {
    const formatted = value === '' ? '' : money(Math.round(Number(value) * 100));
    return `<label class="form-field">${label}<input name="${name}" type="text" inputmode="decimal" data-money value="${escape(formatted)}" ${extra.replace(/(?:min|max|step)="[^"]*"/g, '')}></label>`;
  }
  return `<label class="form-field">${label}<input name="${name}" type="${type}" value="${escape(value)}" ${extra}></label>`;
}

export function modal(title, form, body, id = 0, extra = '') {
  const dialog = document.querySelector('#editor');
  const content = document.querySelector('#editor-content');
  if (!dialog || !content) return;
  content.innerHTML = `
    <div class="dialog-heading">
      <h2 id="editor-title">${title}</h2>
      <button type="button" class="btn-close" data-action="close" aria-label="Fechar">✕</button>
    </div>
    <form id="${form}" data-id="${id}">
      ${body}
      <div class="error" hidden></div>
      ${actionGroup(`
        <button class="btn btn-secondary" type="button" data-action="close">Voltar</button>
        <button class="btn btn-primary">Salvar</button>
      `)}
    </form>
    ${extra}`;
  dialog.setAttribute('aria-labelledby', 'editor-title');
  if (!dialog.open) dialog.showModal();
}

export function confirmChoice(title, message) {
  modal(title, 'confirmation-form', `<p>${escape(message)}</p>`);
  const dialog = document.querySelector('#editor');
  const yes = dialog.querySelector('.btn-primary');
  const no = dialog.querySelector('.actions .btn-secondary');
  yes.type = 'button';
  yes.textContent = 'Sim, adicionar';
  no.textContent = 'Não';
  no.removeAttribute('data-action');
  return new Promise(resolve => {
    let accepted = false;
    yes.addEventListener('click', () => { accepted = true; dialog.close(); }, {once: true});
    no.addEventListener('click', () => dialog.close(), {once: true});
    dialog.addEventListener('close', () => resolve(accepted), {once: true});
    no.focus();
  });
}

export function desktopActionMenu(content, label = 'Opções', allSizes = false) {
  const mobile = content.replaceAll('class="btn ', 'class="btn mobile-menu-action ');
  return `${mobile}<details class="desktop-action-menu${allSizes ? ' action-menu-all-sizes' : ''}"><summary class="btn btn-secondary small" aria-label="${escape(label)}" aria-expanded="false"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></summary><div class="desktop-action-options" popover="manual" role="group" aria-label="${escape(label)}">${content}</div></details>`;
}

export function closeDesktopActionMenu(menu, restoreFocus = false) {
  const options = menu.querySelector('.desktop-action-options');
  if (options.matches(':popover-open')) options.hidePopover();
  menu.open = false;
  menu.querySelector('summary').setAttribute('aria-expanded', 'false');
  if (restoreFocus) menu.querySelector('summary').focus();
}

export function toggleDesktopActionMenu(menu) {
  if (menu.open) return closeDesktopActionMenu(menu, true);
  const trigger = menu.querySelector('summary');
  const options = menu.querySelector('.desktop-action-options');
  menu.open = true;
  options.showPopover();
  const anchor = trigger.getBoundingClientRect();
  menu.dataset.anchorTop = anchor.top;
  menu.dataset.anchorLeft = anchor.left;
  menu.dataset.viewportWidth = innerWidth;
  menu.dataset.viewportHeight = innerHeight;
  const popup = options.getBoundingClientRect();
  const left = Math.max(8, Math.min(anchor.right - popup.width, innerWidth - popup.width - 8));
  const below = anchor.bottom + 8;
  const top = below + popup.height <= innerHeight - 8 ? below : Math.max(8, anchor.top - popup.height - 8);
  options.style.setProperty('--menu-left', `${left}px`);
  options.style.setProperty('--menu-top', `${top}px`);
  trigger.setAttribute('aria-expanded', 'true');
}

export function closeDisplacedActionMenus() {
  document.querySelectorAll('.desktop-action-menu[open]').forEach(menu => {
    const anchor = menu.querySelector('summary').getBoundingClientRect();
    if (Math.abs(anchor.top - Number(menu.dataset.anchorTop)) > 1 ||
        Math.abs(anchor.left - Number(menu.dataset.anchorLeft)) > 1 ||
        innerWidth !== Number(menu.dataset.viewportWidth) || innerHeight !== Number(menu.dataset.viewportHeight)) {
      closeDesktopActionMenu(menu);
    }
  });
}
