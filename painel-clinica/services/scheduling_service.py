from datetime import datetime, timedelta
import json
from core.exceptions import Invalid
from core.validators import string, normalize_phone, stamp
from db.repositories import rows, find_client_by_phone, get_settings


def get_day_schedule(config: dict, weekday: int) -> dict:
    """Retorna o expediente do dia.

    Tanto no horário geral quanto no personalizado, `end` representa o
    último horário de início de atendimento permitido (inclusivo). Exemplo:
    se o fim é 18:00, a cliente pode agendar um procedimento começando às 18:00.
    """
    day_schedules = config.get('day_schedules') or {}
    day_conf = day_schedules.get(str(weekday)) or day_schedules.get(weekday)
    if isinstance(day_conf, dict) and day_conf.get('start') and day_conf.get('end'):
        return {
            'start': day_conf['start'],
            'end': day_conf['end'],
            'break_start': day_conf.get('break_start', ''),
            'break_end': day_conf.get('break_end', ''),
            'breaks': day_conf.get('breaks', [{'start': day_conf.get('break_start'), 'end': day_conf.get('break_end')}] if day_conf.get('break_start') and day_conf.get('break_end') else []),
            'custom': True
        }
    return {
        'start': config['start'],
        'end': config['end'],
        'break_start': config.get('break_start', ''),
        'break_end': config.get('break_end', ''),
        'breaks': [{'start': config['break_start'], 'end': config['break_end']}] if config.get('break_start') and config.get('break_end') else [],
        'custom': False
    }


def available(db, start: str, end: str, excluded: int = 0):
    config = get_settings(db)
    a, b = stamp(start), stamp(end)
    if a.date() != b.date() or a.weekday() not in config['days']:
        raise Invalid('O atendimento está fora dos dias de funcionamento.')
    sched = get_day_schedule(config, a.weekday())
    start_hm, end_hm = a.strftime('%H:%M'), b.strftime('%H:%M')
    if start_hm < sched['start']:
        raise Invalid('O atendimento está fora do expediente.')
    if start_hm > sched['end']:
        raise Invalid('O início do atendimento ultrapassa o último horário permitido.')
    if any(start_hm < pause['end'] and end_hm > pause['start'] for pause in sched['breaks']):
        raise Invalid('O atendimento coincide com a pausa.')
    # O início e o término fazem parte do intervalo reservado.
    if db.execute("SELECT 1 FROM appointments WHERE id<>? AND status<>'cancelado' AND start<=? AND end>=?", (excluded, end, start)).fetchone():
        raise Invalid('Já existe um atendimento nesse intervalo. Escolha outro horário.')
    if db.execute('SELECT 1 FROM blocks WHERE start<? AND end>?', (end, start)).fetchone():
        raise Invalid('Esse intervalo está bloqueado.')


def get_available_slots(db, date_str: str, duration_minutes: int):
    try:
        target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
    except (TypeError, ValueError):
        raise Invalid('Data inválida. Use o formato AAAA-MM-DD.')
    
    if duration_minutes <= 0 or duration_minutes > 720:
        raise Invalid('Duração inválida.')
    
    config = get_settings(db)
    if target_date.weekday() not in config['days']:
        return {'slots': [], 'reserved_slots': []}

    # Se a data for anterior ao dia de hoje, não há horários disponíveis
    now = datetime.now()
    if target_date < now.date():
        return {'slots': [], 'reserved_slots': []}

    sched = get_day_schedule(config, target_date.weekday())
    day_start = datetime.combine(target_date, datetime.strptime(sched['start'], '%H:%M').time())
    day_end = datetime.combine(target_date, datetime.strptime(sched['end'], '%H:%M').time())
    break_start = datetime.combine(target_date, datetime.strptime(sched['break_start'], '%H:%M').time()) if sched.get('break_start') else None
    break_end = datetime.combine(target_date, datetime.strptime(sched['break_end'], '%H:%M').time()) if sched.get('break_end') else None

    # Obter agendamentos e bloqueios do dia
    day_prefix = target_date.strftime('%Y-%m-%d')
    appts = rows(db, f"SELECT start, end FROM appointments WHERE status<>'cancelado' AND start LIKE '{day_prefix}%'")
    blocks = rows(db, f"SELECT start, end FROM blocks WHERE start LIKE '{day_prefix}%' OR end LIKE '{day_prefix}%'")

    slots = []
    reserved_slots = []
    current = day_start
    step = timedelta(minutes=15)
    slot_delta = timedelta(minutes=duration_minutes)

    while current <= day_end:
        slot_start = current
        slot_end = current + slot_delta
        if slot_end.date() != target_date:
            break
        
        # Se for no dia de hoje, precisa ser no mínimo 30 minutos a partir de agora
        if target_date == now.date() and slot_start <= now + timedelta(minutes=30):
            current += step
            continue

        conflict = False
        reserved = False
        if any(slot_start.strftime('%H:%M') < pause['end'] and slot_end.strftime('%H:%M') > pause['start'] for pause in sched['breaks']):
            conflict = True

        if not conflict:
            s_str = slot_start.strftime('%Y-%m-%dT%H:%M')
            e_str = slot_end.strftime('%Y-%m-%dT%H:%M')
            for a in appts:
                if a['start'] <= e_str and a['end'] >= s_str:
                    conflict = True
                    reserved = True
                    break
        
        if not conflict:
            s_str = slot_start.strftime('%Y-%m-%dT%H:%M')
            e_str = slot_end.strftime('%Y-%m-%dT%H:%M')
            for b in blocks:
                if b['start'] < e_str and b['end'] > s_str:
                    conflict = True
                    break

        if reserved:
            reserved_slots.append(slot_start.strftime('%H:%M'))
        elif not conflict:
            slots.append(slot_start.strftime('%H:%M'))
        
        current += step

    return {'slots': slots, 'reserved_slots': reserved_slots}


def create_public_appointment(db, data: dict):
    client_name = string(data, 'name', 1, 100)
    client_phone = normalize_phone(data.get('phone'))
    proc_ids = data.get('procedure_ids')
    if not isinstance(proc_ids, list) or not proc_ids or any(type(pid) is not int or pid <= 0 for pid in proc_ids):
        raise Invalid('Selecione ao menos um procedimento válido.')
    
    selected_procedures = []
    for pid in proc_ids:
        p = db.execute('SELECT * FROM procedures WHERE id=? AND active=1 AND deleted=0', (pid,)).fetchone()
        if not p:
            raise Invalid('Um dos procedimentos selecionados não está disponível.')
        selected_procedures.append(p)
    
    start = string(data, 'start', 16, 16)
    total_duration = sum(p['duration'] for p in selected_procedures)
    total_price = sum(p['promo_price'] if ('promo_price' in p.keys() and p['promo_price'] > 0) else p['price'] for p in selected_procedures)
    procedure_names = ', '.join([p['name'] for p in selected_procedures])
    primary_proc_id = proc_ids[0]
    end = (stamp(start) + timedelta(minutes=total_duration)).strftime('%Y-%m-%dT%H:%M')

    birth_date = string(data, 'birth_date', 0, 10)
    if birth_date:
        try:
            if len(birth_date) == 10:
                datetime.strptime(birth_date, '%Y-%m-%d')
            elif len(birth_date) == 5:
                datetime.strptime(birth_date, '%m-%d')
            else:
                raise ValueError()
        except ValueError:
            raise Invalid('Data de nascimento inválida (use AAAA-MM-DD ou DD/MM).')

    # Verificar disponibilidade rigorosamente
    available(db, start, end)

    # Localizar ou criar cliente por telefone
    existing_client = find_client_by_phone(db, client_phone)
    if existing_client:
        client_id = existing_client['id']
        updates = []
        params = []
        if existing_client['phone'] != client_phone:
            updates.append('phone=?')
            params.append(client_phone)
        if birth_date and (not existing_client['birth_date'] or existing_client['birth_date'] != birth_date):
            updates.append('birth_date=?')
            params.append(birth_date)
        if updates:
            params.append(client_id)
            db.execute(f"UPDATE clients SET {', '.join(updates)} WHERE id=?", tuple(params))
    else:
        client_id = db.execute('INSERT INTO clients(name,phone,notes,birth_date) VALUES(?,?,?,?)',
                               (client_name, client_phone, 'Cadastrada via Agendamento Online', birth_date)).lastrowid

    notes = string(data, 'notes', 0, 1000)
    full_notes = f"[Agendamento Online] {notes}".strip()
    appt_id = db.execute('''
        INSERT INTO appointments(client_id,procedure_id,procedure_name,start,end,duration,price,status,received,notes)
        VALUES(?,?,?,?,?,?,?,?,?,?)
    ''', (client_id, primary_proc_id, procedure_names, start, end, total_duration, total_price, 'agendado', 0, full_notes)).lastrowid

    return {
        'ok': True,
        'appointment_id': appt_id,
        'start': start,
        'end': end,
        'duration': total_duration,
        'price': total_price
    }
