/**
 * Utilitários para tratamento e formatação de telefones brasileiros e dados da clínica.
 */

/**
 * Formata um número de telefone com DDD nos padrões brasileiros:
 * (11) 98765-4321 ou (11) 3333-3333.
 */
export function formatBrazilianPhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : '';
  const ddd = digits.slice(0, 2);
  const local = digits.slice(2);
  if (!local) return `(${ddd}) `;
  const splitAt = digits.length === 11 ? 5 : 4;
  return `(${ddd}) ${local.slice(0, splitAt)}${local.length > splitAt ? `-${local.slice(splitAt)}` : ''}`;
}

/**
 * Retorna apenas os dígitos do telefone (sem código de país DDI 55 redundante).
 */
export function cleanPhoneDigits(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  return digits;
}

/**
 * Cria o link wa.me oficial com DDI 55 e mensagem opcional codificada.
 */
export function buildWhatsAppLink(phone, message = '') {
  const clean = cleanPhoneDigits(phone);
  if (!clean) return '#';
  const base = `https://wa.me/55${clean}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
