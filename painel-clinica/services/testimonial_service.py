import base64
import binascii
from datetime import datetime
from core.config import MAX_PHOTOS, MAX_PHOTO_BYTES
from core.exceptions import Invalid
from core.validators import string, number


def testimonials_with_photos(db, public=False):
    query = 'SELECT * FROM testimonials'
    if public:
        query += ' WHERE approved=1'
    query += ' ORDER BY id DESC' + (' LIMIT 20' if public else '')
    items = [dict(row) for row in db.execute(query)]
    for item in items:
        prefix = '/api/public' if public else '/api'
        item['photos'] = [dict(id=row['id'], stage=row['stage'],
                              url=f"{prefix}/testimonial-photos/{row['id']}")
                          for row in db.execute('SELECT id,stage FROM testimonial_photos WHERE testimonial_id=? ORDER BY position,id', (item['id'],))]
        if public:
            item.pop('photo_consent_at', None)
            item.pop('approved', None)
    return items


def create_testimonial(db, data):
    name = string(data, 'client_name', 2, 80)
    rating = number(data, 'rating', 1, 5)
    procedure = string(data, 'procedure_name', 0, 500) if 'procedure_name' in data else ''
    comment = string(data, 'comment', 3, 1000)
    avatar = string(data, 'avatar_url', 0, 500) if 'avatar_url' in data else ''
    photos = data.get('photos', [])
    if not isinstance(photos, list) or len(photos) > MAX_PHOTOS:
        raise Invalid('Envie até 6 fotos no total.')
    if photos and data.get('photo_consent') is not True:
        raise Invalid('Autorize a publicação das fotos antes de enviar.')
    decoded = []
    for photo in photos:
        if not isinstance(photo, dict) or photo.get('stage') not in ('before', 'after'):
            raise Invalid('Identifique cada foto como antes ou depois.')
        encoded = photo.get('data')
        if not isinstance(encoded, str) or len(encoded) > MAX_PHOTO_BYTES * 4 // 3 + 100:
            raise Invalid('Cada foto deve ter até 5 MB.')
        header, _, value = encoded.partition(',')
        mime = {'data:image/jpeg;base64': 'image/jpeg', 'data:image/png;base64': 'image/png', 'data:image/webp;base64': 'image/webp'}.get(header)
        if not mime:
            raise Invalid('Use fotos JPG, PNG ou WebP.')
        try:
            content = base64.b64decode(value, validate=True)
        except (binascii.Error, ValueError):
            raise Invalid('Foto inválida.')
        if not content or len(content) > MAX_PHOTO_BYTES:
            raise Invalid('Cada foto deve ter até 5 MB.')
        valid = ((mime == 'image/jpeg' and content.startswith(b'\xff\xd8\xff') and content.endswith(b'\xff\xd9'))
                 or (mime == 'image/png' and content.startswith(b'\x89PNG\r\n\x1a\n'))
                 or (mime == 'image/webp' and content.startswith(b'RIFF') and content[8:12] == b'WEBP'))
        if not valid:
            raise Invalid('O conteúdo da foto não corresponde ao formato informado.')
        decoded.append((photo['stage'], mime, content))
    now = datetime.now().isoformat()[:19]
    ident = db.execute('INSERT INTO testimonials(client_name,rating,procedure_name,comment,avatar_url,approved,created_at,photo_consent_at) VALUES(?,?,?,?,?,0,?,?)',
                       (name, rating, procedure, comment, avatar, now, now if photos else '')).lastrowid
    for position, (stage, mime, content) in enumerate(decoded):
        db.execute('INSERT INTO testimonial_photos(testimonial_id,stage,mime,content,position) VALUES(?,?,?,?,?)',
                   (ident, stage, mime, content, position))
    return ident


def serve_testimonial_photo(handler, db, photo_id, public=False):
    photo = None
    if photo_id.isascii() and photo_id.isdigit() and len(photo_id) <= 10:
        photo = db.execute('''SELECT ph.mime,ph.content FROM testimonial_photos ph
            JOIN testimonials t ON t.id=ph.testimonial_id WHERE ph.id=?'''
            + (" AND t.approved=1 AND t.photo_consent_at<>''" if public else ''), (int(photo_id),)).fetchone()
    if not photo:
        handler.json_response(404, {'error': 'Foto não encontrada.'})
        return
    handler.send_response(200)
    handler.send_header('Content-Type', photo['mime'])
    handler.send_header('Content-Length', str(len(photo['content'])))
    handler.send_header('Cache-Control', 'no-store')
    handler.send_header('X-Content-Type-Options', 'nosniff')
    if public:
        handler.send_header('Access-Control-Allow-Origin', '*')
    handler.end_headers()
    handler.wfile.write(photo['content'])
