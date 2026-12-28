"""Talks to a Homey Pro on the local network, and turns its devices into the small view the page needs.

Nothing here leaves the home network. Locks, alarms and sensors are only read. The only things that can be
changed are `onoff` and `dim` on devices that are lights."""
import ipaddress
import json
import re
import urllib.error
import urllib.parse
import urllib.request

ID = re.compile(r'[A-Za-z0-9_-]{1,64}\Z')
MAX_BYTES = 16 * 1024 * 1024


class HomeyError(Exception):
    """code is one of: ADDRESS, KEY, PERMISSION, UNREACHABLE, ANSWER"""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):          # a redirect could carry the key to another host
        return None


def candidates(address):
    """'192.168.1.20' -> the addresses to try, encrypted first. Only addresses on the home network are accepted."""
    text = str(address or '').strip().rstrip('/')
    if not text or len(text) > 200:
        raise HomeyError('ADDRESS')
    url = urllib.parse.urlsplit(text if '://' in text else '//' + text)
    try:
        host, port = (url.hostname or '').lower(), url.port
    except ValueError:
        raise HomeyError('ADDRESS') from None
    if url.scheme not in ('', 'http', 'https') or url.username or url.path or url.query or url.fragment or not host:
        raise HomeyError('ADDRESS')
    tail = f':{port}' if port else ''
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        if not re.fullmatch(r'[a-z0-9.-]+\.(local|homeylocal\.com)', host):
            raise HomeyError('ADDRESS') from None
        return [f'{url.scheme}://{host}{tail}'] if url.scheme else [f'https://{host}{tail}', f'http://{host}{tail}']
    if ip.version != 4 or not ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_unspecified:
        raise HomeyError('ADDRESS')
    if url.scheme:
        return [f'{url.scheme}://{host}{tail}']
    return [f"https://{host.replace('.', '-')}.homey.homeylocal.com", f'http://{host}{tail}']


class Homey:
    def __init__(self, base, key):
        self.base, self._key = base, key
        self._open = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect()).open

    def request(self, path, data=None):
        body = None if data is None else json.dumps(data).encode()
        head = {'Authorization': 'Bearer ' + self._key, 'Accept': 'application/json'}
        if body is not None:
            head['Content-Type'] = 'application/json'
        req = urllib.request.Request(f'{self.base}/api/manager/{path}', body, head, method='GET' if body is None else 'PUT')
        try:
            with self._open(req, timeout=10) as r:
                raw = r.read(MAX_BYTES + 1)
        except urllib.error.HTTPError as e:
            e.close()
            raise HomeyError({401: 'KEY', 403: 'PERMISSION'}.get(e.code, 'ANSWER')) from None
        except (OSError, ValueError):
            raise HomeyError('UNREACHABLE') from None
        if len(raw) > MAX_BYTES:
            raise HomeyError('ANSWER')
        try:
            return json.loads(raw) if raw.strip() else None
        except ValueError:
            raise HomeyError('ANSWER') from None


def connect(address, key, make=Homey):
    """Finds the first address that answers with devices. Returns the working Homey."""
    if not isinstance(key, str) or not 20 <= len(key) <= 400 or not key.isascii() or not key.isprintable() or ' ' in key:
        raise HomeyError('KEY')
    last = HomeyError('UNREACHABLE')
    for base in candidates(address):
        homey = make(base, key)
        try:
            if isinstance(homey.request('devices/device/'), dict):
                return homey
            last = HomeyError('ANSWER')
        except HomeyError as e:
            if e.code in ('KEY', 'PERMISSION'):
                raise
            last = e
    raise last


def _text(value, limit=60):
    return ''.join(c for c in value if c.isprintable())[:limit].strip() if isinstance(value, str) else ''


def _num(value, digits=1):
    return round(float(value), digits) if isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and abs(value) < 1e9 else None


FLOORS = ((1, r'övervåning|ovanvåning|\buppe\b|\bupstairs|first ?floor|second ?floor|1st|2nd'), ('garage', r'garage|carport'), ('out', r'trädgård|garden|utomhus|\bute|outdoor|outside|terrass|altan|terrace|patio|balkong|balcony|uppfart|driveway'))


def _floor(room, zones):
    """Guesses 0, 1, 'garage' or 'out' from the name and icon of the zone and the zones it lies in. The user can change it."""
    for _ in range(8):
        z = zones.get(room)
        if not isinstance(z, dict):
            break
        text = f"{_text(z.get('name'))} {_text(z.get('icon'))}".lower()
        for floor, words in FLOORS:
            if re.search(words, text):
                return floor
        room = z.get('parent')
    return 0


def _energy(rows):
    """rows: (base, class, energy info, values). Power is in watts: grid + is bought, battery + is charging."""
    grid = solar = battery = percent = None
    using = []
    for base, kind, info, val in rows:
        w = _num(val.get('measure_power'), 0)
        if kind == 'battery':
            percent = _num(val.get('measure_battery'), 0) if percent is None else percent
        if w is None:
            continue
        if kind == 'battery':
            battery = (battery or 0) + w
        elif kind == 'solarpanel':
            solar = (solar or 0) + max(0, w)
        elif info.get('cumulative') is True:
            grid = (grid or 0) + w
        elif w > 0:
            using.append({**base, 'power': w})
    home = None if grid is None else max(0, grid + (solar or 0) - (battery or 0))
    return {'grid': grid, 'solar': solar, 'battery': battery, 'percent': percent, 'home': home, 'using': sorted(using, key=lambda x: -x['power'])[:12]}


ALARMS = ('alarm_smoke', 'alarm_co', 'alarm_heat', 'alarm_water')


def view(devices, zones):
    """Homey's own answers -> {rooms, lights, doors, locks, alarms, climate, batteries, energy}. Unknown things are skipped."""
    zones = zones if isinstance(zones, dict) else {}
    rooms = {i: {'id': i, 'name': _text(z.get('name')) or '?', 'order': z.get('order') if isinstance(z.get('order'), int) else 0}
             for i, z in zones.items() if isinstance(z, dict) and ID.match(str(i))}
    out = {'rooms': [], 'lights': [], 'doors': [], 'locks': [], 'alarms': [], 'climate': [], 'batteries': []}
    power = []
    for i, d in sorted((devices or {}).items(), key=lambda x: _text(x[1].get('name')).lower() if isinstance(x[1], dict) else ''):
        if not isinstance(d, dict) or not ID.match(str(i)):
            continue
        caps = d.get('capabilitiesObj') if isinstance(d.get('capabilitiesObj'), dict) else {}
        val = {k: c.get('value') for k, c in caps.items() if isinstance(c, dict)}
        room = d.get('zone') if d.get('zone') in rooms else None
        base = {'id': i, 'name': _text(d.get('name')) or '?', 'room': room, 'ok': d.get('available') is not False}
        if 'light' in (d.get('class'), d.get('virtualClass')) and 'onoff' in caps:
            level = _num(val.get('dim'), 3)
            out['lights'].append({**base, 'on': val.get('onoff') is True, 'dim': None if 'dim' not in caps else min(1, max(0, level or 0))})
        kind = d.get('class')
        if 'measure_power' in caps or kind == 'battery':
            info = next((d[k] for k in ('energyObj', 'energy') if isinstance(d.get(k), dict)), {})
            power.append((base, kind, info, val))
        if 'alarm_contact' in caps:
            out['doors'].append({**base, 'open': val['alarm_contact'] if isinstance(val.get('alarm_contact'), bool) else None})
        if 'locked' in caps:
            out['locks'].append({**base, 'locked': val['locked'] if isinstance(val.get('locked'), bool) else None})
        for a in ALARMS:
            if a in caps:
                out['alarms'].append({**base, 'kind': a[6:], 'active': val.get(a) is True})
        climate = {k: _num(val.get(c)) for k, c in (('temp', 'measure_temperature'), ('humidity', 'measure_humidity'), ('co2', 'measure_co2'))}
        if any(v is not None for v in climate.values()):
            out['climate'].append({**base, **climate})
        battery = _num(val.get('measure_battery'), 0)
        if kind != 'battery' and (val.get('alarm_battery') is True or (battery is not None and battery <= 15)):
            out['batteries'].append({**base, 'percent': battery})
    used = {x['room'] for k, v in out.items() if k != 'rooms' for x in v}
    out['rooms'] = [{'id': r['id'], 'name': r['name'], 'floor': _floor(r['id'], zones)} for r in sorted(rooms.values(), key=lambda r: (r['order'], r['name'].lower())) if r['id'] in used]
    out['energy'] = _energy(power)
    return out


def people(users):
    """Only the first name and home/away/asleep. E-mail addresses and pictures never leave this function."""
    rows = [{'name': _text(u.get('name'), 40).split(' ')[0], 'home': u['present'] if isinstance(u.get('present'), bool) else None,
             'asleep': u.get('asleep') is True and u.get('present') is True}
            for u in (users.values() if isinstance(users, dict) else []) if isinstance(u, dict) and _text(u.get('name'))]
    return sorted(rows, key=lambda r: r['name'].lower())[:12]
