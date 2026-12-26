"""Verificações de integração. Execute: python -m unittest -v test_server.py"""
import base64
import gc
import http.client
import importlib.util
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path


class ClinicTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.previous_directory = os.environ.get('CLINIC_DATA_DIR')
        os.environ['CLINIC_DATA_DIR'] = self.temporary.name
        specification = importlib.util.spec_from_file_location('clinic_under_test', Path(__file__).with_name('server.py'))
        self.module = importlib.util.module_from_spec(specification)
        specification.loader.exec_module(self.module)
        self.server = self.module.ThreadingHTTPServer(('127.0.0.1', 0), self.module.Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.cookie = ''

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        if self.previous_directory is None:
            os.environ.pop('CLINIC_DATA_DIR', None)
        else:
            os.environ['CLINIC_DATA_DIR'] = self.previous_directory
        # Libera conexões SQLite sem referências antes da remoção no Windows.
        gc.collect()
        self.temporary.cleanup()

    def request(self, path, body=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port)
        headers = {'Cookie': self.cookie}
        if body is not None:
            headers['Content-Type'] = 'application/json'
        connection.request('POST' if body is not None else 'GET', '/api/' + path, json.dumps(body) if body is not None else None, headers)
        response = connection.getresponse()
        cookie = response.getheader('Set-Cookie')
        if cookie:
            self.cookie = cookie.split(';')[0]
        status, result = response.status, json.loads(response.read())
        connection.close()
        return status, result

    def test_password_recovery_and_change(self):
        self.bootstrap()
        original_cookie = self.cookie
        self.assertEqual(self.request('password/recovery-code', {'password': 'wrong-password'})[0], 400)
        status, result = self.request('password/recovery-code', {'password': 'senha-longa-de-teste'})
        self.assertEqual(status, 200)
        code = result['code']
        self.assertEqual(self.request('password/recover', {'code': 'invalid', 'password': 'nova-senha-123'})[0], 400)
        self.assertEqual(self.request('password/recover', {'code': code, 'password': 'nova-senha-123'})[0], 200)
        self.cookie = original_cookie
        self.assertFalse(self.request('session')[1]['authenticated'])
        self.assertEqual(self.request('password/recover', {'code': code, 'password': 'outra-senha-123'})[0], 400)
        self.assertEqual(self.request('login', {'password': 'nova-senha-123'})[0], 200)
        self.assertEqual(self.request('password/change', {'current_password': 'wrong', 'password': 'outra-senha-123'})[0], 400)
        self.assertEqual(self.request('password/change', {'current_password': 'nova-senha-123', 'password': 'outra-senha-123'})[0], 200)
        self.assertFalse(self.request('session')[1]['authenticated'])
        self.assertEqual(self.request('login', {'password': 'outra-senha-123'})[0], 200)

    def test_card_fees_completion_and_snapshot(self):
        self.bootstrap()
        fees = dict(debit_bps=200, credit_bps=300, installment_bps=100, fixed_fee=50, max_installments=6)
        self.assertEqual(self.request('settings', {'card_fees': fees})[0], 200)
        for method, installments, expected in [('credito', 3, 800), ('debito', 1, 350), ('pix', 1, 0)]:
            hour = {'credito': '09:00', 'debito': '11:00', 'pix': '13:00'}[method]
            self.assertEqual(self.request('appointments', self.appointment(start='2030-01-07T'+hour))[0], 200)
            ident = self.request('data')[1]['appointments'][-1]['id']
            payload = dict(id=ident, method=method, installments=installments)
            self.assertEqual(self.request('appointments/complete', payload)[0], 200)
            data = self.request('data')[1]
            payment = next(p for p in data['payments'] if p['appointment_id'] == ident)
            self.assertEqual(payment['fee_amount'], expected)
            self.assertEqual(payment['amount'], 15000)
            self.assertEqual(payment['method'], method)
            self.assertEqual(payment['installments'], installments)
            self.assertEqual(self.request('appointments/complete', payload)[0], 200)
        self.assertEqual(len(self.request('data')[1]['payments']), 3)
        fees.update(max_installments=1, fixed_fee=100000)
        self.assertEqual(self.request('settings', {'card_fees': fees})[0], 200)
        payment = next(p for p in self.request('data')[1]['payments'] if p['method'] == 'credito')
        payment['notes'] = 'Correção de observação'
        self.assertEqual(self.request('payments', payment)[0], 200)
        self.assertEqual(next(p for p in self.request('data')[1]['payments'] if p['id'] == payment['id'])['fee_amount'], 800)
        payment.update(amount=14000, method='pix', installments=1)
        self.assertEqual(self.request('payments', payment)[0], 200)
        self.assertEqual(next(p for p in self.request('data')[1]['payments'] if p['id'] == payment['id'])['fee_amount'], 0)

    def test_card_fees_validation_and_balance(self):
        self.bootstrap()
        fees = dict(debit_bps=200, credit_bps=300, installment_bps=100, fixed_fee=50, max_installments=3)
        for bad in [dict(fees, debit_bps=-1), dict(fees, credit_bps=True), dict(fees, max_installments=25), dict(fees, installment_bps=10000), {}]:
            self.assertEqual(self.request('settings', {'card_fees': bad})[0], 400)
        self.assertEqual(self.request('settings', {'card_fees': fees})[0], 200)
        self.assertEqual(self.request('appointments', self.appointment())[0], 200)
        self.assertEqual(self.request('payments', dict(client_id=1, appointment_id=1, amount=5000, method='pix', installments=1, paid_at='2030-01-07', notes='Sinal'))[0], 200)
        for method, installments in [('credito', 4), ('debito', 2), ('invalido', 1), ('credito', True)]:
            self.assertEqual(self.request('appointments/complete', dict(id=1, method=method, installments=installments))[0], 400)
            self.assertEqual(self.request('data')[1]['appointments'][0]['status'], 'agendado')
        self.assertEqual(self.request('appointments/complete', dict(id=1, method='credito', installments=3))[0], 200)
        payments = self.request('data')[1]['payments']
        self.assertEqual(sum(p['amount'] for p in payments), 15000)
        credit = next(p for p in payments if p['method'] == 'credito')
        self.assertEqual(credit['fee_amount'], 550)
        self.assertEqual(credit['amount'], 10000)
        self.assertEqual(next(p for p in payments if p['method'] == 'pix')['fee_amount'], 0)
        with self.module.connect() as db:
            from services.payment_cost_service import payment_cost
            self.assertEqual(payment_cost(db, 125, 'credito', 1), 54)
            columns = {r[1] for r in db.execute('PRAGMA table_info(payments)')}
            self.assertIn('fee_amount', columns)

    def test_legacy_review_page_is_not_accessible(self):
        for path in ('/avaliar', '/avaliar/', '/avaliar?origem=painel', '/avaliar.html', '/AVALIAR.HTML', '//avaliar.html', '/./avaliar.html'):
            with self.subTest(path=path):
                connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port)
                try:
                    connection.request('GET', path)
                    response = connection.getresponse()
                    self.assertEqual(response.status, 404)
                    response.read()
                finally:
                    connection.close()
        self.assertEqual(self.request('public/testimonials')[0], 200)

    def bootstrap(self):
        self.assertEqual(self.request('setup', {'name': 'Dona', 'password': 'senha-longa-de-teste'})[0], 200)
        self.assertEqual(self.request('clients', {'name': 'Maria', 'phone': '11999999999'})[0], 200)
        self.assertEqual(self.request('procedures', {'name': 'Limpeza', 'duration': 60, 'price': 15000, 'active': 1})[0], 200)

    def appointment(self, start='2030-01-07T09:00', **changes):
        value = {'client_id': 1, 'procedure_id': 1, 'start': start, 'price': 15000, 'received': 0, 'status': 'agendado'}
        value.update(changes)
        return value

    def test_client_removal_preserves_history(self):
        self.assertEqual(self.request('clients/delete', {'id': 1})[0], 401)
        self.bootstrap()
        self.assertEqual(self.request('clients/delete', {'id': 999})[0], 400)
        self.assertEqual(self.request('clients', {'name': 'Sem vínculos', 'phone': '11988888888'})[0], 200)
        self.assertEqual(self.request('clients/delete', {'id': 2})[0], 200)
        self.assertEqual(len(self.request('data')[1]['clients']), 1)
        self.assertEqual(self.request('appointments', self.appointment())[0], 200)
        self.assertEqual(self.request('clients/delete', {'id': 1})[0], 400)
        data = self.request('data')[1]
        self.assertEqual(len(data['clients']), 1)
        self.assertEqual(len(data['appointments']), 1)
        for index, relation in enumerate(('payments', 'client_packages')):
            with self.subTest(relation=relation):
                self.assertEqual(self.request('clients', {'name': relation, 'phone': f'1197777777{index}'})[0], 200)
                client_id = next(item['id'] for item in self.request('data')[1]['clients'] if item['name'] == relation)
                with self.module.connect() as db:
                    if relation == 'payments':
                        db.execute("INSERT INTO payments(client_id,amount,method,paid_at) VALUES(?,100,'pix','2030-01-07')", (client_id,))
                    else:
                        package_id = db.execute("INSERT INTO packages(name,total_sessions,price) VALUES('Teste',1,100)").lastrowid
                        db.execute("INSERT INTO client_packages(client_id,package_id,total_sessions,purchased_at) VALUES(?,?,1,'2030-01-07')", (client_id, package_id))
                self.assertEqual(self.request('clients/delete', {'id': client_id})[0], 400)

    def test_multiple_breaks_address_and_pix(self):
        self.bootstrap()
        pauses = [{'start': '10:00', 'end': '11:00'}, {'start': '15:00', 'end': '16:00'}]
        self.assertEqual(self.request('settings', {'day_schedules': {'0': {'start': '09:00', 'end': '18:00', 'breaks': pauses}}})[0], 200)
        self.assertEqual(self.request('settings', {'day_schedules': {'0': {'start': '09:00', 'end': '18:00', 'breaks': pauses + [{'start': '10:30', 'end': '11:30'}]}}})[0], 400)
        from services.scheduling_service import available, get_available_slots
        from datetime import date, timedelta
        target = date.today() + timedelta(days=7)
        target += timedelta(days=(0-target.weekday()) % 7)
        with self.module.connect() as db:
            for time in ('10:00', '15:00'):
                with self.assertRaises(self.module.Invalid):
                    available(db, f'{target}T{time}', f'{target}T{time[:2]}:30')
            slots = get_available_slots(db, str(target), 30)['slots']
            self.assertNotIn('10:00', slots)
            self.assertNotIn('15:00', slots)
            self.assertIn('11:00', slots)
        profile = {'street': 'Rua Teste', 'number': '12', 'neighborhood': 'Centro', 'city': 'Foz do Iguaçu', 'state': 'pr', 'postal_code': '85845000'}
        self.assertEqual(self.request('settings', {'profile': profile})[0], 200)
        public = self.request('public/info')[1]['settings']['profile']
        self.assertEqual(public['state'], 'PR')
        self.assertIn('Rua Teste, 12', public['address'])
        self.assertEqual(self.request('settings', {'profile': {'postal_code': '123'}})[0], 400)
        for kind, value in [('telefone', 'abc123'), ('cpf', '11111111111'), ('cnpj', '00000000000000'), ('email', 'abc'), ('aleatoria', 'abc')]:
            self.assertEqual(self.request('settings', {'pix': {'key_type': kind, 'key': value}})[0], 400)
        for kind, value in [('telefone', '(45) 99999-9999'), ('cpf', '529.982.247-25'), ('cnpj', '11.222.333/0001-81'), ('email', 'teste@example.com'), ('aleatoria', '123e4567-e89b-42d3-a456-426614174000')]:
            self.assertEqual(self.request('settings', {'pix': {'key_type': kind, 'key': value}})[0], 200)

    def test_appointment_client_fixed_completion_and_reschedule(self):
        self.bootstrap()
        self.assertEqual(self.request('appointments', self.appointment())[0], 200)
        self.assertEqual(self.request('clients', {'name': 'Outra cliente', 'phone': '11988888888'})[0], 200)
        self.assertEqual(self.request('appointments', self.appointment(id=1, client_id=2))[0], 400)
        self.assertEqual(self.request('appointments', self.appointment(id=1, status='concluido'))[0], 200)
        self.assertEqual(self.request('data')[1]['appointments'][0]['status'], 'concluido')
        self.assertEqual(self.request('appointments', self.appointment(id=1, status='cancelado'))[0], 200)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T14:00', id=1, notes='[Reagendamento]'))[0], 200)
        result = self.request('data')[1]['appointments'][0]
        self.assertEqual(result['status'], 'agendado')
        self.assertEqual(result['client_id'], 1)
        self.assertEqual(result['notes'], '[Reagendamento]')

    def test_access_and_session(self):
        self.assertEqual(self.request('data')[0], 401)
        self.bootstrap()
        self.assertEqual(self.request('data')[0], 200)
        self.assertEqual(self.request('setup', {'name': 'Outra', 'password': 'senha-longa-de-teste'})[0], 400)
        self.request('logout', {})
        self.assertEqual(self.request('data')[0], 401)
        self.assertEqual(self.request('login', {'password': 'senha-longa-de-teste'})[0], 200)

    def test_conflicts_boundaries_and_cancel(self):
        self.bootstrap()
        self.assertEqual(self.request('appointments', self.appointment())[0], 200)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T09:30'))[0], 400)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T10:00'))[0], 400)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T10:15'))[0], 200)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T12:00'))[0], 400)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T18:15'))[0], 400)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T18:00'))[0], 200)
        self.assertEqual(self.request('appointments', self.appointment(id=1, status='cancelado'))[0], 200)
        self.assertEqual(self.request('appointments', self.appointment())[0], 200)

    def test_blocks_and_historical_price_duration(self):
        self.bootstrap()
        self.request('appointments', self.appointment())
        self.assertEqual(self.request('blocks', {'start': '2030-01-07T09:00', 'end': '2030-01-07T10:00', 'reason': 'Folga'})[0], 400)
        self.assertEqual(self.request('blocks', {'start': '2030-01-07T14:00', 'end': '2030-01-07T16:00', 'reason': 'Folga'})[0], 200)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T15:00'))[0], 400)
        self.request('procedures', {'id': 1, 'name': 'Novo nome', 'duration': 90, 'price': 25000, 'active': 1})
        self.assertEqual(self.request('appointments', self.appointment(id=1, status='concluido', received=10000))[0], 200)
        item = self.request('data')[1]['appointments'][0]
        self.assertEqual((item['duration'], item['price'], item['procedure_name'], item['received']), (60, 15000, 'Limpeza', 10000))
        self.assertEqual(self.request('appointments', self.appointment(id=1, received=16000))[0], 400)
        self.assertEqual(self.request('appointments', self.appointment(id=1, status='cancelado', received=10000))[0], 400)

    def test_settings_validation(self):
        self.bootstrap()
        self.assertEqual(self.request('settings', {'days': [], 'start': '09:00', 'end': '18:00'})[0], 400)
        self.assertEqual(self.request('settings', {'days': [0], 'start': '18:00', 'end': '09:00'})[0], 400)
        self.assertEqual(self.request('settings', {'days': [0], 'start': '09:00', 'end': '18:00', 'break_start': '12:00'})[0], 400)
        self.assertEqual(self.request('settings', {'days': [0], 'start': '09:00', 'end': '18:00', 'break_start': '', 'break_end': ''})[0], 200)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-07T12:00'))[0], 200)

    def photo(self):
        # PNG de um pixel: comparar o arquivo original com o retornado pelo servidor.
        content = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII='
        return {'name': 'foto.png', 'data': 'data:image/png;base64,' + content}

    def test_procedure_photos_persistence_access_and_removal(self):
        self.bootstrap()
        procedure = {'name': 'Peeling', 'duration': 45, 'price': 20000, 'active': 1, 'photos': [self.photo(), self.photo()]}
        self.assertEqual(self.request('procedures', procedure)[0], 200)
        photos = next(p for p in self.request('data')[1]['procedures'] if p['id'] == 2)['photos']
        self.assertEqual(len(photos), 2)
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port)
        connection.request('GET', photos[0]['url'], headers={'Cookie': self.cookie})
        response = connection.getresponse()
        self.assertEqual(response.status, 200)
        self.assertEqual(response.getheader('Content-Type'), 'image/png')
        self.assertEqual(response.read(), base64.b64decode(self.photo()['data'].split(',')[1]))
        connection.close()
        with self.module.connect() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM procedure_photos').fetchone()[0], 2)
        procedure.update(id=2)
        del procedure['photos']
        self.assertEqual(self.request('procedures', procedure)[0], 200)
        self.assertEqual(len(next(p for p in self.request('data')[1]['procedures'] if p['id'] == 2)['photos']), 2)
        procedure['photos'] = [{'id': photos[1]['id']}]
        self.assertEqual(self.request('procedures', procedure)[0], 200)
        self.assertEqual(self.request('procedure-photos/' + str(photos[0]['id']))[0], 404)
        self.assertEqual(next(p for p in self.request('data')[1]['procedures'] if p['id'] == 2)['photos'], [photos[1]])
        self.request('logout', {})
        self.assertEqual(self.request('procedure-photos/' + str(photos[1]['id']))[0], 401)
        self.request('login', {'password': 'senha-longa-de-teste'})
        procedure['photos'] = []
        self.assertEqual(self.request('procedures', procedure)[0], 200)
        self.assertEqual(self.request('procedure-photos/' + str(photos[1]['id']))[0], 404)

    def test_public_photos_only_for_active_procedures(self):
        self.bootstrap()
        self.request('procedures', {'id': 1, 'name': 'Limpeza', 'duration': 60,
                                  'price': 15000, 'active': 1, 'photos': [self.photo()]})
        self.request('logout', {})
        public_photo = self.request('public/procedures')[1]['procedures'][0]['photos'][0]
        self.assertTrue(public_photo['url'].startswith('/api/public/procedure-photos/'))
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port)
        connection.request('GET', public_photo['url'])
        response = connection.getresponse()
        self.assertEqual(response.status, 200)
        self.assertEqual(response.getheader('Content-Type'), 'image/png')
        self.assertEqual(response.read(), base64.b64decode(self.photo()['data'].split(',')[1]))
        connection.close()
        self.assertEqual(self.request('procedure-photos/' + str(public_photo['id']))[0], 401)
        for changes in ({'active': 0}, {'active': 1, 'deleted': 1}):
            with self.module.connect() as db:
                db.execute('UPDATE procedures SET active=?,deleted=? WHERE id=1',
                           (changes['active'], changes.get('deleted', 0)))
                db.commit()
            self.assertEqual(self.request('public/procedure-photos/' + str(public_photo['id']))[0], 404)
        self.assertEqual(self.request('public/procedure-photos/invalid')[0], 404)

    def test_procedure_photos_validation_and_atomic_save(self):
        self.bootstrap()
        procedure = {'id': 1, 'name': 'Limpeza', 'duration': 60, 'price': 15000, 'active': 1, 'photos': [self.photo()]}
        self.assertEqual(self.request('procedures', procedure)[0], 200)
        photo_id = self.request('data')[1]['procedures'][0]['photos'][0]['id']
        invalid_photos = [None, [self.photo()] * 7, [{'id': True}], [{'id': photo_id}] * 2,
                          [{'name': 'texto.png', 'data': 'data:image/png;base64,dGV4dG8='}],
                          [{'name': 'erro.png', 'data': 'data:image/png;base64,!!!!'}],
                          [{'name': 'foto.svg', 'data': 'data:image/svg+xml;base64,PHN2Zz4='}],
                          [{'name': 'grande.png', 'data': 'data:image/png;base64,' + base64.b64encode(b'x' * (self.module.MAX_PHOTO_BYTES + 1)).decode()}]]
        for photos in invalid_photos:
            with self.subTest(photos_type=type(photos).__name__):
                self.assertEqual(self.request('procedures', dict(procedure, name='Não salvar', photos=photos))[0], 400)
                saved = self.request('data')[1]['procedures'][0]
                self.assertEqual(saved['name'], 'Limpeza')
                self.assertEqual(saved['photos'][0]['id'], photo_id)
        self.assertEqual(self.request('procedures', dict(procedure, id=0, photos=[{'id': photo_id}]))[0], 400)
        self.assertEqual(len(self.request('data')[1]['procedures']), 1)
        # A inserção de uma foto antes de outra inválida também deve ser revertida.
        self.assertEqual(self.request('procedures', dict(procedure, photos=[self.photo(), {'id': 999}]))[0], 400)
        with self.module.connect() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM procedure_photos').fetchone()[0], 1)

    def test_multiple_procedures_appointment(self):
        self.bootstrap()
        self.assertEqual(self.request('procedures', {'name': 'Peeling', 'duration': 45, 'price': 20000, 'active': 1})[0], 200)
        # Agendamento com 2 procedimentos: Limpeza (60m) + Peeling (45m) = 105m
        status, res = self.request('appointments', {
            'client_id': 1,
            'procedure_ids': [1, 2],
            'start': '2030-01-07T09:00',
            'price': 35000,
            'received': 10000,
            'status': 'agendado'
        })
        self.assertEqual(status, 200)
        item = self.request('data')[1]['appointments'][0]
        self.assertEqual(item['duration'], 105)
        self.assertEqual(item['end'], '2030-01-07T10:45')
        self.assertEqual(item['procedure_name'], 'Limpeza, Peeling')
        self.assertEqual(item['price'], 35000)
        self.assertEqual(item['procedure_ids'], [1, 2])

    def test_completion_with_procedures_and_remaining_payment(self):
        self.assertEqual(self.request('appointments/complete', {'id': 1})[0], 401)
        self.bootstrap()
        self.request('procedures', {'name': 'Peeling', 'duration': 45, 'price': 20000, 'promo_price': 18000, 'active': 1})
        self.request('appointments', self.appointment(price=14000))
        self.request('payments', {'appointment_id': 1, 'client_id': 1, 'amount': 4000, 'method': 'pix', 'paid_at': '2030-01-07', 'notes': ''})
        original = self.request('data')[1]['appointments'][0]
        self.assertEqual(self.request('appointments/complete', {'id': 1, 'procedure_ids': [1, 2]})[0], 200)
        data = self.request('data')[1]
        item = data['appointments'][0]
        self.assertEqual((item['status'], item['price'], item['received']), ('concluido', 33000, 33000))
        self.assertEqual((item['procedure_ids'], item['procedure_name']), ([1, 2], 'Limpeza, Peeling'))
        self.assertEqual((item['start'], item['end'], item['duration']), (original['start'], original['end'], original['duration']))
        self.assertEqual(sum(p['amount'] for p in data['payments']), 33000)
        self.assertEqual(sorted(p['amount'] for p in data['payments']), [4000, 29000])
        new_payment = next(p for p in data['payments'] if p['method'] == 'outro')
        self.assertEqual(new_payment['paid_at'], item['start'])
        self.assertEqual(self.request('appointments/complete', {'id': 1, 'procedure_ids': [1, 2]})[0], 200)
        self.assertEqual(self.request('data')[1]['payments'], data['payments'])
        self.assertEqual(self.request('procedures/delete', {'id': 2})[0], 400)

    def test_completion_keeps_original_price_and_validates_changes(self):
        self.bootstrap()
        self.request('procedures', {'name': 'Peeling', 'duration': 45, 'price': 20000, 'active': 1})
        self.request('appointments', {**self.appointment(price=32000, received=5000), 'procedure_ids': [1, 2]})
        original = self.request('data')[1]['appointments'][0]
        for ids in ([], [1, 1], [999], ['1']):
            self.assertEqual(self.request('appointments/complete', {'id': 1, 'procedure_ids': ids})[0], 400)
            self.assertEqual(self.request('data')[1]['appointments'][0], original)
            self.assertEqual(self.request('data')[1]['payments'], [])
        self.assertEqual(self.request('appointments/complete', {'id': 999})[0], 400)
        self.assertEqual(self.request('appointments/complete', {'id': 1})[0], 200)
        data = self.request('data')[1]
        self.assertEqual(data['appointments'][0]['price'], 32000)
        self.assertEqual(data['appointments'][0]['received'], 32000)
        self.assertEqual(data['appointments'][0]['procedure_name'], 'Limpeza, Peeling')
        self.assertEqual(data['payments'][0]['amount'], 27000)

    def test_completion_removal_and_rollback(self):
        self.bootstrap()
        self.request('procedures', {'name': 'Peeling', 'duration': 45, 'price': 20000, 'active': 1})
        self.request('appointments', {**self.appointment(price=35000, received=16000), 'procedure_ids': [1, 2]})
        original = self.request('data')[1]['appointments'][0]
        self.assertEqual(self.request('appointments/complete', {'id': 1, 'procedure_ids': [1]})[0], 400)
        self.assertEqual(self.request('data')[1]['appointments'][0], original)
        self.assertEqual(self.request('data')[1]['payments'], [])
        self.assertEqual(self.request('appointments/complete', {'id': 1, 'procedure_ids': [2]})[0], 200)
        item = self.request('data')[1]['appointments'][0]
        self.assertEqual((item['procedure_ids'], item['procedure_name'], item['price'], item['received']), ([2], 'Peeling', 20000, 20000))
        self.request('appointments', self.appointment(start='2030-01-08T09:00', status='cancelado'))
        self.assertEqual(self.request('appointments/complete', {'id': 2})[0], 400)

    def test_legacy_procedure_ids_and_edit_preservation(self):
        self.bootstrap()
        self.request('procedures', {'name': 'Peeling', 'duration': 45, 'price': 20000, 'active': 1})
        payload = {**self.appointment(price=35000), 'procedure_ids': [1, 2]}
        self.request('appointments', payload)
        with self.module.connect() as db:
            db.execute("UPDATE appointments SET procedure_ids='[]' WHERE id=1")
        self.assertEqual(self.request('data')[1]['appointments'][0]['procedure_ids'], [1, 2])
        self.assertEqual(self.request('appointments', {**payload, 'id': 1})[0], 200)
        self.assertEqual(self.request('data')[1]['appointments'][0]['duration'], 105)
        self.assertEqual(self.request('appointments', {**payload, 'id': 1, 'procedure_ids': [1]})[0], 200)
        item = self.request('data')[1]['appointments'][0]
        self.assertEqual((item['duration'], item['procedure_name'], item['procedure_ids']), (60, 'Limpeza', [1]))

    def test_completion_migration_and_zero_balance(self):
        from db.connection import init_db
        self.bootstrap()
        self.request('appointments', self.appointment(received=15000))
        with self.module.connect() as db:
            db.execute('ALTER TABLE appointments DROP COLUMN procedure_ids')
            init_db(db)
            self.assertFalse(db.in_transaction)
            self.assertEqual(db.execute('SELECT procedure_ids FROM appointments').fetchone()[0], '[]')
        self.assertEqual(self.request('appointments/complete', {'id': 1})[0], 200)
        data = self.request('data')[1]
        self.assertEqual(data['appointments'][0]['received'], 15000)
        self.assertEqual(data['appointments'][0]['procedure_ids'], [1])
        self.assertEqual(data['payments'], [])

    def test_public_booking_and_slots(self):
        self.bootstrap()
        # Consulta de info e procedimentos públicos
        status, info = self.request('public/info')
        self.assertEqual(status, 200)
        self.assertEqual(info['clinic_name'], 'Doutoras da Beleza')

        status, procs = self.request('public/procedures')
        self.assertEqual(status, 200)
        self.assertTrue(len(procs['procedures']) >= 1)

        # Consulta de slots disponíveis em uma segunda-feira futura (2030-01-07)
        status, slots_data = self.request('public/available-slots?date=2030-01-07&duration=60')
        self.assertEqual(status, 200)
        self.assertIn('09:00', slots_data['slots'])
        self.assertIn('18:00', slots_data['slots'])
        self.assertNotIn('18:15', slots_data['slots'])

        # Realizar agendamento público online
        status, res = self.request('public/appointments', {
            'name': 'Juliana Costa',
            'phone': '11988887777',
            'procedure_ids': [1],
            'start': '2030-01-07T09:00',
            'notes': 'Preferência por atendimento matutino'
        })
        self.assertEqual(status, 200)
        self.assertEqual(res['start'], '2030-01-07T09:00')
        self.assertEqual(res['end'], '2030-01-07T10:00')

        # Slot 09:00 não deve mais estar disponível
        status, slots_after = self.request('public/available-slots?date=2030-01-07&duration=60')
        self.assertNotIn('09:00', slots_after['slots'])
        # O horário final também está reservado; o próximo início é 10:15.
        for slot in ('09:00', '09:15', '09:30', '09:45', '10:00'):
            self.assertIn(slot, slots_after['reserved_slots'])
            self.assertNotIn(slot, slots_after['slots'])
        self.assertIn('10:15', slots_after['slots'])
        status, _ = self.request('public/appointments', {
            'name': 'Tentativa no término',
            'phone': '11955554444',
            'procedure_ids': [1],
            'start': '2030-01-07T10:00'
        })
        self.assertEqual(status, 400)

        # O novo agendamento e cliente devem estar registrados no painel
        data = self.request('data')[1]
        self.assertTrue(any(c['name'] == 'Juliana Costa' for c in data['clients']))
        self.assertTrue(any(a['start'] == '2030-01-07T09:00' for a in data['appointments']))

        # Agendamento público com data de nascimento válida
        status, res_bday = self.request('public/appointments', {
            'name': 'Camila Silveira',
            'phone': '11977776666',
            'birth_date': '1996-08-20',
            'procedure_ids': [1],
            'start': '2030-01-07T10:15'
        })
        self.assertEqual(status, 200)
        data = self.request('data')[1]
        camila = next(c for c in data['clients'] if c['name'] == 'Camila Silveira')
        self.assertEqual(camila['birth_date'], '1996-08-20')

        # Agendamento com data de nascimento inválida deve ser rejeitado
        status, err_res = self.request('public/appointments', {
            'name': 'Teste Data Invalida',
            'phone': '11966665555',
            'birth_date': '2025-99-99',
            'procedure_ids': [1],
            'start': '2030-01-07T11:00'
        })
        self.assertEqual(status, 400)
        self.assertIn('Data de nascimento inválida', err_res['error'])

    def test_financial_payments_and_expenses(self):
        self.bootstrap()
        # Registrar um agendamento
        self.request('appointments', self.appointment('2030-01-07T14:00', price=20000, received=0))
        appt_id = self.request('data')[1]['appointments'][0]['id']

        # Lançar pagamento parcial via Pix
        status, _ = self.request('payments', {
            'client_id': 1,
            'appointment_id': appt_id,
            'amount': 10000,
            'method': 'pix',
            'paid_at': '2030-01-07T14:30',
            'notes': 'Sinal no Pix'
        })
        self.assertEqual(status, 200)

        # Verificar se received do agendamento foi incrementado
        data = self.request('data')[1]
        self.assertEqual(data['appointments'][0]['received'], 10000)
        self.assertEqual(len(data['payments']), 1)
        self.assertEqual(data['payments'][0]['method'], 'pix')

        # Lançar despesa de insumos
        status, _ = self.request('expenses', {
            'description': 'Máscaras e luvas descartáveis',
            'category': 'insumos',
            'amount': 4500,
            'due_date': '2030-01-10',
            'paid_at': '2030-01-08'
        })
        self.assertEqual(status, 200)

        data = self.request('data')[1]
        self.assertEqual(len(data['expenses']), 1)
        self.assertEqual(data['expenses'][0]['category'], 'insumos')

    def test_financial_updates_preserve_linked_totals(self):
        self.bootstrap()
        self.request('appointments', self.appointment('2030-01-07T14:00', price=20000, received=1000))
        self.request('appointments', self.appointment('2030-01-08T14:00', price=20000, received=2000))
        appointments = self.request('data')[1]['appointments']
        first = next(a['id'] for a in appointments if a['start'].startswith('2030-01-07'))
        second = next(a['id'] for a in appointments if a['start'].startswith('2030-01-08'))
        payment = dict(client_id=1, appointment_id=first, amount=10000, method='pix', paid_at='2030-01-07T14:30', notes='Sinal')
        self.assertEqual(self.request('payments', payment)[0], 200)
        payment['id'] = self.request('data')[1]['payments'][0]['id']
        payment.update(amount=6000, method='credito', installments=3, notes='Corrigido')
        self.assertEqual(self.request('payments', payment)[0], 200)
        data = self.request('data')[1]
        self.assertEqual(len(data['payments']), 1)
        self.assertEqual(next(a['received'] for a in data['appointments'] if a['id'] == first), 7000)
        self.assertEqual(data['payments'][0]['installments'], 3)
        # Uma rejeição não pode alterar o lançamento nem os totais.
        self.assertEqual(self.request('payments', {**payment, 'amount': 30000, 'appointment_id': second})[0], 400)
        self.assertEqual(self.request('data')[1]['payments'], data['payments'])
        self.assertEqual(self.request('data')[1]['appointments'], data['appointments'])
        payment.update(appointment_id=second, method='dinheiro')
        self.assertEqual(self.request('payments', payment)[0], 200)
        data = self.request('data')[1]
        totals = {a['id']: a['received'] for a in data['appointments']}
        self.assertEqual((totals[first], totals[second]), (1000, 8000))
        self.assertEqual(data['payments'][0]['installments'], 1)
        payment['appointment_id'] = ''
        self.assertEqual(self.request('payments', payment)[0], 200)
        self.assertEqual(next(a['received'] for a in self.request('data')[1]['appointments'] if a['id'] == second), 2000)
        self.assertEqual(self.request('payments', {**payment, 'id': 999999})[0], 400)
        self.assertEqual(self.request('payments', {**payment, 'paid_at': '2030-99-99'})[0], 400)
        self.request('clients', dict(name='Outra cliente', phone='11987654321', notes=''))
        other_client = next(c['id'] for c in self.request('data')[1]['clients'] if c['name'] == 'Outra cliente')
        self.assertEqual(self.request('payments', {**payment, 'appointment_id': first, 'client_id': other_client})[0], 400)
        expense = dict(description='Insumos', category='insumos', amount=4500, due_date='2030-01-10', paid_at='')
        self.assertEqual(self.request('expenses', expense)[0], 200)
        expense.update(id=self.request('data')[1]['expenses'][0]['id'], amount=5500, description='Insumos corrigidos')
        self.assertEqual(self.request('expenses', expense)[0], 200)
        self.assertEqual(self.request('data')[1]['expenses'][0]['amount'], 5500)
        self.assertEqual(self.request('expenses', {**expense, 'id': 999999})[0], 400)

    def test_packages_and_crm_fields(self):
        self.bootstrap()
        # Cadastrar modelo de pacote
        status, _ = self.request('packages', {
            'name': 'Pacote 5x Drenagem Facial',
            'total_sessions': 5,
            'price': 60000,
            'procedure_id': 1,
            'notes': 'Válido por 6 meses',
            'active': 1
        })
        self.assertEqual(status, 200)

        # Vender pacote para a cliente
        status, _ = self.request('client-packages', {
            'client_id': 1,
            'package_id': 1,
            'paid': 60000,
            'purchased_at': '2030-01-05',
            'notes': 'Pago à vista'
        })
        self.assertEqual(status, 200)

        data = self.request('data')[1]
        self.assertEqual(len(data['packages']), 1)
        self.assertEqual(len(data['client_packages']), 1)
        self.assertEqual(data['client_packages'][0]['used_sessions'], 0)

        # Atualizar dados da cliente com aniversário e procedimento com prazo de retorno
        self.assertEqual(self.request('clients', {
            'id': 1,
            'name': 'Maria',
            'phone': '11999999999',
            'birth_date': '1995-05-15',
            'notes': 'Pele sensível'
        })[0], 200)

        self.assertEqual(self.request('procedures', {
            'id': 1,
            'name': 'Limpeza Profunda',
            'duration': 60,
            'price': 15000,
            'active': 1,
            'return_days': 30
        })[0], 200)

        data = self.request('data')[1]
        self.assertEqual(data['clients'][0]['birth_date'], '1995-05-15')
        self.assertEqual(data['procedures'][0]['return_days'], 30)

        # Verificar se a cliente qualifica para notificação de aniversário apenas com atendimento concluído
        has_completed_initially = any(a['client_id'] == 1 and a['status'] == 'concluido' for a in data['appointments'])
        self.assertFalse(has_completed_initially)

        # Adicionar atendimento concluído para a cliente
        appt = self.appointment('2030-05-15T10:00', client_id=1, status='concluido')
        self.assertEqual(self.request('appointments', appt)[0], 200)

        data_after = self.request('data')[1]
        has_completed_now = any(a['client_id'] == 1 and a['status'] == 'concluido' for a in data_after['appointments'])
        self.assertTrue(has_completed_now)

    def test_completed_whatsapp_template_persistence(self):
        self.bootstrap()
        _, data = self.request('data')
        default = data['settings']['wpp_templates']['completed_appt']
        self.assertIn('{cliente}', default)
        custom = 'Olá {cliente}, como foi seu {procedimento}?'
        self.assertEqual(self.request('settings', {'wpp_templates': {'completed_appt': custom}})[0], 200)
        self.assertEqual(self.request('data')[1]['settings']['wpp_templates']['completed_appt'], custom)
        self.assertEqual(self.request('settings', {'wpp_templates': {'confirm_appt': 'Confirmar {data}'}})[0], 200)
        self.assertEqual(self.request('data')[1]['settings']['wpp_templates']['completed_appt'], custom)
        self.assertEqual(self.request('settings', {'wpp_templates': {'completed_appt': 'x' * 1001}})[0], 400)
        self.assertEqual(self.request('data')[1]['settings']['wpp_templates']['completed_appt'], custom)

    def test_settings_and_procedures_enhancements(self):
        self.bootstrap()

        # 1. Verificar chaves padrão em settings
        data = self.request('data')[1]
        settings = data['settings']
        self.assertIn('day_schedules', settings)
        self.assertIn('profile', settings)
        self.assertIn('banner', settings)
        self.assertIn('pix', settings)
        self.assertIn('wpp_templates', settings)

        # 2. Atualizar configurações completas via POST /api/settings
        update_payload = {
            'days': [0, 1, 2, 3, 4, 5],
            'start': '09:00',
            'end': '18:00',
            'break_start': '12:00',
            'break_end': '13:00',
            'day_schedules': {
                '5': {
                    'custom': True,
                    'start': '08:00',
                    'end': '12:00',
                    'break_start': '',
                    'break_end': ''
                }
            },
            'profile': {
                'name': 'Clínica Dra. Ana',
                'tagline': 'Realçando sua beleza natural',
                'phone': '11988887777',
                'instagram': '@dra.ana.beleza',
                'address': 'Av. Paulista, 1000 - Sala 42',
                'maps_url': 'https://maps.google.com/?q=Av.+Paulista,+1000'
            },
            'banner': {
                'active': True,
                'type': 'promocao',
                'message': 'Promoção especial de Primavera!'
            },
            'pix': {
                'key': '11988887777',
                'type': 'telefone',
                'receiver': 'Ana Paula Silva',
                'bank': 'Banco Inter',
                'instructions': 'Envie o comprovante para confirmar.'
            },
            'wpp_templates': {
                'appointment_confirmation': 'Confirmação para {cliente}',
                'appointment_reminder': 'Lembrete para {cliente}',
                'return_alert': 'Retorno para {cliente}',
                'birthday_greeting': 'Parabéns {cliente}!',
                'public_confirmation': 'Olá {clinica}, agendamento de {cliente} para {procedimento} no dia {data}!'
            }
        }
        status, res = self.request('settings', update_payload)
        self.assertEqual(status, 200)

        # 3. Testar GET /api/public/info
        status, pub_info = self.request('public/info')
        self.assertEqual(status, 200)
        self.assertEqual(pub_info['clinic_name'], 'Clínica Dra. Ana')
        self.assertEqual(pub_info['settings']['banner']['message'], 'Promoção especial de Primavera!')
        self.assertEqual(pub_info['settings']['pix']['key'], '11988887777')
        self.assertTrue(pub_info['settings']['day_schedules']['5']['custom'])
        self.assertIn('output=embed', pub_info['settings']['profile']['maps_embed_url'])
        self.assertEqual(pub_info['settings']['profile']['maps_directions_url'], 'https://maps.google.com/?q=Av.+Paulista,+1000')
        self.assertEqual(pub_info['settings']['profile']['phone'], '11988887777')
        self.assertEqual(pub_info['settings']['profile']['formatted_phone'], '(11) 98888-7777')
        self.assertEqual(pub_info['phone'], '11988887777')
        self.assertEqual(pub_info['formatted_phone'], '(11) 98888-7777')
        self.assertEqual(pub_info['settings']['profile']['instagram'], 'dra.ana.beleza')

        # Testar validação de link inválido do Google Maps (deve começar com http/https)
        bad_maps_res = self.request('settings', {'profile': {'maps_url': 'javascript:alert(1)'}})
        self.assertEqual(bad_maps_res[0], 400)

        # Testar validação e formato do WhatsApp Oficial de Atendimento
        self.assertEqual(self.request('settings', {'profile': {'phone': '123'}})[0], 400)
        self.assertEqual(self.request('settings', {'profile': {'phone': 'telefone_invalido'}})[0], 400)
        self.assertEqual(self.request('settings', {'profile': {'phone': ''}})[0], 400)
        status_phone, _ = self.request('settings', {'profile': {'phone': '(11) 97777-8888'}})
        self.assertEqual(status_phone, 200)
        _, info_phone = self.request('public/info')
        self.assertEqual(info_phone['settings']['profile']['phone'], '11977778888')
        self.assertEqual(info_phone['settings']['profile']['formatted_phone'], '(11) 97777-8888')
        self.assertEqual(info_phone['phone'], '11977778888')
        self.assertEqual(info_phone['formatted_phone'], '(11) 97777-8888')

        # Testar validação do Perfil do Instagram (somente nome de usuário)
        self.assertEqual(self.request('settings', {'profile': {'instagram': 'perfil com espaco'}})[0], 400)
        self.assertEqual(self.request('settings', {'profile': {'instagram': 'perfil!@#'}})[0], 400)
        self.assertEqual(self.request('settings', {'profile': {'instagram': 'a' * 35}})[0], 400)
        status_insta_url, _ = self.request('settings', {'profile': {'instagram': 'https://www.instagram.com/clinica.oficial/'}})
        self.assertEqual(status_insta_url, 200)
        _, info_insta = self.request('public/info')
        self.assertEqual(info_insta['settings']['profile']['instagram'], 'clinica.oficial')


        # 4. Testar disponibilidade em sábado personalizado (2030-01-12 é sábado = dia 5)
        # Horário 08:00 a 12:00 sem intervalo
        status, slots_data = self.request('public/available-slots?date=2030-01-12&duration=60')
        self.assertEqual(status, 200)
        self.assertIn('08:00', slots_data['slots'])
        self.assertIn('10:45', slots_data['slots'])
        # Em dia personalizado, o "Fim" (12:00) é o último horário de início ofertado
        self.assertIn('12:00', slots_data['slots'])
        self.assertNotIn('12:15', slots_data['slots'])
        self.assertNotIn('14:00', slots_data['slots'])
        # Painel interno segue a mesma regra
        self.assertEqual(self.request('appointments', self.appointment('2030-01-12T12:15'))[0], 400)
        self.assertEqual(self.request('appointments', self.appointment('2030-01-12T12:00'))[0], 200)

        # 5. Criar procedimentos com destaque e preço promocional
        # Procedimento 2: Não destacado, preço normal
        self.assertEqual(self.request('procedures', {
            'name': 'Massagem Relaxante',
            'duration': 50,
            'price': 10000,
            'promo_price': 0,
            'is_featured': 0,
            'active': 1
        })[0], 200)

        # Procedimento 3: Destaque com preço promocional
        self.assertEqual(self.request('procedures', {
            'name': 'Harmonização Facial',
            'duration': 60,
            'price': 50000,
            'promo_price': 39900,
            'is_featured': 1,
            'active': 1
        })[0], 200)

        # 6. Testar GET /api/public/procedures (ordenação por is_featured DESC)
        status, pub_procs = self.request('public/procedures')
        self.assertEqual(status, 200)
        procs_list = pub_procs['procedures']
        # Harmonização Facial deve ser o primeiro da lista pois is_featured=1
        self.assertEqual(procs_list[0]['name'], 'Harmonização Facial')
        self.assertEqual(procs_list[0]['is_featured'], 1)
        self.assertEqual(procs_list[0]['promo_price'], 39900)

        # 7. Testar POST /api/public/appointments com procedimento promocional
        # O valor calculado deve ser o promo_price (39900)
        status, appt_res = self.request('public/appointments', {
            'name': 'Carla Souza',
            'phone': '11977776666',
            'procedure_ids': [procs_list[0]['id']],
            'start': '2030-01-12T08:00'
        })
        self.assertEqual(status, 200)
        self.assertEqual(appt_res['price'], 39900)

    def test_testimonials_public_and_moderation(self):
        self.bootstrap()
        # 1. Enviar avaliação pública pelo cliente
        status, res = self.request('public/testimonials', {
            'client_name': 'Juliana Costa',
            'rating': 5,
            'procedure_name': 'Harmonização Facial',
            'comment': 'Amei o resultado, atendimento impecável e sem dor!',
            'avatar_url': 'https://example.com/avatar.jpg'
        })
        self.assertEqual(status, 200)
        self.assertTrue(res.get('ok'))

        # 2. Verificar que ainda NÃO aparece na listagem pública de aprovados
        status, pub_res = self.request('public/testimonials')
        self.assertEqual(status, 200)
        self.assertEqual(len(pub_res['testimonials']), 0)

        # 3. No painel autenticado, verificar que o depoimento pendente existe
        status, admin_res = self.request('testimonials')
        self.assertEqual(status, 200)
        testimonials = admin_res['testimonials']
        self.assertEqual(len(testimonials), 1)
        self.assertEqual(testimonials[0]['client_name'], 'Juliana Costa')
        self.assertEqual(testimonials[0]['approved'], 0)
        t_id = testimonials[0]['id']

        # 4. Dona modera e aprova o depoimento
        status, mod_res = self.request('testimonials/moderate', {
            'id': t_id,
            'approved': 1
        })
        self.assertEqual(status, 200)

        # 5. Agora deve aparecer na rota pública de depoimentos do site institucional e em /api/data
        status, pub_res = self.request('public/testimonials')
        self.assertEqual(status, 200)
        self.assertEqual(len(pub_res['testimonials']), 1)
        self.assertEqual(pub_res['testimonials'][0]['comment'], 'Amei o resultado, atendimento impecável e sem dor!')

        # 6. Verificar que testimonials está presente no payload completo de /api/data
        status, data_res = self.request('data')
        self.assertEqual(status, 200)
        self.assertIn('testimonials', data_res)
        self.assertEqual(len(data_res['testimonials']), 1)
        self.assertEqual(data_res['testimonials'][0]['approved'], 1)

        # 7. Testar exclusão do depoimento via /api/testimonials/delete
        status, del_res = self.request('testimonials/delete', {'id': t_id})
        self.assertEqual(status, 200)
        self.assertTrue(del_res.get('ok'))

        # 8. Verificar que foi removido
        status, admin_after = self.request('testimonials')
        self.assertEqual(status, 200)
        self.assertEqual(len(admin_after['testimonials']), 0)

        # 9. Tentar excluir depoimento inexistente deve retornar erro 400
        status, err_del = self.request('testimonials/delete', {'id': 9999})
        self.assertEqual(status, 400)


    def test_testimonial_photos_consent_and_access(self):
        self.bootstrap()
        png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')
        photo = {'stage': 'before', 'data': 'data:image/png;base64,' + base64.b64encode(png).decode()}
        payload = {'client_name': 'Cliente Teste', 'rating': 5, 'comment': 'Gostei do resultado.', 'photos': [photo]}
        self.assertEqual(self.request('public/testimonials', payload)[0], 400)
        self.assertEqual(self.request('testimonials')[1]['testimonials'], [])
        payload['photo_consent'] = True
        for invalid in [{'stage': 'other', 'data': photo['data']}, {'stage': 'before', 'data': 'data:image/png;base64,@@@'}, {'stage': 'after', 'data': 'data:image/png;base64,YWJj'}, {'stage': 'before', 'data': 'data:image/svg+xml;base64,YWJj'}]:
            self.assertEqual(self.request('public/testimonials', dict(payload, photos=[photo, invalid]))[0], 400)
        self.assertEqual(self.request('public/testimonials', dict(payload, photos=[photo] * 7))[0], 400)
        self.assertEqual(self.request('public/testimonials', dict(payload, photo_consent='true'))[0], 400)
        self.assertEqual(self.request('testimonials')[1]['testimonials'], [])
        payload['photos'] = [photo, dict(photo, stage='after'), photo, dict(photo, stage='after')]
        self.assertEqual(self.request('public/testimonials', payload)[0], 200)
        item = self.request('data')[1]['testimonials'][0]
        self.assertTrue(item['photo_consent_at'])
        self.assertEqual(len(item['photos']), 4)
        self.assertEqual([p['stage'] for p in item['photos']], ['before', 'after', 'before', 'after'])
        photo_id = item['photos'][0]['id']

        def get_photo(public=True, cookie=''):
            connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port)
            connection.request('GET', f"/api/{'public/' if public else ''}testimonial-photos/{photo_id}", headers={'Cookie': cookie})
            response = connection.getresponse()
            result = (response.status, response.getheader('Content-Type'), response.read())
            connection.close()
            return result

        self.assertEqual(get_photo()[0], 404)
        self.assertEqual(get_photo(public=False)[0], 401)
        self.assertEqual(get_photo(public=False, cookie=self.cookie), (200, 'image/png', png))
        self.request('testimonials/moderate', {'id': item['id'], 'approved': 1})
        public = self.request('public/testimonials')[1]['testimonials'][0]
        self.assertNotIn('photo_consent_at', public)
        self.assertTrue(public['photos'][0]['url'].startswith('/api/public/testimonial-photos/'))
        self.assertEqual(get_photo(), (200, 'image/png', png))
        self.request('testimonials/moderate', {'id': item['id'], 'approved': 0})
        self.assertEqual(get_photo()[0], 404)
        self.request('testimonials/delete', {'id': item['id']})
        self.assertEqual(get_photo(public=False, cookie=self.cookie)[0], 404)
        with self.module.connect() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM testimonial_photos').fetchone()[0], 0)

    def test_categories_three_professionals_and_aesthetic_blocking_flag(self):
        self.bootstrap()
        # Cria procedimentos nas 4 categorias (cabelo e unhas ignoram flag de bloqueio)
        self.assertEqual(self.request('procedures', {
            'name': 'Escova Modelada', 'duration': 60, 'price': 12000, 'active': 1,
            'category': 'cabelo', 'blocks_other_areas': 1
        })[0], 200)
        self.assertEqual(self.request('procedures', {
            'name': 'Alongamento de Unhas', 'duration': 60, 'price': 15000, 'active': 1,
            'category': 'unhas', 'blocks_other_areas': 1
        })[0], 200)
        self.assertEqual(self.request('procedures', {
            'name': 'Extensão de Cílios', 'duration': 60, 'price': 18000, 'active': 1,
            'category': 'cilios', 'blocks_other_areas': 1
        })[0], 200)
        self.assertEqual(self.request('procedures', {
            'name': 'Limpeza Relaxante Exclusiva', 'duration': 60, 'price': 22000, 'active': 1,
            'category': 'estetica', 'blocks_other_areas': 1
        })[0], 200)

        procs = {p['name']: p for p in self.request('data')[1]['procedures']}
        self.assertEqual(procs['Escova Modelada']['blocks_other_areas'], 0)
        self.assertEqual(procs['Alongamento de Unhas']['blocks_other_areas'], 0)
        self.assertEqual(procs['Extensão de Cílios']['blocks_other_areas'], 0)
        self.assertEqual(procs['Limpeza Relaxante Exclusiva']['blocks_other_areas'], 1)

        cabelo_id = procs['Escova Modelada']['id']
        unhas_id = procs['Alongamento de Unhas']['id']
        cilios_id = procs['Extensão de Cílios']['id']
        relax_id = procs['Limpeza Relaxante Exclusiva']['id']

        # Agendar Cabelo, Unhas e Cílios no mesmo horário (3 profissionais distintas) -> permitido!
        self.assertEqual(self.request('public/appointments', {
            'name': 'Ana Cabelo', 'phone': '11911111111', 'procedure_ids': [cabelo_id], 'start': '2030-01-07T10:00'
        })[0], 200)
        self.assertEqual(self.request('public/appointments', {
            'name': 'Bia Unhas', 'phone': '11922222222', 'procedure_ids': [unhas_id], 'start': '2030-01-07T10:00'
        })[0], 200)
        self.assertEqual(self.request('public/appointments', {
            'name': 'Carla Cílios', 'phone': '11933333333', 'procedure_ids': [cilios_id], 'start': '2030-01-07T10:00'
        })[0], 200)

        # Estética (id 1) divide agenda com Cílios (mesma profissional Estética Facial) -> conflito às 10:00!
        self.assertEqual(self.request('public/appointments', {
            'name': 'Duda Estética', 'phone': '11944444444', 'procedure_ids': [1], 'start': '2030-01-07T10:00'
        })[0], 400)

        # Estética com flag de bloqueio às 14:00 bloqueia Cabelo e Unhas às 14:00
        self.assertEqual(self.request('public/appointments', {
            'name': 'Eva Relax', 'phone': '11955555555', 'procedure_ids': [relax_id], 'start': '2030-01-07T14:00'
        })[0], 200)
        self.assertEqual(self.request('public/appointments', {
            'name': 'Fabi Cabelo', 'phone': '11966666666', 'procedure_ids': [cabelo_id], 'start': '2030-01-07T14:00'
        })[0], 400)

        # Slots públicos para Cabelo: 14:00 está reservado (por causa da estética bloqueadora), 16:00 livre
        status, slots_cabelo = self.request(f'public/available-slots?date=2030-01-07&duration=60&procedure_ids={cabelo_id}')
        self.assertEqual(status, 200)
        self.assertIn('14:00', slots_cabelo['reserved_slots'])
        self.assertNotIn('14:00', slots_cabelo['slots'])
        self.assertIn('16:00', slots_cabelo['slots'])

        # Reciprocidade: se Cabelo está às 16:00, estética com flag de bloqueio NÃO pode ser marcada às 16:00
        self.assertEqual(self.request('public/appointments', {
            'name': 'Gabi Cabelo', 'phone': '11977777777', 'procedure_ids': [cabelo_id], 'start': '2030-01-07T16:00'
        })[0], 200)
        self.assertEqual(self.request('public/appointments', {
            'name': 'Helena Relax', 'phone': '11988888888', 'procedure_ids': [relax_id], 'start': '2030-01-07T16:00'
        })[0], 400)

    def test_reactivate_canceled_and_assisted_reschedule_and_public_reschedule(self):
        self.bootstrap()
        # Criar 2 clientes
        self.request('clients', {'name': 'Cliente Dois', 'phone': '11922223333'})
        data = self.request('data')[1]
        c2 = [c['id'] for c in data['clients'] if c['phone'] == '11922223333'][0]
        c1 = [c['id'] for c in data['clients'] if c['id'] != c2][0]

        # Criar pacote ativo e conferir exposição pública
        self.assertEqual(self.request('packages', {
            'name': 'Combo 4 Sessões', 'total_sessions': 4, 'price': 50000, 'procedure_id': 1, 'active': 1
        })[0], 200)
        pub_procs = self.request('public/procedures')[1]
        self.assertEqual(len(pub_procs['packages']), 1)
        self.assertEqual(pub_procs['packages'][0]['name'], 'Combo 4 Sessões')

        # Criar atendimento e cancelar
        self.assertEqual(self.request('appointments', {
            'client_id': c1, 'procedure_ids': [1], 'start': '2030-01-08T09:00', 'status': 'agendado', 'price': 15000, 'received': 0
        })[0], 200)
        appt1_id = self.request('data')[1]['appointments'][0]['id']
        self.assertEqual(self.request('appointments', {
            'id': appt1_id, 'client_id': c1, 'procedure_ids': [1], 'start': '2030-01-08T09:00', 'status': 'cancelado', 'price': 15000, 'received': 0
        })[0], 200)

        # Reativar cancelado com horário livre -> sucesso
        self.assertEqual(self.request('appointments/reactivate', {'id': appt1_id})[0], 200)
        self.assertEqual(self.request('data')[1]['appointments'][0]['status'], 'agendado')

        # Cancelar novamente, ocupar horário com c2, tentar reativar appt1 -> bloqueado (400)
        self.request('appointments', {
            'id': appt1_id, 'client_id': c1, 'procedure_ids': [1], 'start': '2030-01-08T09:00', 'status': 'cancelado', 'price': 15000, 'received': 0
        })
        self.assertEqual(self.request('appointments', {
            'client_id': c2, 'procedure_ids': [1], 'start': '2030-01-08T09:00', 'status': 'agendado', 'price': 15000, 'received': 0
        })[0], 200)
        self.assertEqual(self.request('appointments/reactivate', {'id': appt1_id})[0], 400)

        # Tentar criar agendamento em horário ocupado por c2 -> retorna code=appointment_conflict e conflicts
        appt2_id = [a['id'] for a in self.request('data')[1]['appointments'] if a['client_id'] == c2][0]
        status, conflict_body = self.request('appointments', {
            'client_id': c1, 'procedure_ids': [1], 'start': '2030-01-08T09:00', 'status': 'agendado', 'price': 15000, 'received': 0
        })
        self.assertEqual(status, 400)
        self.assertEqual(conflict_body.get('code'), 'appointment_conflict')
        self.assertEqual(conflict_body['conflicts'][0]['id'], appt2_id)

        # Sobreposição assistida: move appt2 para 11:00 e cria novo para c1 às 09:00 atomicamente
        status, swap_res = self.request('appointments/reschedule-and-create', {
            'existing_id': appt2_id,
            'existing_start': '2030-01-08T11:00',
            'new_appointment': {
                'client_id': c1, 'procedure_ids': [1], 'start': '2030-01-08T09:00', 'price': 15000, 'notes': 'Encaixe combinado'
            }
        })
        self.assertEqual(status, 200)
        appts_map = {a['id']: a for a in self.request('data')[1]['appointments']}
        self.assertEqual(appts_map[appt2_id]['start'], '2030-01-08T11:00')
        self.assertEqual(appts_map[swap_res['new_id']]['start'], '2030-01-08T09:00')

        # RN-08 / RN-13: Consulta pública por telefone mostra apenas os agendamentos de c2 e permite reagendar
        status, lookup = self.request('public/appointments/lookup', {'phone': '11922223333'})
        self.assertEqual(status, 200)
        self.assertEqual(len(lookup['appointments']), 1)
        self.assertEqual(lookup['appointments'][0]['id'], appt2_id)

        status, resched = self.request('public/appointments/reschedule', {
            'phone': '11922223333', 'appointment_id': appt2_id, 'start': '2030-01-08T15:00'
        })
        self.assertEqual(status, 200)
        self.assertEqual(resched['start'], '2030-01-08T15:00')
        # Não pode reagendar atendimento de outra cliente
        status, _ = self.request('public/appointments/reschedule', {
            'phone': '11922223333', 'appointment_id': swap_res['new_id'], 'start': '2030-01-08T16:00'
        })
        self.assertEqual(status, 400)


if __name__ == '__main__':
    unittest.main()


