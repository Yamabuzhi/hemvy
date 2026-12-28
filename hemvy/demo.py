"""A made-up home. It answers like a Homey does, so the demo runs through exactly the same code as a real home."""
import copy
import math
import time

ROOMS = (('livingroom', 'Living room', 'Vardagsrum'), ('kitchen', 'Kitchen', 'Kök'), ('hall', 'Hallway', 'Hall'), ('laundry', 'Laundry', 'Tvättstuga'), ('bedroom', 'Bedroom', 'Sovrum'), ('kids', 'Kids room', 'Barnrum'),
         ('office', 'Office', 'Kontor'), ('bath', 'Bathroom', 'Badrum'), ('garage', 'Garage', 'Garage'), ('garden', 'Garden', 'Trädgård'))
UPSTAIRS = ('bedroom', 'kids', 'office', 'bath')
LIGHTS = (('sofa', 'livingroom', 'Sofa lamp', 'Soffbordet', True, .6), ('window', 'livingroom', 'Window', 'Fönstret', True, None), ('tv', 'livingroom', 'Behind the TV', 'Bakom tv:n', False, .3),
          ('ceiling', 'kitchen', 'Ceiling', 'Taket', True, .9), ('counter', 'kitchen', 'Counter', 'Köksbänken', False, None), ('entry', 'hall', 'Entrance', 'Entrén', True, .4),
          ('bedside', 'bedroom', 'Bedside', 'Sänglampan', False, .2), ('desk', 'office', 'Desk', 'Skrivbordet', False, .8), ('mirror', 'bath', 'Mirror', 'Spegeln', False, None),
          ('machines', 'laundry', 'Ceiling', 'Taket', False, None), ('night', 'kids', 'Night light', 'Nattlampan', True, .5), ('door', 'garage', 'Ceiling', 'Taket', False, None),
          ('path', 'garden', 'Garden path', 'Gången', True, None))

SCENES = (('Morning', 'God morgon', 'sun', {'kitchen': .8, 'hall': .7}), ('Dinner', 'Middag', 'food', {'kitchen': .9, 'livingroom': .5}), ('Movie night', 'Filmkväll', 'film', {'livingroom': .1}),
          ('Cosy', 'Lugnt läge', 'sofa', {'livingroom': .3, 'hall': .2, 'kitchen': .3, 'kids': .2}), ('Good night', 'Godnatt', 'moon', {}))


def scenes(lang):
    return [{'id': f'{n:08x}', 'name': sv if lang == 'sv' else en, 'icon': icon, 'lights': {f'light-{i}': {'on': True, 'dim': level[z]} if z in level and dim is not None else {'on': z in level and level[z] > .2} for i, z, _, _, _, dim in LIGHTS}}
            for n, (en, sv, icon, level) in enumerate(SCENES)]


class Demo:
    base = 'demo'

    def __init__(self, lang='en', now=time.time):
        s, self.now = lang == 'sv', now
        self.zones = {i: {'name': sv if s else en, 'order': n, 'parent': 'up' if i in UPSTAIRS else None} for n, (i, en, sv) in enumerate(ROOMS)}
        self.zones['up'] = {'name': 'Övervåning' if s else 'Upstairs', 'order': 99}
        cap = lambda **k: {a: {'value': v} for a, v in k.items()}                                     # noqa: E731
        dev = lambda name, zone, kind, **k: {'name': name, 'zone': zone, 'class': kind, 'available': True, 'capabilitiesObj': cap(**k)}  # noqa: E731
        self.devices = {f'light-{i}': dev(sv if s else en, z, 'light', onoff=on, **({} if dim is None else {'dim': dim})) for i, z, en, sv, on, dim in LIGHTS}
        self.devices |= {
            'door-front': dev('Ytterdörren' if s else 'Front door', 'hall', 'sensor', alarm_contact=False, measure_battery=84),
            'door-garden': dev('Altandörren' if s else 'Patio door', 'livingroom', 'sensor', alarm_contact=True, measure_battery=12),
            'lock-front': dev('Ytterdörrens lås' if s else 'Front door lock', 'hall', 'lock', locked=True),
            'smoke': dev('Brandvarnaren' if s else 'Smoke alarm', 'hall', 'sensor', alarm_smoke=False),
            'leak': dev('Under diskhon' if s else 'Under the sink', 'kitchen', 'sensor', alarm_water=False),
            **{f'climate-{z}': dev('Klimat' if s else 'Climate', z, 'sensor', measure_temperature=t, measure_humidity=h, **({'measure_co2': c} if c else {}))
               for z, t, h, c in (('livingroom', 21.4, 42, 780), ('bedroom', 18.9, 47, 1120), ('kitchen', 22.1, 45, None), ('bath', 22.8, 61, None))}}
        self.devices |= {'meter': dev('Elmätare' if s else 'Power meter', 'hall', 'sensor', measure_power=640) | {'energyObj': {'cumulative': True}}, 'solar': dev('Solpaneler' if s else 'Solar panels', 'garden', 'solarpanel', measure_power=0),
                         'battery': dev('Husbatteri' if s else 'Home battery', 'garage', 'battery', measure_power=-420, measure_battery=68), 'fridge': dev('Kylskåp' if s else 'Fridge', 'kitchen', 'socket', measure_power=92),
                         'washer': dev('Tvättmaskin' if s else 'Washing machine', 'laundry', 'socket', measure_power=410), 'tv': dev('TV', 'livingroom', 'socket', measure_power=118), 'router': dev('Router', 'office', 'socket', measure_power=11)}
        self.users = {'a': {'name': 'Alex', 'present': True, 'asleep': False}, 'b': {'name': 'Robin', 'present': True, 'asleep': False}, 'c': {'name': 'Kim', 'present': False, 'asleep': False}}

    def request(self, path, data=None):
        part = path.strip('/').split('/')
        if data is not None:
            self.devices[part[2]]['capabilitiesObj'][part[4]]['value'] = data['value']
            return None
        if part[0] == 'devices':
            out = copy.deepcopy(self.devices)
            for n, d in enumerate(out.values()):                       # let the numbers breathe a little
                t = d['capabilitiesObj'].get('measure_temperature')
                if t:
                    t['value'] = round(t['value'] + .3 * math.sin(self.now() / 600 + n), 1)
                p = d['capabilitiesObj'].get('measure_power')
                if p and p['value']:
                    p['value'] = round(p['value'] * (1 + .12 * math.sin(self.now() / 47 + n)))
            hour = time.localtime(self.now()).tm_hour + time.localtime(self.now()).tm_min / 60
            sun = max(0, math.sin((hour - 7) / 11 * math.pi)) if 7 < hour < 18 else 0
            if sun > .1:                                               # by day the sun feeds the house, the battery and the grid
                for i, w in (('solar', 4200 * sun), ('battery', 1500 * sun), ('meter', 900 - 2700 * sun)):
                    out[i]['capabilitiesObj']['measure_power']['value'] = round(w)
            return out
        return copy.deepcopy({'zones': self.zones, 'users': self.users}[part[0]])


def weather(now=time.time):
    day = time.strftime('%Y-%m-%d', time.localtime(now()))
    base = time.mktime(time.strptime(day, '%Y-%m-%d')) + 43200
    return {'temp': 6.2, 'code': 3, 'wind': 4.1, 'day': 7 <= time.localtime(now()).tm_hour < 19,
            'days': [{'date': time.strftime('%Y-%m-%d', time.localtime(base + i * 86400)), 'code': c, 'max': a, 'min': b, 'rain': r}
                     for i, (c, a, b, r) in enumerate(((3, 7, 3, 0), (61, 6, 4, 4.2), (2, 5, 0, 0), (0, 3, -2, 0), (71, 1, -3, 2.1)))]}
