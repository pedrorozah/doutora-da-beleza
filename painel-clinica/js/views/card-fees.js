import { state } from '../state.js';
import { field } from '../ui.js';
export function cardFees() {
  return {debit_bps: 0, credit_bps: 0, installment_bps: 0, fixed_fee: 0, max_installments: 24, ...state.data.settings.card_fees};
}
export function renderCardFees() {
  const f = cardFees();
  return `<section class="card"><h2>Taxas de cartão</h2>
    <p class="muted">Informe os custos cobrados pela sua operadora. As taxas são descontadas do saldo líquido da clínica; PIX permanece sem taxa.</p>
    <form id="card-fees-form"><div class="fields">
      ${field('Taxa de débito (%)', 'debit_bps', f.debit_bps / 100, 'number', 'required min="0" max="100" step="0.01"')}
      ${field('Taxa base de crédito (%)', 'credit_bps', f.credit_bps / 100, 'number', 'required min="0" max="100" step="0.01"')}
      ${field('Adicional por parcela extra (%)', 'installment_bps', f.installment_bps / 100, 'number', 'required min="0" max="100" step="0.01"')}
      ${field('Máximo de parcelas no crédito', 'max_installments', f.max_installments, 'number', 'required min="1" max="24" step="1"')}
      ${field('Custo fixo por transação de cartão (R$)', 'fixed_fee', (f.fixed_fee / 100).toFixed(2), 'number', 'required min="0" max="1000000" step="0.01"')}
    </div><p class="help">Crédito: taxa base + adicional × (parcelas − 1). O custo fixo é somado uma vez. Exemplo: base de 3% e adicional de 1% em 3 parcelas resulta em 5%. Preencha as taxas do seu contrato; zero significa sem custo.</p>
    <div class="error" hidden></div><div class="actions"><button class="btn btn-primary" type="submit">Salvar taxas de cartão</button></div></form></section>`;
}
export function estimateCardCost(amount, method, installments) {
  const f = cardFees();
  if (!['credito', 'debito'].includes(method) || amount <= 0) return 0;
  const rate = method === 'debito' ? f.debit_bps : f.credit_bps + f.installment_bps * (installments - 1);
  return Math.floor((amount * rate + 5000) / 10000) + f.fixed_fee;
}
