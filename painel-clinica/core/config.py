import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.environ.get('PORT', '8080'))
SECURE = os.environ.get('COOKIE_SECURE') == '1'
MAX_PHOTOS = 6
MAX_PHOTO_BYTES = 5 * 1024 * 1024


def get_data_dir() -> Path:
    clinic_dir = os.environ.get('CLINIC_DATA_DIR')
    if clinic_dir:
        data_path = Path(clinic_dir)
    else:
        data_path = ROOT / 'data'
    data_path.mkdir(parents=True, exist_ok=True)
    return data_path


def get_db_path() -> Path:
    return get_data_dir() / 'clinica.sqlite3'
