import re
import uuid
from core.exceptions import Invalid
from core.validators import clock, string, normalize_phone


def validate_breaks(sched, start, end):
    pauses = sched.get('breaks')
    if pauses is None:
        pauses = [{'start': sched.get('break_start', ''), 'end': sched.get('break_end', '')}] if sched.get('break_start') or sched.get('break_end') else []
    if not isinstance(pauses, list) or len(pauses) > 20:
        raise Invalid('Informe até 20 pausas por dia.')
    result = []
    for pause in pauses:
        if not isinstance(pause, dict):
            raise Invalid('Pausa inválida.')
        a, b = clock(pause.get('start')), clock(pause.get('end'))
        if not start <= a < b <= end:
            raise Invalid('Cada pausa precisa estar dentro do expediente.')
        result.append({'start': a, 'end': b})
    result.sort(key=lambda p: p['start'])
    if any(a['end'] > b['start'] for a, b in zip(result, result[1:])):
        raise Invalid('As pausas não podem se sobrepor.')
    return result


def pix_key(kind, value):
    if kind not in ('telefone', 'cpf', 'cnpj', 'email', 'aleatoria'):
        raise Invalid('Tipo de chave PIX inválido.')
    if not value:
        return ''
    if kind == 'telefone':
        if re.search(r'[^\d+()\s-]', value):
            raise Invalid('A chave de telefone deve conter apenas números e formatação.')
        return normalize_phone(value)
    if kind in ('cpf', 'cnpj'):
        if re.search(r'[^\d.\s/-]', value):
            raise Invalid('Informe uma chave numérica válida.')
        digits = re.sub(r'\D', '', value)
        length = 11 if kind == 'cpf' else 14
        if len(digits) != length or len(set(digits)) == 1:
            raise Invalid('CPF ou CNPJ inválido.')
        weights = [list(range(10, 1, -1)), list(range(11, 1, -1))] if kind == 'cpf' else [[5,4,3,2,9,8,7,6,5,4,3,2], [6,5,4,3,2,9,8,7,6,5,4,3,2]]
        for offset, weight in enumerate(weights):
            remainder = sum(int(n) * w for n, w in zip(digits[:length-2+offset], weight)) % 11
            if int(digits[length-2+offset]) != (0 if remainder < 2 else 11-remainder):
                raise Invalid('CPF ou CNPJ inválido.')
        return digits
    if kind == 'email':
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', value):
            raise Invalid('E-mail PIX inválido.')
        return value
    try:
        parsed = uuid.UUID(value)
        if str(parsed) != value.lower() or parsed.version != 4:
            raise ValueError()
        return str(parsed)
    except ValueError:
        raise Invalid('A chave aleatória deve ser um UUID válido.')


def structured_address(prof, previous):
    keys = {'street': 150, 'number': 20, 'neighborhood': 100, 'city': 100, 'state': 2, 'postal_code': 9}
    parts = {k: string(prof, k, 0, limit) if k in prof else previous.get(k, '') for k, limit in keys.items()}
    parts['state'] = parts['state'].upper()
    if parts['state'] and parts['state'] not in 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split():
        raise Invalid('Informe uma UF válida.')
    if parts['postal_code']:
        if not re.fullmatch(r'\d{5}-?\d{3}', parts['postal_code']):
            raise Invalid('Informe um CEP válido.')
        digits = parts['postal_code'].replace('-', '')
        parts['postal_code'] = digits[:5] + '-' + digits[5:]
    if any(k in prof for k in keys) and (any(parts.values()) or any(previous.get(k) for k in keys)):
        street = ', '.join(filter(None, [parts['street'], parts['number']]))
        city = '/'.join(filter(None, [parts['city'], parts['state']]))
        parts['address'] = ' — '.join(filter(None, [street, parts['neighborhood'], city, parts['postal_code']]))
    else:
        parts['address'] = string(prof, 'address', 0, 300) if 'address' in prof else previous.get('address', '')
    return parts
