'use strict';
// Everything from the server is put on the page as text, never as HTML.
let lang = 'en', T = WORDS.en, state = null, tab = 'home', last = '', holding = false, timer = 0;
const root = document.getElementById('root');
const EMOJI = { sun: '☀️', moon: '🌙', sofa: '🛋️', film: '🎬', food: '🍽️', star: '⭐', off: '⏻', party: '🎉' };
const TABS = { home: 'home', energy: 'bolt', lights: 'bulb', climate: 'thermo', safety: 'shield', settings: 'gear' };

function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}
const setLang = l => { lang = WORDS[l] ? l : 'en'; T = WORDS[lang]; document.documentElement.lang = lang; };
const nr = (v, d = 1) => v.toLocaleString(lang === 'sv' ? 'sv-SE' : 'en-GB', { maximumFractionDigits: d });
const errText = e => T.err[e.code] || T.err.other;

async function api(path, body) {
  let r;
  try {
    r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  } catch { throw Object.assign(Error('offline'), { code: 'OFFLINE' }); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error('refused'), { code: d.error, status: r.status });
  return d;
}

function theme(v) {
  try { if (v) localStorage.setItem('theme', v); v = localStorage.getItem('theme'); } catch { /* private window */ }
  document.documentElement.dataset.theme = v === 'auto' || v === 'light' ? v : 'dark';
  return document.documentElement.dataset.theme;
}

let toastTimer = 0;
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
}

// ---- first start and sign-in
let fieldNo = 0;
function field(label, input, help) {
  const id = input.id || 'f' + ++fieldNo;
  input.id = id;
  const h = help && el('small', { id: id + 'h' }, help);
  if (h) input.setAttribute('aria-describedby', id + 'h');
  return el('div', { class: 'field' }, el('label', { htmlFor: id }, label), input, h);
}
const langPick = again => el('select', { 'aria-label': 'Språk / Language', onchange: e => { setLang(e.target.value); again(); } }, Object.entries(LANGS).map(([k, v]) => el('option', { value: k, selected: k === lang }, v)));

function form(button, fields, send) {
  const msg = el('p', { class: 'msg', role: 'alert' }), b = el('button', { class: 'main', type: 'submit' }, button);
  return el('form', { onsubmit: async e => {
    e.preventDefault();
    if (b.disabled) return;
    b.disabled = true; b.textContent = T.working; msg.textContent = '';
    try { await send(); } catch (x) { msg.textContent = x.code === 'OFFLINE' ? T.offline : errText(x); }
    b.disabled = false; b.textContent = button;
  } }, fields, msg, b);
}

function setup() {
  const code = el('input', { autocomplete: 'off', autocapitalize: 'characters', required: true, maxLength: 20 }), name = el('input', { maxLength: 40, placeholder: 'Hemvy' });
  const pass = el('input', { type: 'password', autocomplete: 'new-password', required: true, minLength: 10, maxLength: 200 });
  const { box, value } = homeyFields();
  root.replaceChildren(el('main', { class: 'gate' }, el('div', { class: 'gateTop' }, el('h1', {}, T.welcome), langPick(setup)), el('p', { class: 'muted' }, T.welcomeText),
    form(T.start, [field(T.code, code, T.codeHelp), field(T.homeName, name), field(T.newPassword, pass, T.passwordHelp), box], async () => {
      await api('setup', { code: code.value, name: name.value.trim(), password: pass.value, lang, ...value() });
      await boot();
    })));
}

function homeyFields() {
  const group = 'src' + ++fieldNo, address = el('input', { autocomplete: 'off', maxLength: 200, inputMode: 'url' }), key = el('input', { type: 'password', autocomplete: 'off', maxLength: 400 });
  const real = el('div', {}, field(T.address, address, T.addressHelp), field(T.key, key, T.keyHelp));
  const pick = (v, text, on) => el('label', { class: 'pick' }, el('input', { type: 'radio', name: group, value: v, checked: on, onchange: () => { real.hidden = v === 'demo'; } }), el('span', {}, text));
  const box = el('fieldset', {}, el('legend', {}, T.source), pick('homey', T.sourceHomey, true), pick('demo', T.sourceDemo), real);
  return { box, value: () => box.querySelector('input:checked').value === 'demo' ? { demo: true } : { address: address.value.trim(), key: key.value.trim() } };
}

function login(name) {
  const pass = el('input', { type: 'password', autocomplete: 'current-password', required: true, maxLength: 200 });
  root.replaceChildren(el('main', { class: 'gate' }, el('div', { class: 'gateTop' }, el('h1', {}, name), langPick(() => login(name))),
    form(T.login, [field(T.password, pass)], async () => { await api('login', { password: pass.value }); await boot(); })));
  pass.focus();
}

// ---- the home
async function boot() {
  clearTimeout(timer); state = null; last = '';
  try {
    const h = await api('hello');
    if (!boot.done) setLang(h.lang === 'sv' || h.ready ? h.lang : (navigator.language || '').startsWith('sv') ? 'sv' : 'en');
    boot.done = true;
    document.title = h.name;
    if (!h.ready) return setup();
    setLang(h.lang);
    if (!h.in) return login(h.name);
  } catch { root.replaceChildren(el('main', { class: 'gate' }, el('p', {}, T.offline))); timer = setTimeout(boot, 5000); return; }
  frame(); poll();
}

function frame() {
  root.replaceChildren(
    el('header', { class: 'top' }, el('span', { class: 'brand' }, icon('home'), el('strong', { id: 'name' })), el('span', { id: 'demo', class: 'badge', hidden: true }, T.demo),
      el('nav', { 'aria-label': T.home }, Object.entries(TABS).map(([k, i]) => el('button', { type: 'button', 'data-tab': k, onclick: () => go(k) }, icon(i), el('span', {}, T[k])))), el('span', { id: 'wx' }), el('time', { id: 'clock' })),
    el('p', { id: 'notice', class: 'notice', role: 'status', hidden: true }), el('main', { id: 'view' }, el('p', { class: 'muted' }, T.loading)));
  tick(); mark();
}
const own = () => tab === 'settings' || tab === 'plan';                  // these pages are not redrawn while they are used
const mark = () => document.querySelectorAll('nav button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
function go(k) { tab = k; last = ''; mark(); scrollTo(0, 0); if (k !== 'home') house?.run(false); k === 'settings' ? settings() : k === 'plan' ? planView() : draw(); }
function tick() { const c = document.getElementById('clock'); if (c) c.textContent = new Date().toLocaleTimeString(lang === 'sv' ? 'sv-SE' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); }

async function poll() {
  clearTimeout(timer);
  let notice = '';
  try {
    state = await api('state');
    if (state.error) notice = state.age != null ? T.old(state.age < 90 ? T.sec(state.age) : T.min(Math.round(state.age / 60))) : T.err['HOMEY_' + state.error] || T.err.other;
  } catch (e) {
    if (e.status === 401) return boot();
    notice = T.offline;
  }
  const n = document.getElementById('notice');
  if (!n) return;
  n.textContent = notice; n.hidden = !notice;
  if (state) { document.getElementById('name').textContent = state.name; document.getElementById('demo').hidden = !state.demo; document.title = state.name; const w = state.weather; document.getElementById('wx').replaceChildren(...(w ? [icon(skyIcon()), el('b', {}, nr(w.temp, 0) + '°C'), el('small', {}, state.place || '')] : [])); if (!own()) draw(); }
  timer = setTimeout(poll, document.hidden ? 60000 : 4000);
}

function draw() {
  if (!state || holding || own()) return;
  const now = JSON.stringify([tab, lang, state.home, state.people, state.weather, state.scenes, state.place, state.house, floorView, tab === 'home' ? new Date().toISOString().slice(0, 16) : 0]);
  if (now === last) { if (tab === 'home') house?.run(true); return; }
  last = now;
  const view = document.getElementById('view'), focus = document.activeElement?.dataset?.k;
  view.className = 'v-' + tab;
  view.replaceChildren(...(state.home ? { home, energy, lights, climate, safety }[tab]() : [el('p', { class: 'muted' }, T.loading)]));
  if (focus) view.querySelector('[data-k="' + CSS.escape(focus) + '"]')?.focus({ preventScroll: true });
}

async function act(path, body, change) {
  if (change) { change(); draw(); }                                   // show it at once, the next reading corrects it
  try { const r = await api(path, body); if (r.failed) toast(T.failed(r.failed)); } catch (e) { if (e.status === 401) return boot(); toast(e.code === 'OFFLINE' ? T.offline : errText(e)); }
  clearTimeout(timer); timer = setTimeout(poll, 700);
}
const inRoom = id => state.home.lights.filter(l => l.room === id);
const setAll = (list, on) => () => list.forEach(l => { l.on = on; });
const roomName = id => state.home.rooms.find(r => r.id === id)?.name || T.noRoom;
const card = (title, ...kids) => el('section', { class: 'card' }, title && el('h2', {}, title), ...kids);

function sky(code) { return code >= 95 ? 'storm' : code >= 71 && code <= 77 || code === 85 || code === 86 ? 'snow' : code >= 51 ? 'rain' : code >= 45 ? 'fog' : code >= 2 ? 'cloud' : 'clear'; }

function worries() {
  const h = state.home, out = [];
  h.alarms.filter(a => a.active).forEach(a => out.push(['bad', '🚨', T.alarm + ': ' + a.name + ' (' + T[a.kind] + ')']));
  h.doors.filter(d => d.open).forEach(d => out.push(['warn', '🚪', d.name + ' ' + T.isOpen]));
  h.locks.filter(l => l.locked === false).forEach(l => out.push(['warn', '🔓', l.name + ' ' + T.isUnlocked]));
  h.climate.filter(c => c.co2 >= 1000).forEach(c => out.push(['warn', '💨', T.airHigh + ': ' + roomName(c.room) + ', ' + nr(c.co2, 0) + ' ppm']));
  h.batteries.forEach(b => out.push(['', '🔋', T.lowBattery + ': ' + b.name + (b.percent == null ? '' : ' ' + b.percent + ' %')]));
  return out;
}

// ---- line icons, drawn here
const LINES = { home: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6', bolt: 'M13 2L5 14h6l-1 8 9-12h-6z', bulb: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.7.7-1 1.3-1 2H9c0-.7-.3-1.3-1-2z', thermo: 'M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0z', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', cloud: 'M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.5 4.3 4.3 0 0 1 17.5 18z', rain: 'M7 15a4 4 0 0 1-.5-8A6 6 0 0 1 18 6.500a4.3 4.3 0 0 1-.5 8.500M9 18l-1 3M13 18l-1 3M17 18l-1 3', snow: 'M12 3v18M4 7.500l16 9M20 7.500l-16 9', storm: 'M7 14a4 4 0 0 1-.5-8A6 6 0 0 1 18 5.5 4.3 4.3 0 0 1 17.5 14M13 11l-3 5h4l-3 5', fog: 'M4 8h16M6 12h12M4 16h16', clear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.500M17.5 17.500L19 19M19 5l-1.5 1.500M6.5 17.500L5 19',
  moon: 'M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10z', wind: 'M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7', door: 'M6 21V3h12v18M3 21h18M14 12v1', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', warn: 'M12 4l9 16H3zM12 10v4M12 17v.500', battery: 'M3 8h15v8H3zM21 11v2M6 11v2M9 11v2', pen: 'M4 20l1-4L16 5l3 3L8 19z', turn: 'M20 12a8 8 0 1 1-2.5-5.800M20 3v4h-4', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.500a3.5 3.5 0 0 1 0 6.500M18 14.500a6.5 6.5 0 0 1 3.5 5.5', go: 'M9 5l7 7-7 7',
  sun: 'M12 9a4 4 0 0 0-4 4h8a4 4 0 0 0-4-4zM3 17h18M12 3v3M5 7l1.5 1.500M19 7l-1.5 1.500M8 21h8', sofa: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v6H3zM6 18v2M18 18v2', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.500h4M4 14.500h4M16 9.500h4M16 14.500h4', food: 'M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 21V3c-2.5 1-4 4-4 8h4', star: 'M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.300L12 17.2 6.4 20.3 7.6 14 3 9.600l6.3-.8z', off: 'M12 3v9M7 6.500a7.5 7.5 0 1 0 10 0', party: 'M4 20l5-13 8 8zM14 4v2M19 5l-1.5 1.500M20 10h-2' };
function icon(n) { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', LINES[n] || LINES.star); s.append(p); return s; }
const watt = w => Math.abs(w) < 1000 ? nr(w, 0) + ' W' : nr(w / 1000, 2) + ' kW';
const skyIcon = () => { const s = sky(state.weather.code); return s === 'clear' && !state.weather.day ? 'moon' : s; };

// ---- the 3D house. The picture is made once and moved along when the page is redrawn.
let house, stageBox = null, floorView = 'house';
function house3d() {
  if (house !== undefined) return house;
  stageBox = el('canvas', { class: 'house3d', role: 'img', 'aria-label': T.whole });
  try { house = window.THREE ? HemvyHouse(stageBox) : null; } catch { house = null; }
  if (house) house.ontap = v => { if (v && floorView === 'house') look(v); };
  return house;
}
function look(v) { floorView = v; last = ''; house?.show(v); draw(); }
function houseNow() {
  const h = state.home, d = new Date(), lit = {}, w = state.weather, e = h.energy, hour = d.getHours(), out = h.rooms.filter(r => r.floor === 'out').map(r => r.id);
  for (const r of h.rooms) { const on = inRoom(r.id).filter(l => l.on); if (on.length) lit[r.id] = Math.max(...on.map(l => l.dim == null ? .8 : Math.max(.15, l.dim))); }
  const shown = h.rooms.filter(r => inRoom(r.id).length || h.climate.some(c => c.room === r.id));
  house.set({ floors: state.house.floors, roof: state.house.roof, roofColor: state.house.roofColor, wall: state.house.wall, garage: state.house.garage, season: state.house.season, month: d.getMonth(), date: d.getDate(), solar: e.solar != null, size: state.house.size, plan: state.house.plan },
    shown.map(r => ({ id: r.id, name: r.name, floor: state.house.floors > 1 || r.floor !== 1 ? r.floor : 0 })),
    { lit, outside: Math.max(0, ...out.map(i => lit[i] || 0)), day: w ? w.day : hour >= 7 && hour < 19, hour, sky: w ? sky(w.code) : 'clear', power: { solar: e.solar, battery: e.battery == null ? 0 : -e.battery, grid: e.grid } });
}
const row = (i, text, value, kind, to) => el(to ? 'button' : 'div', { class: 'row', type: to && 'button', onclick: to && (() => go(to)), 'data-k': 'row' + text }, icon(i), el('span', {}, text), value == null ? null : el('b', { class: 'chip ' + (kind || '') }, value));
const panel = (i, title, to, ...kids) => el('section', { class: 'glass' }, el('h2', {}, icon(i), title, to ? el('button', { type: 'button', class: 'more', 'aria-label': title, 'data-k': 'more' + to, onclick: () => go(to) }, icon('go')) : null), ...kids);

function home() {
  const h = state.home, w = state.weather, e = h.energy, on = h.lights.filter(l => l.on), hour = new Date().getHours(), floors = state.house.floors, three = house3d();
  const views = [['house', T.whole], ['f0', T.down], ...(floors > 1 ? [['f1', T.up]] : []), ...(state.house.garage === 'none' ? [] : [['garage', T.garage]])];
  if (!views.some(v => v[0] === floorView)) floorView = 'house';
  const temps = h.climate.filter(c => c.temp != null && h.rooms.find(r => r.id === c.room)?.floor !== 'out'), co2 = Math.max(0, ...h.climate.map(c => c.co2 || 0)), list = worries();
  const left = panel('bolt', T.now, null,
    w ? row(skyIcon(), T.weather, nr(w.temp, 0) + '°', '', 'climate') : null, e.home != null ? row('bolt', T.power, watt(e.home), 'blue', 'energy') : null,
    co2 ? row('wind', T.air, co2 >= 1000 ? T.airHigh : T.airGood, co2 >= 1000 ? 'warn' : 'ok', 'climate') : null, temps.length ? row('thermo', T.temp, nr(temps.reduce((s, c) => s + c.temp, 0) / temps.length) + '°', 'ok', 'climate') : null,
    row('bulb', T.litShort, on.length ? T.lightsOn(on.length) : T.icons.off, on.length ? 'lamp' : '', 'lights'));
  const alerts = list.map(([k, i, t]) => el('div', { class: 'glass alert ' + k }, icon({ '🚨': 'warn', '🚪': 'door', '🔓': 'lock', '💨': 'wind', '🔋': 'battery' }[i]), el('span', {}, t)));
  const safe = [...h.locks.map(l => row('lock', l.name, l.locked == null ? T.unknown : l.locked ? T.locked : T.unlocked, l.locked ? 'ok' : 'warn')), ...h.doors.map(d => row('door', d.name, d.open == null ? T.unknown : d.open ? T.open : T.closed, d.open ? 'warn' : 'ok'))].slice(0, 5);
  const late = hour >= 20 || hour < 3, openD = h.doors.filter(d => d.open), ready = !on.length && !openD.length && h.locks.every(l => l.locked);
  const check = (good, i, t) => el('p', { class: 'check' + (good ? '' : ' no') }, icon(i), t);
  const evening = late ? el('section', { class: 'glass' }, el('h2', {}, T.evening), el('strong', {}, ready ? T.eveningGood : T.eveningTitle), h.locks.map(l => check(l.locked, 'lock', l.name + ' ' + (l.locked ? T.isLocked : T.isUnlocked))), h.doors.length ? check(!openD.length, 'door', openD.length ? openD.map(d => d.name + ' ' + T.isOpen).join(', ') : T.allClosed) : null, check(!on.length, 'bulb', T.lit(on.length)),
    on.length ? el('button', { type: 'button', class: 'main', 'data-k': 'alloff', onclick: () => act('light', { all: true, on: false }, setAll(h.lights, false)) }, icon('bulb'), T.allOff) : null) : null;
  const label = (at, k, small, big) => el('div', { class: 'tag ' + k, 'data-at': at }, el('small', {}, small), el('b', {}, big));
  let tags = [];
  if (floorView === 'house') tags = [e.home != null ? label('home', 'blue', T.whole, watt(e.home)) : null, e.solar != null ? label('solar', 'sun', T.sun, watt(e.solar)) : null,
    e.percent != null || e.battery != null ? label('battery', 'green', T.battery + (e.battery == null ? '' : ' · ' + (e.battery > 20 ? T.charging : e.battery < -20 ? T.giving : T.atRest)), e.percent == null ? watt(Math.abs(e.battery)) : nr(e.percent, 0) + ' %') : null,
    e.grid != null ? label('grid', 'violet', e.grid < 0 ? T.selling : T.buying, watt(Math.abs(e.grid))) : null,
    state.people?.length ? el('div', { class: 'faces', 'data-at': 'people' }, state.people.map((p, i) => el('i', { class: 'face c' + i % 6 + (p.home === false ? ' gone' : ''), title: p.name + ': ' + (p.home == null ? T.unknown : p.asleep ? T.asleep : p.home ? T.atHome : T.away), role: 'img', 'aria-label': p.name + ': ' + (p.home == null ? T.unknown : p.asleep ? T.asleep : p.home ? T.atHome : T.away) }, p.name.slice(0, 1)))) : null].filter(Boolean);
  const want = { f0: 0, f1: 1, garage: 'garage' }[floorView], rooms = h.rooms.filter(r => three && floorView !== 'house' ? (floors > 1 || r.floor !== 1 ? r.floor : 0) === want : !three && inRoom(r.id).length);
  const roomTags = rooms.map(r => { const ls = inRoom(r.id), lit = ls.some(l => l.on), c = h.climate.find(x => x.room === r.id && x.temp != null);
    return el(ls.length ? 'button' : 'div', { class: 'tag room' + (lit ? ' lit' : ''), type: ls.length ? 'button' : null, 'data-at': r.id, 'data-k': 'w' + r.id, 'aria-pressed': ls.length ? String(lit) : null, onclick: ls.length ? () => act('light', { room: r.id, on: !lit }, setAll(ls, !lit)) : null }, ls.length ? icon('bulb') : null, el('span', {}, el('b', {}, r.name), c ? el('small', {}, nr(c.temp) + '°') : null)); });
  if (three && (want === 0 || want === 1)) (state.house.plan[want]?.rooms || []).forEach((r, i) => { if (!r.room) roomTags.push(el('div', { class: 'tag room', 'data-at': '_p' + want + i }, el('b', {}, r.name))); });
  const seg = el('div', { class: 'seg', role: 'group', 'aria-label': T.whole }, three ? views.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(floorView === k), 'data-k': 'v' + k, onclick: () => look(k) }, t)) : null,
    three ? el('button', { type: 'button', class: 'sq', 'aria-label': T.turn, title: T.turn, 'aria-pressed': 'mixed', 'data-k': 'turn', onclick: () => { three.auto = !three.auto; } }, icon('turn')) : null, el('button', { type: 'button', class: 'sq', 'aria-label': T.editHouse, title: T.editHouse, 'data-k': 'edit', onclick: () => go('plan') }, icon('pen')));
  const now = new Date(), stage = el('section', { class: 'stage ' + (w ? w.day ? 'day ' : 'night ' : hour >= 7 && hour < 19 ? 'day ' : 'night ') + (w ? sky(w.code) : 'clear') + (three ? '' : ' plain') },
    three ? stageBox : el('p', { class: 'no3d' }, T.no3d), el('div', { class: 'tags' }, tags, roomTags),
    el('div', { class: 'hello' }, el('div', {}, el('h1', {}, T.hi[hour < 5 ? 0 : hour < 10 ? 1 : hour < 18 ? 2 : 3]), el('p', {}, now.toLocaleDateString(lang === 'sv' ? 'sv-SE' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))), el('time', {}, now.toLocaleTimeString(lang === 'sv' ? 'sv-SE' : 'en-GB', { hour: '2-digit', minute: '2-digit' }))), seg);
  const scenes = el('div', { class: 'strip' }, el('h2', {}, icon('sofa'), T.scenes), state.scenes.length ? el('div', { class: 'scenes' }, state.scenes.map(s => el('button', { type: 'button', 'data-k': 's' + s.id, onclick: () => act('scene', { id: s.id }) }, icon(s.icon), el('span', {}, el('b', {}, s.name), el('small', {}, s.on ? T.lightsOn(s.on) : T.allOff))))) : el('button', { type: 'button', class: 'first', onclick: () => go('settings') }, T.noScenes), el('button', { type: 'button', class: 'sq', 'aria-label': T.settings, 'data-k': 'gear', onclick: () => go('settings') }, icon('gear')));
  const all = el('div', { class: 'overview' }, stage, el('div', { class: 'col left' }, left), el('div', { class: 'col right' }, alerts, safe.length ? panel('shield', T.safety, 'safety', safe) : null, evening, !late && w ? panel('cloud', T.forecast, 'climate', w.days.slice(1, 4).map(d => row(sky(d.code), new Date(d.date + 'T12:00').toLocaleDateString(lang === 'sv' ? 'sv-SE' : 'en-GB', { weekday: 'long' }), d.max + '° / ' + d.min + '°'))) : null), scenes);
  if (three) { houseNow(); three.show(floorView); three.labels([...stage.querySelectorAll('[data-at]')]); three.run(true); }
  return [all];
}

function energy() {
  const e = state.home.energy, any = e.home != null || e.solar != null || e.using.length;
  if (!any) return [card(null, el('p', { class: 'muted' }, T.noPower))];
  const tile = (i, t, v, s, k) => el('section', { class: 'card tile e-' + k }, el('h2', {}, icon(i), t), el('b', { class: 'big' }, v), s ? el('p', { class: 'muted' }, s) : null), max = e.using[0]?.power || 1, plot = el('div', { class: 'plot' });
  api('energy').then(r => chart(plot, r.power)).catch(() => {});
  return [e.home != null ? tile('home', T.whole, watt(e.home), '', 'home') : null, e.grid != null ? tile('bolt', e.grid < 0 ? T.selling : T.buying, watt(Math.abs(e.grid)), '', 'grid') : null, e.solar != null ? tile('clear', T.sun, watt(e.solar), '', 'sun') : null,
    e.percent != null || e.battery != null ? tile('battery', T.battery, e.percent == null ? watt(Math.abs(e.battery)) : nr(e.percent, 0) + ' %', e.battery == null ? '' : e.battery > 20 ? T.charging + ' ' + watt(e.battery) : e.battery < -20 ? T.giving + ' ' + watt(-e.battery) : T.atRest, 'bat') : null,
    e.home != null ? el('section', { class: 'card wide' }, el('h2', {}, T.day24), plot, el('small', { class: 'muted' }, T.since)) : null,
    e.using.length ? el('section', { class: 'card wide' }, el('h2', {}, T.using), e.using.map(d => el('div', { class: 'use' }, el('span', {}, d.name, d.room ? el('small', {}, roomName(d.room)) : null), el('progress', { max, value: d.power, 'aria-label': d.name }), el('b', {}, watt(d.power))))) : null].filter(Boolean);
}
function chart(box, points) {
  if (points.length < 2) return box.replaceChildren(el('p', { class: 'muted' }, '…'));
  const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), t0 = points[0][0], t1 = points.at(-1)[0], raw = Math.max(200, ...points.map(p => p[1])), step = [100, 200, 500, 1000, 2000, 5000, 10000].find(x => raw / x <= 4) || 20000, max = Math.ceil(raw / step) * step;
  const X = t => 46 + (t - t0) / (t1 - t0) * 742, Y = w => 170 - w / max * 155, add = (n, a, txt) => { const o = document.createElementNS(N, n); for (const k in a) o.setAttribute(k, a[k]); if (txt) o.textContent = txt; s.append(o); return o; }, clock = t => new Date(t * 1000).toLocaleTimeString(lang === 'sv' ? 'sv-SE' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  s.setAttribute('viewBox', '0 0 800 200'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', T.day24 + ': ' + watt(Math.min(...points.map(p => p[1]))) + '–' + watt(Math.max(...points.map(p => p[1]))));
  for (let w = 0; w <= max; w += step) { add('line', { x1: 46, x2: 788, y1: Y(w), y2: Y(w), class: 'grid' }); add('text', { x: 40, y: Y(w) + 4, 'text-anchor': 'end' }, w >= 1000 ? nr(w / 1000) + ' kW' : w + ' W'); }
  add('text', { x: 46, y: 192 }, clock(t0)); add('text', { x: 788, y: 192, 'text-anchor': 'end' }, clock(t1));
  add('path', { class: 'line2', d: points.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('') });
  const dot = add('circle', { r: 5, class: 'dot', visibility: 'hidden' }), tip = el('output', { class: 'tip' });
  s.addEventListener('pointermove', e => { const b = s.getBoundingClientRect(), t = t0 + ((e.clientX - b.left) / b.width * 800 - 46) / 742 * (t1 - t0), p = points.reduce((a, c) => Math.abs(c[0] - t) < Math.abs(a[0] - t) ? c : a); dot.setAttribute('cx', X(p[0])); dot.setAttribute('cy', Y(p[1])); dot.setAttribute('visibility', 'visible'); tip.textContent = clock(p[0]) + ' · ' + watt(p[1]); });
  box.replaceChildren(tip, s);
}
function lights() {
  const h = state.home, rooms = [...h.rooms, { id: null, name: T.noRoom }].map(r => [r, inRoom(r.id)]).filter(x => x[1].length);
  if (!rooms.length) return [card(null, el('p', { class: 'muted' }, T.none))];
  return rooms.map(([r, ls]) => {
    const lit = ls.some(l => l.on);
    return el('section', { class: 'card' + (lit ? ' lit-room' : '') }, el('div', { class: 'head' }, el('h2', {}, r.name), r.id && ls.length > 1 ? el('button', { type: 'button', class: 'small', 'data-k': 'r' + r.id, onclick: () => act('light', { room: r.id, on: !lit }, setAll(ls, !lit)) }, lit ? T.roomOff : T.roomOn) : null),
      ls.map(l => el('div', { class: 'light' + (l.ok ? '' : ' gone') },
        el('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(l.on), 'data-k': 'l' + l.id, onclick: () => act('light', { id: l.id, on: !l.on }, setAll([l], !l.on)) }, el('span', {}, l.name, l.ok ? null : el('small', {}, T.noAnswer)), el('i', { 'aria-hidden': 'true' })),
        l.dim == null ? null : el('input', { type: 'range', min: 1, max: 100, value: Math.max(1, Math.round(l.dim * 100)), 'aria-label': l.name + ' %', 'data-k': 'd' + l.id, class: l.on ? '' : 'dimOff',
          oninput: () => { holding = true; }, onchange: e => { holding = false; const v = e.target.value / 100; act('light', { id: l.id, dim: v }, () => { l.dim = v; l.on = true; }); } }))));
  });
}

function climate() {
  const h = state.home, w = state.weather, day = d => new Date(d + 'T12:00').toLocaleDateString(lang === 'sv' ? 'sv-SE' : 'en-GB', { weekday: 'short' });
  return [
    card(T.weather + (state.place ? ' · ' + state.place : ''), w ? el('div', { class: 'days' }, w.days.map(d => el('div', {}, el('small', {}, day(d.date)), el('i', { title: T.sky[sky(d.code)], role: 'img', 'aria-label': T.sky[sky(d.code)] }, icon(sky(d.code))), el('b', {}, d.max + '°'), el('small', {}, d.min + '°'), el('small', { class: 'rain' }, d.rain ? nr(d.rain) + ' mm' : '–')))) : el('p', { class: 'muted' }, T.noPlace),
      w && !state.demo ? el('small', { class: 'muted' }, el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noreferrer' }, T.weatherBy)) : null),
    ...h.climate.map(c => el('section', { class: 'card tile' }, el('h2', {}, roomName(c.room)), c.temp == null ? null : el('b', { class: 'big' }, nr(c.temp) + '°'),
      c.humidity == null ? null : el('p', {}, T.humidity + ' ' + nr(c.humidity, 0) + ' %'), c.co2 == null ? null : el('p', { class: c.co2 >= 1000 ? 'warnText' : '' }, 'CO₂ ' + nr(c.co2, 0) + ' ppm' + (c.co2 >= 1000 ? ' · ' + T.airHigh : '')), el('small', { class: 'muted' }, c.name)))];
}

function safety() {
  const h = state.home, row = (x, text, kind) => el('li', { class: kind }, el('span', {}, x.name, x.room ? el('small', {}, roomName(x.room)) : null), el('b', {}, x.ok ? text : T.noAnswer));
  const part = (title, list, make, help) => list.length ? card(title, el('ul', { class: 'rows' }, list.map(make)), help ? el('small', { class: 'muted' }, help) : null) : null;
  const out = [
    part(T.alarms, h.alarms, a => row(a, a.active ? T.alarm : T.quiet, a.active ? 'bad' : '')),
    part(T.doors, h.doors, d => row(d, d.open == null ? T.unknown : d.open ? T.open : T.closed, d.open ? 'warn' : '')),
    part(T.locks, h.locks, l => row(l, l.locked == null ? T.unknown : l.locked ? T.locked : T.unlocked, l.locked === false ? 'warn' : ''), T.locksHelp),
    part(T.lowBattery, h.batteries, b => row(b, b.percent == null ? '' : b.percent + ' %', 'warn'))].filter(Boolean);
  return out.length ? out : [card(null, el('p', { class: 'muted' }, T.none))];
}

// ---- settings
async function settings() {
  const view = document.getElementById('view');
  view.className = 'v-settings';
  let s;
  try { s = await api('settings'); } catch (e) { return e.status === 401 ? boot() : toast(T.offline); }
  if (tab !== 'settings') return;
  const put = async q => { const n = await api('settings', q); toast(T.saved); return n; }, again = () => { settings(); poll(); };
  const quick = q => put(q).then(again).catch(e => { toast(errText(e)); settings(); });

  const name = el('input', { value: s.name, maxLength: 40, required: true });
  const general = card(T.settings, form(T.save, [field(T.homeName, name)], async () => { await put({ name: name.value }); poll(); }),
    field(T.lang, el('select', { onchange: async e => { setLang(e.target.value); await quick({ lang }); frame(); go('settings'); } }, Object.entries(LANGS).map(([k, v]) => el('option', { value: k, selected: k === lang }, v)))),
    field(T.theme, el('select', { onchange: e => theme(e.target.value) }, [['dark', T.themeDark], ['light', T.themeLight], ['auto', T.themeAuto]].map(([k, v]) => el('option', { value: k, selected: k === theme() }, v)))));

  const find = el('input', { maxLength: 60, placeholder: s.place?.name || '', required: true }), hits = el('div', { class: 'hits' });
  const place = card(T.place, s.place ? el('p', {}, s.place.name + ' ', el('button', { type: 'button', class: 'small', onclick: () => quick({ place: null }) }, T.remove)) : null,
    form(T.search, [field(T.place, find, T.placeHelp)], async () => {
      const r = await api('places', { text: find.value });
      hits.replaceChildren(...(r.places.length ? r.places.map(p => el('button', { type: 'button', onclick: () => quick({ place: { name: p.name, lat: p.lat, lon: p.lon } }) }, p.name, el('small', {}, p.area))) : [el('p', {}, T.noPlaces)]));
    }), hits);

  const sName = el('input', { maxLength: 30, required: true }), sIcon = el('select', {}, s.icons.map(i => el('option', { value: i }, EMOJI[i] + ' ' + T.icons[i])));
  const scenes = card(T.scenes, el('p', { class: 'muted' }, T.sceneHelp),
    s.scenes.map(x => el('div', { class: 'line' }, el('span', {}, icon(x.icon), x.name), el('button', { type: 'button', class: 'small', onclick: e => { if (e.target.dataset.sure) return quick({ scenes: s.scenes.filter(y => y !== x) }); e.target.dataset.sure = '1'; toast(T.sceneDel(x.name)); } }, T.remove))),
    form(T.sceneSave, [field(T.sceneName, sName), field(T.icon, sIcon)], async () => {
      const now = (await api('state')).home?.lights || [];
      await put({ scenes: [...s.scenes, { name: sName.value, icon: sIcon.value, lights: Object.fromEntries(now.filter(l => l.ok).map(l => [l.id, l.on && l.dim ? { on: true, dim: Math.max(.01, l.dim) } : { on: l.on }])) }] });
      again();
    }));

  const hidden = new Set(s.hidden), box = (id, text, cls) => el('label', { class: 'pick ' + (cls || '') }, el('input', { type: 'checkbox', checked: !hidden.has(id), onchange: e => { e.target.checked ? hidden.delete(id) : hidden.add(id); } }), el('span', {}, text));
  const shown = card(T.shown, el('p', { class: 'muted' }, T.shownHelp), [...s.rooms, { id: null, name: T.noRoom }].map(r => [r, s.devices.filter(d => d.room === r.id)]).filter(x => x[1].length)
    .map(([r, ds]) => el('details', {}, el('summary', {}, r.name), r.id ? box(r.id, r.name, 'room') : null, ds.map(d => box(d.id, d.name)))),
  el('button', { type: 'button', class: 'main', onclick: () => quick({ hidden: [...hidden] }) }, T.save));

  const { box: hBox, value } = homeyFields();
  const homey = card(T.connection, el('p', {}, s.mode === 'demo' ? T.sourceDemo : T.connected + ' ' + s.address + ' (' + (s.encrypted ? T.encrypted : T.plain) + ')'),
    el('details', {}, el('summary', {}, T.change), form(T.save, [hBox], async () => { await api('homey', value()); toast(T.saved); again(); })));

  const H = s.house, pickOne = (k, title, opt) => field(title, el('select', { onchange: e => quick({ house: { ...H, [k]: k === 'floors' ? Number(e.target.value) : e.target.value } }) }, Object.entries(opt).map(([v, t]) => el('option', { value: v, selected: String(H[k]) === v }, t))));
  const mine = card(T.yourHouse, el('p', { class: 'muted' }, T.houseHelp2), el('button', { type: 'button', class: 'main gap', onclick: () => go('plan') }, T.planOpen), pickOne('floors', T.floors, T.floorsOpt), pickOne('roof', T.roof, T.roofOpt), pickOne('roofColor', T.roofColor, T.roofColorOpt), pickOne('wall', T.wall, T.wallOpt), pickOne('garage', T.garage, T.garageOpt),
    el('label', { class: 'pick' }, el('input', { type: 'checkbox', checked: H.season, onchange: e => quick({ house: { ...H, season: e.target.checked } }) }), el('span', {}, T.season)),
    el('details', {}, el('summary', {}, T.roomPlace), s.rooms.map(r => field(r.name, el('select', { onchange: e => quick({ house: { ...H, rooms: { ...H.rooms, [r.id]: /^[01]$/.test(e.target.value) ? Number(e.target.value) : e.target.value } } }) }, [[0, T.down], [1, T.up], ['garage', T.garage], ['out', T.out]].map(([v, t]) => el('option', { value: v, selected: r.floor === v }, t)))))));

  const old = el('input', { type: 'password', autocomplete: 'current-password', required: true }), fresh = el('input', { type: 'password', autocomplete: 'new-password', required: true, minLength: 10, maxLength: 200 });
  const access = card(T.password, el('details', {}, el('summary', {}, T.changePassword), form(T.changePassword, [field(T.oldPassword, old), field(T.newPassword, fresh, T.passwordHelp)], async () => { await api('password', { old: old.value, new: fresh.value }); toast(T.changedPassword); settings(); })),
    el('div', { class: 'buttons' }, el('button', { type: 'button', class: 'small', onclick: () => api('logout', {}).finally(boot) }, T.logout), el('button', { type: 'button', class: 'small', onclick: () => api('logout', { all: true }).finally(boot) }, T.logoutAll)));

  view.replaceChildren(mine, general, place, scenes, shown, homey, access, el('p', { class: 'muted' }, 'Hemvy ' + (state?.version || '')));
}

theme();
setInterval(tick, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && state) poll(); });
boot();
