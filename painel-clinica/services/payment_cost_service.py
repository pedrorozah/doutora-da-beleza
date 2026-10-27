from core.exceptions import Invalid
from core.validators import number
from db.repositories import get_settings

DEFAULT_CARD_FEES = dict(debit_bps=0, credit_bps=0, installment_bps=0, fixed_fee=0, max_installments=24)


def validate_card_fees(value):
    if not isinstance(value, dict):
        raise Invalid('Configuração de taxas inválida.')
    fees = {key: number(value, key, 0, 10000) for key in ('debit_bps', 'credit_bps', 'installment_bps')}
    fees['fixed_fee'] = number(value, 'fixed_fee', 0, 100000000)
    fees['max_installments'] = number(value, 'max_installments', 1, 24)
    if fees['credit_bps'] + fees['installment_bps'] * (fees['max_installments'] - 1) > 10000:
        raise Invalid('A taxa total de crédito não pode ultrapassar 100%.')
    return fees


def payment_cost(db, amount, method, installments):
    if method not in ('pix', 'credito', 'debito', 'dinheiro', 'outro'):
        raise Invalid('Forma de pagamento inválida.')
    if type(installments) is not int or not 1 <= installments <= 24:
        raise Invalid('Quantidade de parcelas inválida.')
    if method != 'credito' and installments != 1:
        raise Invalid('Parcelamento disponível somente no crédito.')
    fees = {**DEFAULT_CARD_FEES, **get_settings(db).get('card_fees', {})}
    if method == 'credito' and installments > fees['max_installments']:
        raise Invalid('Quantidade de parcelas acima do máximo configurado.')
    if method not in ('credito', 'debito') or amount == 0:
        return 0
    rate = fees['debit_bps'] if method == 'debito' else fees['credit_bps'] + fees['installment_bps'] * (installments - 1)
    cost = (amount * rate + 5000) // 10000 + fees['fixed_fee']
    if cost > amount:
        raise Invalid('O custo do cartão não pode superar o valor recebido.')
    return cost
