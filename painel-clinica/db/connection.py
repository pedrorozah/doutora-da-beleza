import json
import sqlite3
from core.config import get_db_path

_INITIALIZED_DBS = set()


def init_db(db: sqlite3.Connection):
    db.executescript('''
    CREATE TABLE IF NOT EXISTS owner (id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS account_recovery (id INTEGER PRIMARY KEY CHECK(id=1), token_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS login_attempts (address TEXT PRIMARY KEY, failures INTEGER NOT NULL, locked_until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS clients (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', birth_date TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS procedures (id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', duration INTEGER NOT NULL, price INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, return_days INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, is_featured INTEGER NOT NULL DEFAULT 0, promo_price INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS procedure_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, procedure_id INTEGER NOT NULL REFERENCES procedures(id), name TEXT NOT NULL, mime TEXT NOT NULL, content BLOB NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS appointments (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES clients(id), procedure_id INTEGER NOT NULL REFERENCES procedures(id), procedure_name TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, duration INTEGER NOT NULL, price INTEGER NOT NULL, status TEXT NOT NULL, received INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS appointment_time ON appointments(start,end);
    CREATE TABLE IF NOT EXISTS blocks (id INTEGER PRIMARY KEY, start TEXT NOT NULL, end TEXT NOT NULL, reason TEXT NOT NULL);
    
    -- Módulo 3: Financeiro, Meios de Pagamento e Despesas
    CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        appointment_id INTEGER REFERENCES appointments(id),
        client_id INTEGER NOT NULL REFERENCES clients(id),
        amount INTEGER NOT NULL,
        method TEXT NOT NULL CHECK(method IN ('pix', 'credito', 'debito', 'dinheiro', 'outro')),
        installments INTEGER NOT NULL DEFAULT 1,
        paid_at TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        amount INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        paid_at TEXT NOT NULL DEFAULT ''
    );

    -- Módulo 4: Pacotes de Sessões
    CREATE TABLE IF NOT EXISTS packages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        total_sessions INTEGER NOT NULL,
        price INTEGER NOT NULL,
        procedure_id INTEGER REFERENCES procedures(id),
        notes TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS client_packages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER NOT NULL REFERENCES clients(id),
        package_id INTEGER NOT NULL REFERENCES packages(id),
        total_sessions INTEGER NOT NULL,
        used_sessions INTEGER NOT NULL DEFAULT 0,
        paid INTEGER NOT NULL DEFAULT 0,
        purchased_at TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT ''
    );

    -- Depoimentos e Avaliações de Pacientes
    CREATE TABLE IF NOT EXISTS testimonials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_name TEXT NOT NULL,
        rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
        procedure_name TEXT NOT NULL DEFAULT '',
        comment TEXT NOT NULL,
        avatar_url TEXT NOT NULL DEFAULT '',
        approved INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
    );
    ''')

    db.executescript('''
    CREATE TABLE IF NOT EXISTS testimonial_photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        testimonial_id INTEGER NOT NULL REFERENCES testimonials(id) ON DELETE CASCADE,
        stage TEXT NOT NULL CHECK(stage IN ('before','after')),
        mime TEXT NOT NULL, content BLOB NOT NULL, position INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS testimonial_photo_parent ON testimonial_photos(testimonial_id);
    ''')
    if 'photo_consent_at' not in {row[1] for row in db.execute('PRAGMA table_info(testimonials)')}:
        db.execute("ALTER TABLE testimonials ADD COLUMN photo_consent_at TEXT NOT NULL DEFAULT ''")

    # Migrações seguras de colunas caso o banco já exista
    if 'fee_amount' not in {row[1] for row in db.execute('PRAGMA table_info(payments)')}:
        db.execute('ALTER TABLE payments ADD COLUMN fee_amount INTEGER NOT NULL DEFAULT 0')
    if 'procedure_ids' not in {row[1] for row in db.execute('PRAGMA table_info(appointments)')}:
        db.execute("ALTER TABLE appointments ADD COLUMN procedure_ids TEXT NOT NULL DEFAULT '[]'")
    try:
        db.execute("ALTER TABLE clients ADD COLUMN birth_date TEXT NOT NULL DEFAULT ''")
    except sqlite3.OperationalError:
        pass
    try:
        db.execute("ALTER TABLE procedures ADD COLUMN return_days INTEGER NOT NULL DEFAULT 0")
    except sqlite3.OperationalError:
        pass
    try:
        db.execute("ALTER TABLE procedures ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0")
    except sqlite3.OperationalError:
        pass
    try:
        db.execute("ALTER TABLE procedures ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0")
    except sqlite3.OperationalError:
        pass
    try:
        db.execute("ALTER TABLE procedures ADD COLUMN promo_price INTEGER NOT NULL DEFAULT 0")
    except sqlite3.OperationalError:
        pass
    proc_cols = {row[1] for row in db.execute('PRAGMA table_info(procedures)')}
    if 'category' not in proc_cols:
        db.execute("ALTER TABLE procedures ADD COLUMN category TEXT NOT NULL DEFAULT 'estetica'")
    if 'blocks_other_areas' not in proc_cols:
        db.execute("ALTER TABLE procedures ADD COLUMN blocks_other_areas INTEGER NOT NULL DEFAULT 0")

    initial = {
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
            'confirm_appt': 'Olá {cliente}! ✨ Passando para confirmar seu horário na {clinica}:\n📅 {data} às {horario}\n💆‍♀️ Tratamento: {procedimento}\n\nPodemos confirmar seu atendimento? Estamos te esperando!',
            'cancel_appt': 'Olá {cliente}! Vimos que seu atendimento de {procedimento} na {clinica} foi cancelado. Gostaríamos de ajudar você a encontrar um novo horário. Você gostaria de reagendar? Qual dia e período ficam melhores?',
            'crm_return': 'Olá {cliente}! ✨ Já faz {dias_retorno} dias desde o seu procedimento de {procedimento} na {clinica}. Está no momento ideal para manter seus resultados com um retoque/revisão. Vamos agendar seu horário?',
            'crm_birthday': 'Parabéns {cliente}! 🎉 A equipe da {clinica} te deseja um ano maravilhoso, cheio de saúde, luz e momentos especiais de autocuidado! Preparamos um presente especial para o seu mês de aniversário: venha comemorar cuidando de você! ✨',
            'public_confirmation': 'Olá! Acabei de realizar um agendamento online na {clinica}:\n\n✨ *Cliente:* {cliente}\n💆‍♀️ *Tratamento:* {procedimento}\n📅 *Data:* {data} às {horario}\n💰 *Valor:* {valor}\n\nPoderia me confirmar?'
        }
    }
    db.execute('INSERT OR IGNORE INTO settings VALUES(1,?)', (json.dumps(initial),))
    db.commit()


def connect() -> sqlite3.Connection:
    db_path = str(get_db_path())
    db = sqlite3.connect(db_path, timeout=15)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    if db_path not in _INITIALIZED_DBS:
        init_db(db)
        _INITIALIZED_DBS.add(db_path)
    return db
