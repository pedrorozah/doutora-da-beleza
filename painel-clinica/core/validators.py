import re
from datetime import datetime
from typing import Any, Dict
from .exceptions import Invalid


def string(data: Dict[str, Any], key: str, minimum: int = 0, maximum: int = 1000) -> str:
    value = data.get(key, '')
    if not isinstance(value, str) or not minimum <= len(value.strip()) <= maximum:
        raise Invalid(f'Preencha corretamente o campo {key}.')
    return value.strip()


def number(data: Dict[str, Any], key: str, low: int, high: int) -> int:
    value = data.get(key)
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise Invalid(f'Valor inválido para {key}.')
    return value


def normalize_phone(value: Any) -> str:
    if not isinstance(value, str):
        raise Invalid('Informe um telefone válido com DDD.')
    digits = re.sub(r'\D', '', value)
    if len(digits) in (12, 13) and digits.startswith('55'):
        digits = digits[2:]
    if len(digits) not in (10, 11) or not 11 <= int(digits[:2]) <= 99:
        raise Invalid('Informe um telefone válido com DDD (10 ou 11 dígitos).')
    return digits


def format_phone(value: Any) -> str:
    if not value:
        return ''
    digits = re.sub(r'\D', '', str(value))
    if len(digits) in (12, 13) and digits.startswith('55'):
        digits = digits[2:]
    if len(digits) == 11:
        return f"({digits[:2]}) {digits[2:7]}-{digits[7:]}"
    elif len(digits) == 10:
        return f"({digits[:2]}) {digits[2:6]}-{digits[6:]}"
    return str(value)


def stamp(value: str) -> datetime:
    try:
        result = datetime.strptime(value, '%Y-%m-%dT%H:%M')
        if result.strftime('%Y-%m-%dT%H:%M') != value:
            raise ValueError()
        return result
    except (TypeError, ValueError):
        raise Invalid('Data ou horário inválido.')


def clock(value: str) -> str:
    try:
        parsed = datetime.strptime(value, '%H:%M')
        if parsed.strftime('%H:%M') != value:
            raise ValueError()
        return value
    except (TypeError, ValueError):
        raise Invalid('Horário inválido.')


def normalize_instagram(value: Any) -> str:
    if not isinstance(value, str):
        raise Invalid('Perfil do Instagram inválido.')
    clean = value.strip()
    clean = re.sub(r'^https?://(?:www\.)?instagram\.com/', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'^(?:www\.)?instagram\.com/', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'^@+', '', clean)
    clean = re.split(r'[/?#]', clean)[0].strip()
    if clean and not re.match(r'^[a-zA-Z0-9._]{1,30}$', clean):
        raise Invalid('O perfil do Instagram deve conter apenas o nome de usuário (letras, números, pontos e sublinhados, máximo de 30 caracteres).')
    return clean


