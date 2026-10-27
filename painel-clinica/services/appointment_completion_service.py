import json
from core.exceptions import Invalid
from db.repositories import appointment_procedure_ids
from services.payment_cost_service import payment_cost


def complete_appointment(db, data, ident):
    appointment = db.execute('SELECT * FROM appointments WHERE id=?', (ident,)).fetchone()
    if not appointment:
        raise Invalid('Atendimento não encontrado.')
    if appointment['status'] == 'concluido':
        return  # Repetir a confirmação não gera outro recebimento.
    if appointment['status'] != 'agendado':
        raise Invalid('Só é possível concluir um atendimento agendado.')
    original_ids = appointment_procedure_ids(db, appointment)
    ids = data.get('procedure_ids', original_ids)
    if not isinstance(ids, list) or not ids or any(type(pid) is not int or pid <= 0 for pid in ids) or len(set(ids)) != len(ids):
        raise Invalid('Selecione pelo menos um procedimento válido, sem repetições.')
    changed = set(ids) != set(original_ids)
    price, names = appointment['price'], appointment['procedure_name']
    if changed:
        selected = []
        for pid in ids:
            procedure = db.execute('SELECT * FROM procedures WHERE id=?', (pid,)).fetchone()
            if not procedure or ((not procedure['active'] or procedure['deleted']) and pid not in original_ids):
                raise Invalid('Selecione apenas procedimentos ativos.')
            selected.append(procedure)
        price = sum(p['promo_price'] or p['price'] for p in selected)
        names = ', '.join(p['name'] for p in selected)
    if price > 100000000:
        raise Invalid('O valor total ultrapassa o limite permitido.')
    if price < appointment['received']:
        raise Invalid('O total dos procedimentos não pode ser menor que o valor já recebido. Ajuste os recebimentos no Financeiro.')
    remaining = price - appointment['received']
    method = data.get('method', 'outro')
    installments = data.get('installments', 1)
    fee = payment_cost(db, remaining, method, installments)
    # Procedimentos extras descrevem o realizado; o intervalo reservado é preservado.
    db.execute("UPDATE appointments SET procedure_id=?,procedure_ids=?,procedure_name=?,price=?,received=?,status='concluido' WHERE id=?",
               (ids[0], json.dumps(ids), names, price, price, ident))
    if remaining:
        db.execute("INSERT INTO payments(appointment_id,client_id,amount,method,installments,paid_at,notes,fee_amount) VALUES(?,?,?,?,?,?,?,?)",
                   (ident, appointment['client_id'], remaining, method, installments, appointment['start'], 'Recebimento registrado ao concluir atendimento.', fee))
