import json
import sqlite3
from typing import Any, Dict, List, Optional
from core.exceptions import Invalid
from core.validators import normalize_phone


def rows(db: sqlite3.Connection, sql: str, params: tuple = ()) -> List[Dict[str, Any]]:
    return [dict(row) for row in db.execute(sql, params).fetchall()]


def find_client_by_phone(db: sqlite3.Connection, phone: str, exclude_id: int = 0) -> Optional[sqlite3.Row]:
    for client in db.execute('SELECT id, phone, name, notes, birth_date FROM clients ORDER BY id').fetchall():
        if client['id'] == exclude_id:
            continue
        try:
            if normalize_phone(client['phone']) == phone:
                return client
        except Invalid:
            continue
    return None


def get_owner(db: sqlite3.Connection) -> Optional[sqlite3.Row]:
    return db.execute('SELECT * FROM owner').fetchone()


def get_default_settings() -> Dict[str, Any]:
    return {
        'days': [0, 1, 2, 3, 4],
        'start': '09:00',
        'end': '18:00',
        'break_start': '12:00',
        'break_end': '13:00',
        'day_schedules': {},
        'profile': {
            'clinic_name': 'Doutoras da Beleza',
            'tagline': 'Estúdio de Beleza · Estética Facial, Cabelo, Unhas e Cílios',
            'phone': '(11) 98765-4321',
            'instagram': 'doutoras_da_beleza',
            'address': 'Av. Paulista, 1000 - Bela Vista, São Paulo - SP',
            'maps_url': 'https://maps.google.com/?q=Av.+Paulista,+1000+-+Bela+Vista,+S%C3%A3o+Paulo+-+SP'
        },
        'banner': {
            'active': 0,
            'type': 'info',
            'text': ''
        },
        'pix': {
            'key': '',
            'key_type': 'telefone',
            'receiver': '',
            'bank': '',
            'instructions': ''
        },
        'wpp_templates': {
            'completed_appt': 'Olá {cliente}! Obrigada por realizar seu tratamento de {procedimento} na {clinica}. Como você está se sentindo após o atendimento? Se tiver alguma dúvida, estamos à disposição!',
            'confirm_appt': 'Olá {cliente}! ✨ Passando para confirmar seu horário na {clinica}:\n📅 {data} às {horario}\n💆‍♀️ Tratamento: {procedimento}\n\nPodemos confirmar seu atendimento? Estamos te esperando!',
            'cancel_appt': 'Olá {cliente}! Vimos que seu atendimento de {procedimento} na {clinica} foi cancelado. Gostaríamos de ajudar você a encontrar um novo horário. Você gostaria de reagendar? Qual dia e período ficam melhores?',
            'crm_return': 'Olá {cliente}! ✨ Já faz {dias_retorno} dias desde o seu procedimento de {procedimento} na {clinica}. Está no momento ideal para manter seus resultados com um retoque/revisão. Vamos agendar seu horário?',
            'crm_birthday': 'Parabéns {cliente}! 🎉 A equipe da {clinica} te deseja um ano maravilhoso, cheio de saúde, luz e momentos especiais de autocuidado! Preparamos um presente especial para o seu mês de aniversário: venha comemorar cuidando de você! ✨',
            'public_confirmation': 'Olá! Acabei de realizar um agendamento online na {clinica}:\n\n✨ *Cliente:* {cliente}\n💆‍♀️ *Tratamento:* {procedimento}\n📅 *Data:* {data} às {horario}\n💰 *Valor:* {valor}\n\nPoderia me confirmar?'
        }
    }


def get_settings(db: sqlite3.Connection) -> Dict[str, Any]:
    row = db.execute('SELECT value FROM settings WHERE id=1').fetchone()
    base = get_default_settings()
    if row:
        try:
            stored = json.loads(row[0])
            if isinstance(stored, dict):
                for k, v in stored.items():
                    if k in base and isinstance(base[k], dict) and isinstance(v, dict):
                        base[k].update(v)
                    else:
                        base[k] = v
        except Exception:
            pass
    return base


def update_settings(db: sqlite3.Connection, settings_dict: Dict[str, Any]) -> None:
    db.execute('UPDATE settings SET value=? WHERE id=1', (json.dumps(settings_dict),))


def appointment_procedure_ids(db, appointment):
    stored = json.loads(appointment['procedure_ids'])
    if stored:
        return stored
    # Compatibilidade: nomes legados só são vinculados quando há uma correspondência única.
    result = [appointment['procedure_id']]
    for name in appointment['procedure_name'].split(', '):
        matches = db.execute('SELECT id FROM procedures WHERE name=?', (name,)).fetchall()
        if len(matches) == 1 and matches[0]['id'] not in result:
            result.append(matches[0]['id'])
    return result


def get_all_clinic_data(db: sqlite3.Connection, procedures_photos_func) -> Dict[str, Any]:
    client_list = rows(db, 'SELECT * FROM clients ORDER BY name')
    packages_list = rows(db, 'SELECT * FROM packages ORDER BY name')
    client_pkgs = rows(db, '''
        SELECT cp.*, p.name as package_name, c.name as client_name 
        FROM client_packages cp
        JOIN packages p ON cp.package_id = p.id
        JOIN clients c ON cp.client_id = c.id
        ORDER BY cp.purchased_at DESC
    ''')
    payments_list = rows(db, '''
        SELECT p.*, c.name as client_name
        FROM payments p
        JOIN clients c ON p.client_id = c.id
        ORDER BY p.paid_at DESC
    ''')
    expenses_list = rows(db, 'SELECT * FROM expenses ORDER BY due_date DESC')
    from services.testimonial_service import testimonials_with_photos
    testimonials_list = testimonials_with_photos(db)
    
    appointments = rows(db, 'SELECT * FROM appointments ORDER BY start')
    for appointment in appointments:
        appointment['procedure_ids'] = appointment_procedure_ids(db, appointment)
    return {
        'clients': client_list,
        'procedures': procedures_photos_func(db),
        'appointments': appointments,
        'blocks': rows(db, 'SELECT * FROM blocks ORDER BY start'),
        'settings': get_settings(db),
        'packages': packages_list,
        'client_packages': client_pkgs,
        'payments': payments_list,
        'expenses': expenses_list,
        'testimonials': testimonials_list
    }
