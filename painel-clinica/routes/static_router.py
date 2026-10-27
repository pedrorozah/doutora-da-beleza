import os
from pathlib import Path
from core.config import ROOT

MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8',
    '.ico': 'image/x-icon',
}

EXACT_ROUTES = {
    '/': ('index.html', 'text/html; charset=utf-8'),
    '/agendar': ('agendar.html', 'text/html; charset=utf-8'),
    '/app.js': ('app.js', 'text/javascript; charset=utf-8'),
    '/style.css': ('style.css', 'text/css; charset=utf-8'),
    '/logo.png': ('logo.png', 'image/png'),
    '/monograma-logo.png': ('monograma-logo.png', 'image/png'),
}


def serve_static(handler, path: str) -> bool:
    # A coleta de avaliações pertence exclusivamente ao site institucional.
    if path.strip('/').lower() in {'avaliar', 'avaliar.html'}:
        return False

    if path in EXACT_ROUTES:
        rel_path, mime = EXACT_ROUTES[path]
        file_path = ROOT / rel_path
        if file_path.is_file():
            send_file_response(handler, file_path, mime)
            return True
        return False

    # Permitir arquivos na pasta js ou outros assets com extensão conhecida
    clean_path = path.lstrip('/')
    if not clean_path or '..' in clean_path:
        return False

    file_path = (ROOT / clean_path).resolve()
    if file_path == (ROOT / 'avaliar.html').resolve():
        return False
    # Proteção estrita contra directory traversal
    try:
        file_path.relative_to(ROOT.resolve())
    except ValueError:
        return False

    if file_path.is_file():
        ext = file_path.suffix.lower()
        mime = MIME_TYPES.get(ext, 'application/octet-stream')
        send_file_response(handler, file_path, mime)
        return True

    return False


def send_file_response(handler, file_path: Path, mime: str):
    payload = file_path.read_bytes()
    handler.send_response(200)
    handler.send_header('Content-Type', mime)
    handler.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
    handler.send_header('X-Content-Type-Options', 'nosniff')
    handler.send_header('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-src 'self' https://www.google.com https://maps.google.com; base-uri 'none'; frame-ancestors 'none'")
    handler.end_headers()
    handler.wfile.write(payload)
