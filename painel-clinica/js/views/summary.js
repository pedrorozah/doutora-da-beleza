import { periodFilter, toolbar } from '../ui.js';
import { state } from '../state.js';
import { money, escape } from '../utils.js';
import { stats, table } from './agenda.js';

export function periodInputs() {
  return periodFilter('report', state.reportStart, state.reportEnd, 'Período do relatório');
}

export function renderSummary() {
  const list = state.data.appointments.filter(item => item.start.slice(0, 10) >= state.reportStart && item.start.slice(0, 10) <= state.reportEnd);
  const complete = list.filter(item => item.status === 'concluido');
  const pending = list.filter(item => item.status !== 'cancelado').reduce((total, item) => total + item.price - item.received, 0);
  const payments = (state.data.payments || []).filter(p => p.paid_at.slice(0, 10) >= state.reportStart && p.paid_at.slice(0, 10) <= state.reportEnd);
  const expenses = (state.data.expenses || []).filter(e => e.due_date >= state.reportStart && e.due_date <= state.reportEnd);
  const cash = payments.reduce((n, p) => n + p.amount, 0), costs = expenses.reduce((n, e) => n + e.amount, 0) + payments.reduce((n, p) => n + (p.fee_amount || 0), 0);
  const revenue = complete.reduce((n, a) => n + a.price, 0);
  const methods = {pix: 'PIX', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro', outro: 'Outros'};
  const byMethod = Object.entries(methods).map(([key, label]) => [label, payments.filter(p => p.method === key).reduce((n, p) => n + p.amount, 0)]);
  const procedures = new Map();
  list.filter(a => a.status !== 'cancelado').forEach(a => a.procedure_name.split(', ').forEach(name => procedures.set(name, (procedures.get(name) || 0) + 1)));
  const byStatus = ['agendado', 'concluido', 'cancelado'].map((key, i) => [['Agendados', 'Concluídos', 'Cancelados'][i], list.filter(a => a.status === key).length]);
  const financial = [['Recebimentos registrados', cash], ['Receitas de atendimentos concluídos', revenue], ['Gastos por vencimento', costs]];

  return `
    ${toolbar(periodInputs())}
    ${stats(list)}
    <div class="grid-two">
      <div class="card stat-hero-card">
        <p class="eyebrow">Receita Realizada</p>
        <h2>Atendimentos Concluídos</h2>
        <h1 class="stat-gold">${money(complete.reduce((total, item) => total + item.price, 0))}</h1>
        <p class="muted">Faturamento direto de serviços já finalizados no período selecionado.</p>
      </div>
      <div class="card stat-hero-card">
        <p class="eyebrow">Saldo Pendente</p>
        <h2>A Receber</h2>
        <h1 class="stat-highlight">${money(pending)}</h1>
        <p class="muted">Valor a ser quitado de atendimentos agendados ou parcialmente pagos.</p>
      </div>
    </div>
    <div class="stats"><div class="stat"><span>Saldo de caixa no período</span><strong>${money(cash - costs)}</strong></div><div class="stat"><span>Ticket médio concluído</span><strong>${money(complete.length ? Math.round(revenue / complete.length) : 0)}</strong></div><div class="stat"><span>Taxa de cancelamento</span><strong>${list.length ? Math.round(byStatus[2][1] / list.length * 100) : 0}%</strong></div><div class="stat"><span>Clientes atendidas</span><strong>${new Set(complete.map(a => a.client_id)).size}</strong></div></div>
    <div class="grid-two dashboard-charts">
      ${chart('Recebimentos, receitas e gastos', financial, ['#16845b', '#b88a19', '#d64747'], true, 'Comparação de valores no período. Receitas e recebimentos podem corresponder aos mesmos serviços; as fatias não representam lucro. Recebimentos consideram apenas lançamentos do financeiro.')}
      ${chart('Distribuição das formas de pagamento', byMethod, undefined, true)}
      ${chart('Procedimentos mais agendados', [...procedures.entries()].sort((a,b) => b[1]-a[1]).slice(0, 10))}
      ${chart(`Total de agendamentos: ${list.length}`, byStatus, ['#b88a19', '#16845b', '#d64747'])}
    </div>
    <div class="card">
      <h2>Histórico Completo do Período</h2>
      ${table(list, false, false, true)}
    </div>`;
}

function chart(title, entries, colors = ['#16845b', '#b88a19', '#517fc1', '#995eb1', '#da8050', '#438a94', '#757a4d', '#c26191', '#657bb0', '#777777'], currency = false, help = '') {
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  let angle = 0;
  const segments = entries.map(([, value], index) => {
    const start = angle;
    angle += total ? value / total * 360 : 0;
    return `${colors[index % colors.length]} ${start}deg ${angle}deg`;
  });
  const legend = entries.map(([label, value], index) => `<li><span class="pie-swatch" style="background:${colors[index % colors.length]}" aria-hidden="true"></span><span>${escape(label)}</span><strong>${currency ? money(value) : value} <small>(${total ? (value / total * 100).toLocaleString('pt-BR', {maximumFractionDigits: 1}) : 0}%)</small></strong></li>`).join('');
  return `<section class="card"><h2>${escape(title)}</h2>${help ? `<p class="help">${escape(help)}</p>` : ''}<div class="dashboard-chart" role="group" aria-label="${escape(title)}"><div class="pie-layout"><div class="pie-chart ${total ? '' : 'pie-empty'}" aria-hidden="true" style="${total ? `background:conic-gradient(${segments.join(',')})` : ''}"></div><ul class="pie-legend">${legend}</ul></div>${total ? '' : '<p class="empty">Nenhum registro no período.</p>'}</div></section>`;
}
