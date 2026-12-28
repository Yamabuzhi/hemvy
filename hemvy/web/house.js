'use strict';
// The 3D house. It is built from a few choices (floors, roof, walls, garage) and from the rooms in Homey.
// x = along the house, y = up, z = towards the street. All measures are in metres.
window.HemvyHouse = function (canvas) {
  const T = window.THREE, PP = window.THREE_POST;
  let gl;
  try { gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return null; }
  gl.toneMapping = T.ACESFilmicToneMapping; gl.outputColorSpace = T.SRGBColorSpace; gl.setClearColor(0, 0);
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 1, 200), V = (x, y, z) => new T.Vector3(x, y, z);
  const sun = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0xbcd2ff, 0x3a3428, 1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 110 });
  scene.add(sun, sun.target, hemi);
  const FLOOR = 2.8;
  let W = 13.5, D = 8.4, HW = W / 2, HD = D / 2;
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // ---- textures (CC0 from Poly Haven). Painted surfaces are made grey first, so any colour can be put on them.
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy()), texC = {};
  function tex(name, size, grey) {
    const key = name + size;
    if (texC[key]) return texC[key];
    const t = texC[key] = new T.Texture();
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.anisotropy = aniso;
    if (name.endsWith('diff')) t.colorSpace = T.SRGBColorSpace;
    const im = new Image();
    im.onload = () => {
      if (grey) {
        const c = document.createElement('canvas'); c.width = c.height = 512;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0, 512, 512);
        const p = g.getImageData(0, 0, 512, 512), a = p.data; let sum = 0;
        for (let i = 0; i < a.length; i += 4) sum += a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11;
        const k = 205 / (sum / (a.length / 4));
        for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = Math.min(255, 205 + ((a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11) * k - 205) * (name.startsWith('black') ? .28 : .7));
        g.putImageData(p, 0, 0); t.image = c;
      } else t.image = im;
      t.needsUpdate = true;
    };
    im.src = '/lib/' + name + '.jpg';
    return t;
  }
  function tiles() {                                        // S-shaped roof tiles, drawn here
    const N = 512, h = new Float32Array(N * N), n = new Uint8ClampedArray(N * N * 4), c = new Uint8ClampedArray(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = 14 * Math.pow(.5 - .5 * Math.cos((x / N * 4 % 1) * 6.283), .8) + 11 * (y / N * 4 % 1);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * .9, dy = Math.max(-3, Math.min(3, (h[(y + 1) % N * N + x] - h[(y + N - 1) % N * N + x]) * .9)), l = Math.hypot(dx, dy, 1), r = y / N * 4 % 1;
      n.set([127.5 - dx / l * 127, 127.5 - dy / l * 127, 127.5 + 127 / l, 255], i * 4);
      const v = 235 * (r < .1 ? .35 + 4 * r : 1) * (.75 + .25 * Math.sin((x / N * 4 % 1) * 3.1416)) * (.93 + .07 * Math.sin(Math.floor(x / N * 4) * 9 + Math.floor(y / N * 4) * 5));
      c.set([v, v, v, 255], i * 4);
    }
    return [c, n].map((d, i) => { const e = document.createElement('canvas'); e.width = e.height = N; e.getContext('2d').putImageData(new ImageData(d, N, N), 0, 0); const t = new T.CanvasTexture(e); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / 1.2, 1 / 1.2); t.anisotropy = aniso; if (!i) t.colorSpace = T.SRGBColorSpace; return t; });
  }
  const [tileC, tileN] = tiles();
  const std = (color, rough = .85, more = {}) => new T.MeshStandardMaterial({ color, roughness: rough, ...more });
  const painted = (name, size, color, grey) => std(color, .9, { map: tex(name + '_diff', size, grey), normalMap: tex(name + '_nor', size) });
  const far = m => { m.transparent = true; m.onBeforeCompile = s => {         // the ground fades out in the distance
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vW;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a*=smoothstep(25.,12.,length(vW.xz-vec2(0.,2.)));\n#include <alphatest_fragment>');
  }; m.customProgramCacheKey = () => 'far'; return m; };
  const WALLS = { white: ['painted_brick', 1.4, 0xf4f0e8], yellow: ['black_painted_planks', 1.8, 0xe6bf6a], red: ['black_painted_planks', 1.8, 0x9c3527], grey: ['black_painted_planks', 1.8, 0x8b949c], black: ['black_painted_planks', 1.8, 0x34373b], brick: ['painted_brick', 1.4, 0xb4634a] };
  const ROOFS = { black: 0x2b2d31, red: 0x9a4a35, grey: 0x74797f, brown: 0x5c463a };
  const parquet = painted('brown_planks_03', 1.5, 0xc99a66, true), wood = painted('brown_planks_03', 1.5, 0xd0b496), trim = std(0xf3f1ec, .6), dark = std(0x23262b, .6), inner = std(0xe9e6df, .95), metal = std(0x9aa2ab, .4, { metalness: .6 });
  const grass = far(painted('leafy_grass', 2.4, 0xa9bd8c)), gravel = far(painted('gravel_ground_01', 1.8, 0xd8d4cc)), stone = far(painted('herringbone_brick', 1.4, 0xe0c8b4)), road = far(std(0x44474c, .95, { normalMap: tex('gravel_ground_01_nor', 1.2) }));

  // ---- sky for reflections
  const pm = new T.PMREMGenerator(gl), dome = new T.Scene(), top = new T.Color(), low = new T.Color();
  const domeM = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { a: { value: top }, b: { value: low } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 a,b;varying vec3 d;void main(){gl_FragColor=vec4(d.y>0.?mix(b,a,pow(d.y,.6)):b*.35,1.);}' });
  dome.add(new T.Mesh(new T.SphereGeometry(10, 24, 12), domeM));
  let env = null;

  // ---- building blocks. Texture coordinates are in metres, so the pattern has the right size everywhere.
  function metres(g) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); u.setXY(i, ax > .5 ? p.getZ(i) : p.getX(i), ay > .5 ? p.getZ(i) : p.getY(i)); }
    return g;
  }
  const put = (g, geo, m, x, y, z, shade = true) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shade; g.add(o); return o; };
  const box = (g, w, h, d, m, x, y, z, shade) => put(g, metres(new T.BoxGeometry(w, h, d)), m, x, y, z, shade);
  const flat = (g, w, d, m, x, y, z, order) => { const o = put(g, new T.PlaneGeometry(w, d), m, x, y, z); const u = o.geometry.attributes.uv, p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i), p.getY(i)); o.rotation.x = -Math.PI / 2; o.castShadow = false; o.renderOrder = order; return o; };
  const face = (g, pts, m) => {                            // a flat face from its corners, along the first edge
    const [a, b, c] = pts, ex = b.clone().sub(a).normalize(), nn = ex.clone().cross(c.clone().sub(a)).normalize(), ey = nn.clone().cross(ex), pos = [], nor = [], uv = [];
    for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { pos.push(q.x, q.y, q.z); nor.push(nn.x, nn.y, nn.z); const r = q.clone().sub(a); uv.push(r.dot(ex), -r.dot(ey)); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return put(g, geo, m, 0, 0, 0);
  };
  // a roof with its ridge along x, standing on y = 0
  function roofOn(g, w, d, rise, kind, m, wall, ov = .55) {
    const a = w / 2 + (kind === 'hip' ? ov : ov * .7), b = d / 2 + ov, drop = rise * ov / (d / 2), r = kind === 'hip' ? Math.max(.4, w / 2 - d / 2) : a, two = m.clone(); two.side = T.DoubleSide;
    if (kind === 'flat') { box(g, w + .5, .3, d + .5, dark, 0, .15, 0); return; }
    face(g, [V(-a, -drop, b), V(a, -drop, b), V(r, rise, 0), V(-r, rise, 0)], two); face(g, [V(a, -drop, -b), V(-a, -drop, -b), V(-r, rise, 0), V(r, rise, 0)], two);
    if (kind === 'hip') { face(g, [V(a, -drop, b), V(a, -drop, -b), V(r, rise, 0)], two); face(g, [V(-a, -drop, -b), V(-a, -drop, b), V(-r, rise, 0)], two); }
    else {
      for (const s of [1, -1]) face(g, s > 0 ? [V(w / 2, 0, d / 2), V(w / 2, 0, -d / 2), V(w / 2, rise, 0)] : [V(-w / 2, 0, -d / 2), V(-w / 2, 0, d / 2), V(-w / 2, rise, 0)], wall);
      const len = Math.hypot(b, rise + drop), an = Math.atan2(rise + drop, b);
      for (const s of [1, -1]) for (const q of [1, -1]) { const o = box(g, .1, .24, len, trim, s * (a - .02), (rise - drop) / 2 - .08, q * b / 2); o.rotation.x = q * an; }
    }
    box(g, r * 2 + .1, .13, .3, m, 0, rise + .02, 0);
    for (const s of [1, -1]) box(g, a * 2 - .12, .14, .16, dark, 0, -drop - .03, s * (b - .02));
  }
  const glass = new Map();                                 // one glass per room, so a lit room shines
  const glassOf = id => { if (!glass.has(id)) glass.set(id, std(0x24384a, .08, { metalness: .5, envMapIntensity: 2, emissive: 0xffb65c, emissiveIntensity: 0 })); return glass.get(id); };
  function windowOn(g, id, x, y, z, turn, w = 1.5, h = 1.25) {
    const o = new T.Group(); o.position.set(x, y, z); o.rotation.y = turn; g.add(o);
    box(o, w, h, .06, glassOf(id), 0, 0, .02, false);
    for (const s of [1, -1]) { box(o, .09, h + .18, .13, trim, s * (w / 2 + .04), 0, .04); box(o, w + .18, .09, .13, trim, 0, s * (h / 2 + .04), .04); }
    const parts = Math.round(w / .75); for (let i = 1; i < parts; i++) box(o, .055, h, .1, trim, -w / 2 + w * i / parts, 0, .04);
    box(o, w, .05, .1, trim, 0, h * .18, .04); box(o, w + .3, .06, .24, trim, 0, -h / 2 - .1, .09);
  }

  // ---- the rooms of one floor, in one or two rows
  function layout(rooms, plan, y) {
    if (plan?.rooms.length) return plan.rooms.map((r, i) => ({ id: r.room || '_p' + y + i, name: rooms.find(q => q.id === r.room)?.name || r.name, x: -HW + (r.x + r.w / 2) / 100 * W, w: r.w / 100 * W, z: -HD + (r.y + r.h / 2) / 100 * D, d: r.h / 100 * D, front: r.y + r.h > 98, back: r.y < 2, left: r.x < 2, right: r.x + r.w > 98, drawn: true }));
    const out = [], one = rooms.length <= 2, n = one ? rooms.length : Math.ceil(rooms.length / 2), hall = rooms.findIndex(r => kindOf(r.name) === 'hall');
    if (hall >= n) { rooms = [...rooms]; [rooms[n - 1], rooms[hall]] = [rooms[hall], rooms[n - 1]]; }
    [rooms.slice(0, n), rooms.slice(n)].forEach((row, back) => row.forEach((r, i) => { const w = W / row.length; out.push({ ...r, x: -HW + w * (i + .5), w, z: one ? 0 : back ? -HD / 2 : HD / 2, d: one ? D : HD, front: one || !back, back: one || !!back, left: i === 0, right: i === row.length - 1 }); }));
    return out;
  }
  const KIND = [['bed', /sov|bed|gäst|guest|barn|kid|child/i], ['bath', /bad|bath|wc|toa|dusch|shower|toilet/i], ['wash', /tvätt|laund|wash|utility/i], ['kitchen', /kök|kitchen/i], ['dining', /mat|dining/i], ['office', /kontor|office|arbet|work|study/i], ['hall', /hall|entr|trapp|stair|lobby/i], ['living', /vardag|living|tv|allrum|lounge|family/i]];
  const kindOf = n => (KIND.find(k => k[1].test(n)) || ['other'])[0];
  const FAB = [std(0x5c6f86), std(0x8d7763), std(0x5f7a68), std(0x99606a)];
  function furnish(g, r, i) {
    const k = Math.min(1, (r.w - .2) / 2.9, (r.d - .2) / 2.7), a = (r.w - .3) / k - .2, b = (r.d - .3) / k - .2, o = new T.Group(), f = FAB[i % 4]; o.position.set(r.x, 0, r.z); o.scale.setScalar(Math.max(.2, k)); g.add(o);
    const B = (w, h, d, m, x, y, z) => box(o, w, h, d, m, x, y, z), rug = (w, d, m) => B(Math.min(w, a - .6), .03, Math.min(d, b - .6), m, 0, .03, 0);
    ({
      living: () => { rug(3, 2, inner); B(2.1, .42, .85, f, 0, .25, -b / 2 + .5); B(2.1, .4, .2, f, 0, .6, -b / 2 + .12); B(1, .1, .55, wood, 0, .38, .15); B(1.6, .4, .35, wood, 0, .22, b / 2 - .2); B(1.4, .75, .05, dark, 0, .85, b / 2 - .15); },
      kitchen: () => { B(a, .85, .6, trim, 0, .43, -b / 2 + .3); B(a, .05, .64, dark, 0, .88, -b / 2 + .3); B(.6, 1.1, .6, metal, a / 2 - .3, .55, -b / 2 + .3); B(1.5, .06, .85, wood, 0, .73, .55); for (const s of [1, -1]) for (const q of [1, -1]) { B(.07, .7, .07, dark, s * .65, .35, .55 + q * .35); B(.4, .45, .4, f, s * .4, .23, .55 + q * .75); } },
      dining: () => { rug(2.6, 2, FAB[(i + 1) % 4]); B(1.7, .06, .9, wood, 0, .73, 0); for (const s of [1, -1]) for (const q of [1, -1]) { B(.07, .7, .07, dark, s * .75, .35, q * .35); B(.4, .45, .4, f, s * .4, .23, q * .75); } },
      bed: () => { rug(2.4, 1.8, FAB[(i + 1) % 4]); B(1.6, .3, 2, wood, 0, .2, -b / 2 + 1.1); B(1.55, .2, 1.9, inner, 0, .43, -b / 2 + 1.1); B(1.58, .1, 1.2, f, 0, .52, -b / 2 + 1.45); B(1.7, .9, .1, wood, 0, .5, -b / 2 + .08); for (const s of [1, -1]) { B(.6, .14, .4, trim, s * .38, .58, -b / 2 + .4); B(.4, .45, .4, wood, s * 1.1, .23, -b / 2 + .3); } },
      bath: () => { B(Math.min(1.7, a), .55, .75, trim, 0, .28, -b / 2 + .4); B(Math.min(1.5, a - .2), .02, .55, metal, 0, .56, -b / 2 + .4); B(.8, .8, .45, trim, -a / 2 + .5, .4, b / 2 - .3); B(.4, .42, .6, trim, a / 2 - .4, .21, b / 2 - .4); },
      wash: () => { for (const s of [0, 1]) { B(.6, .85, .6, trim, -a / 2 + .4 + s * .7, .43, -b / 2 + .35); const d = put(o, new T.CylinderGeometry(.19, .19, .04, 20), dark, -a / 2 + .4 + s * .7, .45, -b / 2 + .66); d.rotation.x = Math.PI / 2; } B(1, .85, .55, wood, a / 2 - .6, .43, -b / 2 + .35); },
      office: () => { rug(2, 1.6, FAB[(i + 2) % 4]); B(1.6, .06, .75, wood, 0, .73, -b / 2 + .45); for (const s of [1, -1]) B(.06, .7, .7, dark, s * .75, .35, -b / 2 + .45); B(.75, .45, .04, dark, 0, 1.05, -b / 2 + .25); B(.5, .1, .5, dark, 0, .48, .2); B(.5, .55, .08, dark, 0, .8, .45); B(1, 1.1, .3, wood, a / 2 - .55, .55, b / 2 - .15); },
      hall: () => { rug(1.1, 2.6, f); B(1.1, .45, .4, wood, 0, .23, -b / 2 + .25); },
      other: () => { rug(2, 1.6, f); B(.9, .06, .9, wood, 0, .5, 0); B(.1, .5, .1, dark, 0, .25, 0); }
    })[kindOf(r.name)]();
  }
  function walls(o, rects, H, t) {                           // walls between drawn rooms, each only once, with a doorway to every room
    const lines = [], add = (up, p, a, b) => { if (Math.abs(p) > (up ? HW : HD) - .25) return; let l = lines.find(l => l.up === up && Math.abs(l.p - p) < .2); if (!l) lines.push(l = { up, p, s: [] }); l.s.push([a, b]); };
    for (const r of rects) for (const s of [-1, 1]) { add(true, r.x + s * r.w / 2, r.z - r.d / 2, r.z + r.d / 2); add(false, r.z + s * r.d / 2, r.x - r.w / 2, r.x + r.w / 2); }
    const at = (x, z) => rects.findIndex(r => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2), parts = [], done = new Set(), hall = i => kindOf(rects[i].name) === 'hall';
    for (const l of lines) { const e = [...new Set(l.s.flat())].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > .05); for (let i = 1; i < e.length; i++) { const m = (e[i - 1] + e[i]) / 2; if (!l.s.some(s => s[0] <= m && s[1] >= m)) continue; const [a, b] = [-.35, .35].map(q => l.up ? at(l.p + q, m) : at(m, l.p + q)); parts.push({ ...l, a, b, m, len: e[i] - e[i - 1] }); } }
    const way = p => p.a >= 0 && p.b >= 0 && p.a !== p.b && p.len > 1.2;
    for (const p of [...parts].sort((a, b) => b.len - a.len)) if (way(p) && (hall(p.a) || hall(p.b)) && !(done.has(p.a) && done.has(p.b))) { p.door = true; done.add(p.a); done.add(p.b); }
    for (const p of [...parts].sort((a, b) => b.len - a.len)) if (way(p) && !(done.has(p.a) && done.has(p.b))) { p.door = true; done.add(p.a); done.add(p.b); }
    for (const p of parts) for (const [c, n] of p.door ? [-1, 1].map(s => [p.m + s * (p.len / 4 + .225), p.len / 2 - .45]) : [[p.m, p.len]]) p.up ? box(o, t, H, n + t, inner, p.p, H / 2, c) : box(o, n + t, H, t, inner, c, H / 2, p.p);
  }
  function interior(g, rects, y) {
    const H = 1.15, t = .12;
    box(g, W, .16, D, inner, 0, y - .08, 0);
    for (const s of [1, -1]) { box(g, W + t, H, t, inner, 0, y + H / 2, s * HD); box(g, t, H, D, inner, s * HW, y + H / 2, 0); }
    if (rects[0]?.drawn) { const o = new T.Group(); o.position.y = y; g.add(o); walls(o, rects, H, t); }
    rects.forEach((r, i) => {
      const tiled = /bath|wash|kitchen/.test(kindOf(r.name)), o = new T.Group(); o.position.y = y; g.add(o);
      box(o, r.w - .06, .05, r.d - .06, tiled ? std(0xbfc6cc, .5) : parquet, r.x, .01, r.z);
      if (!r.drawn && !r.right) box(o, t, H, r.d, inner, r.x + r.w / 2, H / 2, r.z);
      if (!r.drawn && r.front && !r.back) box(o, r.w * .62, H, t, inner, r.x - r.w * .19, H / 2, 0);
      furnish(o, r, i); spots.set(r.id, V(r.x, y + 1.35, r.z)); lampAt.push([r.id, r.x, y + 1.9, r.z]);
    });
  }

  // ---- garden
  let leaves = null;
  function plant(g, list) {
    const n = list.reduce((s, b) => s + b.n, 0), m = new T.InstancedMesh(new T.PlaneGeometry(.17, .17), std(0xffffff, .8, { side: T.DoubleSide }), n), o = new T.Object3D(), c = new T.Color(); let k = 0;
    for (const b of list) for (let i = 0; i < b.n; i++) {
      const a = rnd() * 6.283, u = rnd() * 2 - 1, q = Math.sqrt(1 - u * u), r = b.r * (.72 + .3 * rnd()) * (1 + .12 * Math.sin(a * 5 + u * 7));
      o.position.set(b.x + Math.cos(a) * q * r, b.y + u * r * (b.t || 1), b.z + Math.sin(a) * q * r); o.rotation.set(rnd() * 6, rnd() * 6, 0); o.scale.setScalar(.7 + .8 * rnd()); o.updateMatrix();
      m.setMatrixAt(k, o.matrix); m.setColorAt(k++, c.setHSL(...b.c).multiplyScalar(.5 + .6 * rnd()));
    }
    m.castShadow = m.receiveShadow = true; g.add(m); return m;
  }
  function garden(g, side, doorX, month) {
    seed = 7;
    const gx = side * (HW + 1.1 + 3), leaf = [[.25, .15, .22], [.26, .2, .22], [.27, .42, .24], [.27, .48, .22], [.09, .6, .26], [.07, .4, .2]][month === 11 || month < 2 ? 0 : month < 4 ? 1 : month < 6 ? 2 : month < 8 ? 3 : month < 10 ? 4 : 5];
    flat(g, 60, 60, grass, 0, 0, 0, 0); flat(g, 60, 6, road, 0, .015, 15, 1); flat(g, 1.7, 12 - HD, stone, doorX, .03, (12 + HD) / 2, 2);
    flat(g, 5.6, side ? 12 - 2.6 : .01, gravel, side ? gx : 0, .025, (12 + 2.6) / 2, 1); flat(g, W, 1.1, gravel, 0, .02, HD + .5, 1); flat(g, 5.5, 3.2, wood, side ? -side * 3 : 3, .12, -HD - 1.6, 2);
    const list = [], bush = (x, z, r, c = leaf) => list.push({ x, y: r * .6, z, r, n: Math.round(420 * r * r + 60), c, t: .8 });
    for (let x = -11; x <= 11; x += 1.15) if (Math.abs(x - doorX) > 1.5 && !(side && Math.abs(x - gx) < 3.4)) bush(x, 11.3, .62, [.3, .3, .2]);
    for (const [x, z, r] of [[-HW + 1, HD + 1.5, .7], [-2.6, HD + 1.7, .55], [HW - 1, HD + 1.6, .75], [2.9, HD + 1.8, .5], [-9.5, 7, 1], [9.8, 6.4, .8]]) if (Math.abs(x - doorX) > 1.3 && !(side && Math.abs(x - gx) < 3.4)) bush(x, z, r);
    for (const [x, z, h] of [[-side * 11 || -11, 1.5, 4.4], [-side * 10 || 10, -7, 5.2], [side * 5 || 4, -10, 5], [-2, -11, 4.2]]) { const s = put(g, new T.CylinderGeometry(.1, .2, h * .7, 8), wood, x, h * .35, z); s.castShadow = true; for (const [a, b, c, r] of [[0, 0, 0, 1.4], [.8, -.5, .3, .95], [-.75, -.4, -.35, 1], [.1, .8, -.2, .9]]) list.push({ x: x + a, y: h * .78 + b, z: z + c, r, n: Math.round(430 * r * r), c: leaf }); }
    leaves = plant(g, list);
    for (const z of [6.2, 9.6]) { box(g, .1, .75, .1, dark, doorX - 1.25, .38, z); posts.push(box(g, .16, .2, .16, postM, doorX - 1.25, .82, z, false)); spots.set('post' + z, V(doorX - 1.25, .9, z)); }
    box(g, .6, 1.2, .4, trim, -side * 8.2 || 8.2, .6, 10.2);
  }
  const postM = std(0xfff2d8, .5, { emissive: 0xffc070, emissiveIntensity: 0 });

  // ---- everything together
  let world = null, groups = {}, spots = new Map(), lampAt = [], posts = [], cfgKey = '', cfg = null, ridge = 0, side = 0, dots = [], bulbs = null;
  function build(c, rooms) {
    if (world) { scene.remove(world); world.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
    world = new T.Group(); groups = {}; spots = new Map(); lampAt = []; posts = []; cfg = c; scene.add(world);
    [W, D] = c.size; HW = W / 2; HD = D / 2; for (const k of ['f0', 'f1']) Object.assign(VIEWS[k], { r: HW + 1.9, h: HD + 2.2 });
    for (const k of ['ground', 'low', 'high', 'roof', 'in0', 'in1', 'garage', 'garageRoof']) world.add(groups[k] = new T.Group());
    side = { left: -1, right: 1 }[c.garage] || 0;
    const wall = painted(...WALLS[c.wall].concat(true)), tile = std(ROOFS[c.roofColor], .7, { map: tileC, normalMap: tileN }), full = c.floors === 2, attic = c.floors === 1.5, kind = c.roof;
    const r0 = layout(rooms.filter(r => r.floor === 0), c.plan[0], 0), r1 = c.floors > 1 ? layout(rooms.filter(r => r.floor === 1), c.plan[1], 1) : [], eave = full ? FLOOR * 2 : FLOOR, rise = kind === 'flat' ? .3 : attic ? HD : HD * .52;
    ridge = eave + rise;
    const hall = r0.find(r => r.front && kindOf(r.name) === 'hall') || r0.filter(r => r.front)[Math.floor(r0.filter(r => r.front).length / 2)], doorX = hall ? hall.x : 0;
    garden(groups.ground, side, doorX, c.month);
    // walls and windows
    const storey = (g, y, rects, door) => {
      box(g, W, FLOOR, D, wall, 0, y + FLOOR / 2, 0);
      if (!y) box(g, W + .08, .35, D + .08, std(0x6d7075, .95), 0, .17, 0);
      for (const s of [1, -1]) for (const q of [1, -1]) box(g, .16, FLOOR, .16, trim, s * HW, y + FLOOR / 2, q * HD);
      for (const r of rects) {
        const row = (z, turn, skip) => { const n = Math.max(1, Math.floor(r.w / 2.7)); for (let i = 0; i < n; i++) { const x = r.x - r.w / 2 + r.w * (i + .5) / n; if (!skip || Math.abs(x - doorX) > 1.4) windowOn(g, r.id, x, y + 1.55, z, turn, Math.min(1.6, Math.max(.45, r.w / n - .6))); } }, side = Math.min(1.4, Math.max(.45, r.d - .7));
        if (r.front) row(HD, 0, door); if (r.back) row(-HD, Math.PI);
        if (r.left) windowOn(g, r.id, -HW, y + 1.55, r.z, -Math.PI / 2, side); if (r.right) windowOn(g, r.id, HW, y + 1.55, r.z, Math.PI / 2, side);
      }
      if (door) { box(g, 1.25, 2.25, .1, trim, doorX, 1.2, HD + .03); box(g, 1, 2.05, .12, std(0x3f6b57, .5), doorX, 1.12, HD + .06); box(g, .5, .7, .05, hall ? glassOf(hall.id) : dark, doorX, 1.6, HD + .11, false); box(g, 1.9, .16, 1.1, std(0x85888c, .95), doorX, .1, HD + .55); const t = box(g, 2.1, .1, 1.3, tile, doorX, 2.6, HD + .6); t.rotation.x = .22; for (const s of [1, -1]) box(g, .1, 2.45, .1, trim, doorX + s * .9, 1.25, HD + 1.05); }
    };
    storey(groups.low, 0, r0, true); if (full) storey(groups.high, FLOOR, r1);
    const R = groups.roof; R.position.y = eave; roofOn(R, W, D, rise, kind, tile, wall);
    const slope = Math.atan2(rise, HD);
    if (attic && kind !== 'flat') for (const r of r1) {
      for (const [on, s] of [[r.front, 1], [r.back, -1]]) if (on && r.w > 2.2) { const z = s * (HD - 1); box(R, 2.1, 1.75, 2.6, wall, r.x, 1.35, z - s * 1.3); windowOn(R, r.id, r.x, 1.6, z, s > 0 ? 0 : Math.PI, 1.5, 1.05); const t = box(R, 2.5, .12, 3.1, tile, r.x, 2.38, z - s * 1.2); t.rotation.x = s * .12; }
      if (kind === 'gable') for (const [on, s] of [[r.left, -1], [r.right, 1]]) if (on) windowOn(R, r.id, s * HW, 1.35, r.z * .45, s * Math.PI / 2, 1.15, 1.1);
    }
    box(R, .8, 1.5, .7, wall, HW * .45, rise + (kind === 'flat' ? .7 : .25), -.35); box(R, .95, .12, .85, dark, HW * .45, rise + (kind === 'flat' ? 1.5 : 1.05), -.35);
    if (c.solar) { const s = attic ? -1 : 1, n = 6, pan = std(0x0c1830, .2, { metalness: .6 }), L = Math.hypot(HD, rise), rows = kind === 'flat' ? 1 : 2; for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const q = kind === 'flat' ? .5 : .33 + j * .36, o = new T.Group(); o.position.set((i - (n - 1) / 2) * 1.12, kind === 'flat' ? .6 : rise * (1 - q) + .1, s * HD * q); o.rotation.x = s * (kind === 'flat' ? .3 : slope); R.add(o); box(o, 1.06, .05, Math.min(1.5, L * .33), pan, 0, .06, 0); } }
    // garage
    if (side) {
      const G = groups.garage, gx = side * (HW + 1.1 + 3), rg = rooms.find(r => r.floor === 'garage') || { id: '_garage', name: '' };
      const t = .14, gw = 6, gd = 6.6, gz = -.6; G.position.set(gx, 0, gz); groups.garageRoof.position.set(gx, 2.6, gz);
      flat(G, gw, gd, std(0x8b8d90, .95), 0, .05, 0, 3); for (const s of [1, -1]) box(G, t, 2.6, gd, wall, s * gw / 2, 1.3, 0); box(G, gw, 2.6, t, wall, 0, 1.3, -gd / 2); box(G, gw, .4, t, wall, 0, 2.4, gd / 2); for (const s of [1, -1]) box(G, .5, 2.6, t, wall, s * (gw / 2 - .25), 1.3, gd / 2);
      const port = new T.Group(); port.position.z = gd / 2; G.add(port); for (let i = 0; i < 4; i++) box(port, 5, .52, .07, trim, 0, .32 + i * .55, 0); groups.port = port;
      windowOn(G, rg.id, side * gw / 2, 1.6, 0, side * Math.PI / 2, 1.3, .9);
      const p = std(0x5f8fbe, .35, { metalness: .25 }); box(G, 1.8, .55, 4.2, p, -.3, .6, 0); box(G, 1.6, .5, 2.2, std(0x16202b, .15, { metalness: .5 }), -.3, 1.1, -.2); for (const s of [1, -1]) for (const q of [1, -1]) { const h = put(G, new T.CylinderGeometry(.33, .33, .2, 20), dark, -.3 + s * .85, .33, q * 1.3); h.rotation.z = Math.PI / 2; }
      const rot = new T.Group(); rot.rotation.y = Math.PI / 2; groups.garageRoof.add(rot); roofOn(rot, gd, gw, kind === 'flat' ? .3 : 1.7, kind === 'flat' ? 'flat' : 'gable', tile, wall, .4);
      spots.set(rg.id, V(gx, 1.9, gz)); lampAt.push([rg.id, gx, 2.1, gz]);
    }
    interior(groups.in0, r0, .1); if (c.floors > 1) interior(groups.in1, r1, FLOOR + .1);
    const out = rooms.filter(r => r.floor === 'out'); out.forEach((r, i) => spots.set(r.id, V(doorX - 1.25 + i * 2.6 * (i % 2 ? 1 : -1), 1.3, 9.6)));
    // where the labels hang
    const bx = side ? side * (HW + .6) : HW + .6;
    for (const [k, p] of [['home', V(HW * .55, ridge + 1.4, 0)], ['solar', V(-HW * .6, ridge + .7, 0)], ['battery', V(bx, 1.5, HD - .4)], ['grid', V(-side * 8.2 || 8.2, 1.7, 10.2)], ['people', V(doorX, 2.9, HD + 1.2)]]) spots.set(k, p);
    // the power moves along these lines
    const mid = V(0, eave * .5, HD + .35), ball = new T.SphereGeometry(.09, 10, 8), way = { solar: [V(-HW * .6, ridge + .1, .2), V(-HW * .6, eave, HD + .6), mid], battery: [V(bx, 1, HD + .1), V(bx * .5, 1, HD + .5), mid], grid: [V(-side * 8.2 || 8.2, .25, 10), V(-side * 8.2 || 8.2, .25, HD + 1.6), mid] };
    dots = Object.entries(way).map(([k, p]) => { const curve = new T.CatmullRomCurve3(p, false, 'centripetal'), m = new T.MeshBasicMaterial({ color: new T.Color({ solar: 0xffc23c, battery: 0x3ce0a0, grid: 0xa98bff }[k]).multiplyScalar(3), toneMapped: false }), l = []; for (let i = 0; i < 7; i++) l.push(put(groups.ground, ball, m, 0, -9, 0, false)); return { k, curve, l }; });
    // string lights at Christmas
    bulbs = null;
    if (c.season && (c.month === 11 || (c.month === 0 && c.date <= 6))) {
      const col = [0xff3b2f, 0x3bff6a, 0xffc13b, 0x4c8dff], at = [], ov = .55, y = eave - rise * ov / HD - .12; for (let x = -HW - .3; x <= HW + .3; x += .55) for (const s of [1, -1]) at.push([x, y, s * (HD + ov + .1)]);
      if (kind === 'gable') for (const s of [1, -1]) for (let q = 0; q <= 1; q += .09) for (const z of [1, -1]) at.push([s * (HW + .5), y + (ridge - y) * q, z * (HD + ov) * (1 - q)]);
      bulbs = new T.InstancedMesh(new T.SphereGeometry(.055, 8, 6), new T.MeshBasicMaterial({ toneMapped: false }), at.length); const o = new T.Object3D(), q = new T.Color(); at.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); bulbs.setMatrixAt(i, o.matrix); bulbs.setColorAt(i, q.set(col[i % 4]).multiplyScalar(2.6)); }); groups.roofLights = new T.Group(); groups.roofLights.add(bulbs); world.add(groups.roofLights);
    }
    show(view);
  }

  // ---- light: eight lamps are moved to the lit rooms that can be seen
  const lamps = Array.from({ length: 8 }, () => { const l = new T.PointLight(0xffc27a, 0, 9, 1.8); scene.add(l); return l; });
  let hemiBase = 1, view = 'house', live = { lit: {}, power: {} }, fall = null;
  function light() {
    const inside = view !== 'house', y = view === 'f1' ? 1 : 0, on = [];
    if (inside) for (const [id, a, b, c] of lampAt) { if (live.lit[id] && (view === 'garage') === (Math.abs(a) > HW) && (view === 'garage' || (b > FLOOR ? 1 : 0) === y)) on.push([V(a, b, c), 9 * live.lit[id]]); }
    else for (const id of Object.keys(live.lit)) { const p = spots.get(id); if (p && live.lit[id] && Math.abs(p.x) < HW + 5) on.push([V(p.x, Math.min(p.y, 4) + .2, p.z >= 0 ? HD + 1 : -HD - 1), 5 * live.lit[id]]); }
    if (live.outside) for (const z of [6.2, 9.6]) { const p = spots.get('post' + z); if (p) on.push([p.clone(), 4 * live.outside]); }
    hemi.intensity = hemiBase * (inside && !live.day ? 2.6 : 1);
    lamps.forEach((l, i) => { l.intensity = on[i] ? on[i][1] * (live.day ? .35 : 1) : 0; if (on[i]) l.position.copy(on[i][0]); });
    for (const [id, m] of glass) m.emissiveIntensity = live.lit[id] ? (live.day ? .7 : 1.7) * (.45 + .55 * live.lit[id]) : 0;
    postM.emissiveIntensity = live.outside ? 3 * live.outside : 0;
  }
  function sky() {
    const h = live.hour, day = live.day, grey = /cloud|rain|fog|snow|storm/.test(live.sky), a = (h - 6) / 12 * Math.PI;
    if (day) { sun.color.set(grey ? 0xe8eef6 : h < 9 || h > 16 ? 0xffd3a0 : 0xfff3e0); sun.intensity = grey ? 1.6 : 3.4; sun.position.set(Math.cos(a) * 34, 14 + Math.max(0, Math.sin(a)) * 24, 26); hemi.color.set(0xcfe0ff); hemi.groundColor.set(0x6b6a55); hemiBase = grey ? 1.9 : 1.5; top.setRGB(.3, .5, .9); low.setRGB(.8, .88, 1); }
    else { sun.color.set(0x9db8ff); sun.intensity = .95; sun.position.set(-20, 27, 20); hemi.color.set(0x7f97d6); hemi.groundColor.set(0x14161c); hemiBase = .8; top.setRGB(.012, .02, .05); low.setRGB(.05, .06, .11); }
    const snow = live.sky === 'snow'; grass.color.set(snow ? 0xf2f5fa : 0xa9bd8c); grass.map = snow ? null : tex('leafy_grass_diff', 2.4); grass.needsUpdate = true;
    const next = pm.fromScene(dome, .03).texture; if (env) env.dispose(); env = scene.environment = next; scene.environmentIntensity = day ? .6 : .5;
    if (glow) { glow.threshold = day ? 2.2 : .95; glow.strength = day ? .12 : .5; }
    if (fall) { scene.remove(fall); fall.geometry.dispose(); fall.material.dispose(); fall = null; }
    if (/rain|snow|storm/.test(live.sky)) { const n = 900, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(Math.random() - .5) * 44, Math.random() * 16, (Math.random() - .5) * 40], i * 3); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); fall = new T.Points(g, new T.PointsMaterial({ color: snow ? 0xffffff : 0x9fb6d6, size: snow ? .13 : .06, transparent: true, opacity: .75, depthWrite: false })); fall.userData.v = snow ? 1.4 : 13; scene.add(fall); }
    gl.shadowMap.needsUpdate = true;
  }

  // ---- finer light: soft contact shadows and a glow around lamps. Slow screens drop them by themselves.
  let post = null, ao = null, glow = null;
  if (PP) try {
    post = new PP.EffectComposer(gl, new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: 4 })); post.addPass(new PP.RenderPass(scene, cam));
    ao = new PP.GTAOPass(scene, cam, 2, 2); ao.blendIntensity = .9; ao.updateGtaoMaterial({ radius: .6, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 10 }); post.addPass(ao);
    glow = new PP.UnrealBloomPass(new T.Vector2(256, 256), .5, .55, 1); post.addPass(glow); post.addPass(new PP.OutputPass());
  } catch { post = null; glow = null; }

  // ---- camera: drag to turn, wheel or two fingers to zoom
  const eye = { a: .52, b: .36, zoom: 1, x: 0, y: 2, z: 0 }, goal = { ...eye }, still = matchMedia('(prefers-reduced-motion:reduce)');
  let auto = true, touched = -1e9, w = 0, h = 0, ratio = 1.5;
  const VIEWS = { house: { y: 2.6, z: 1.5, b: .3, r: 11, h: 9.2 }, f0: { y: .6, z: 0, b: .92, r: 8.6, h: 6.4 }, f1: { y: FLOOR + .2, z: 0, b: .92, r: 8.6, h: 6.4 }, garage: { y: 1, z: 0, b: .8, r: 6, h: 5 } };
  function show(v) {
    if (v === 'f1' && !(cfg?.floors > 1) || v === 'garage' && !side) v = 'house';
    const on = { house: ['low', 'high', 'roof', 'garage', 'garageRoof', 'port', 'roofLights'], f0: ['in0', 'garage', 'garageRoof', 'port'], f1: ['low', 'in1', 'garage', 'garageRoof', 'port'], garage: ['low', 'high', 'roof', 'garage', 'roofLights'] }[v];
    for (const k in groups) groups[k].visible = k === 'ground' || on.includes(k);
    if (view !== v || !world) { const p = VIEWS[v]; Object.assign(goal, { y: p.y, z: p.z, b: p.b, zoom: 1, x: v === 'garage' ? side * (HW + 4.1) : v === 'house' ? side * 2.2 : 0 }); if (v !== 'house') goal.a = Math.round(eye.a / 6.2832) * 6.2832 + .001; }
    view = v; light(); gl.shadowMap.needsUpdate = true;
  }
  const fingers = new Map(); let moved = 0, gap = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0; gap = 0; });
  canvas.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return;
    const dx = e.clientX - f[0], dy = e.clientY - f[1]; fingers.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); touched = performance.now();
    if (fingers.size === 1) { goal.a -= dx * .006; goal.b = Math.min(1.35, Math.max(.1, goal.b + dy * .004)); }
    else { const [p, q] = [...fingers.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) zoom(d / gap); gap = d; }
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { const tap = n === 'pointerup' && fingers.size === 1 && moved < 8; fingers.delete(e.pointerId); gap = 0; if (tap) api.ontap?.(pick(e)); });
  const zoom = k => { goal.zoom = Math.min(3, Math.max(.7, goal.zoom * k)); touched = performance.now(); };
  canvas.addEventListener('wheel', e => { if (!e.ctrlKey && document.documentElement.scrollHeight > innerHeight + 4 && innerWidth < 1000) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * .001)); }, { passive: false });
  const ray = new T.Raycaster();
  function pick(e) {                                       // which part of the house was tapped
    const b = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
    if (view !== 'house') return 'house';
    for (const [k, v] of [['garageRoof', 'garage'], ['garage', 'garage'], ['low', 'f0'], ['high', 'f1'], ['roof', 'f1']]) if (ray.intersectObject(groups[k], true).length) { const near = [['garage', ['garage', 'garageRoof']], ['f0', ['low']], ['f1', ['high', 'roof']]].map(([n, g]) => [n, Math.min(...g.map(x => ray.intersectObject(groups[x], true)[0]?.distance ?? 1e9))]).sort((x, y) => x[1] - y[1])[0][0]; return near === 'f1' && !(cfg.floors > 1) ? 'f0' : near || v; }
    return null;
  }

  // ---- drawing, at most 30 pictures a second and only while the page is seen
  let last = 0, labels = [], slow = 0, count = 0, running = false;
  const p3 = V(0, 0, 0);
  function place() {
    if (!w || !h) return;
    const taken = [];
    for (const e of labels) { const s = spots.get(e.dataset.at); if (!s) { e.style.visibility = 'hidden'; continue; } p3.copy(s).project(cam); const a = e.offsetWidth / 2 + 6, side = w > 1000 ? 300 : 0, x = Math.min(w - side - a, Math.max(side + a, (p3.x + 1) / 2 * w)), b = e.offsetHeight / 2 + 3; let y = Math.min(h - 30, Math.max(w > 1000 ? 96 : 130, (1 - p3.y) / 2 * h));
      for (let i = 0; i < 6; i++) { const o = taken.find(o => Math.abs(o.x - x) < o.a + a - 6 && Math.abs(o.y - y) < o.b + b); if (!o) break; y = o.y + o.b + b; }
      taken.push({ x, y, a, b }); e.style.visibility = 'visible'; e.style.transform = 'translate(-50%,-50%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'; }
  }
  function frame(t) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (document.hidden || t - last < 31 || !world) return;
    const step = Math.min(.1, (t - last) / 1000); if (last && t - last < 400) { slow += t - last; if (++count === 90) { const f = slow / 90; slow = count = 0; if (f > 62 && ao?.enabled) ao.enabled = false; else if (f > 62 && post) post = null; else if (f > 62 && ratio > 1) { ratio = 1; w = 0; } } }
    last = t;
    const box = canvas.parentElement; if (!box) return;
    if (box.clientWidth !== w || box.clientHeight !== h) { w = box.clientWidth; h = box.clientHeight; if (!w || !h) return; gl.setPixelRatio(Math.min(devicePixelRatio || 1, ratio)); gl.setSize(w, h, false); if (post) { post.setPixelRatio(gl.getPixelRatio()); post.setSize(w, h); } }
    if (auto && !still.matches && view === 'house' && t - touched > 8000) goal.a = .52 + Math.sin(t / 26000) * .75;
    const k = still.matches ? 1 : 1 - Math.exp(-step * 5); for (const n in eye) eye[n] += (goal[n] - eye[n]) * k;
    const P = VIEWS[view], tan = Math.tan(cam.fov * Math.PI / 360), dist = Math.max((P.r + (view === 'house' && side ? 1.6 : 0)) / tan / ((w > 1000 ? w - 480 : w) / h), P.h / tan) / eye.zoom;
    cam.aspect = w / h; cam.position.set(eye.x + Math.sin(eye.a) * Math.cos(eye.b) * dist, eye.y + Math.sin(eye.b) * dist, eye.z + Math.cos(eye.a) * Math.cos(eye.b) * dist); cam.lookAt(eye.x, eye.y, eye.z); cam.far = dist + 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    for (const d of dots) { const v = live.power[d.k] || 0, on = Math.abs(v) > 20 && view === 'house'; d.l.forEach((o, i) => { o.visible = on; if (on) { const q = (t / 5200 + i / 7) % 1; d.curve.getPoint(v > 0 ? q : 1 - q, o.position); } }); }
    if (fall && !still.matches) { const a = fall.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - fall.userData.v * step; if (y < 0) y = 16; a.setY(i, y); } a.needsUpdate = true; }
    post ? post.render() : gl.render(scene, cam);
    place();
  }
  const api = {
    set(config, rooms, now) {
      const key = JSON.stringify([config, rooms]), lk = JSON.stringify([now.day, now.sky, now.hour]);
      if (key !== cfgKey) { cfgKey = key; build(config, rooms); api.sky = ''; }
      live = now; if (lk !== api.sky) { api.sky = lk; sky(); } light();
    },
    show, labels: l => { labels = l; place(); }, get view() { return view; }, get auto() { return auto; }, set auto(v) { auto = v; touched = -1e9; },
    run(v) { if (v && !running) { running = true; last = 0; requestAnimationFrame(frame); } else if (!v) running = false; }
  };
  return api;
};
