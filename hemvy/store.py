"""Settings, password and sign-ins. Everything lives in one folder that only the Hemvy user can read."""
import hashlib
import hmac
import json
import os
import re
import secrets
import tempfile
import threading
import time

DEFAULT = {'version': 1, 'name': 'Hemvy', 'lang': 'en', 'mode': None, 'homey': None, 'password': None, 'place': None,
           'hidden': [], 'scenes': [], 'hosts': [], 'ai': None,
           'house': {'floors': 1.5, 'roof': 'gable', 'roofColor': 'black', 'wall': 'white', 'garage': 'right', 'season': True, 'rooms': {}, 'size': [13.5, 8.4], 'plan': {}}}
PICTURES = ('f0', 'f1', 'out1', 'out2')
SESSION_DAYS = 90
SCRYPT = {'n': 2 ** 14, 'r': 8, 'p': 1, 'dklen': 32}


def _hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), **SCRYPT).hex()


class Store:
    def __init__(self, folder):
        self.folder, self.lock = folder, threading.RLock()
        os.makedirs(folder, mode=0o700, exist_ok=True)
        self.data = {**DEFAULT, **(self._read('config.json') or {})}
        self.data['house'] = {**DEFAULT['house'], **self.data['house']}
        self.sessions = {k: v for k, v in (self._read('sessions.json') or {}).items() if isinstance(v, (int, float)) and v > time.time()}

    def _read(self, name):
        try:
            with open(os.path.join(self.folder, name), encoding='utf-8') as f:
                return json.load(f)
        except FileNotFoundError:
            return None                                      # a damaged file must stop the start, not reset the password

    def _write(self, name, data):
        fd, tmp = tempfile.mkstemp(dir=self.folder)          # mkstemp gives 0600
        try:
            with os.fdopen(fd, 'wb') as f:
                f.write(data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False, indent=1).encode())
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, os.path.join(self.folder, name))
        except BaseException:
            os.unlink(tmp)
            raise

    def change(self, **values):
        with self.lock:
            new = {**self.data, **values}
            self._write('config.json', new)
            self.data = new

    # ---- pictures of the house, only for the user's own floor plan
    def pictures(self):
        return [k for k in PICTURES if os.path.exists(os.path.join(self.folder, k + '.jpg'))]

    def picture(self, kind, data=b''):
        """Reads a picture, saves it when data is given, removes it when data is None."""
        path = os.path.join(self.folder, kind + '.jpg')
        with self.lock:
            if data:
                return self._write(kind + '.jpg', data)
            try:
                if data is None:
                    return os.unlink(path)
                with open(path, 'rb') as f:
                    return f.read()
            except FileNotFoundError:
                return None

    # ---- first start: a code that only someone with access to the machine can read
    @property
    def ready(self):
        return self.data['password'] is not None

    def setup_code(self):
        with self.lock:
            code = self._read('setup-code.json')
            if not code:
                code = '-'.join(''.join(secrets.choice('ABCDEFGHJKMNPQRSTUVWXYZ23456789') for _ in range(4)) for _ in range(2))
                self._write('setup-code.json', code)
            return code

    def code_ok(self, code):
        clean = lambda c: re.sub(r'[^A-Z0-9]', '', c.upper())                              # noqa: E731
        return isinstance(code, str) and len(code) < 40 and hmac.compare_digest(clean(code).encode(), clean(self.setup_code()).encode())

    def close_setup(self):
        try:
            os.unlink(os.path.join(self.folder, 'setup-code.json'))
        except FileNotFoundError:
            pass

    # ---- password
    @staticmethod
    def new_password(password):
        salt = secrets.token_hex(16)
        return {'salt': salt, 'hash': _hash(password, salt)}

    def password_ok(self, password):
        p = self.data['password']
        return bool(p) and isinstance(password, str) and len(password) <= 200 and hmac.compare_digest(_hash(password, p['salt']), p['hash'])

    # ---- sign-ins: only a hash of each token is saved
    def sign_in(self):
        token = secrets.token_urlsafe(32)
        with self.lock:
            now = time.time()
            self.sessions = dict(sorted(((k, v) for k, v in self.sessions.items() if v > now), key=lambda x: x[1])[-49:])
            self.sessions[hashlib.sha256(token.encode()).hexdigest()] = now + SESSION_DAYS * 86400
            self._write('sessions.json', self.sessions)
        return token

    def signed_in(self, token):
        return bool(token) and self.sessions.get(hashlib.sha256(token.encode()).hexdigest(), 0) > time.time()

    def sign_out(self, token=None):
        """One device, or every device when no token is given."""
        with self.lock:
            self.sessions = {k: v for k, v in self.sessions.items() if token and k != hashlib.sha256(token.encode()).hexdigest()}
            self._write('sessions.json', self.sessions)


class Brake:
    """Slows down guessing: five wrong answers from one address, or thirty from everyone, closes the door for a while."""

    def __init__(self, each=5, total=30, wait=600, now=time.time):
        self.each, self.total, self.wait, self.now, self.rows, self.lock = each, total, wait, now, [], threading.Lock()

    def closed(self, who):
        with self.lock:
            self.rows = [r for r in self.rows if r[0] > self.now() - self.wait]
            return len(self.rows) >= self.total or sum(r[1] == who for r in self.rows) >= self.each

    def wrong(self, who):
        with self.lock:
            self.rows.append((self.now(), who))

    def right(self, who):
        with self.lock:
            self.rows = [r for r in self.rows if r[1] != who]
