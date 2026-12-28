"""The web server: serves the page, keeps a fresh copy of the home in memory, and checks every request."""
import base64
import binascii
import collections
import concurrent.futures
import gzip
import hashlib
import http.cookies
import http.server
import ipaddress
import json
import os
import re
import secrets
import threading
import time
import urllib.parse

from . import __version__, ai, demo, homey, weather
from .store import DEFAULT, PICTURES, Brake, Store

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'web')
FILES = {'/': ('index.html', 'text/html; charset=utf-8'), '/app.js': ('app.js', 'text/javascript; charset=utf-8'), '/text.js': ('text.js', 'text/javascript; charset=utf-8'),
         '/style.css': ('style.css', 'text/css; charset=utf-8'), '/icon.svg': ('icon.svg', 'image/svg+xml'), '/app.webmanifest': ('app.webmanifest', 'application/manifest+json'),
         '/plan.js': ('plan.js', 'text/javascript; charset=utf-8'), '/house.js': ('house.js', 'text/javascript; charset=utf-8'), '/lib/three.js': ('lib/three.js', 'text/javascript; charset=utf-8'), '/lib/three-post.js': ('lib/three-post.js', 'text/javascript; charset=utf-8')}
FILES |= {f'/lib/{n}_{k}.jpg': (f'lib/{n}_{k}.jpg', 'image/jpeg') for n in ('painted_brick', 'black_painted_planks', 'leafy_grass', 'gravel_ground_01', 'brown_planks_03', 'herringbone_brick') for k in ('diff', 'nor')}
HOUSE = {'floors': (1, 1.5, 2), 'roof': ('gable', 'hip', 'flat'), 'roofColor': ('black', 'red', 'grey', 'brown'), 'wall': ('white', 'yellow', 'red', 'grey', 'black', 'brick'), 'garage': ('none', 'left', 'right'), 'season': (True, False)}
HEADERS = {'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
           'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
           'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'}
COOKIE = 'hemvy'
ICONS = ('sun', 'moon', 'sofa', 'film', 'food', 'star', 'off', 'party')


class Refused(Exception):
    def __init__(self, status, code):
        super().__init__(code)
        self.status, self.code = status, code


class Pages:
    """The files of the page, read once, with a packed copy and a fingerprint so that a screen only fetches what is new."""

    def __init__(self):
        self.seen, self.lock = {}, threading.Lock()

    def get(self, name):
        with self.lock:
            if name not in self.seen:
                with open(os.path.join(WEB, name), 'rb') as f:
                    raw = f.read()
                self.seen[name] = raw, None if name.endswith('.jpg') else gzip.compress(raw, 6), '"' + hashlib.sha256(raw).hexdigest()[:20] + '"'
            return self.seen[name]


PAGES = Pages()


class Home:
    """Reads the home in the background. The page only ever sees this copy, never Homey itself."""

    def __init__(self, store):
        self.store, self.lock, self.wake = store, threading.RLock(), threading.Event()
        self.homey, self.seen, self.people, self.error, self.at = None, None, None, None, 0
        self.weather, self.weather_at, self.weather_error = None, 0, False
        self._zones, self._zones_at, self._people_at, self.generation = None, 0, 0, 0
        self.power = collections.deque(maxlen=288)            # a day of five-minute values, kept in memory only
        self.open()

    def open(self):
        d = self.store.data
        with self.lock:
            self.homey = demo.Demo(d['lang']) if d['mode'] == 'demo' else homey.Homey(d['homey']['url'], d['homey']['key']) if d['mode'] == 'homey' and d['homey'] else None
            self.seen = self.people = self.error = self.weather = None
            self._zones_at = self._people_at = self.weather_at = 0
            self.weather_error = False
            self.power.clear()
            self.generation += 1
        self.wake.set()

    def refresh(self):
        with self.lock:
            h, gen = self.homey, self.generation
        if not h:
            return
        now = time.time()
        try:
            devices = h.request('devices/device/')
            zones, zones_at = (h.request('zones/zone/'), now) if now - self._zones_at > 300 else (self._zones, self._zones_at)
            if not isinstance(devices, dict) or not isinstance(zones, dict):
                raise homey.HomeyError('ANSWER')
            people, people_at = self.people, self._people_at
            if now - people_at > 30:
                people_at = now
                try:
                    people = homey.people(h.request('users/user/'))
                except homey.HomeyError as e:                # the key may lack this permission: the rest still works
                    people = None if e.code == 'PERMISSION' else people
            seen, error = homey.view(devices, zones), None
        except homey.HomeyError as e:
            with self.lock:
                if gen == self.generation:
                    self.error = e.code
            return
        with self.lock:
            if gen == self.generation:                       # the settings may have changed while we were asking
                self._zones, self._zones_at, self.people, self._people_at = zones, zones_at, people, people_at
                self.seen, self.error, self.at = seen, error, time.time()
                watts, slot = seen['energy']['home'], int(now // 300)
                if watts is not None and (not self.power or self.power[-1][0] != slot):
                    self.power.append((slot, watts))

    def refresh_weather(self):
        with self.lock:
            place, mode, gen = self.store.data['place'], self.store.data['mode'], self.generation
            if time.time() - self.weather_at < (120 if self.weather_error else 900) or not (place or mode == 'demo'):
                return
            self.weather_at = time.time()
        try:
            new, bad = (weather.forecast(place) if place else demo.weather()), False
        except Exception:                                    # noqa: BLE001 - the weather must never stop the lamps
            new, bad = None, True
        with self.lock:
            if gen == self.generation:
                self.weather, self.weather_error = (self.weather if bad else new), bad

    def run(self):
        threading.Thread(target=self._loop, args=(self.refresh, 5, self.wake), daemon=True).start()
        threading.Thread(target=self._loop, args=(self.refresh_weather, 20, threading.Event()), daemon=True).start()

    @staticmethod
    def _loop(job, every, wake):
        while True:
            wake.clear()
            try:
                job()
            except Exception as e:                           # noqa: BLE001
                print('background:', type(e).__name__, flush=True)
            wake.wait(every)

    def state(self):
        d = self.store.data
        with self.lock:
            seen = json.loads(json.dumps(self.seen)) if self.seen else None
            out = {'version': __version__, 'name': d['name'], 'lang': d['lang'], 'demo': d['mode'] == 'demo', 'error': self.error, 'age': round(time.time() - self.at) if self.at else None,
                   'people': self.people, 'weather': self.weather, 'place': d['place']['name'] if d['place'] else None, 'scenes': [{**{k: s[k] for k in ('id', 'name', 'icon')}, 'on': sum(w['on'] for w in s['lights'].values())} for s in d['scenes']], 'house': {k: v for k, v in d['house'].items() if k != 'rooms'}}
        if seen:
            energy = seen.pop('energy')
            energy['using'] = [x for x in energy['using'] if x['id'] not in d['hidden'] and x['room'] not in d['hidden']]
            for r in seen['rooms']:
                r['floor'] = d['house']['rooms'].get(r['id'], r['floor'])
            for k, v in seen.items():
                seen[k] = [x for x in v if x['id'] not in d['hidden'] and x.get('room') not in d['hidden']]
            seen['energy'] = energy
        out['home'] = seen
        return out

    def set_lights(self, wanted):
        """wanted: {light id: {'on': bool} and/or {'dim': 0..1}}. Returns how many lights did not answer."""
        with self.lock:
            h, lights = self.homey, {x['id']: x for x in (self.seen or {}).get('lights', [])}
        if not h or not wanted or any(i not in lights for i in wanted):
            raise Refused(404, 'UNKNOWN')

        def one(item):
            i, want = item
            try:
                if want.get('dim') is not None and lights[i]['dim'] is not None and want.get('on') is not False:
                    h.request(f'devices/device/{i}/capability/dim', {'value': want['dim']})
                if 'on' in want:
                    h.request(f'devices/device/{i}/capability/onoff', {'value': want['on']})
                return True
            except homey.HomeyError:
                return False
        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            ok = list(pool.map(one, wanted.items()))
        with self.lock:
            for (i, want), good in zip(wanted.items(), ok):
                if good:
                    lights[i].update({k: v for k, v in want.items() if k == 'on' or lights[i]['dim'] is not None})
        self.wake.set()
        return ok.count(False)


def number(value, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
        raise Refused(400, 'INVALID')
    return value


def text(value, limit, empty=False):
    if not isinstance(value, str) or len(value) > limit or not value.isprintable() or not (value.strip() or empty):
        raise Refused(400, 'INVALID')
    return value.strip()


def new_password(value):
    if not isinstance(value, str) or not 10 <= len(value) <= 200:
        raise Refused(400, 'PASSWORD_SHORT')
    return Store.new_password(value)


class App:
    def __init__(self, store, home, connect=homey.connect, find=weather.places):
        self.store, self.home, self.connect, self.find, self.brake = store, home, connect, find, Brake()
        self.setup_lock, self.ai_lock = threading.Lock(), threading.Lock()

    # ---- open to everyone at home
    def hello(self):
        return {'ready': self.store.ready, 'lang': self.store.data['lang'], 'name': self.store.data['name'], 'version': __version__}

    def guard(self, who):
        if self.brake.closed(who):
            raise Refused(429, 'WAIT')

    def setup(self, q, who):
        self.guard(who)
        with self.setup_lock:
            if self.store.ready:
                raise Refused(409, 'READY')
            if not self.store.code_ok(q.get('code')):
                self.brake.wrong(who)
                raise Refused(403, 'CODE')
            lang = q.get('lang') if q.get('lang') in ('sv', 'en') else 'en'
            values = {'password': new_password(q.get('password')), 'lang': lang, 'name': text(q.get('name') or self.store.data['name'], 40)}
            if q.get('demo') is True or q.get('address') or not self.store.data['mode']:    # after a lost password the home is already connected
                values.update(self.source(q))
            self.store.change(**values)
            self.store.close_setup()
        self.home.open()
        return self.store.sign_in()

    def login(self, q, who):
        self.guard(who)
        if not self.store.password_ok(q.get('password')):
            self.brake.wrong(who)
            raise Refused(403, 'PASSWORD')
        self.brake.right(who)
        return self.store.sign_in()

    # ---- signed in
    def source(self, q):
        if q.get('demo') is True:
            return {'mode': 'demo', 'homey': None, **({'scenes': demo.scenes(q.get('lang') or self.store.data['lang'])} if not self.store.data['scenes'] else {})}
        try:
            h = self.connect(q.get('address'), q.get('key'))
        except homey.HomeyError as e:
            raise Refused(400, 'HOMEY_' + e.code) from None
        fresh = {'scenes': [], 'hidden': [], 'house': {**self.store.data['house'], 'rooms': {}, 'size': DEFAULT['house']['size'], 'plan': {}}} if self.store.data['mode'] == 'demo' else {}   # nothing from the demo follows along
        return {'mode': 'homey', 'homey': {'url': h.base, 'key': q['key']}, **fresh}

    def settings(self):
        d, seen = self.store.data, self.home.seen or {}
        url = (d['homey'] or {}).get('url', '')
        return {'name': d['name'], 'lang': d['lang'], 'mode': d['mode'], 'address': urllib.parse.urlsplit(url).hostname, 'encrypted': url.startswith('https://'), 'place': d['place'], 'hidden': d['hidden'],
                'scenes': d['scenes'], 'house': d['house'], 'rooms': [{**r, 'floor': d['house']['rooms'].get(r['id'], r['floor'])} for r in seen.get('rooms', [])], 'icons': ICONS, 'pictures': self.store.pictures(), 'ai': self.ai_view(), 'devices': list({x['id']: {'id': x['id'], 'name': x['name'], 'room': x['room']} for k, v in seen.items() if k not in ('rooms', 'energy') for x in v}.values()),
                'lights': [{'id': x['id'], 'name': x['name'], 'room': x['room'], 'dim': x['dim'] is not None} for x in seen.get('lights', [])]}

    def save(self, q):
        new = {}
        if 'name' in q:
            new['name'] = text(q['name'], 40)
        if 'lang' in q:
            if q['lang'] not in ('sv', 'en'):
                raise Refused(400, 'INVALID')
            new['lang'] = q['lang']
        if 'place' in q:
            p = q['place']
            if p is not None and not isinstance(p, dict):
                raise Refused(400, 'INVALID')
            new['place'] = p and {'name': text(p.get('name'), 60), 'lat': round(number(p.get('lat'), -90, 90), 2), 'lon': round(number(p.get('lon'), -180, 180), 2)}
        if 'hidden' in q:
            if not isinstance(q['hidden'], list) or len(q['hidden']) > 1000 or any(not isinstance(i, str) or not homey.ID.match(i) for i in q['hidden']):
                raise Refused(400, 'INVALID')
            new['hidden'] = sorted(set(q['hidden']))
        if 'scenes' in q:
            new['scenes'] = [self.scene(s) for s in q['scenes']] if isinstance(q['scenes'], list) and len(q['scenes']) <= 20 else None
            if new['scenes'] is None:
                raise Refused(400, 'INVALID')
        if 'house' in q:
            new['house'] = self.house(q['house'])
        if not new or set(q) - set(new):
            raise Refused(400, 'INVALID')
        self.store.change(**new)
        if 'place' in new or ('lang' in new and self.store.data['mode'] == 'demo'):
            self.home.open()
        return self.settings()

    @staticmethod
    def house(h):
        rooms = h.get('rooms') if isinstance(h, dict) else None
        if not isinstance(rooms, dict) or len(rooms) > 200 or not {*HOUSE, 'rooms'} <= set(h) <= {*HOUSE, 'rooms', 'size', 'plan'}:
            raise Refused(400, 'INVALID')
        for k, allowed in HOUSE.items():
            if not any(type(h[k]) in (type(a), int if type(a) is float else type(a)) and h[k] == a for a in allowed):
                raise Refused(400, 'INVALID')
        if any(not homey.ID.match(i) or type(f) not in (int, str) or f not in (0, 1, 'garage', 'out') for i, f in rooms.items()):
            raise Refused(400, 'INVALID')
        size, plan, out = h.get('size', DEFAULT['house']['size']), h.get('plan', {}), {}
        if not isinstance(size, list) or len(size) != 2 or not isinstance(plan, dict) or not set(plan) <= {'0', '1'}:
            raise Refused(400, 'INVALID')
        used = set()
        for floor, p in plan.items():
            if not isinstance(p, dict) or not isinstance(p.get('crop'), list) or len(p['crop']) != 4 or not isinstance(p.get('rooms'), list) or len(p['rooms']) > 20:
                raise Refused(400, 'INVALID')
            drawn = []
            for r in p['rooms']:
                room = r.get('room') if isinstance(r, dict) else 0
                if room is not None and (not isinstance(room, str) or not homey.ID.match(room) or room in used):
                    raise Refused(400, 'INVALID')
                used.add(room or '')
                box = {k: round(number(r.get(k), low, 100), 1) for k, low in (('x', 0), ('y', 0), ('w', 1), ('h', 1))}
                if box['x'] + box['w'] > 100.2 or box['y'] + box['h'] > 100.2:
                    raise Refused(400, 'INVALID')
                drawn.append({'room': room, 'name': text(r.get('name', ''), 30, True), **box})
            out[floor] = {'crop': [round(number(v, 0, 100), 1) for v in p['crop']], 'rooms': drawn}
        return {**{k: h[k] for k in HOUSE}, 'rooms': dict(rooms), 'size': [round(number(size[0], 8, 16), 1), round(number(size[1], 6, 13), 1)], 'plan': out}

    # ---- pictures and the user's own AI
    def picture(self, q):
        if q.get('kind') not in PICTURES:
            raise Refused(400, 'PICTURE')
        raw = None
        if q.get('data') is not None:
            try:
                raw = base64.b64decode(q['data'], validate=True) if isinstance(q['data'], str) else b''
            except (binascii.Error, ValueError):
                raw = b''
            if not ai.jpeg_size(raw) or max(ai.jpeg_size(raw)) > 2000:
                raise Refused(400, 'PICTURE')
        self.store.picture(q['kind'], raw)
        return {'pictures': self.store.pictures()}

    def ai_view(self):
        a = self.store.data['ai']                            # the key never leaves the server
        return a and {'provider': a['provider'], 'model': a['model'], 'host': urllib.parse.urlsplit(a['url']).hostname}

    def set_ai(self, q):
        names = None
        if 'model' in q:
            if not self.store.data['ai']:
                raise Refused(400, 'INVALID')
            self.store.change(ai={**self.store.data['ai'], 'model': text(q['model'], 120)})
        elif q.get('provider') is None:
            self.store.change(ai=None)
        else:
            try:
                a, names = ai.connect(q['provider'], q.get('key'), q.get('address'))
            except ai.AiError as e:
                raise Refused(400, 'AI_' + e.code) from None
            self.store.change(ai=a)
        return {'ai': self.ai_view(), 'models': names}

    def ai_models(self, q):
        try:
            return {'models': ai.models(self.store.data['ai'])} if self.store.data['ai'] else {'models': []}
        except ai.AiError as e:
            raise Refused(502, 'AI_' + e.code) from None

    def ai_house(self, q):
        a = self.store.data['ai']
        pictures = [(k, raw, ai.jpeg_size(raw)) for k in PICTURES if (raw := self.store.picture(k))]
        if not a or not a['model'] or not pictures:
            raise Refused(400, 'INVALID')
        if not self.ai_lock.acquire(blocking=False):
            raise Refused(409, 'AI_BUSY')
        try:
            return ai.suggest(a, pictures, [r for r in self.settings()['rooms'] if r['floor'] in (0, 1)][:60], self.store.data['lang'])
        except ai.AiError as e:
            raise Refused(502, 'AI_' + e.code) from None
        finally:
            self.ai_lock.release()

    @staticmethod
    def scene(s):
        if not isinstance(s, dict) or not isinstance(s.get('lights'), dict) or not 1 <= len(s['lights']) <= 200 or s.get('icon') not in ICONS:
            raise Refused(400, 'INVALID')
        lights = {}
        for i, w in s['lights'].items():
            if not homey.ID.match(i) or not isinstance(w, dict) or not isinstance(w.get('on'), bool):
                raise Refused(400, 'INVALID')
            lights[i] = {'on': w['on'], **({'dim': round(number(w['dim'], 0.01, 1), 2)} if w['on'] and w.get('dim') is not None else {})}
        return {'id': s['id'] if isinstance(s.get('id'), str) and re.fullmatch(r'[a-f0-9]{8}', s['id']) else secrets.token_hex(4), 'name': text(s.get('name'), 30), 'icon': s['icon'], 'lights': lights}

    def light(self, q):
        want = {}
        if 'on' in q:
            if not isinstance(q['on'], bool):
                raise Refused(400, 'INVALID')
            want['on'] = q['on']
        if 'dim' in q:
            want.update(dim=round(number(q['dim'], 0.01, 1), 2), on=True)
        lights = [x for x in (self.home.seen or {}).get('lights', []) if x['id'] not in self.store.data['hidden'] and x['room'] not in self.store.data['hidden']]
        if not want or len({'id', 'room', 'all'} & set(q)) != 1:
            raise Refused(400, 'INVALID')
        if 'all' in q and q['all'] is not True:
            raise Refused(400, 'INVALID')
        chosen = [x['id'] for x in lights if 'all' in q or (x['id'] == q['id'] if 'id' in q else x['room'] == q['room'])]
        return {'failed': self.home.set_lights({i: dict(want) for i in chosen})}

    def run_scene(self, q):
        s = next((s for s in self.store.data['scenes'] if s['id'] == q.get('id')), None)
        if not s:
            raise Refused(404, 'UNKNOWN')
        known = {x['id'] for x in (self.home.seen or {}).get('lights', [])}
        wanted = {i: dict(w) for i, w in s['lights'].items() if i in known}
        gone = len(s['lights']) - len(wanted)
        return {'failed': gone + (self.home.set_lights(wanted) if wanted else 0)}

    def change_homey(self, q):
        self.store.change(**self.source(q))
        self.home.open()
        return self.settings()

    def change_password(self, q, who):
        self.guard(who)
        if not self.store.password_ok(q.get('old')):
            self.brake.wrong(who)
            raise Refused(403, 'PASSWORD')
        self.store.change(password=new_password(q.get('new')))
        self.store.sign_out()
        return self.store.sign_in()

    def places(self, q):
        try:
            return {'places': self.find(text(q.get('text'), 60), self.store.data['lang'])}
        except Refused:
            raise
        except Exception:                                    # noqa: BLE001
            raise Refused(502, 'PLACES') from None


def host_ok(host, extra):
    """Stops other web sites from reaching Hemvy through the visitor's browser (DNS rebinding)."""
    name = urllib.parse.urlsplit('//' + (host or '')).hostname or ''
    try:
        ipaddress.ip_address(name)
        return True
    except ValueError:
        return bool(name) and ('.' not in name or name.endswith(('.local', '.lan', '.home.arpa', '.localhost')) or name in extra)


def near(address):
    """Only the home network. Hemvy is not made to face the internet by itself."""
    ip = ipaddress.ip_address(address.split('%')[0])
    ip = getattr(ip, 'ipv4_mapped', None) or ip
    return ip.is_private or ip.is_loopback or ip.is_link_local


def handler(app):
    class Handler(http.server.BaseHTTPRequestHandler):
        protocol_version, server_version, sys_version, timeout = 'HTTP/1.1', 'Hemvy', '', 20

        def log_message(self, *args):
            pass

        def send(self, status, body, kind='application/json', extra=()):
            body = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
            self.send_response(status)
            for k, v in {**HEADERS, 'Content-Type': kind, 'Content-Length': str(len(body)), 'Cache-Control': 'no-cache' if kind != 'application/json' else 'no-store', **dict(extra)}.items():
                self.send_header(k, v)
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(body)

        def token(self):
            try:
                c = http.cookies.SimpleCookie(self.headers.get('Cookie', ''))
                return c[COOKIE].value if COOKIE in c else None
            except http.cookies.CookieError:
                return None

        def cookie(self, token):
            return (('Set-Cookie', f'{COOKIE}={token or ""}; Path=/; HttpOnly; SameSite=Strict; Max-Age={90 * 86400 if token else 0}'),)

        def body(self):
            length = self.headers.get('Content-Length', '')
            if self.headers.get('Transfer-Encoding') or not length.isascii() or not length.isdigit() or int(length) > (2_800_000 if self.path == '/api/picture' else 200_000):
                self.close_connection = True
                raise Refused(413, 'INVALID')
            if int(length) > 200_000 and not app.store.signed_in(self.token()):
                self.close_connection = True
                raise Refused(401, 'LOGIN')
            raw = self.rfile.read(int(length))
            if self.headers.get('Content-Type', '').split(';')[0].strip() != 'application/json':
                raise Refused(415, 'INVALID')
            origin = self.headers.get('Origin')
            if origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'):
                raise Refused(403, 'ORIGIN')
            try:
                q = json.loads(raw)
            except (ValueError, RecursionError):
                raise Refused(400, 'INVALID') from None
            if not isinstance(q, dict):
                raise Refused(400, 'INVALID')
            return q

        def answer(self, work):
            try:
                if not near(self.client_address[0]) or not host_ok(self.headers.get('Host'), app.store.data['hosts']):
                    self.close_connection = True
                    raise Refused(403, 'HOST')
                work()
            except Refused as e:
                self.send(e.status, {'error': e.code})
            except (BrokenPipeError, ConnectionResetError, TimeoutError):
                self.close_connection = True
            except Exception as e:                           # noqa: BLE001 - never show details to the visitor
                print('request:', type(e).__name__, flush=True)
                self.close_connection = True
                self.send(500, {'error': 'SERVER'})

        def need(self):
            if not app.store.signed_in(self.token()):
                raise Refused(401, 'LOGIN')

        def do_GET(self):
            self.answer(self.get)

        do_HEAD = do_GET

        def get(self):
            path = self.path.split('?')[0]
            if path in FILES:
                name, kind = FILES[path]
                raw, packed, tag = PAGES.get(name)
                if self.headers.get('If-None-Match') == tag:
                    return self.send(304, b'', kind, (('ETag', tag),))
                if packed and 'gzip' in self.headers.get('Accept-Encoding', ''):
                    return self.send(200, packed, kind, (('ETag', tag), ('Content-Encoding', 'gzip'), ('Vary', 'Accept-Encoding')))
                return self.send(200, raw, kind, (('ETag', tag),))
            if path == '/api/hello':
                return self.send(200, {**app.hello(), 'in': app.store.signed_in(self.token())})
            if path == '/api/state':
                self.need()
                return self.send(200, app.home.state())
            if path == '/api/energy':
                self.need()
                return self.send(200, {'power': [[s * 300, w] for s, w in list(app.home.power)]})
            if path == '/api/settings':
                self.need()
                return self.send(200, app.settings())
            if path.startswith('/api/picture/') and path[13:] in PICTURES:
                self.need()
                raw = app.store.picture(path[13:])
                if raw:
                    return self.send(200, raw, 'image/jpeg', (('Cache-Control', 'no-store'),))
            raise Refused(404, 'UNKNOWN')

        def do_POST(self):
            self.answer(self.post)

        def post(self):
            path, q, who = self.path, self.body(), self.client_address[0]
            if path in ('/api/setup', '/api/login'):
                return self.send(200, {'ok': True}, extra=self.cookie((app.setup if path == '/api/setup' else app.login)(q, who)))
            self.need()
            if path == '/api/logout':
                app.store.sign_out(None if q.get('all') is True else self.token())
                return self.send(200, {'ok': True}, extra=self.cookie(None))
            if path == '/api/password':
                return self.send(200, {'ok': True}, extra=self.cookie(app.change_password(q, who)))
            do = {'/api/light': app.light, '/api/scene': app.run_scene, '/api/settings': app.save, '/api/homey': app.change_homey, '/api/places': app.places,
                  '/api/picture': app.picture, '/api/ai': app.set_ai, '/api/ai-models': app.ai_models, '/api/ai-house': app.ai_house}.get(path)
            if not do:
                raise Refused(404, 'UNKNOWN')
            self.send(200, do(q))

    return Handler


class Server(http.server.ThreadingHTTPServer):
    daemon_threads, allow_reuse_address = True, True


def serve(folder, port=8420, bind='0.0.0.0'):
    store = Store(folder)
    home = Home(store)
    home.run()
    if not store.ready:
        store.setup_code()
    server = Server((bind, port), handler(App(store, home)))
    print(f'Hemvy {__version__} on port {port}', flush=True)
    server.serve_forever()
