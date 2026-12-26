import json
from services.testimonial_service import testimonials_with_photos, create_testimonial, serve_testimonial_photo
from datetime import datetime, timedelta
from urllib.parse import parse_qs, quote_plus
from core.exceptions import Invalid
from core.validators import string, number, normalize_phone, normalize_instagram, stamp, clock, format_phone
from db.repositories import rows, find_client_by_phone, get_owner, get_settings, update_settings, get_all_clinic_data, appointment_procedure_ids
from services.appointment_completion_service import complete_appointment
from services.payment_cost_service import payment_cost, validate_card_fees
from services.settings_validation import validate_breaks, pix_key, structured_address
from services.auth_service import (
    is_authenticated, get_session_info, handle_setup, handle_login, handle_logout,
    create_recovery_code, recover_password, change_password
)
from services.scheduling_service import (
    VALID_CATEGORIES, available, get_available_slots, create_public_appointment,
    lookup_public_appointments, reschedule_public_appointment
)
from services.procedure_service import (
    procedures_with_photos, save_procedure_photos, get_procedure_photo
)


def get_maps_urls(address: str, maps_url: str = '') -> tuple[str, str]:
    address = (address or '').strip()
    maps_url = (maps_url or '').strip()
    embed_url = ''
    directions_url = ''

    if maps_url:
        directions_url = maps_url
        if 'output=embed' in maps_url or '/embed' in maps_url:
            embed_url = maps_url
        elif address:
            embed_url = f"https://maps.google.com/maps?q={quote_plus(address)}&t=&z=15&ie=UTF8&iwloc=&output=embed"
        else:
            embed_url = f"https://maps.google.com/maps?q={quote_plus(maps_url)}&t=&z=15&ie=UTF8&iwloc=&output=embed"
    elif address:
        embed_url = f"https://maps.google.com/maps?q={quote_plus(address)}&t=&z=15&ie=UTF8&iwloc=&output=embed"
        directions_url = f"https://www.google.com/maps/search/?api=1&query={quote_plus(address)}"

    return embed_url, directions_url


def handle_get(handler, parsed_url, db, token: str):
    path = parsed_url.path

    if path == '/api/session':
        handler.json_response(200, get_session_info(db, token))
        return

    # Endpoints Públicos
    if path == '/api/public/info':
        owner = get_owner(db)
        settings = get_settings(db)
        profile = settings.get('profile', {})
        clinic_name = profile.get('name') or profile.get('clinic_name') or 'Doutoras da Beleza'

        enriched_profile = dict(profile)
        addr = enriched_profile.get('address', '')
        m_url = enriched_profile.get('maps_url', '')
        embed_url, directions_url = get_maps_urls(addr, m_url)
        enriched_profile['maps_embed_url'] = embed_url
        enriched_profile['maps_directions_url'] = directions_url

        phone_val = enriched_profile.get('phone', '')
        fmt_phone = format_phone(phone_val)
        enriched_profile['formatted_phone'] = fmt_phone

        public_settings = dict(settings)
        public_settings.pop('card_fees', None)
        public_settings['profile'] = enriched_profile

        handler.json_response(200, {
            'clinic_name': clinic_name,
            'professional_name': owner['name'] if owner else 'Profissional',
            'phone': phone_val,
            'formatted_phone': fmt_phone,
            'settings': public_settings
        })
        return

    if path == '/api/public/procedures':
        procedures = rows(db, 'SELECT id,name,description,duration,price,is_featured,promo_price,category,blocks_other_areas FROM procedures WHERE active=1 AND deleted=0 ORDER BY is_featured DESC, name ASC')
        photos = rows(db, 'SELECT id,procedure_id,name,position FROM procedure_photos ORDER BY position,id')
        for proc in procedures:
            proc_photos = [
                dict(id=photo['id'], name=photo['name'], url=f"/api/public/procedure-photos/{photo['id']}")
                for photo in photos if photo['procedure_id'] == proc['id']
            ]
            proc['photos'] = proc_photos
            proc['photo_url'] = proc_photos[0]['url'] if proc_photos else None
        packages = rows(db, '''
            SELECT pk.id, pk.name, pk.total_sessions, pk.price, pk.procedure_id, pk.notes,
                   p.name AS procedure_name, p.category AS procedure_category
            FROM packages pk
            LEFT JOIN procedures p ON p.id = pk.procedure_id
            WHERE pk.active=1
            ORDER BY pk.name ASC
        ''')
        handler.json_response(200, {'procedures': procedures, 'packages': packages})
        return

    if path == '/api/public/available-slots':
        query = parse_qs(parsed_url.query)
        date_val = query.get('date', [''])[0]
        dur_val = int(query.get('duration', ['60'])[0])
        raw_proc_ids = query.get('procedure_ids', query.get('procs', ['']))[0]
        proc_ids = None
        if raw_proc_ids:
            parsed_ids = [int(x) for x in raw_proc_ids.split(',') if x.strip().isdigit() and int(x) > 0]
            if parsed_ids:
                proc_ids = parsed_ids
        raw_excl = query.get('exclude_appointment_id', ['0'])[0]
        excluded_id = int(raw_excl) if raw_excl.isdigit() else 0
        try:
            availability = get_available_slots(db, date_val, dur_val, proc_ids=proc_ids, excluded=excluded_id)
            handler.json_response(200, {
                'date': date_val,
                'duration': dur_val,
                'slots': availability['slots'],
                'reserved_slots': availability['reserved_slots']
            })
        except Invalid as err:
            handler.json_response(400, {'error': str(err)})
        return

    if path == '/api/public/testimonials':
        handler.json_response(200, {'testimonials': testimonials_with_photos(db, public=True)})
        return

    if path.startswith('/api/public/testimonial-photos/'):
        serve_testimonial_photo(handler, db, path.removeprefix('/api/public/testimonial-photos/'), public=True)
        return

    if path.startswith('/api/public/procedure-photos/'):
        photo_id = path.removeprefix('/api/public/procedure-photos/')
        photo = None
        if photo_id.isascii() and photo_id.isdigit() and len(photo_id) <= 10:
            photo = db.execute('''SELECT ph.mime,ph.content FROM procedure_photos ph
                JOIN procedures p ON p.id=ph.procedure_id
                WHERE ph.id=? AND p.active=1 AND p.deleted=0''', (int(photo_id),)).fetchone()
        if not photo:
            handler.json_response(404, {'error': 'Foto não encontrada.'})
        else:
            handler.send_response(200)
            handler.send_header('Content-Type', photo['mime'])
            handler.send_header('Content-Length', str(len(photo['content'])))
            handler.send_header('Cache-Control', 'no-store')
            handler.send_header('X-Content-Type-Options', 'nosniff')
            handler.send_header('Access-Control-Allow-Origin', '*')
            handler.end_headers()
            handler.wfile.write(photo['content'])
        return

    # Rotas Privadas (exigem autenticação)
    if not is_authenticated(db, token):
        handler.json_response(401, {'error': 'Entre novamente para continuar.'})
        return

    if path == '/api/testimonials':
        items = testimonials_with_photos(db)
        handler.json_response(200, {'testimonials': items})
        return

    if path.startswith('/api/testimonial-photos/'):
        serve_testimonial_photo(handler, db, path.removeprefix('/api/testimonial-photos/'))
        return

    if path == '/api/data':
        handler.json_response(200, get_all_clinic_data(db, procedures_with_photos))
        return

    if path.startswith('/api/procedure-photos/'):
        photo_id = path.removeprefix('/api/procedure-photos/')
        photo = get_procedure_photo(db, photo_id)
        if not photo:
            handler.json_response(404, {'error': 'Foto não encontrada.'})
        else:
            handler.send_response(200)
            handler.send_header('Content-Type', photo['mime'])
            handler.send_header('Content-Length', str(len(photo['content'])))
            handler.send_header('Cache-Control', 'no-store')
            handler.send_header('X-Content-Type-Options', 'nosniff')
            handler.send_header('Access-Control-Allow-Origin', '*')
            handler.end_headers()
            handler.wfile.write(photo['content'])
        return

    handler.json_response(404, {'error': 'Endereço não encontrado.'})


def handle_post(handler, path: str, data: dict, db, token: str, client_address: str):
    db.execute('BEGIN IMMEDIATE')

    if path in ('/api/setup', '/api/login'):
        if path == '/api/setup':
            token_val, cookie = handle_setup(db, data, client_address)
            db.commit()
            handler.json_response(200, {'ok': True}, cookie)
            return
        else:
            ok, token_or_code, msg_or_cookie = handle_login(db, data, client_address)
            if not ok:
                if token_or_code == 'locked':
                    handler.json_response(429, {'error': msg_or_cookie})
                else:
                    handler.json_response(401, {'error': msg_or_cookie})
                return
            db.commit()
            handler.json_response(200, {'ok': True}, msg_or_cookie)
            return

    if path == '/api/password/recover':
        ok, message = recover_password(db, data, client_address)
        db.commit()
        handler.json_response(200 if ok else 400, {'ok': True} if ok else {'error': message})
        return

    if path == '/api/public/appointments':
        result = create_public_appointment(db, data)
        db.commit()
        handler.json_response(200, result)
        return

    if path == '/api/public/appointments/lookup':
        result = lookup_public_appointments(db, data)
        db.commit()
        handler.json_response(200, result)
        return

    if path == '/api/public/appointments/reschedule':
        result = reschedule_public_appointment(db, data)
        db.commit()
        handler.json_response(200, result)
        return

    if path == '/api/public/testimonials':
        create_testimonial(db, data)
        db.commit()
        handler.json_response(200, {'ok': True, 'message': 'Obrigado por sua avaliação! Ela será publicada após validação da clínica.'})
        return

    if not is_authenticated(db, token):
        handler.json_response(401, {'error': 'Entre novamente para continuar.'})
        return

    if path == '/api/password/recovery-code':
        code = create_recovery_code(db, data)
        db.commit()
        handler.json_response(200, {'code': code})
        return

    if path == '/api/password/change':
        change_password(db, data)
        db.commit()
        handler.json_response(200, {'ok': True}, 'session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
        return

    if path == '/api/logout':
        cookie = handle_logout(db, token)
        db.commit()
        handler.json_response(200, {'ok': True}, cookie)
        return

    ident = data.get('id', 0)
    if isinstance(ident, bool) or not isinstance(ident, int) or ident < 0:
        raise Invalid('Identificador inválido.')

    if path == '/api/clients':
        name, phone, notes = string(data, 'name', 1, 100), normalize_phone(data.get('phone')), string(data, 'notes', 0, 1000)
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
        if ident:
            if not db.execute('SELECT 1 FROM clients WHERE id=?', (ident,)).fetchone():
                raise Invalid('Cliente não encontrada.')
            if find_client_by_phone(db, phone, ident):
                raise Invalid('Já existe uma cliente cadastrada com este telefone.')
            db.execute('UPDATE clients SET name=?,phone=?,notes=?,birth_date=? WHERE id=?', (name, phone, notes, birth_date, ident))
        else:
            if find_client_by_phone(db, phone):
                raise Invalid('Já existe uma cliente cadastrada com este telefone.')
            db.execute('INSERT INTO clients(name,phone,notes,birth_date) VALUES(?,?,?,?)', (name, phone, notes, birth_date))

    elif path == '/api/clients/delete':
        if not ident or not db.execute('SELECT 1 FROM clients WHERE id=?', (ident,)).fetchone():
            raise Invalid('Cliente não encontrada.')
        for table in ('appointments', 'payments', 'client_packages'):
            if db.execute(f'SELECT 1 FROM {table} WHERE client_id=? LIMIT 1', (ident,)).fetchone():
                raise Invalid('Esta cliente possui atendimentos, pagamentos ou pacotes. Preserve o cadastro para manter o histórico.')
        db.execute('DELETE FROM clients WHERE id=?', (ident,))

    elif path == '/api/procedures':
        name, description = string(data, 'name', 1, 100), string(data, 'description', 0, 1000)
        duration, price, active = number(data, 'duration', 1, 720), number(data, 'price', 0, 100000000), number(data, 'active', 0, 1)
        return_days = number(data, 'return_days', 0, 365) if 'return_days' in data else 0
        is_featured = number(data, 'is_featured', 0, 1) if 'is_featured' in data else 0
        promo_price = number(data, 'promo_price', 0, 100000000) if 'promo_price' in data else 0
        category = string(data, 'category', 1, 30).lower() if 'category' in data and data.get('category') is not None else 'estetica'
        if category not in VALID_CATEGORIES:
            raise Invalid('Categoria de procedimento inválida.')
        raw_blocks = number(data, 'blocks_other_areas', 0, 1) if 'blocks_other_areas' in data else 0
        blocks_other_areas = raw_blocks if category == 'estetica' else 0
        if ident:
            if not db.execute('SELECT 1 FROM procedures WHERE id=?', (ident,)).fetchone():
                raise Invalid('Procedimento não encontrado.')
            db.execute('UPDATE procedures SET name=?,description=?,duration=?,price=?,active=?,return_days=?,is_featured=?,promo_price=?,category=?,blocks_other_areas=? WHERE id=?',
                       (name, description, duration, price, active, return_days, is_featured, promo_price, category, blocks_other_areas, ident))
        else:
            ident = db.execute('INSERT INTO procedures(name,description,duration,price,active,return_days,is_featured,promo_price,category,blocks_other_areas) VALUES(?,?,?,?,?,?,?,?,?,?)',
                               (name, description, duration, price, active, return_days, is_featured, promo_price, category, blocks_other_areas)).lastrowid
        if 'photos' in data:
            save_procedure_photos(db, ident, data['photos'])

    elif path == '/api/procedures/delete':
        if not ident or not db.execute('SELECT 1 FROM procedures WHERE id=?', (ident,)).fetchone():
            raise Invalid('Procedimento não encontrado.')
        if db.execute('SELECT 1 FROM packages WHERE procedure_id=? LIMIT 1', (ident,)).fetchone():
            raise Invalid('Este procedimento está vinculado a um pacote. Remova esse vínculo antes de excluí-lo.')
        appointments = [item for item in db.execute('SELECT * FROM appointments').fetchall() if ident in appointment_procedure_ids(db, item)]
        if any(item['status'] != 'cancelado' for item in appointments):
            raise Invalid('Este procedimento tem atendimentos não cancelados. Cancele-os para poder excluí-lo sem apagar o histórico.')
        db.execute('DELETE FROM procedure_photos WHERE procedure_id=?', (ident,))
        if appointments:
            db.execute('UPDATE procedures SET deleted=1,active=0 WHERE id=?', (ident,))
        else:
            db.execute('DELETE FROM procedures WHERE id=?', (ident,))

    elif path == '/api/appointments/complete':
        complete_appointment(db, data, ident)

    elif path == '/api/appointments/reactivate':
        if not ident:
            raise Invalid('Agendamento não encontrado.')
        appt = db.execute('SELECT * FROM appointments WHERE id=?', (ident,)).fetchone()
        if not appt:
            raise Invalid('Agendamento não encontrado.')
        if appt['status'] != 'cancelado':
            raise Invalid('Apenas agendamentos cancelados podem ser reativados.')
        appt_proc_ids = appointment_procedure_ids(db, appt)
        available(db, appt['start'], appt['end'], excluded=ident, proc_ids=appt_proc_ids)
        db.execute("UPDATE appointments SET status='agendado' WHERE id=?", (ident,))

    elif path == '/api/appointments/reschedule-and-create':
        existing_id = number(data, 'existing_id', 1, 1000000000)
        existing_start = string(data, 'existing_start', 16, 16)
        new_data = data.get('new_appointment')
        if not isinstance(new_data, dict):
            raise Invalid('Dados do novo agendamento inválidos.')

        existing = db.execute('SELECT * FROM appointments WHERE id=?', (existing_id,)).fetchone()
        if not existing or existing['status'] != 'agendado':
            raise Invalid('O atendimento existente não está mais agendado.')

        existing_proc_ids = appointment_procedure_ids(db, existing)
        existing_end = (stamp(existing_start) + timedelta(minutes=existing['duration'])).strftime('%Y-%m-%dT%H:%M')
        available(db, existing_start, existing_end, excluded=existing_id, proc_ids=existing_proc_ids)
        db.execute('UPDATE appointments SET start=?, end=? WHERE id=?', (existing_start, existing_end, existing_id))

        new_client_id = number(new_data, 'client_id', 1, 1000000000)
        if not db.execute('SELECT 1 FROM clients WHERE id=?', (new_client_id,)).fetchone():
            raise Invalid('Selecione uma cliente cadastrada.')
        new_proc_ids = new_data.get('procedure_ids')
        if not isinstance(new_proc_ids, list) or not new_proc_ids or any(type(pid) is not int or pid <= 0 for pid in new_proc_ids) or len(set(new_proc_ids)) != len(new_proc_ids):
            raise Invalid('Selecione pelo menos um procedimento válido.')
        selected_procedures = []
        for pid in new_proc_ids:
            p = db.execute('SELECT * FROM procedures WHERE id=? AND active=1 AND deleted=0', (pid,)).fetchone()
            if not p:
                raise Invalid('Selecione apenas procedimentos ativos.')
            selected_procedures.append(p)
        new_start = string(new_data, 'start', 16, 16)
        new_duration = sum(p['duration'] for p in selected_procedures)
        new_end = (stamp(new_start) + timedelta(minutes=new_duration)).strftime('%Y-%m-%dT%H:%M')
        new_price = number(new_data, 'price', 0, 100000000)
        new_notes = string(new_data, 'notes', 0, 1000)
        available(db, new_start, new_end, excluded=0, proc_ids=new_proc_ids)
        new_names = ', '.join([p['name'] for p in selected_procedures])
        new_id = db.execute(
            'INSERT INTO appointments(client_id,procedure_id,procedure_name,procedure_ids,start,end,duration,price,status,received,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
            (new_client_id, new_proc_ids[0], new_names, json.dumps(new_proc_ids), new_start, new_end, new_duration, new_price, 'agendado', 0, new_notes)
        ).lastrowid
        db.commit()
        handler.json_response(200, {'ok': True, 'existing_id': existing_id, 'new_id': new_id})
        return

    elif path == '/api/appointments':
        client_id = number(data, 'client_id', 1, 1000000000)
        if not db.execute('SELECT 1 FROM clients WHERE id=?', (client_id,)).fetchone():
            raise Invalid('Selecione uma cliente cadastrada.')
        previous = db.execute('SELECT * FROM appointments WHERE id=?', (ident,)).fetchone() if ident else None
        if ident and not previous:
            raise Invalid('Agendamento não encontrado.')
        if previous and previous['client_id'] != client_id:
            raise Invalid('O cliente do atendimento não pode ser alterado. Edite seu cadastro na tela de clientes.')
        
        proc_ids = data.get('procedure_ids')
        if proc_ids is not None:
            if not isinstance(proc_ids, list) or not proc_ids or any(type(pid) is not int or pid <= 0 for pid in proc_ids) or len(set(proc_ids)) != len(proc_ids):
                raise Invalid('Selecione pelo menos um procedimento válido.')
        else:
            proc_id = number(data, 'procedure_id', 1, 1000000000)
            proc_ids = [proc_id]
        
        previous_proc_ids = appointment_procedure_ids(db, previous) if previous else []
        selected_procedures = []
        for pid in proc_ids:
            p = db.execute('SELECT * FROM procedures WHERE id=?', (pid,)).fetchone()
            if not p or ((not p['active'] or p['deleted']) and pid not in previous_proc_ids):
                raise Invalid('Selecione apenas procedimentos ativos.')
            selected_procedures.append(p)
        
        primary_procedure_id = proc_ids[0]
        procedure_names = ', '.join([p['name'] for p in selected_procedures])
        total_default_duration = sum(p['duration'] for p in selected_procedures)

        status = string(data, 'status', 1, 20)
        if status not in ('agendado', 'concluido', 'cancelado'):
            raise Invalid('Situação inválida.')
        start = string(data, 'start', 16, 16)
        same_procedures = previous and set(previous_proc_ids) == set(proc_ids)
        duration = previous['duration'] if same_procedures else total_default_duration
        procedure_name = previous['procedure_name'] if same_procedures else procedure_names
        end = (stamp(start) + timedelta(minutes=duration)).strftime('%Y-%m-%dT%H:%M')
        price, received = number(data, 'price', 0, 100000000), number(data, 'received', 0, 100000000)
        if received > price:
            raise Invalid('O valor recebido não pode superar o valor do atendimento.')
        if status == 'cancelado' and received:
            raise Invalid('Ajuste o valor recebido para zero antes de cancelar.')
        
        # Abatimento de pacote
        client_package_id = data.get('client_package_id')
        if client_package_id:
            client_package_id = number(data, 'client_package_id', 1, 1000000000)
            cpkg = db.execute('SELECT * FROM client_packages WHERE id=? AND client_id=?', (client_package_id, client_id)).fetchone()
            if not cpkg:
                raise Invalid('Pacote da cliente não encontrado.')
            if status == 'concluido' and (not previous or previous['status'] != 'concluido'):
                if cpkg['used_sessions'] >= cpkg['total_sessions']:
                    raise Invalid('Este pacote já consumiu todas as sessões.')
                db.execute('UPDATE client_packages SET used_sessions=used_sessions+1 WHERE id=?', (client_package_id,))
            elif previous and previous['status'] == 'concluido' and status != 'concluido':
                db.execute('UPDATE client_packages SET used_sessions=MAX(0, used_sessions-1) WHERE id=?', (client_package_id,))

        changed_slot = not previous or previous['start'] != start or previous['end'] != end or previous['status'] == 'cancelado' or not same_procedures
        if status != 'cancelado' and changed_slot:
            available(db, start, end, ident, proc_ids=proc_ids)
        values = (client_id, primary_procedure_id, procedure_name, start, end, duration, price, status, received, string(data, 'notes', 0, 1000))
        if ident:
            db.execute('UPDATE appointments SET client_id=?,procedure_id=?,procedure_name=?,start=?,end=?,duration=?,price=?,status=?,received=?,notes=? WHERE id=?', values + (ident,))
        else:
            ident = db.execute('INSERT INTO appointments(client_id,procedure_id,procedure_name,start,end,duration,price,status,received,notes) VALUES(?,?,?,?,?,?,?,?,?,?)', values).lastrowid
        db.execute('UPDATE appointments SET procedure_ids=? WHERE id=?', (json.dumps(proc_ids), ident))

    elif path == '/api/payments':
        previous = db.execute('SELECT * FROM payments WHERE id=?', (ident,)).fetchone() if ident else None
        if ident and not previous:
            raise Invalid('Recebimento não encontrado.')
        client_id = number(data, 'client_id', 1, 1000000000)
        if not db.execute('SELECT id FROM clients WHERE id=?', (client_id,)).fetchone():
            raise Invalid('Cliente não encontrada.')
        amount = number(data, 'amount', 1, 100000000)
        method = string(data, 'method', 1, 20)
        if method not in ('pix', 'credito', 'debito', 'dinheiro', 'outro'):
            raise Invalid('Forma de pagamento inválida.')
        installments = number(data, 'installments', 1, 24) if method == 'credito' else 1
        paid_at = string(data, 'paid_at', 10, 16)
        try:
            datetime.fromisoformat(paid_at)
        except ValueError:
            raise Invalid('Data de pagamento inválida.')
        notes = string(data, 'notes', 0, 500)
        appt_id = data.get('appointment_id')
        adjustments = {}
        if previous and previous['appointment_id']:
            adjustments[previous['appointment_id']] = -previous['amount']
        if appt_id:
            appt_id = number(data, 'appointment_id', 1, 1000000000)
            appt = db.execute('SELECT * FROM appointments WHERE id=?', (appt_id,)).fetchone()
            if not appt:
                raise Invalid('Atendimento não encontrado.')
            if appt['client_id'] != client_id:
                raise Invalid('O atendimento não pertence à cliente selecionada.')
            adjustments[appt_id] = adjustments.get(appt_id, 0) + amount
        else:
            appt_id = None
        for appointment_id, delta in adjustments.items():
            appt = db.execute('SELECT * FROM appointments WHERE id=?', (appointment_id,)).fetchone()
            if not appt:
                raise Invalid('Atendimento não encontrado.')
            new_received = appt['received'] + delta
            if new_received < 0:
                raise Invalid('O valor recebido do atendimento é inconsistente com o lançamento.')
            if delta > 0 and new_received > appt['price']:
                raise Invalid('O pagamento registrado excede o valor restante do atendimento.')
            db.execute('UPDATE appointments SET received=? WHERE id=?', (new_received, appointment_id))
        unchanged_payment = previous and (amount, method, installments) == (previous['amount'], previous['method'], previous['installments'])
        fee = previous['fee_amount'] if unchanged_payment else payment_cost(db, amount, method, installments)
        values = (appt_id, client_id, amount, method, installments, paid_at, notes, fee)
        if ident:
            db.execute('UPDATE payments SET appointment_id=?,client_id=?,amount=?,method=?,installments=?,paid_at=?,notes=?,fee_amount=? WHERE id=?', values + (ident,))
        else:
            db.execute('INSERT INTO payments(appointment_id,client_id,amount,method,installments,paid_at,notes,fee_amount) VALUES(?,?,?,?,?,?,?,?)', values)

    elif path == '/api/expenses':
        desc = string(data, 'description', 1, 200)
        category = string(data, 'category', 1, 50)
        amount = number(data, 'amount', 1, 100000000)
        due_date = string(data, 'due_date', 10, 10)
        paid_at = string(data, 'paid_at', 0, 16)
        if ident:
            if not db.execute('SELECT id FROM expenses WHERE id=?', (ident,)).fetchone():
                raise Invalid('Despesa não encontrada.')
            db.execute('UPDATE expenses SET description=?,category=?,amount=?,due_date=?,paid_at=? WHERE id=?',
                       (desc, category, amount, due_date, paid_at, ident))
        else:
            db.execute('INSERT INTO expenses(description,category,amount,due_date,paid_at) VALUES(?,?,?,?,?)',
                       (desc, category, amount, due_date, paid_at))

    elif path == '/api/expenses/delete':
        db.execute('DELETE FROM expenses WHERE id=?', (ident,))

    elif path == '/api/packages':
        name = string(data, 'name', 1, 100)
        total_sessions = number(data, 'total_sessions', 1, 100)
        price = number(data, 'price', 0, 100000000)
        active = number(data, 'active', 0, 1)
        proc_id = data.get('procedure_id')
        if proc_id:
            proc_id = number(data, 'procedure_id', 1, 1000000000)
        if ident:
            db.execute('UPDATE packages SET name=?,total_sessions=?,price=?,procedure_id=?,notes=?,active=? WHERE id=?',
                       (name, total_sessions, price, proc_id, string(data, 'notes', 0, 500), active, ident))
        else:
            db.execute('INSERT INTO packages(name,total_sessions,price,procedure_id,notes,active) VALUES(?,?,?,?,?,?)',
                       (name, total_sessions, price, proc_id, string(data, 'notes', 0, 500), active))

    elif path == '/api/client-packages':
        client_id = number(data, 'client_id', 1, 1000000000)
        package_id = number(data, 'package_id', 1, 1000000000)
        pkg = db.execute('SELECT * FROM packages WHERE id=?', (package_id,)).fetchone()
        if not pkg:
            raise Invalid('Pacote não encontrado.')
        total_sessions = pkg['total_sessions']
        paid = number(data, 'paid', 0, 100000000)
        purchased_at = string(data, 'purchased_at', 10, 10)
        db.execute('''
            INSERT INTO client_packages(client_id,package_id,total_sessions,used_sessions,paid,purchased_at,notes)
            VALUES(?,?,?,?,?,?,?)
        ''', (client_id, package_id, total_sessions, 0, paid, purchased_at, string(data, 'notes', 0, 500)))

    elif path == '/api/settings':
        current = get_settings(db)
        if 'days' in data:
            days = data.get('days')
            if not isinstance(days, list) or not days or any(type(day) is not int or day not in range(7) for day in days):
                raise Invalid('Selecione pelo menos um dia de funcionamento.')
            start, end = clock(data.get('start')), clock(data.get('end'))
            a, b = data.get('break_start', ''), data.get('break_end', '')
            if start >= end:
                raise Invalid('O início deve ser anterior ao fim do expediente.')
            if a or b:
                a, b = clock(a), clock(b)
                if not start <= a < b <= end:
                    raise Invalid('A pausa precisa estar dentro do expediente.')
            current['days'] = sorted(set(days))
            current['start'] = start
            current['end'] = end
            current['break_start'] = a
            current['break_end'] = b
        elif not any(k in data for k in ('profile', 'banner', 'pix', 'wpp_templates', 'day_schedules', 'card_fees')):
            raise Invalid('Selecione pelo menos um dia de funcionamento.')

        if 'day_schedules' in data:
            raw_scheds = data.get('day_schedules')
            if not isinstance(raw_scheds, dict):
                raise Invalid('Formato de horários diferenciados inválido.')
            validated_day_schedules = {}
            for d_str, sched in raw_scheds.items():
                if str(d_str) not in [str(i) for i in range(7)] or not isinstance(sched, dict):
                    continue
                d_start = sched.get('start', '')
                d_end = sched.get('end', '')
                if not d_start and not d_end:
                    continue
                d_start, d_end = clock(d_start), clock(d_end)
                if d_start >= d_end:
                    raise Invalid(f'O início deve ser anterior ao fim do expediente no dia {d_str}.')
                d_a, d_b = sched.get('break_start', ''), sched.get('break_end', '')
                if d_a or d_b:
                    d_a, d_b = clock(d_a), clock(d_b)
                    if not d_start <= d_a < d_b <= d_end:
                        raise Invalid(f'A pausa precisa estar dentro do expediente no dia {d_str}.')
                validated_day_schedules[str(d_str)] = {
                    'custom': bool(sched.get('custom', True)),
                    'start': d_start,
                    'end': d_end,
                    'break_start': d_a,
                    'break_end': d_b,
                    'breaks': validate_breaks(sched, d_start, d_end)
                }
            current['day_schedules'] = validated_day_schedules

        if 'profile' in data:
            prof = data.get('profile')
            if not isinstance(prof, dict):
                raise Invalid('Dados de perfil inválidos.')
            current_profile = current.get('profile', {})
            c_name = prof.get('name') or prof.get('clinic_name') or current_profile.get('name') or current_profile.get('clinic_name', 'Doutoras da Beleza')
            raw_maps_url = string(prof, 'maps_url', 0, 500) if 'maps_url' in prof else current_profile.get('maps_url', '')
            if raw_maps_url and not (raw_maps_url.startswith('https://') or raw_maps_url.startswith('http://')):
                raise Invalid('O link do Google Maps deve começar com http:// ou https://.')

            phone_val = current_profile.get('phone', '')
            if 'phone' in prof:
                raw_phone = string(prof, 'phone', 0, 30)
                if not raw_phone:
                    raise Invalid('Informe o WhatsApp Oficial de Atendimento com DDD.')
                phone_val = normalize_phone(raw_phone)

            insta_val = current_profile.get('instagram', '')
            if 'instagram' in prof:
                raw_insta = string(prof, 'instagram', 0, 100)
                insta_val = normalize_instagram(raw_insta)

            current['profile'] = {
                'name': c_name,
                'clinic_name': c_name,
                'tagline': string(prof, 'tagline', 0, 200) if 'tagline' in prof else current_profile.get('tagline', ''),
                'phone': phone_val,
                'instagram': insta_val,
                'address': string(prof, 'address', 0, 300) if 'address' in prof else current_profile.get('address', ''),
                'maps_url': raw_maps_url
            }
            current['profile'].update(structured_address(prof, current_profile))

        if 'banner' in data:
            ban = data.get('banner')
            if not isinstance(ban, dict):
                raise Invalid('Dados do banner inválidos.')
            b_active = 1 if ban.get('active') in (1, '1', True) else 0
            b_type = ban.get('type', 'info')
            if b_type not in ('info', 'alerta', 'promocao'):
                b_type = 'info'
            b_text = ''
            if 'message' in ban:
                b_text = string(ban, 'message', 0, 500)
            elif 'text' in ban:
                b_text = string(ban, 'text', 0, 500)
            current['banner'] = {
                'active': b_active,
                'type': b_type,
                'text': b_text,
                'message': b_text
            }

        if 'pix' in data:
            px = data.get('pix')
            if not isinstance(px, dict):
                raise Invalid('Dados de pagamento PIX inválidos.')
            px_type = string(px, 'type', 0, 30) if 'type' in px else (string(px, 'key_type', 0, 30) if 'key_type' in px else 'telefone')
            current['pix'] = {
                'key': pix_key(px_type, string(px, 'key', 0, 100) if 'key' in px else ''),
                'type': px_type,
                'key_type': px_type,
                'receiver': string(px, 'receiver', 0, 100) if 'receiver' in px else '',
                'bank': string(px, 'bank', 0, 100) if 'bank' in px else '',
                'instructions': string(px, 'instructions', 0, 500) if 'instructions' in px else ''
            }

        if 'wpp_templates' in data:
            wt = data.get('wpp_templates')
            if not isinstance(wt, dict):
                raise Invalid('Modelos de mensagem WhatsApp inválidos.')
            cur_wt = current.get('wpp_templates', {})
            for key, val in wt.items():
                if isinstance(val, str):
                    cur_wt[key] = string(wt, key, 0, 1000)
            current['wpp_templates'] = cur_wt

        if 'card_fees' in data:
            current['card_fees'] = validate_card_fees(data['card_fees'])
        update_settings(db, current)

    elif path == '/api/blocks':
        start, end = string(data, 'start', 16, 16), string(data, 'end', 16, 16)
        if stamp(start) >= stamp(end):
            raise Invalid('O fim deve ser posterior ao início do bloqueio.')
        if db.execute("SELECT 1 FROM appointments WHERE status<>'cancelado' AND start<? AND end>?", (end, start)).fetchone():
            raise Invalid('O bloqueio coincide com um atendimento. Reagende ou cancele antes.')
        db.execute('INSERT INTO blocks(start,end,reason) VALUES(?,?,?)', (start, end, string(data, 'reason', 1, 200)))

    elif path == '/api/blocks/remove':
        db.execute('DELETE FROM blocks WHERE id=?', (ident,))

    elif path == '/api/testimonials/moderate':
        t_id = number(data, 'id', 1, 1000000000)
        approved = number(data, 'approved', 0, 1)
        if not db.execute('SELECT 1 FROM testimonials WHERE id=?', (t_id,)).fetchone():
            raise Invalid('Depoimento não encontrado.')
        db.execute('UPDATE testimonials SET approved=? WHERE id=?', (approved, t_id))

    elif path == '/api/testimonials/delete':
        t_id = number(data, 'id', 1, 1000000000)
        if not db.execute('SELECT 1 FROM testimonials WHERE id=?', (t_id,)).fetchone():
            raise Invalid('Depoimento não encontrado.')
        db.execute('DELETE FROM testimonial_photos WHERE testimonial_id=?', (t_id,))
        db.execute('DELETE FROM testimonials WHERE id=?', (t_id,))

    else:
        handler.json_response(404, {'error': 'Endereço não encontrado.'})
        return

    db.commit()
    handler.json_response(200, {'ok': True})
