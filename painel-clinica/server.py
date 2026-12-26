"""Servidor HTTP da Doutora da Beleza: Padrão em Camadas Leves (Zero-Dependencies)."""
import json
import os
import sqlite3
import sys
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

# Garante que os módulos locais fiquem no sys.path mesmo ao carregar dinamicamente
ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from core.config import PORT, SECURE, MAX_PHOTOS, MAX_PHOTO_BYTES, get_data_dir, get_db_path
from core.exceptions import Invalid
from db.connection import connect, init_db
from routes.api_router import handle_get as handle_api_get, handle_post as handle_api_post
from routes.static_router import serve_static


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Não registrar dados de clientes ou credenciais
        pass

    def json_response(self, status: int, value: dict, cookie: str = None, is_public: bool = False):
        payload = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if is_public or (hasattr(self, 'path') and self.path.startswith('/api/public/')):
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        if cookie:
            self.send_header('Set-Cookie', cookie)
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/public/') or parsed.path.startswith('/api/procedure-photos/'):
            self.send_response(204)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Max-Age', '86400')
            self.end_headers()
            return
        self.send_response(405)
        self.end_headers()

    def get_session_token(self) -> str:
        try:
            cookie = SimpleCookie(self.headers.get('Cookie', ''))
            return cookie['session'].value if 'session' in cookie else ''
        except Exception:
            return ''

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path.startswith('/api/'):
            with connect() as db:
                token = self.get_session_token()
                handle_api_get(self, parsed, db, token)
            return

        served = serve_static(self, path)
        if not served:
            self.send_error(404)

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            origin = self.headers.get('Origin')
            if not path.startswith('/api/public/'):
                if origin and urlparse(origin).netloc != self.headers.get('Host'):
                    self.json_response(403, {'error': 'Origem inválida.'})
                    return

            length = int(self.headers.get('Content-Length', '0'))
            limit = MAX_PHOTOS * ((MAX_PHOTO_BYTES + 2) // 3 * 4) + 65536 if path in ('/api/procedures', '/api/public/testimonials') else 65536
            if not 0 < length <= limit or not self.headers.get('Content-Type', '').startswith('application/json'):
                raise Invalid('Requisição inválida.')

            raw_body = self.rfile.read(length)
            data = json.loads(raw_body)
            if not isinstance(data, dict):
                raise Invalid('Requisição inválida.')

            with connect() as db:
                token = self.get_session_token()
                client_address = self.client_address[0]
                handle_api_post(self, path, data, db, token, client_address)

        except (Invalid, ValueError, json.JSONDecodeError) as error:
            body = {'error': str(error) if isinstance(error, Invalid) else 'Dados inválidos.'}
            if isinstance(error, Invalid) and getattr(error, 'extra', None):
                body.update(error.extra)
            self.json_response(400, body)
        except sqlite3.Error:
            self.json_response(500, {'error': 'Não foi possível salvar. Tente novamente.'})


if __name__ == '__main__':
    host = os.environ.get('HOST', '127.0.0.1')
    print(f'Painel da Doutoras da Beleza: http://{host}:{PORT}')
    ThreadingHTTPServer((host, PORT), Handler).serve_forever()
