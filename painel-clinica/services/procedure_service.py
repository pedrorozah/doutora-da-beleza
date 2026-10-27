import base64
import binascii
from core.config import MAX_PHOTOS, MAX_PHOTO_BYTES
from core.exceptions import Invalid
from core.validators import string, number
from db.repositories import rows


def procedures_with_photos(db):
    procedures = rows(db, 'SELECT * FROM procedures ORDER BY name')
    photos = rows(db, 'SELECT id,procedure_id,name,position FROM procedure_photos ORDER BY position,id')
    for procedure in procedures:
        procedure['photos'] = [
            dict(id=photo['id'], name=photo['name'], url=f"/api/procedure-photos/{photo['id']}")
            for photo in photos if photo['procedure_id'] == procedure['id']
        ]
    return procedures


def save_procedure_photos(db, procedure_id: int, photos: list):
    if not isinstance(photos, list) or len(photos) > MAX_PHOTOS:
        raise Invalid('Selecione até 6 fotos por procedimento.')
    retained = []
    for position, photo in enumerate(photos):
        if not isinstance(photo, dict):
            raise Invalid('Foto inválida.')
        if 'id' in photo:
            photo_id = number(photo, 'id', 1, 1000000000)
            if photo_id in retained or not db.execute('SELECT 1 FROM procedure_photos WHERE id=? AND procedure_id=?', (photo_id, procedure_id)).fetchone():
                raise Invalid('Foto não encontrada neste procedimento.')
            db.execute('UPDATE procedure_photos SET position=? WHERE id=?', (position, photo_id))
        else:
            name = string(photo, 'name', 1, 255)
            encoded = photo.get('data', '')
            if not isinstance(encoded, str) or len(encoded) > MAX_PHOTO_BYTES * 4 // 3 + 100:
                raise Invalid('Cada foto deve ter até 5 MB.')
            header, separator, value = encoded.partition(',')
            mime = {'data:image/jpeg;base64': 'image/jpeg', 'data:image/png;base64': 'image/png', 'data:image/webp;base64': 'image/webp'}.get(header)
            if not separator or not mime:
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
            photo_id = db.execute('INSERT INTO procedure_photos(procedure_id,name,mime,content,position) VALUES(?,?,?,?,?)',
                                  (procedure_id, name, mime, content, position)).lastrowid
        retained.append(photo_id)
    for existing in db.execute('SELECT id FROM procedure_photos WHERE procedure_id=?', (procedure_id,)).fetchall():
        if existing['id'] not in retained:
            db.execute('DELETE FROM procedure_photos WHERE id=?', (existing['id'],))


def get_procedure_photo(db, photo_id: str):
    if photo_id.isascii() and photo_id.isdigit() and len(photo_id) <= 10:
        return db.execute('SELECT mime,content FROM procedure_photos WHERE id=?', (int(photo_id),)).fetchone()
    return None
