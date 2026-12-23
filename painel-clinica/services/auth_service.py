import hashlib
import hmac
import secrets
import time
from typing import Dict, Any, Tuple
from core.exceptions import Invalid
from core.validators import string
from core.config import SECURE


def get_token_hash(raw_token: str) -> str:
    if not raw_token:
        return ''
    return hashlib.sha256(raw_token.encode()).hexdigest()


def is_authenticated(db, raw_token: str) -> bool:
    token_hash = get_token_hash(raw_token)
    if not token_hash:
        return False
    return bool(db.execute('SELECT 1 FROM sessions WHERE token=? AND expires>?', (token_hash, int(time.time()))).fetchone())


def get_session_info(db, raw_token: str) -> Dict[str, Any]:
    owner = db.execute('SELECT name FROM owner').fetchone()
    auth = is_authenticated(db, raw_token)
    return {
        'setup': owner is None,
        'authenticated': auth,
        'name': owner['name'] if owner and auth else ''
    }


def handle_setup(db, data: dict, address: str) -> Tuple[str, str]:
    attempts = db.execute('SELECT * FROM login_attempts WHERE address=?', (address,)).fetchone()
    if attempts and attempts['locked_until'] > int(time.time()):
        raise Invalid('Muitas tentativas. Aguarde 15 minutos antes de entrar novamente.')

    owner = db.execute('SELECT * FROM owner').fetchone()
    if owner:
        raise Invalid('A conta já foi criada. Faça login.')

    name = string(data, 'name', 1, 100)
    password = string(data, 'password', 10, 256)
    salt = secrets.token_hex(16)
    hashed = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()
    db.execute('INSERT INTO owner VALUES(1,?,?,?)', (name, salt, hashed))

    db.execute('DELETE FROM login_attempts WHERE address=?', (address,))
    token = secrets.token_urlsafe(32)
    db.execute('DELETE FROM sessions WHERE expires<=?', (int(time.time()),))
    db.execute('INSERT INTO sessions VALUES(?,?)', (get_token_hash(token), int(time.time()) + 28800))
    
    cookie = f'session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800' + ('; Secure' if SECURE else '')
    return token, cookie


def handle_login(db, data: dict, address: str) -> Tuple[bool, str, str]:
    attempts = db.execute('SELECT * FROM login_attempts WHERE address=?', (address,)).fetchone()
    if attempts and attempts['locked_until'] > int(time.time()):
        return False, 'locked', 'Muitas tentativas. Aguarde 15 minutos antes de entrar novamente.'

    password = string(data, 'password', 10, 256)
    owner = db.execute('SELECT * FROM owner').fetchone()
    if not owner:
        raise Invalid('Crie a conta primeiro.')

    hashed = hashlib.scrypt(password.strip().encode(), salt=bytes.fromhex(owner['salt']), n=16384, r=8, p=1).hex()
    if not hmac.compare_digest(hashed, owner['password']):
        failures = (attempts['failures'] if attempts and attempts['locked_until'] == 0 else 0) + 1
        locked_until = int(time.time()) + 900 if failures >= 5 else 0
        db.execute('INSERT OR REPLACE INTO login_attempts VALUES(?,?,?)', (address, failures, locked_until))
        db.commit()
        return False, 'invalid_password', 'Senha incorreta.'

    db.execute('DELETE FROM login_attempts WHERE address=?', (address,))
    token = secrets.token_urlsafe(32)
    db.execute('DELETE FROM sessions WHERE expires<=?', (int(time.time()),))
    db.execute('INSERT INTO sessions VALUES(?,?)', (get_token_hash(token), int(time.time()) + 28800))
    cookie = f'session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800' + ('; Secure' if SECURE else '')
    return True, token, cookie


def handle_logout(db, raw_token: str) -> str:
    token_hash = get_token_hash(raw_token)
    if token_hash:
        db.execute('DELETE FROM sessions WHERE token=?', (token_hash,))
    return 'session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'

def password_matches(db, password: str) -> bool:
    owner = db.execute('SELECT salt,password FROM owner WHERE id=1').fetchone()
    if not owner or not isinstance(password, str) or len(password) > 256:
        return False
    digest = hashlib.scrypt(password.strip().encode(), salt=bytes.fromhex(owner['salt']), n=16384, r=8, p=1).hex()
    return hmac.compare_digest(digest, owner['password'])


def set_password(db, password: str):
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1).hex()
    db.execute('UPDATE owner SET salt=?,password=? WHERE id=1', (salt.hex(), digest))
    db.execute('DELETE FROM sessions')
    db.execute('DELETE FROM account_recovery')
    db.execute('DELETE FROM login_attempts')


def create_recovery_code(db, data: dict) -> str:
    if not password_matches(db, data.get('password')):
        raise Invalid('Senha atual incorreta.')
    code = secrets.token_urlsafe(32)
    db.execute('INSERT OR REPLACE INTO account_recovery VALUES(1,?)', (get_token_hash(code),))
    return code


def recover_password(db, data: dict, address: str) -> tuple[bool, str]:
    key = 'recovery:' + address
    attempts = db.execute('SELECT * FROM login_attempts WHERE address=?', (key,)).fetchone()
    now = int(time.time())
    if attempts and attempts['locked_until'] > now:
        return False, 'Muitas tentativas. Aguarde 15 minutos.'
    password = string(data, 'password', 10, 256)
    code = string(data, 'code', 1, 256)
    stored = db.execute('SELECT token_hash FROM account_recovery WHERE id=1').fetchone()
    if not stored or not hmac.compare_digest(get_token_hash(code), stored['token_hash']):
        failures = (attempts['failures'] if attempts and not attempts['locked_until'] else 0) + 1
        db.execute('INSERT OR REPLACE INTO login_attempts VALUES(?,?,?)',
                   (key, failures, now + 900 if failures >= 5 else 0))
        return False, 'Código inválido ou indisponível.'
    set_password(db, password)
    return True, ''


def change_password(db, data: dict):
    if not password_matches(db, data.get('current_password')):
        raise Invalid('Senha atual incorreta.')
    set_password(db, string(data, 'password', 10, 256))
