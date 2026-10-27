import { state } from '../state.js';
import { cardFees, estimateCardCost } from './card-fees.js';
import { modal, actionGroup } from '../ui.js';
import { escape, money } from '../utils.js';

function procedureIds(item) {
  if (item.procedure_ids?.length) return item.procedure_ids;
  const ids = [item.procedure_id];
  item.procedure_name.split(', ').forEach(name => {
    const matches = state.data.procedures.filter(p => p.name === name);
    if (matches.length === 1 && !ids.includes(matches[0].id)) ids.push(matches[0].id);
  });
  return ids;
}

export function beginCompletion(id) {
  const item = state.data.appointments.find(a => a.id === id);
  if (!item || item.status !== 'agendado') return;
  modal('Concluir Atendimento', 'completion-question', `
    <ul class="completion-procedures">${item.procedure_name.split(', ').map(name => `<li>${escape(name)}</li>`).join('')}</ul>
    <p>O cliente fez mais algum procedimento além do agendado?</p>
  `, id);
  document.querySelector('#completion-question .actions').outerHTML = actionGroup(`
    <button type="button" class="btn btn-primary" data-action="completion-yes" data-id="${id}">Sim</button>
    <button type="button" class="btn btn-secondary" data-action="completion-no" data-id="${id}">Não</button>`);
}

export function reviewCompletion(id, editProcedures) {
  const item = state.data.appointments.find(a => a.id === id);
  if (!item || item.status !== 'agendado') return;
  const ids = procedureIds(item);
  const procedures = state.data.procedures.filter(p => (p.active && !p.deleted) || ids.includes(p.id));
  modal('Confirmar Conclusão', 'completion-appointment-form', `
    ${editProcedures ? `<fieldset class="completion-selector"><legend>Procedimentos realizados</legend>
      <div class="procedures-selector-grid">${procedures.map(p => `<label class="proc-select-card ${ids.includes(p.id) ? 'selected' : ''}">
        <input type="checkbox" name="procedure_ids" value="${p.id}" ${ids.includes(p.id) ? 'checked' : ''} class="proc-check-input">
        <div class="proc-info-main"><span class="proc-title">${escape(p.name)}</span><span class="proc-details">${money(p.promo_price || p.price)}</span></div>
        <span class="proc-check-indicator">✓</span></label>`).join('')}</div>
      </fieldset>` : `<ul class="completion-procedures">${item.procedure_name.split(', ').map(name => `<li>${escape(name)}</li>`).join('')}</ul>`}
    <div class="completion-total" role="status" aria-live="polite"><span>Valor total</span><strong id="completion-total">${money(item.price)}</strong></div>
    ${editProcedures ? '<p class="help">Ao alterar a lista, o total usa os preços atuais dos procedimentos.</p>' : ''}
    <div class="fields">
      <label>Forma de pagamento do saldo<select name="method"><option value="pix">PIX — sem taxa</option><option value="debito">Cartão de débito</option><option value="credito">Cartão de crédito</option><option value="dinheiro">Dinheiro</option><option value="outro">Outros</option></select></label>
      <label id="completion-installments-label" hidden>Parcelas no crédito<select name="installments">${Array.from({length: cardFees().max_installments}, (_, i) => `<option value="${i+1}">${i+1}x</option>`).join('')}</select></label>
    </div>
    <div class="completion-payment-summary" role="status" aria-live="polite"><p>Saldo a receber: <strong id="completion-balance"></strong></p><p>Custo do cartão: <strong id="completion-fee"></strong></p><p>Recebimento líquido do saldo: <strong id="completion-net"></strong></p><p id="completion-installment-value" hidden></p></div>
    <p class="help">Ao confirmar, o saldo será registrado na forma selecionada, na data do atendimento. Taxas incidem apenas sobre este saldo; recebimentos anteriores são preservados.</p>
  `, id);
  const form = document.querySelector('#completion-appointment-form');
  form.dataset.editProcedures = String(editProcedures);
  form.querySelector('.actions .btn-primary').textContent = 'Confirmar conclusão';
  updateCompletionTotal(form);
}

export function updateCompletionTotal(form) {
  const item = state.data.appointments.find(a => a.id === Number(form.dataset.id));
  if (!item) return;
  const ids = form.dataset.editProcedures === 'true' ? [...form.querySelectorAll('[name="procedure_ids"]:checked')].map(box => Number(box.value)) : procedureIds(item);
  const original = procedureIds(item);
  const unchanged = ids.length === original.length && ids.every(id => original.includes(id));
  const total = unchanged ? item.price : ids.reduce((sum, id) => {
    const p = state.data.procedures.find(p => p.id === id);
    return sum + (p ? p.promo_price || p.price : 0);
  }, 0);
  form.querySelector('#completion-total').textContent = money(total);
  const balance = Math.max(0, total - item.received);
  const method = form.elements.method.value;
  const credit = method === 'credito';
  const installments = credit ? Number(form.elements.installments.value) : 1;
  if (!credit) form.elements.installments.value = '1';
  form.elements.installments.disabled = !credit || !balance;
  form.elements.method.disabled = !balance;
  form.querySelector('#completion-installments-label').hidden = !credit || !balance;
  const fee = estimateCardCost(balance, method, installments);
  form.querySelector('#completion-balance').textContent = money(balance);
  form.querySelector('#completion-fee').textContent = money(fee);
  form.querySelector('#completion-net').textContent = money(balance - fee);
  const installmentLabel = form.querySelector('#completion-installment-value');
  installmentLabel.hidden = !credit || !balance;
  installmentLabel.textContent = `${installments}x de aproximadamente ${money(Math.round(balance / installments))}`;
  const invalid = !ids.length || total < item.received || fee > balance;
  const error = form.querySelector('.error');
  error.hidden = !invalid;
  error.textContent = fee > balance ? 'O custo do cartão supera o saldo a receber. Ajuste as taxas em Pagamento & PIX.' : !ids.length ? 'Selecione pelo menos um procedimento.' : 'O total não pode ser menor que o valor já recebido. Ajuste os recebimentos no Financeiro.';
  form.querySelector('.btn-primary').disabled = invalid;
}

export function completionPayload(form) {
  const payload = {id: Number(form.dataset.id), method: form.elements.method.value, installments: form.elements.method.value === 'credito' ? Number(form.elements.installments.value) : 1};
  if (form.dataset.editProcedures === 'true') {
    payload.procedure_ids = [...form.querySelectorAll('[name="procedure_ids"]:checked')].map(box => Number(box.value));
    if (!payload.procedure_ids.length) throw new Error('Selecione pelo menos um procedimento.');
  }
  return payload;
}
