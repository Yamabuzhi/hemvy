"""python3 -m unittest discover -s tests   (no network and no Homey needed)"""
import base64
import http.client
import http.server
import json
import os
import stat
import tempfile
import threading
import time
import unittest

from hemvy import ai, demo, homey, server, store, weather

KEY = 'test-key-' + 'x' * 40


class FakeHomey(http.server.BaseHTTPRequestHandler):
    """Behaves like a Homey over real HTTP."""
    home, wrote, mode = None, [], 'ok'

    def log_message(self, *a): pass

    def reply(self, status, data, extra=()):
        b = json.dumps(data).encode()
        self.send_response(status)
        for k, v in extra: self.send_header(k, v)
        self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_GET(self):
        if self.headers.get('Authorization') != 'Bearer ' + KEY: return self.reply(401, {})
        if self.mode == 'redirect': return self.reply(302, {}, [('Location', 'http://127.0.0.1:1/')])
        if self.mode == 'nousers' and 'users' in self.path: return self.reply(403, {})
        self.reply(200, self.home.request(self.path.split('/api/manager/')[1]))

    def do_PUT(self):
        v = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.wrote.append((self.path, v)); self.home.request(self.path.split('/api/manager/')[1], v); self.reply(200, {})


class Base(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory(); self.store = store.Store(self.dir.name)
        self.home = server.Home(self.store); self.app = server.App(self.store, self.home, find=lambda t, l: [{'name': t}])
        self.srv = server.Server(('127.0.0.1', 0), server.handler(self.app)); self.port = self.srv.server_port
        threading.Thread(target=self.srv.serve_forever, daemon=True).start(); self.cookie = None

    def tearDown(self):
        self.srv.shutdown(); self.srv.server_close(); self.dir.cleanup()

    def call(self, path, body=None, head=None, raw=None):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=10)
        h = {**({'Cookie': self.cookie} if self.cookie else {}), **({'Content-Type': 'application/json'} if body is not None or raw is not None else {}), **(head or {})}
        c.request('GET' if body is None and raw is None else 'POST', path, raw if raw is not None else None if body is None else json.dumps(body), h)
        r = c.getresponse(); data = r.read(); set_ = r.getheader('Set-Cookie'); c.close()
        if set_ and r.status == 200: self.cookie = set_.split(';')[0]
        self.head = r.headers
        return r.status, json.loads(data) if 'json' in r.getheader('Content-Type') and path.startswith('/api') else data

    def start(self, **extra):
        r = self.call('/api/setup', {'code': self.store.setup_code(), 'password': 'long enough 1', 'lang': 'en', 'demo': True, **extra})
        self.home.refresh(); self.home.refresh_weather()
        return r


class Access(Base):
    def test_everything_needs_sign_in(self):
        self.start(); self.cookie = None
        for p in ('/api/state', '/api/settings'): self.assertEqual(self.call(p)[0], 401)
        for p in ('/api/light', '/api/scene', '/api/settings', '/api/homey', '/api/places', '/api/password', '/api/logout', '/api/picture', '/api/ai', '/api/ai-models', '/api/ai-house', '/api/nothing'):
            self.assertEqual(self.call(p, {})[0], 401, p)
        self.assertEqual(self.call('/api/hello')[1]['in'], False)

    def test_setup_needs_code_and_happens_once(self):
        self.assertEqual(self.call('/api/setup', {'code': 'AAAA-AAAA', 'password': 'long enough 1', 'demo': True}), (403, {'error': 'CODE'}))
        self.assertEqual(self.start(password='short')[1], {'error': 'PASSWORD_SHORT'})
        code = self.store.setup_code()
        self.assertEqual(self.start()[0], 200)
        self.assertEqual(self.call('/api/setup', {'code': code, 'password': 'another long 1', 'demo': True})[0], 409)
        self.assertFalse(os.path.exists(os.path.join(self.dir.name, 'setup-code.json')))

    def test_guessing_is_slowed_down(self):
        self.start(); self.cookie = None
        self.assertEqual([self.call('/api/login', {'password': 'x'})[0] for _ in range(6)], [403] * 5 + [429])
        self.assertEqual(self.call('/api/login', {'password': 'long enough 1'})[0], 429)

    def test_sign_in_survives_restart_and_ends(self):
        self.start(); again = store.Store(self.dir.name); token = self.cookie.split('=')[1]
        self.assertTrue(again.signed_in(token))
        with open(os.path.join(self.dir.name, 'sessions.json')) as f: self.assertNotIn(token, f.read())
        old = self.cookie
        self.assertEqual(self.call('/api/password', {'old': 'wrong', 'new': 'something new'})[0], 403)
        self.assertEqual(self.call('/api/password', {'old': 'long enough 1', 'new': 'something new'})[0], 200)
        new, self.cookie = self.cookie, old
        self.assertEqual(self.call('/api/state')[0], 401)
        self.cookie = new
        self.assertEqual(self.call('/api/state')[0], 200)
        self.call('/api/logout', {}); self.cookie = new
        self.assertEqual(self.call('/api/state')[0], 401)

    def test_other_sites_cannot_reach_in(self):
        self.start()
        self.assertEqual(self.call('/api/state', head={'Host': 'evil.example'})[0], 403)
        self.assertEqual(self.call('/api/light', {'all': True, 'on': False}, {'Origin': 'http://evil.example'})[0], 403)
        self.assertEqual(self.call('/api/light', {'all': True, 'on': False}, {'Content-Type': 'text/plain'})[0], 415)
        for h, ok in (('192.168.1.5:8420', 1), ('hemvy.local:8420', 1), ('hemvy', 1), ('[::1]:8420', 1), ('a.example.com', 0), ('', 0), ('my.example.org', 1)):
            self.assertEqual(server.host_ok(h, ['my.example.org']), bool(ok), h)
        for a, ok in (('192.168.1.9', 1), ('::ffff:10.0.0.4', 1), ('fe80::1%eth0', 1), ('8.8.8.8', 0), ('2a00:1450::1', 0)):
            self.assertEqual(server.near(a), bool(ok), a)

    def test_bad_bodies(self):
        self.start()
        for raw in ('', '[]', '{', '[' * 50000): self.assertEqual(self.call('/api/light', raw=raw)[0], 400)
        self.assertEqual(self.call('/api/light', raw='x' * 200001)[0], 413)
        for p in ('/../store.py', '/%2e%2e/store.py', '/server.py', '/config.json'): self.assertEqual(self.call(p)[0], 404)

    def test_files_are_private_and_headers_set(self):
        self.start()
        for f in ('config.json', 'sessions.json'): self.assertEqual(stat.S_IMODE(os.stat(os.path.join(self.dir.name, f)).st_mode), 0o600)
        self.assertIn(b'<div id="root">', self.call('/')[1]); self.assertIn("script-src 'self'", self.head['Content-Security-Policy'])
        self.assertIn('HttpOnly; SameSite=Strict', (self.call('/api/login', {'password': 'long enough 1'}), self.head['Set-Cookie'])[1])

    def test_lost_password_keeps_the_home(self):
        self.start(); self.store.change(password=None); self.cookie = None
        self.assertEqual(self.call('/api/setup', {'code': self.store.setup_code(), 'password': 'a new long one', 'lang': 'sv'})[0], 200)
        self.assertEqual(self.store.data['mode'], 'demo')

    def test_damaged_settings_stop_the_start(self):
        self.start()
        with open(os.path.join(self.dir.name, 'config.json'), 'w') as f: f.write('{broken')
        self.assertRaises(ValueError, store.Store, self.dir.name)


class Demo(Base):
    def test_state_and_lights(self):
        self.start(); s = self.call('/api/state')[1]
        self.assertEqual([len(s['home'][k]) for k in ('rooms', 'lights', 'doors', 'locks', 'alarms', 'climate', 'batteries')], [10, 13, 2, 1, 2, 4, 1])
        self.assertEqual(self.call('/api/light', {'id': 'light-tv', 'dim': .5})[1], {'failed': 0}); self.home.refresh()
        tv = next(x for x in self.call('/api/state')[1]['home']['lights'] if x['id'] == 'light-tv'); self.assertEqual((tv['on'], tv['dim']), (True, .5))
        self.call('/api/light', {'room': 'livingroom', 'on': False}); self.home.refresh()
        on = {x['id'] for x in self.call('/api/state')[1]['home']['lights'] if x['on']}; self.assertEqual(on, {'light-ceiling', 'light-entry', 'light-path', 'light-night'})
        self.call('/api/light', {'all': True, 'on': False}); self.home.refresh()
        self.assertFalse([x for x in self.call('/api/state')[1]['home']['lights'] if x['on']])

    def test_only_lights_can_be_changed(self):
        self.start()
        for q in ({'id': 'lock-front', 'on': False}, {'id': '../x', 'on': True}, {'room': 'nowhere', 'on': True}): self.assertEqual(self.call('/api/light', q)[0], 404, q)
        for q in ({'id': 'light-tv'}, {'on': True}, {'id': 'light-tv', 'on': 1}, {'id': 'light-tv', 'dim': 2}, {'id': 'light-tv', 'dim': True}, {'all': 1, 'on': True}, {'id': 'light-tv', 'room': 'hall', 'on': True}):
            self.assertEqual(self.call('/api/light', q)[0], 400, q)

    def test_hidden_and_all_off(self):
        self.start(); self.assertEqual(self.call('/api/settings', {'hidden': ['garden', 'light-tv']})[0], 200)
        ids = {x['id'] for x in self.call('/api/state')[1]['home']['lights']}; self.assertFalse(ids & {'light-path', 'light-tv'})
        self.call('/api/light', {'all': True, 'on': False}); self.home.refresh()
        self.assertTrue(next(x for x in self.home.seen['lights'] if x['id'] == 'light-path')['on'])

    def test_scene(self):
        self.start(); r = self.call('/api/settings', {'scenes': [{'name': 'Movie', 'icon': 'film', 'lights': {'light-tv': {'on': True, 'dim': .2}, 'light-sofa': {'on': False}, 'gone': {'on': True}}}]})[1]
        self.assertEqual(self.call('/api/scene', {'id': r['scenes'][0]['id']})[1], {'failed': 1}); self.home.refresh()
        l = {x['id']: x for x in self.home.seen['lights']}; self.assertEqual((l['light-tv']['on'], l['light-tv']['dim'], l['light-sofa']['on']), (True, .2, False))
        self.assertEqual(self.call('/api/scene', {'id': 'nope'})[0], 404)
        for bad in ({'name': '', 'icon': 'film', 'lights': {'a': {'on': True}}}, {'name': 'a', 'icon': '<b>', 'lights': {'a': {'on': True}}}, {'name': 'a', 'icon': 'film', 'lights': {}}, {'name': 'a', 'icon': 'film', 'lights': {'../a': {'on': True}}}):
            self.assertEqual(self.call('/api/settings', {'scenes': [bad]})[0], 400)

    def test_house_and_floors(self):
        self.start(); floors = {r['id']: r['floor'] for r in self.call('/api/state')[1]['home']['rooms']}
        self.assertEqual((floors['kitchen'], floors['bedroom'], floors['garage'], floors['garden']), (0, 1, 'garage', 'out'))
        h = self.call('/api/settings')[1]['house']
        self.assertEqual(self.call('/api/settings', {'house': {**h, 'floors': 2, 'roof': 'hip', 'rooms': {'kitchen': 1}}})[0], 200)
        s = self.call('/api/state')[1]; self.assertEqual((s['house']['floors'], s['house']['roof'], next(r['floor'] for r in s['home']['rooms'] if r['id'] == 'kitchen')), (2, 'hip', 1))
        for bad in ({**h, 'floors': 3}, {**h, 'floors': True}, {**h, 'roof': '<b>'}, {**h, 'x': 1}, {'rooms': {}}, {**h, 'rooms': {'../a': 1}}, {**h, 'rooms': {'a': 'moon'}}, {**h, 'rooms': {'a': True}}, {**h, 'season': 1}, {**h, 'roof': []}, {**h, 'rooms': {'a': []}}, []):
            self.assertEqual(self.call('/api/settings', {'house': bad})[0], 400, bad)

    def test_energy(self):
        self.start(); e = self.call('/api/state')[1]['home']['energy']
        self.assertEqual(e['home'], max(0, e['grid'] + e['solar'] - e['battery'])); self.assertTrue(e['using'])
        self.assertEqual(len(self.call('/api/energy')[1]['power']), 1)
        self.call('/api/settings', {'hidden': ['washer']}); self.assertNotIn('washer', [d['id'] for d in self.call('/api/state')[1]['home']['energy']['using']])

    def test_demo_does_not_follow_to_a_real_home(self):
        self.start(); self.assertEqual(len(self.store.data['scenes']), 5); self.call('/api/settings', {'hidden': ['garden']})
        self.app.connect = lambda a, k: homey.Homey('http://192.168.1.2', KEY)
        self.assertEqual(self.call('/api/homey', {'address': '192.168.1.2', 'key': KEY})[0], 200)
        self.assertEqual((self.store.data['scenes'], self.store.data['hidden'], self.store.data['house']['rooms']), ([], [], {}))

    def test_page_files(self):
        self.start()
        for p in server.FILES: self.assertEqual(self.call(p)[0], 200, p)
        self.call('/house.js'); tag = self.head['ETag']; self.assertEqual(self.call('/house.js', head={'If-None-Match': tag})[0], 304)
        self.call('/house.js', head={'Accept-Encoding': 'gzip'}); self.assertEqual(self.head['Content-Encoding'], 'gzip')
        self.assertEqual(self.call('/lib/THREE_LICENSE.txt')[0], 404)

    def test_settings_checks(self):
        self.start()
        for q in ({}, {'mode': 'homey'}, {'password': 'x'}, {'name': ''}, {'lang': 'xx'}, {'place': {'name': 'A', 'lat': 100, 'lon': 0}}, {'place': 'x'}, {'hidden': [1]}): self.assertEqual(self.call('/api/settings', q)[0], 400, q)
        self.assertEqual(self.call('/api/places', {'text': 'Town'})[1], {'places': [{'name': 'Town'}]})


class RealHttp(Base):
    def setUp(self):
        super().setUp(); FakeHomey.home, FakeHomey.wrote, FakeHomey.mode = demo.Demo(), [], 'ok'
        self.fake = http.server.ThreadingHTTPServer(('127.0.0.1', 0), FakeHomey); threading.Thread(target=self.fake.serve_forever, daemon=True).start()
        self.url = f'http://127.0.0.1:{self.fake.server_port}'
        self.app.connect = lambda a, k: homey.connect('192.168.1.2', k, lambda base, key: homey.Homey(self.url, key))

    def tearDown(self):
        self.fake.shutdown(); self.fake.server_close(); super().tearDown()

    def test_whole_way(self):
        self.assertEqual(self.start(demo=False, address='192.168.1.2', key='y' * 40)[1], {'error': 'HOMEY_KEY'})
        self.assertEqual(self.start(demo=False, address='192.168.1.2', key=KEY)[0], 200)
        st, se = self.call('/api/state')[1], self.call('/api/settings')[1]
        self.assertEqual(len(st['home']['lights']), 13); self.assertEqual(st['people'][0], {'name': 'Alex', 'home': True, 'asleep': False})
        self.assertNotIn(KEY, json.dumps([st, se])); self.assertFalse(se['encrypted'])
        self.call('/api/light', {'id': 'light-tv', 'dim': .4})
        self.assertEqual(FakeHomey.wrote, [('/api/manager/devices/device/light-tv/capability/dim', {'value': .4}), ('/api/manager/devices/device/light-tv/capability/onoff', {'value': True})])
        self.fake.shutdown(); self.fake.server_close(); self.home.refresh()
        s = self.call('/api/state')[1]; self.assertEqual((s['error'], len(s['home']['lights'])), ('UNREACHABLE', 13))
        self.assertEqual(self.call('/api/light', {'id': 'light-tv', 'on': False})[1], {'failed': 1})

    def test_missing_permission_for_users_is_fine(self):
        FakeHomey.mode = 'nousers'; self.start(demo=False, address='192.168.1.2', key=KEY)
        s = self.call('/api/state')[1]; self.assertIsNone(s['people']); self.assertIsNone(s['error']); self.assertTrue(s['home']['lights'])

    def test_redirects_are_not_followed(self):
        FakeHomey.mode = 'redirect'; self.assertRaises(homey.HomeyError, homey.Homey(self.url, KEY).request, 'devices/device/')


JPEG = bytes.fromhex('ffd8ffe000104a46494600010100000100010000ffc0000b080320044c01011100ffd9')     # says 1100 x 800
PLAN = {'looks': {'floors': '2', 'roof': 'hip', 'roofColor': 'red', 'wall': 'pink', 'garage': 'unknown'}, 'plans': [{'picture': 'f0', 'front_door': 'right', 'width_m': 9, 'height_m': 12, 'outline': {'x1': 100, 'y1': 100, 'x2': 1100, 'y2': 800}, 'rooms': [
    {'name': 'Kitchen', 'known_room': '1', 'x1': 100, 'y1': 100, 'x2': 600, 'y2': 800}, {'name': 'WC\n', 'known_room': '99', 'x1': 610, 'y1': 100, 'x2': 1090, 'y2': 450}, {'name': 'dot', 'known_room': '1', 'x1': 5, 'y1': 5, 'x2': 6, 'y2': 6}, 'x']}, {'picture': 'f9'}]}


class FakeAi(http.server.BaseHTTPRequestHandler):
    asked, mode = [], 'ok'

    def log_message(self, *a): pass
    reply = FakeHomey.reply

    def do_GET(self):
        self.reply(200 if (self.headers.get('x-api-key') or self.headers.get('Authorization', '')[7:]) == KEY else 401, {'data': [{'id': 'other'}, {'id': 'claude-opus-5-6'}]})

    def do_POST(self):
        q = json.loads(self.rfile.read(int(self.headers['Content-Length']))); self.asked.append((self.path, q)); said = json.dumps(PLAN)
        if self.mode == 'poor': return self.reply(400, {'error': {'message': 'Your credit balance is too low ' + KEY}})
        if self.mode == 'no': return self.reply(200, {'stop_reason': 'refusal', 'content': []})
        self.reply(200, {'stop_reason': 'end_turn', 'content': [{'type': 'thinking', 'thinking': ''}, {'type': 'text', 'text': said}]} if 'messages' in self.path else {'choices': [{'message': {'content': said}}]})


class OwnAi(Base):
    def setUp(self):
        super().setUp(); self.start(); FakeAi.asked, FakeAi.mode = [], 'ok'
        self.fake = http.server.ThreadingHTTPServer(('127.0.0.1', 0), FakeAi); self.url = f'http://127.0.0.1:{self.fake.server_port}/v1'
        threading.Thread(target=self.fake.serve_forever, daemon=True).start(); self.old, ai.BASES['claude'] = ai.BASES['claude'], self.url

    def tearDown(self):
        ai.BASES['claude'] = self.old; self.fake.shutdown(); self.fake.server_close(); super().tearDown()

    def picture(self, kind='f0', raw=JPEG): return self.call('/api/picture', {'kind': kind, 'data': None if raw is None else base64.b64encode(raw).decode()})

    def test_pictures(self):
        self.assertEqual(self.picture(), (200, {'pictures': ['f0']})); self.assertEqual(self.call('/api/picture/f0'), (200, JPEG)); self.assertEqual(self.head['Cache-Control'], 'no-store')
        self.assertEqual(stat.S_IMODE(os.stat(os.path.join(self.dir.name, 'f0.jpg')).st_mode), 0o600)
        for kind, raw in (('../x', JPEG), ('f0', b'<svg onload=1>'), ('f1', b''), ('f1', JPEG[:20])): self.assertEqual(self.picture(kind, raw)[0], 400)
        mine, self.cookie = self.cookie, None
        self.assertEqual(self.call('/api/picture/f0')[0], 401); self.assertEqual(self.call('/api/picture', raw='{"a":"' + 'x' * 250000 + '"}')[0], 401)
        self.cookie = mine; self.assertEqual(self.picture('f0', None)[1], {'pictures': []}); self.assertEqual(self.call('/api/picture/f0')[0], 404)

    def test_whole_way_with_claude(self):
        self.assertEqual(self.call('/api/ai', {'provider': 'claude', 'key': 'wrong' * 5}), (400, {'error': 'AI_KEY'})); self.assertIsNone(self.store.data['ai'])
        r = self.call('/api/ai', {'provider': 'claude', 'key': KEY})[1]; self.assertEqual(r['ai']['model'], 'claude-opus-5-6')
        self.assertEqual(self.call('/api/ai-house', {})[0], 400); self.assertEqual(FakeAi.asked, [])               # no picture: nothing is sent
        self.picture(); s, r = self.call('/api/ai-house', {}); self.assertEqual(s, 200)
        self.assertEqual(r['looks'], {'floors': 2, 'roof': 'hip', 'roofColor': 'red'}); self.assertEqual((r['turn'], r['size']), (1, [12, 9]))
        first, second = r['plan']['0']['rooms']; self.assertEqual({k: first[k] for k in 'xywh'}, {'x': 0, 'y': 0, 'w': 100, 'h': 50}); self.assertTrue(first['room']); self.assertEqual((second['room'], second['name'], second['x'] + second['w']), (None, 'WC', 100))
        path, q = FakeAi.asked[0]; self.assertEqual(path, '/v1/messages'); self.assertNotIn(KEY, json.dumps(q)); self.assertNotIn(self.store.data['name'] + '"', json.dumps(q))
        h = {**self.call('/api/settings')[1]['house'], **r['looks'], 'plan': r['plan'], 'size': r['size']}; self.assertEqual(self.call('/api/settings', {'house': h})[0], 200)
        self.assertEqual(self.call('/api/state')[1]['house']['plan']['0']['rooms'][1]['name'], 'WC')
        for p in ('/api/settings', '/api/state', '/api/ai-models'): self.assertNotIn(KEY, json.dumps(self.call(p, {} if 'models' in p else None)[1]))
        for mode, code in (('poor', 'AI_BILLING'), ('no', 'AI_REFUSED')): FakeAi.mode = mode; self.assertEqual(self.call('/api/ai-house', {}), (502, {'error': code}))
        self.assertEqual(self.call('/api/ai', {'provider': None})[1]['ai'], None); self.assertNotIn(KEY, open(os.path.join(self.dir.name, 'config.json')).read())

    def test_own_server(self):
        r = self.call('/api/ai', {'provider': 'own', 'address': self.url, 'key': KEY})[1]; self.assertIsNone(r['ai']['model']); self.picture('out1'); self.assertEqual(self.call('/api/ai-house', {})[0], 400)
        self.call('/api/ai', {'model': 'other'}); self.assertEqual(self.call('/api/ai-house', {})[1]['plan'], {}); self.assertEqual(FakeAi.asked[0][0], '/v1/chat/completions')
        for bad in ('http://example.com/v1', 'file:///etc/passwd', 'http://a:b@192.168.1.2/v1', '', 'ftp://192.168.1.2', None): self.assertEqual(self.call('/api/ai', {'provider': 'own', 'address': bad, 'key': ''}), (400, {'error': 'AI_ADDRESS'}), bad)

    def test_strange_plans(self):
        good = self.call('/api/settings')[1]['house']; room = {'room': 'kitchen', 'name': '', 'x': 0, 'y': 0, 'w': 50, 'h': 50}; plan = lambda *r: {'0': {'crop': [0, 0, 100, 100], 'rooms': list(r)}}
        self.assertEqual(self.call('/api/settings', {'house': {**good, 'plan': plan(room)}})[0], 200)
        for bad in ({'size': [1, 1]}, {'size': 'x'}, {'plan': []}, {'plan': {'2': {}}}, {'plan': plan(room, room)}, {'plan': plan({**room, 'x': 60})}, {'plan': plan({**room, 'w': float('nan')})}, {'plan': plan({**room, 'name': 'x' * 31})}, {'plan': plan('x')}, {'plan': plan(*[{**room, 'room': None}] * 21)}):
            self.assertEqual(self.call('/api/settings', {'house': {**good, **bad}})[0], 400, bad)
        for junk in (None, [], {'plans': 5, 'looks': 5}, {'plans': [{'picture': 'f0', 'rooms': [{'x1': 'a'}], 'outline': 7}]}): self.assertEqual(ai.check(junk, {'f0': (10, 10)}, {})['plan'], {})


class Parts(unittest.TestCase):
    def test_addresses(self):
        self.assertEqual(homey.candidates('192.168.1.20'), ['https://192-168-1-20.homey.homeylocal.com', 'http://192.168.1.20'])
        self.assertEqual(homey.candidates(' http://10.0.0.5:80/ '), ['http://10.0.0.5:80'])
        self.assertEqual(homey.candidates('homey.local')[0], 'https://homey.local')
        for a in ('', None, '8.8.8.8', '127.0.0.1', '169.254.1.1', '0.0.0.0', 'example.com', 'http://user@192.168.1.2', 'http://192.168.1.2/x', 'ftp://192.168.1.2', '192.168.1.2:99999', 'x.homeylocal.com.evil.com', '192.168.1.2?a'):
            self.assertRaises(homey.HomeyError, homey.candidates, a)

    def test_strange_devices(self):
        v = homey.view({'a': None, 'b': {}, '../c': {'class': 'light'}, 'd': {'class': 'light', 'zone': 'gone', 'name': 5, 'capabilitiesObj': {'onoff': {'value': None}, 'dim': {'value': 'x'}}},
                        'e': {'virtualClass': 'light', 'class': 'socket', 'name': 'x' * 99, 'capabilitiesObj': {'onoff': {'value': True}}}, 'f': {'class': 'socket', 'capabilitiesObj': {'onoff': {'value': True}}},
                        'g': {'name': 'T', 'capabilitiesObj': {'measure_temperature': {'value': float('nan')}, 'alarm_contact': {'value': None}}}}, {'z': 'x'})
        self.assertEqual([(l['id'], l['on'], l['dim'], l['room']) for l in v['lights']], [('d', False, 0, None), ('e', True, None, None)])
        self.assertEqual((v['climate'], v['doors'][0]['open'], v['rooms']), ([], None, []))

    def test_power_and_floors(self):
        d = lambda kind, w, **k: {'name': 'A', 'class': kind, 'capabilitiesObj': {'measure_power': {'value': w}, **({'measure_battery': {'value': 5}} if kind == 'battery' else {})}, **k}
        v = homey.view({'m': d('sensor', -500, energyObj={'cumulative': True}), 's': d('solarpanel', 3000), 'b': d('battery', 1000), 'x': d('socket', 40), 'y': d('socket', None)}, {})
        self.assertEqual((v['energy']['home'], v['energy']['percent'], [x['id'] for x in v['energy']['using']], v['batteries']), (1500, 5, ['x'], []))
        self.assertIsNone(homey.view({'s': d('solarpanel', 10)}, {})['energy']['home'])
        z = {'a': {'name': 'Övervåning'}, 'b': {'name': 'Rum', 'parent': 'a'}, 'c': {'name': 'Uteplats'}, 'd': {'name': 'Kök', 'parent': 'd'}, 'e': {'name': 'Duschrum'}}
        self.assertEqual([homey._floor(i, z) for i in 'abcdeq'], [1, 1, 'out', 0, 0, 0])

    def test_people_only_first_name(self):
        self.assertEqual(homey.people({'a': {'name': 'Kim Test', 'email': 'k@example.com', 'present': False, 'asleep': True}, 'b': {'name': ''}}), [{'name': 'Kim', 'home': False, 'asleep': False}])

    def test_weather(self):
        asked = []
        d = weather.forecast({'lat': 59.12345, 'lon': 18.98765}, lambda u, q: asked.append(q) or {'current': {'temperature_2m': 3.24, 'weather_code': 61, 'wind_speed_10m': 5, 'is_day': 0},
            'daily': {'time': ['2026-01-01'], 'weather_code': [3], 'temperature_2m_max': [4.6], 'temperature_2m_min': [-.4], 'precipitation_sum': [None]}})
        self.assertEqual((asked[0]['latitude'], asked[0]['longitude'], d['temp'], d['day'], d['days'][0]['rain']), (59.12, 18.99, 3.2, False, 0))

    def test_brake_forgets(self):
        t = [0]; b = store.Brake(now=lambda: t[0]); [b.wrong('a') for _ in range(5)]
        self.assertTrue(b.closed('a')); self.assertFalse(b.closed('b')); t[0] = 601; self.assertFalse(b.closed('a'))


if __name__ == '__main__':
    unittest.main()
