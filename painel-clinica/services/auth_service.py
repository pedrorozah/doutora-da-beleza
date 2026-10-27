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

    hashed = hashlib.scrypt(password.encode(), salt=bytes.fromhex(owner['salt']), n=16384, r=8, p=1).hex()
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
