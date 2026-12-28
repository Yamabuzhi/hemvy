'use strict';
// Pictures of the house, the user's own AI, and the tool where the rooms are placed on the floor plan.
Object.assign(WORDS.sv, {
  plan: 'Planlösning och bilder', planOpen: 'Lägg in planlösning och bilder', planBack: 'Tillbaka', pictures: 'Bilder', picturesHelp: 'Bilderna sparas bara på din egen Hemvy. Plats och kamerauppgifter tas bort. Har du planritningen som PDF, ta en skärmbild av den.',
  picF0: 'Planritning, nedervåning', picF1: 'Planritning, övervåning', picOut1: 'Huset från gatan', picOut2: 'Huset från en annan sida', choosePicture: 'Välj bild', changePicture: 'Byt bild', badPicture: 'Bilden gick inte att läsa. Prova en JPG eller PNG.',
  ai: 'Din egen AI (valfritt)', aiHelp: 'Anslut en AI som du själv har konto hos, så kan den läsa bilderna och föreslå huset och rummen. Det fungerar lika bra att rita själv.', aiWho: 'Tjänst', aiNames: { claude: 'Claude (Anthropic)', openai: 'OpenAI', gemini: 'Google Gemini', own: 'Egen server, till exempel Ollama' },
  aiKey: 'API-nyckel', aiKeyHelp: 'Nyckeln skapas på tjänstens webbplats, sparas på din Hemvy och visas aldrig igen. Ett vanligt chattabonnemang räcker oftast inte.', aiAddress: 'Adress till servern', aiAddressHelp: 'Till exempel http://192.168.1.40:11434/v1. Modellen måste kunna läsa bilder.', aiConnect: 'Anslut', aiModel: 'Modell', aiChoose: 'Välj modell …', aiRemove: 'Koppla från AI',
  aiGo: 'Föreslå mitt hus', aiSends: n => 'När du trycker skickas bilderna ovan och rummens namn till ' + n + '. Tjänsten kan ta betalt för det.', aiWait: 'AI:n läser bilderna. Det kan ta ett par minuter …', aiDone: 'Förslaget är klart. Kontrollera rummen och tryck på Spara.', aiNoPicture: 'Lägg in minst en bild först.', aiNoPlan: 'AI:n hittade inga rum. Rita dem själv eller prova en tydligare bild.', aiLooks: 'AI:n valde också: ',
  draw: 'Rita rummen', drawHelp: 'Lägg till ett rum och dra det på plats. Dra i hörnet för att ändra storlek. Sidan mot gatan, med ytterdörren, ska vara nedåt.', addRoom: 'Lägg till rum …', otherRoom: 'Annat utrymme', roomName: 'Namn', homeRoom: 'Rum i Homey', turnPicture: 'Vrid', outline: 'Markera huset i bilden', outlineHelp: 'Dra en ruta runt husets ytterväggar i bilden.', wide: 'Husets längd mot gatan (m)', deep: 'Husets djup (m)',
  planClear: 'Ta bort planlösningen', planClearSure: 'Tryck igen för att ta bort de ritade rummen.', left: n => 'Inte utplacerade: ' + n, unsaved: 'Du har ändringar som inte är sparade. Tryck igen för att lämna utan att spara.', shapeHelp: 'Huset ritas alltid som en rektangel utifrån.'
});
Object.assign(WORDS.en, {
  plan: 'Floor plan and pictures', planOpen: 'Add floor plan and pictures', planBack: 'Back', pictures: 'Pictures', picturesHelp: 'The pictures are saved only on your own Hemvy. Place and camera details are removed. If your floor plan is a PDF, take a screenshot of it.',
  picF0: 'Floor plan, downstairs', picF1: 'Floor plan, upstairs', picOut1: 'The house from the street', picOut2: 'The house from another side', choosePicture: 'Choose picture', changePicture: 'Change picture', badPicture: 'The picture could not be read. Try a JPG or PNG.',
  ai: 'Your own AI (optional)', aiHelp: 'Connect an AI that you have an account with, and it can read the pictures and suggest the house and the rooms. Drawing it yourself works just as well.', aiWho: 'Service', aiNames: { claude: 'Claude (Anthropic)', openai: 'OpenAI', gemini: 'Google Gemini', own: 'Own server, such as Ollama' },
  aiKey: 'API key', aiKeyHelp: 'You create the key on the website of the service. It is saved on your Hemvy and never shown again. A normal chat subscription is usually not enough.', aiAddress: 'Address of the server', aiAddressHelp: 'For example http://192.168.1.40:11434/v1. The model must be able to read pictures.', aiConnect: 'Connect', aiModel: 'Model', aiChoose: 'Choose a model …', aiRemove: 'Disconnect the AI',
  aiGo: 'Suggest my house', aiSends: n => 'When you press the button, the pictures above and the names of the rooms are sent to ' + n + '. The service may charge for it.', aiWait: 'The AI is reading the pictures. This can take a couple of minutes …', aiDone: 'The suggestion is ready. Check the rooms and press Save.', aiNoPicture: 'Add at least one picture first.', aiNoPlan: 'The AI found no rooms. Draw them yourself or try a clearer picture.', aiLooks: 'The AI also chose: ',
  draw: 'Draw the rooms', drawHelp: 'Add a room and drag it into place. Drag the corner to change its size. The side towards the street, with the front door, should be at the bottom.', addRoom: 'Add a room …', otherRoom: 'Other space', roomName: 'Name', homeRoom: 'Room in Homey', turnPicture: 'Turn', outline: 'Mark the house in the picture', outlineHelp: 'Drag a box around the outer walls of the house in the picture.', wide: 'Length of the house along the street (m)', deep: 'Depth of the house (m)',
  planClear: 'Remove the floor plan', planClearSure: 'Press again to remove the rooms you have drawn.', left: n => 'Not placed: ' + n, unsaved: 'You have changes that are not saved. Press again to leave without saving.', shapeHelp: 'From the outside the house is always drawn as a rectangle.'
});
Object.assign(WORDS.sv.err, { AI_ADDRESS: 'Adressen går inte att använda. Utanför hemmet krävs https.', AI_KEY: 'AI-tjänsten godkände inte nyckeln.', AI_BILLING: 'Kontot hos AI-tjänsten saknar pengar eller krediter.', AI_LIMIT: 'AI-tjänsten har för mycket att göra eller en gräns är nådd. Prova igen om en stund.', AI_MODEL: 'Modellen finns inte. Välj en annan.', AI_REFUSED: 'AI:n ville inte svara. Prova en annan modell.', AI_UNREACHABLE: 'AI-tjänsten svarar inte.', AI_ANSWER: 'AI:n gav inget användbart svar. Prova igen, eller en annan modell som kan läsa bilder.', AI_BUSY: 'AI:n arbetar redan. Vänta tills den är klar.', PICTURE: 'Bilden gick inte att spara.' });
Object.assign(WORDS.en.err, { AI_ADDRESS: 'That address cannot be used. Outside the home it must be https.', AI_KEY: 'The AI service did not accept the key.', AI_BILLING: 'The account at the AI service is out of money or credits.', AI_LIMIT: 'The AI service is busy or a limit is reached. Try again in a while.', AI_MODEL: 'The model does not exist. Choose another.', AI_REFUSED: 'The AI would not answer. Try another model.', AI_UNREACHABLE: 'The AI service does not answer.', AI_ANSWER: 'The AI gave no useful answer. Try again, or another model that can read pictures.', AI_BUSY: 'The AI is already working. Wait until it is done.', PICTURE: 'The picture could not be saved.' });

let planDirty = false;
async function planView() {
  const view = document.getElementById('view');
  view.className = 'v-plan'; planDirty = false;
  let s;
  try { s = await api('settings'); } catch (e) { return e.status === 401 ? boot() : toast(T.offline); }
  if (tab !== 'plan') return;
  const one = v => Math.round(v * 10) / 10, lim = (v, a, b) => Math.min(b, Math.max(a, v));
  let H = s.house, size = [...H.size], plan = JSON.parse(JSON.stringify(H.plan)), floor = '0', chosen = -1, marking = false, looks = {};
  const pics = {}, dirty = new Set(), kinds = { f0: T.picF0, f1: T.picF1, out1: T.picOut1, out2: T.picOut2 }, rooms = s.rooms.filter(r => r.floor !== 'out' && r.floor !== 'garage');
  const now = () => plan[floor] ||= { crop: [0, 0, 100, 100], rooms: [] }, change = () => { planDirty = true; };

  // ---- pictures: drawn again in the browser, so size, place and camera details are gone before they are saved
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  function canvasOf(im, w, h, turn = 0) {
    let k = Math.min(1, 1568 / Math.max(w, h)); while (Math.ceil(w * k / 28) * Math.ceil(h * k / 28) > 1568) k *= .99;
    const a = Math.max(1, Math.floor(w * k)), b = Math.max(1, Math.floor(h * k)), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = turn % 2 ? b : a; c.height = turn % 2 ? a : b; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.rotate(turn * Math.PI / 2); g.drawImage(im, -a / 2, -b / 2, a, b); return c;
  }
  const upload = async k => { await api('picture', { kind: k, data: pics[k] ? pics[k].toDataURL('image/jpeg', .86).split(',')[1] : null }); dirty.delete(k); };
  const picBox = el('div', { class: 'pics' });
  function drawPics() {
    picBox.replaceChildren(...Object.entries(kinds).map(([k, t]) => {
      const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', id: 'pic' + k, class: 'hide', onchange: async () => {
        if (!file.files[0]) return;
        let c; try { const b = await createImageBitmap(file.files[0]); c = canvasOf(b, b.width, b.height); b.close(); } catch { return toast(T.badPicture); }
        const old = pics[k]; pics[k] = c;
        try { await upload(k); if (k[0] === 'f') { floor = k[1]; now().crop = [0, 0, 100, 100]; change(); } } catch (e) { pics[k] = old; toast(errText(e)); }
        drawPics(); drawPlan();
      } });
      let thumb = null; if (pics[k]) { thumb = el('canvas', { role: 'img', 'aria-label': t }); const q = 220 / Math.max(pics[k].width, pics[k].height); thumb.width = pics[k].width * q; thumb.height = pics[k].height * q; thumb.getContext('2d').drawImage(pics[k], 0, 0, thumb.width, thumb.height); }
      return el('div', { class: 'pic' }, el('b', {}, t), el('div', { class: 'thumb' }, thumb || icon(k[0] === 'f' ? 'pen' : 'home')), file, el('div', { class: 'buttons' }, el('label', { class: 'small btn', htmlFor: 'pic' + k }, pics[k] ? T.changePicture : T.choosePicture),
        pics[k] ? el('button', { type: 'button', class: 'small', onclick: async () => { const old = pics[k]; delete pics[k]; try { await upload(k); } catch (e) { pics[k] = old; toast(errText(e)); } drawPics(); drawPlan(); } }, T.remove) : null));
    }));
  }

  // ---- the AI
  const aiBox = el('div', {});
  let names = null;
  function drawAi() {
    const ai = s.ai;
    if (!ai) {
      const who = el('select', { onchange: () => { addr.hidden = who.value !== 'own'; } }, Object.entries(T.aiNames).map(([k, t]) => el('option', { value: k }, t))), key = el('input', { type: 'password', autocomplete: 'off', maxLength: 400 }), address = el('input', { maxLength: 200, inputMode: 'url', autocomplete: 'off' }), addr = field(T.aiAddress, address, T.aiAddressHelp);
      addr.hidden = true;
      aiBox.replaceChildren(el('p', { class: 'muted' }, T.aiHelp), el('details', {}, el('summary', {}, T.aiConnect), form(T.aiConnect, [field(T.aiWho, who), addr, field(T.aiKey, key, T.aiKeyHelp)], async () => { const r = await api('ai', { provider: who.value, key: key.value.trim(), address: address.value.trim() }); s.ai = r.ai; names = r.models; drawAi(); })));
      return;
    }
    const title = ai.provider === 'own' ? ai.host : T.aiNames[ai.provider], msg = el('p', { class: 'aiSaid', role: 'status' });
    const pick = el('select', { onchange: async () => { try { s.ai = (await api('ai', { model: pick.value })).ai; toast(T.saved); } catch (e) { toast(errText(e)); } drawAi(); } }, ai.model ? null : el('option', { value: '' }, T.aiChoose), (names || [ai.model].filter(Boolean)).map(n => el('option', { value: n, selected: n === ai.model }, n)));
    if (!names) { names = []; api('ai-models', {}).then(r => { names = r.models; if (tab === 'plan' && !drawAi.busy) drawAi(); }).catch(() => {}); }
    const run = el('button', { type: 'button', class: 'main', disabled: !ai.model || drawAi.busy, onclick: async () => {
      if (!Object.keys(pics).length) { msg.textContent = T.aiNoPicture; return; }
      drawAi.busy = true; run.disabled = true; msg.textContent = T.aiWait;
      let text;
      try {
        for (const k of dirty) await upload(k);
        const r = await api('ai-house', {});
        looks = r.looks;
        if (Object.keys(r.plan).length) {
          for (const k of ['f0', 'f1']) if (r.turn && pics[k]) { pics[k] = canvasOf(pics[k], pics[k].width, pics[k].height, r.turn); dirty.add(k); }
          plan = { ...plan, ...r.plan }; size = r.size || size; floor = r.plan[0] ? '0' : '1'; chosen = -1;
        }
        change(); text = Object.keys(r.plan).length || !(pics.f0 || pics.f1) ? T.aiDone : T.aiNoPlan;
        const L = { floors: T.floorsOpt, roof: T.roofOpt, roofColor: T.roofColorOpt, wall: T.wallOpt, garage: T.garageOpt }, said = Object.entries(looks).map(([k, v]) => L[k][v]); if (said.length) text += ' ' + T.aiLooks + said.join(', ').toLowerCase() + '.';
      } catch (e) { if (e.status === 401) return boot(); text = e.code === 'OFFLINE' ? T.offline : errText(e); }
      drawAi.busy = false; if (tab !== 'plan') return;
      drawPics(); drawPlan(); msg.textContent = text; run.disabled = false;
    } }, T.aiGo);
    aiBox.replaceChildren(el('p', {}, title), field(T.aiModel, pick), el('p', { class: 'muted' }, T.aiSends(title)), run, msg, el('button', { type: 'button', class: 'small', onclick: async () => { try { await api('ai', { provider: null }); s.ai = names = null; drawAi(); } catch (e) { toast(errText(e)); } } }, T.aiRemove));
  }
  drawAi.busy = false;

  // ---- drawing: every room is a box in percent of the house
  const stage = el('div', { class: 'draw' }), tools = el('div', { class: 'drawTools' }), more = el('div', {});
  const place = (e, r) => { e.style.left = r.x + '%'; e.style.top = r.y + '%'; e.style.width = r.w + '%'; e.style.height = r.h + '%'; };
  const nameOf = r => s.rooms.find(x => x.id === r.room)?.name || r.name || T.otherRoom;
  function snap(v, lines) { const n = lines.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a, 1e9); return Math.abs(n - v) < 2 ? n : Math.round(v); }
  function lines(me, axis) { const [a, b] = axis === 'x' ? ['x', 'w'] : ['y', 'h']; return [0, 100, ...now().rooms.filter(r => r !== me).flatMap(r => [r[a], r[a] + r[b]])]; }
  function drag(e, r, box, resize) {
    e.preventDefault(); e.stopPropagation(); const b = stage.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, o = { ...r }, target = e.currentTarget; target.setPointerCapture(e.pointerId);
    const move = m => {
      const dx = (m.clientX - x0) / b.width * 100, dy = (m.clientY - y0) / b.height * 100, X = lines(r, 'x'), Y = lines(r, 'y');
      if (resize) { r.w = one(lim(snap(o.x + o.w + dx, X), o.x + 5, 100) - o.x); r.h = one(lim(snap(o.y + o.h + dy, Y), o.y + 5, 100) - o.y); }
      else {
        let x = snap(o.x + dx, X), y = snap(o.y + dy, Y); const x2 = snap(o.x + dx + o.w, X), y2 = snap(o.y + dy + o.h, Y);
        if (!X.includes(x) && X.includes(x2)) x = x2 - o.w; if (!Y.includes(y) && Y.includes(y2)) y = y2 - o.h;
        r.x = one(lim(x, 0, 100 - r.w)); r.y = one(lim(y, 0, 100 - r.h));
      }
      place(box, r); change();
    };
    const end = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', end); target.removeEventListener('pointercancel', end); drawPlan(); };
    target.addEventListener('pointermove', move); target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end);
  }
  function mark(e) {                                         // the box around the house in the whole picture
    const b = stage.getBoundingClientRect(), at = m => [lim((m.clientX - b.left) / b.width * 100, 0, 100), lim((m.clientY - b.top) / b.height * 100, 0, 100)], [x0, y0] = at(e), box = el('div', { class: 'markBox' }); let r = { x: x0, y: y0, w: 0, h: 0 }; stage.append(box); stage.setPointerCapture(e.pointerId);
    const move = m => { const [x, y] = at(m); r = { x: Math.min(x, x0), y: Math.min(y, y0), w: Math.abs(x - x0), h: Math.abs(y - y0) }; place(box, r); };
    const end = () => { stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerup', end); stage.removeEventListener('pointercancel', end); if (r.w > 10 && r.h > 10) { now().crop = [r.x, r.y, r.w, r.h].map(one); marking = false; change(); } drawPlan(); };
    stage.addEventListener('pointermove', move); stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  }
  stage.addEventListener('pointerdown', e => { if (marking) mark(e); else if (chosen >= 0) { chosen = -1; drawPlan(); } });
  function turn() {
    const k = 'f' + floor, f = now(), t = ([x, y, w, h]) => [one(100 - y - h), x, h, w];
    if (pics[k]) { pics[k] = canvasOf(pics[k], pics[k].width, pics[k].height, 1); dirty.add(k); }
    f.crop = t(f.crop); f.rooms.forEach(r => { [r.x, r.y, r.w, r.h] = t([r.x, r.y, r.w, r.h]); });
    if (floor === '0') size = [lim(size[1], 8, 16), lim(size[0], 6, 13)];
    change(); drawPics(); drawPlan();
  }
  function drawPlan() {
    const f = now(), pic = pics['f' + floor], ratio = marking && pic ? pic.width / pic.height : size[0] / size[1], keep = document.activeElement?.dataset?.room;
    stage.style.aspectRatio = String(ratio); stage.classList.toggle('marking', marking);
    let back = null; if (pic) { const [x, y, w, h] = marking ? [0, 0, 100, 100] : f.crop; back = el('canvas', { class: 'back' }); back.width = 1200; back.height = Math.round(1200 / ratio); back.getContext('2d').drawImage(pic, x / 100 * pic.width, y / 100 * pic.height, w / 100 * pic.width, h / 100 * pic.height, 0, 0, back.width, back.height); }
    const boxes = marking ? [] : f.rooms.map((r, i) => {
      const grip = el('i', { class: 'grip', 'aria-hidden': 'true' }), box = el('div', { class: 'drawRoom' + (i === chosen ? ' on' : '') + (r.room ? '' : ' plainRoom'), role: 'button', tabIndex: 0, 'aria-label': nameOf(r), 'data-room': i,
        onkeydown: e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chosen = i; drawPlan(); } else if (d) { e.preventDefault(); if (e.shiftKey) { r.w = one(lim(r.w + d[0], 5, 100 - r.x)); r.h = one(lim(r.h + d[1], 5, 100 - r.y)); } else { r.x = one(lim(r.x + d[0], 0, 100 - r.w)); r.y = one(lim(r.y + d[1], 0, 100 - r.h)); } place(box, r); change(); } } }, el('span', {}, nameOf(r)), grip);
      place(box, r); box.addEventListener('pointerdown', e => { chosen = i; stage.querySelectorAll('.on').forEach(x => x.classList.remove('on')); box.classList.add('on'); drag(e, r, box, false); }); grip.addEventListener('pointerdown', e => { chosen = i; drag(e, r, box, true); }); return box;
    });
    stage.replaceChildren(...[back, ...boxes].filter(Boolean));
    if (keep != null) stage.querySelector('[data-room="' + keep + '"]')?.focus({ preventScroll: true });

    const placed = new Set(Object.values(plan).flatMap(p => p.rooms.map(r => r.room))), free = rooms.filter(r => !placed.has(r.id));
    const add = el('select', { 'aria-label': T.addRoom, onchange: () => { const id = add.value; if (!id) return; f.rooms.push({ room: id === '-' ? null : id, name: id === '-' ? T.otherRoom : '', x: 35, y: 35, w: 30, h: 30 }); chosen = f.rooms.length - 1; change(); drawPlan(); } }, el('option', { value: '' }, T.addRoom), f.rooms.length < 20 ? [...free.map(r => el('option', { value: r.id }, r.name)), el('option', { value: '-' }, T.otherRoom)] : null);
    tools.replaceChildren(...[el('div', { class: 'seg mini', role: 'group', 'aria-label': T.floors }, [['0', T.down], ['1', T.up]].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === floor), onclick: () => { floor = k; chosen = -1; marking = false; drawPlan(); } }, t))), add,
      el('button', { type: 'button', class: 'small', onclick: turn }, T.turnPicture), pic ? el('button', { type: 'button', class: 'small', 'aria-pressed': String(marking), onclick: () => { marking = !marking; drawPlan(); } }, T.outline) : null].filter(Boolean));
    const r = f.rooms[chosen];
    const known = r && el('select', { onchange: () => { r.room = known.value || null; if (!r.room && !r.name) r.name = T.otherRoom; change(); drawPlan(); } }, el('option', { value: '' }, T.otherRoom), rooms.filter(x => x.id === r.room || !placed.has(x.id)).map(x => el('option', { value: x.id, selected: x.id === r.room }, x.name)));
    more.replaceChildren(...[marking ? el('p', { class: 'muted' }, T.outlineHelp) : null,
      r ? el('div', { class: 'chosen' }, field(T.homeRoom, known), r.room ? null : field(T.roomName, el('input', { value: r.name, maxLength: 30, onchange: e => { r.name = e.target.value.trim() || T.otherRoom; change(); drawPlan(); } })), el('button', { type: 'button', class: 'small', onclick: () => { f.rooms.splice(chosen, 1); chosen = -1; change(); drawPlan(); } }, T.remove)) : null,
      free.length ? el('p', { class: 'muted' }, T.left(free.map(x => x.name).join(', '))) : null].filter(Boolean));
    wide.value = size[0]; deep.value = size[1];
  }
  const wide = el('input', { type: 'number', min: 8, max: 16, step: .1, onchange: () => { size[0] = lim(one(Number(wide.value) || 13.5), 8, 16); change(); drawPlan(); } }), deep = el('input', { type: 'number', min: 6, max: 13, step: .1, onchange: () => { size[1] = lim(one(Number(deep.value) || 8.4), 6, 13); change(); drawPlan(); } });

  const save = form(T.save, [], async () => {
    for (const k of [...dirty]) await upload(k);
    const drawn = Object.fromEntries(Object.entries(plan).filter(([, p]) => p.rooms.length || p.crop.join() !== '0,0,100,100')), where = { ...H.rooms }; for (const [k, p] of Object.entries(drawn)) for (const r of p.rooms) if (r.room) where[r.room] = Number(k);
    const n = await api('settings', { house: { ...H, ...looks, ...(drawn[1]?.rooms.length && (looks.floors || H.floors) < 1.5 ? { floors: 2 } : {}), size, plan: drawn, rooms: where } });
    H = n.house; looks = {}; planDirty = false; toast(T.saved); poll();
  });
  const leave = el('button', { type: 'button', class: 'small', onclick: () => { if (planDirty && !leave.dataset.sure) { leave.dataset.sure = '1'; return toast(T.unsaved); } go('settings'); } }, T.planBack);
  const clear = el('button', { type: 'button', class: 'small', onclick: () => { if (!clear.dataset.sure) { clear.dataset.sure = '1'; return toast(T.planClearSure); } delete clear.dataset.sure; plan = {}; chosen = -1; change(); drawPlan(); } }, T.planClear);
  view.replaceChildren(el('div', { class: 'planTop' }, leave, el('h1', {}, T.plan)), card(T.pictures, el('p', { class: 'muted' }, T.picturesHelp), picBox), card(T.ai, aiBox),
    el('section', { class: 'card wide' }, el('h2', {}, T.draw), el('p', { class: 'muted' }, T.drawHelp), tools, stage, more, el('div', { class: 'two' }, field(T.wide, wide), field(T.deep, deep)), el('small', { class: 'muted' }, T.shapeHelp), save, clear));
  drawPics(); drawAi(); drawPlan();
  await Promise.all(s.pictures.map(async k => { try { const i = await load('/api/picture/' + k + '?' + Date.now()); if (!pics[k]) pics[k] = canvasOf(i, i.naturalWidth, i.naturalHeight); } catch { /* shown as missing */ } }));
  if (tab === 'plan') { drawPics(); drawPlan(); }
}
