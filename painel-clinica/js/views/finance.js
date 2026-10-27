import { state, clientName } from '../state.js';
import { escape, money, dateLabel, localDate, notify } from '../utils.js';
import { desktopActionMenu, modal, field, toolbar } from '../ui.js';
import { periodInputs } from './summary.js';

export function renderFinance() {
  const payments = (state.data.payments || []).filter(p => p.paid_at.slice(0, 10) >= state.reportStart && p.paid_at.slice(0, 10) <= state.reportEnd);
  const expenses = (state.data.expenses || []).filter(e => e.due_date >= state.reportStart && e.due_date <= state.reportEnd);

  const totalPaidIn = payments.reduce((sum, p) => sum + p.amount, 0);
  const cardCosts = payments.reduce((sum, p) => sum + (p.fee_amount || 0), 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0) + cardCosts;
  const netProfit = totalPaidIn - totalExpenses;

  const byMethod = {pix: 0, credito: 0, debito: 0, dinheiro: 0, outro: 0};
  payments.forEach(p => { if (byMethod[p.method] !== undefined) byMethod[p.method] += p.amount; });

  const methodNames = {pix: 'Pix', credito: 'Cartão de Crédito', debito: 'Cartão de Débito', dinheiro: 'Dinheiro', outro: 'Outros'};

  return `
    ${toolbar(periodInputs())}

    <div class="stats finance-stats">
      <div class="stat">
        <span>Faturamento Efetivo (Entradas)</span>
        <strong class="stat-gold">${money(totalPaidIn)}</strong>
      </div>
      <div class="stat">
        <span>Despesas & Custos (Saídas)</span>
        <strong style="color: var(--danger);">${money(totalExpenses)}</strong><small>Inclui ${money(cardCosts)} em taxas de cartão</small>
      </div>
      <div class="stat">
        <span>Lucro Líquido Real</span>
        <strong class="${netProfit >= 0 ? 'stat-highlight' : ''}" style="color: ${netProfit >= 0 ? 'var(--success)' : 'var(--danger)'};">${money(netProfit)}</strong>
      </div>
    </div>

    <div class="grid-two">
      <div class="card">
        <h2>Entradas por Forma de Pagamento</h2>
        <div class="table-wrap payment-method-summary">
          <table>
            <thead>
              <tr>
                <th>Forma de Pagamento</th>
                <th style="text-align: right;">Total Recebido</th>
              </tr>
            </thead>
            <tbody>
              ${Object.entries(byMethod).map(([key, val]) => `
                <tr>
                  <td><strong>${methodNames[key]}</strong></td>
                  <td style="text-align: right;"><strong class="stat-gold">${money(val)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h2>Despesas Operacionais & Insumos</h2>
        ${expenses.length ? `
          <div class="table-wrap responsive-table">
            <table>
              <thead>
                <tr>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th>Vencimento</th>
                  <th style="text-align: right;">Valor</th>
                  <th style="text-align: right;">Ações</th>
                </tr>
              </thead>
              <tbody>
                ${expenses.map(e => `
                  <tr class="expense-card-row">
                    <td class="col-expense-desc">
                      <div class="mobile-card-header">
                        <strong>${escape(e.description)}</strong>
                      </div>
                    </td>
                    <td class="col-expense-category" data-label="Categoria">
                      <span class="badge ${e.category === 'insumos' ? 'concluido' : 'agendado'}">${escape(e.category)}</span>
                    </td>
                    <td class="col-expense-due" data-label="Vencimento">
                      <span class="mobile-label">📅 Vencimento: </span><span>${dateLabel(e.due_date)}</span>
                    </td>
                    <td class="col-expense-amount" data-label="Valor">
                      <span class="mobile-label">💰 Valor: </span><span style="color: var(--danger); font-weight: 700;">${money(e.amount)}</span>
                    </td>
                    <td class="col-actions">
                      <div class="table-actions actions-desktop-end">
                        ${desktopActionMenu(`<button class="btn btn-dark small" data-action="edit-expense" data-id="${e.id}">Atualizar</button>
                        <button class="btn btn-secondary small" data-action="delete-expense" data-id="${e.id}">Excluir</button>`)}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>` : '<div class="empty">Nenhuma despesa lançada para o período selecionado.</div>'}
      </div>
    </div>

    <div class="card" style="margin-top: 24px;">
      <h2>Extrato de Lançamentos de Recebimentos</h2>
      ${payments.length ? `
        <div class="table-wrap responsive-table">
          <table>
            <thead>
              <tr>
                <th>Data e Hora</th>
                <th>Cliente</th>
                <th>Forma</th>
                <th>Parcelas</th>
                <th>Observações</th>
                <th style="text-align: right;">Valor Recebido</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              ${payments.map(p => `
                <tr class="payment-card-row">
                  <td class="col-payment-date">
                    <span class="appointment-date">${escape(p.paid_at.slice(0, 10).split('-').reverse().join('/'))} ${p.paid_at.length > 10 ? p.paid_at.slice(11) : ''}</span>
                  </td>
                  <td class="col-payment-client">
                    <div class="mobile-card-header">
                      <strong>${escape(p.client_name)}</strong>
                      <span class="badge concluido mobile-only-badge">${methodNames[p.method] || p.method}</span>
                    </div>
                  </td>
                  <td class="col-payment-method desktop-only">
                    <span class="badge concluido">${methodNames[p.method] || p.method}</span>
                  </td>
                  <td class="col-payment-installments" data-label="Parcelas">
                    <span class="mobile-label">💳 Condição: </span><span>${p.method === 'credito' ? `${p.installments}x` : 'À vista'}</span>
                  </td>
                  <td class="col-payment-notes" data-label="Observações">
                    <small class="muted">${escape(p.notes || '-')}</small>
                  </td>
                  <td class="col-payment-amount" data-label="Valor">
                    <span class="mobile-label">💰 Recebido: </span><strong class="stat-gold">${money(p.amount)}</strong><small class="muted">Taxa: ${money(p.fee_amount || 0)} · Líquido: ${money(p.amount - (p.fee_amount || 0))}</small>
                  </td>
                  <td class="col-actions"><div class="table-actions"><button class="btn btn-dark small" data-action="edit-payment" data-id="${p.id}">Atualizar</button></div></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>` : '<div class="empty">Nenhum recebimento registrado neste período.</div>'}
    </div>`;
}

export function newPayment(id = 0) {
  const payment = (state.data.payments || []).find(p => p.id === id);
  if (!state.data.clients.length) {
    notify('Cadastre ao menos uma cliente antes de lançar recebimentos.');
    return;
  }

  modal(
    id ? 'Atualizar Recebimento' : 'Lançar Recebimento Financeiro',
    'payment-form',
    `<div class="fields">
      <label class="full">Cliente
        <select name="client_id" required id="payment-client-select">
          ${state.data.clients.map(c => `
            <option value="${c.id}" ${payment?.client_id === c.id ? 'selected' : ''}>${escape(c.name)} · ${escape(c.phone)}</option>
          `).join('')}
        </select>
      </label>
      <label class="full">Vincular a Atendimento (Opcional)
        <select name="appointment_id">
          <option value="">Recebimento avulso / Sem vínculo</option>
          ${state.data.appointments.filter(a => a.status !== 'cancelado' || a.id === payment?.appointment_id).map(a => `
            <option value="${a.id}" ${payment?.appointment_id === a.id ? 'selected' : ''}>#${a.id} ${escape(clientName(a.client_id))} · ${dateLabel(a.start.slice(0, 10))} · ${escape(a.procedure_name)} (R$ ${(a.price/100).toFixed(2)})</option>
          `).join('')}
        </select>
      </label>
      ${field('Valor Recebido (R$)', 'amount', payment ? (payment.amount / 100).toFixed(2) : '100.00', 'number', 'required min="0.01" max="1000000" step="0.01"')}
      <label>Forma de Pagamento
        <select name="method" required id="payment-method-select">
          <option value="pix">Pix</option>
          <option value="credito">Cartão de Crédito</option>
          <option value="debito">Cartão de Débito</option>
          <option value="dinheiro">Dinheiro Físico</option>
          <option value="outro">Outro</option>
        </select>
      </label>
      ${field('Parcelas (apenas crédito)', 'installments', payment?.installments || 1, 'number', 'min="1" max="24" step="1" id="payment-installments-field"')}
      ${field('Data do Pagamento', 'paid_at', payment?.paid_at || localDate(new Date()), payment?.paid_at.length > 10 ? 'datetime-local' : 'date', 'required')}
      <label class="full">Observações
        <textarea name="notes" maxlength="500" placeholder="Ex: Comprovante enviado no WhatsApp, sinal de 50%...">${escape(payment?.notes || '')}</textarea>
      </label>
    </div>`, id
  );
  if (payment) document.querySelector('#payment-method-select').value = payment.method;
}

export function newExpense(id = 0) {
  const expense = (state.data.expenses || []).find(e => e.id === id);
  modal(
    id ? 'Editar Despesa' : 'Lançar Nova Despesa',
    'expense-form',
    `<div class="fields">
      <div class="full">
        ${field('Descrição da Despesa / Custo', 'description', expense?.description || '', 'text', 'required maxlength="200" placeholder="Ex: Compra de luvas e algodão, Aluguel da sala"')}
      </div>
      <label>Categoria
        <select name="category" required>
          <option value="insumos" ${expense?.category === 'insumos' ? 'selected' : ''}>Insumos & Produtos</option>
          <option value="aluguel" ${expense?.category === 'aluguel' ? 'selected' : ''}>Aluguel & Espaço</option>
          <option value="marketing" ${expense?.category === 'marketing' ? 'selected' : ''}>Marketing & Divulgação</option>
          <option value="equipamentos" ${expense?.category === 'equipamentos' ? 'selected' : ''}>Aparelhos & Manutenção</option>
          <option value="outros" ${expense?.category === 'outros' ? 'selected' : ''}>Outras despesas</option>
        </select>
      </label>
      ${field('Valor (R$)', 'amount', ((expense?.amount || 0) / 100).toFixed(2), 'number', 'required min="0.01" max="1000000" step="0.01"')}
      ${field('Data de Vencimento', 'due_date', expense?.due_date || localDate(new Date()), 'date', 'required')}
      ${field('Data de Pagamento (opcional)', 'paid_at', expense ? expense.paid_at || '' : localDate(new Date()), 'date')}
    </div>`,
    id
  );
}
