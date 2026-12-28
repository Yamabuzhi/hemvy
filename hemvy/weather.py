"""Weather from Open-Meteo (open-meteo.com, CC BY 4.0). No key is needed. Only rounded coordinates are sent."""
import json
import urllib.parse
import urllib.request

AGENT = {'User-Agent': 'hemvy-dashboard/0.1'}


def _get(url, query):
    with urllib.request.urlopen(urllib.request.Request(url + '?' + urllib.parse.urlencode(query), headers=AGENT), timeout=12) as r:
        return json.loads(r.read(2_000_000))


def places(text, lang='en', get=_get):
    d = get('https://geocoding-api.open-meteo.com/v1/search', {'name': text, 'count': 6, 'language': lang, 'format': 'json'})
    return [{'name': str(p['name'])[:60], 'area': ', '.join(str(p[k]) for k in ('admin1', 'country') if p.get(k))[:80],
             'lat': round(float(p['latitude']), 2), 'lon': round(float(p['longitude']), 2)} for p in d.get('results') or []]


def forecast(place, get=_get):
    d = get('https://api.open-meteo.com/v1/forecast', {
        'latitude': round(place['lat'], 2), 'longitude': round(place['lon'], 2), 'timezone': 'auto', 'forecast_days': 5, 'wind_speed_unit': 'ms',
        'current': 'temperature_2m,weather_code,wind_speed_10m,is_day',
        'daily': 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum'})
    c, v = d['current'], d['daily']
    return {'temp': round(c['temperature_2m'], 1), 'code': int(c['weather_code']), 'wind': round(c['wind_speed_10m'], 1), 'day': bool(c['is_day']),
            'days': [{'date': str(v['time'][i])[:10], 'code': int(v['weather_code'][i]), 'max': round(v['temperature_2m_max'][i]), 'min': round(v['temperature_2m_min'][i]),
                      'rain': round(v['precipitation_sum'][i] or 0, 1)} for i in range(len(v['time']))]}
