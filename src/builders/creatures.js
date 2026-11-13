// Our own creatures, painted in code: five monsters (Moss Hopper, Crystal Crawler, Gloom Wisp, Rust Golem, Pebble Imp) and five
// animals (Cloudling, Thumper, Clockhen, Lantern Fox, Skywhale). Each is a few boxes on pivots, every face of every box painted
// with a dark outline, a soft gradient and its own details, as the adventurer is. A creature is built with its feet at y = 0 and
// its face towards +z. buildCreature2(kind) returns { group, meshes, head, legs, armL, armR, update(t, moving, striking) }:
// `legs` and `meshes` are used by the games' own walking and flashing code, and update() moves the rest (tails, ears, wings).
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

export const CREATURE_KINDS = ['hopper', 'crawler', 'wisp', 'golem', 'imp', 'cloudling', 'thumper', 'clockhen', 'fox', 'skywhale'];
export const CREATURE_NAMES = {
  hopper: 'Moss Hopper', crawler: 'Crystal Crawler', wisp: 'Gloom Wisp', golem: 'Rust Golem', imp: 'Pebble Imp',
  cloudling: 'Cloudling', thumper: 'Thumper', clockhen: 'Clockhen', fox: 'Lantern Fox', skywhale: 'Skywhale',
};

const INK = '#2a1a10';
function srgb(t) {
  if ('sRGBEncoding' in THREE) t.encoding = THREE.sRGBEncoding;
  if ('SRGBColorSpace' in THREE) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = srgb(new THREE.CanvasTexture(c));
  t.anisotropy = 4;
  return t;
}
function rng(seed) {
  let s = seed * 9301 + 49297;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}
// A face: a diagonal gradient with a light top-left edge and a dark bottom-right edge
function panel(g, s, c1, c2) {
  const gr = g.createLinearGradient(0, 0, s, s);
  gr.addColorStop(0, c1);
  gr.addColorStop(1, c2);
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(255,255,255,.26)';
  g.fillRect(3, 3, s - 6, 4); g.fillRect(3, 3, 4, s - 6);
  g.fillStyle = 'rgba(0,0,0,.22)';
  g.fillRect(3, s - 8, s - 6, 5); g.fillRect(s - 8, 3, 5, s - 6);
}
function outline(g, s) {
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.strokeRect(2, 2, s - 4, s - 4);
}
function blob(g, x, y, rx, ry, col) {
  g.fillStyle = col;
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
}
// What a face is dressed with. o: fluff, tufts, plates, rivets, stripes, spots, feathers, scales, scuffs (counts or true); c: detail colour.
function decorate(g, s, o) {
  const r = rng(o.seed || 1);
  const d = o.c || 'rgba(0,0,0,.25)';
  const l = o.l || 'rgba(255,255,255,.35)';
  if (o.fluff) for (let i = 0; i < 16; i++) { const x = 6 + r() * (s - 12), y = 6 + r() * (s - 12); blob(g, x, y, 7 + r() * 5, 5 + r() * 4, l); blob(g, x + 2, y + 3, 5, 3, d); }
  if (o.tufts) { g.strokeStyle = d; g.lineWidth = 2; for (let i = 0; i < 14; i++) { const x = 6 + r() * (s - 12), y = 10 + r() * (s - 16); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y - 7); g.moveTo(x, y); g.lineTo(x + 3, y - 6); g.stroke(); } }
  if (o.plates) { g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(8, 8, s / 2 - 10, s - 16); g.strokeRect(s / 2 + 2, 8, s / 2 - 10, s / 2 - 12); g.fillStyle = d; g.fillRect(s / 2 + 2, s / 2 + 2, s / 2 - 10, s / 2 - 10); }
  if (o.rivets) for (const [x, y] of [[12, 12], [s - 14, 12], [12, s - 14], [s - 14, s - 14]]) { blob(g, x, y, 3, 3, l); g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 3, 0, 7); g.stroke(); }
  if (o.stripes) { g.fillStyle = d; for (let x = 10; x < s - 6; x += 14) g.fillRect(x, 6, 6, s - 12); }
  if (o.spots) for (let i = 0; i < o.spots; i++) blob(g, 8 + r() * (s - 16), 8 + r() * (s - 16), 4 + r() * 5, 4 + r() * 4, d);
  if (o.feathers) { g.strokeStyle = d; g.lineWidth = 2; for (let y = 12; y < s; y += 11) for (let x = (y / 11) % 2 ? 8 : 2; x < s; x += 14) { g.beginPath(); g.arc(x + 6, y, 6, 0.1, Math.PI - 0.1); g.stroke(); } }
  if (o.scuffs) { g.strokeStyle = d; g.lineWidth = 1.6; for (let i = 0; i < o.scuffs; i++) { const x = 8 + r() * (s - 20), y = 8 + r() * (s - 20); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 + r() * 7, y + 3 + r() * 8); g.stroke(); } }
}
// A painted face of a box
function skin(c1, c2, o = {}, draw = null) {
  return canvasTex(64, (g, s) => { panel(g, s, c1, c2); decorate(g, s, o); if (draw) draw(g, s); outline(g, s); });
}
const glow = (hex) => new THREE.MeshBasicMaterial({ color: hex });
const lit = (t) => new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2 });
// Six faces: +x, -x, +y, -y, +z (front), -z (back)
const six = (side, front = side, top = side, bottom = side, back = side) => [side, side, top, bottom, front, back].map((t) => (t.isMaterial ? t : lit(t)));
const one = (t) => six(t);

const geos = new Map();
function geo(w, h, d) {
  const k = `${w}|${h}|${d}`;
  if (!geos.has(k)) geos.set(k, new THREE.BoxGeometry(w, h, d));
  return geos.get(k);
}
function ctx() {
  const group = new THREE.Group();
  const meshes = [];
  const add = (parent, w, h, d, mats, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo(w, h, d), mats);
    m.position.set(x, y, z);
    m.userData.base = mats;
    m.castShadow = true;
    meshes.push(m);
    parent.add(m);
    return m;
  };
  const pivot = (parent, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };
  return { group, meshes, add, pivot };
}
const eyes = (col = '#fff', pupil = '#1a1410', big = 13) => (g, s) => {
  for (const k of [-1, 1]) {
    const x = s / 2 + k * s * 0.22, y = s * 0.45;
    blob(g, x, y, big, big + 2, col); blob(g, x + k, y + 2, big * 0.55, big * 0.7, pupil); blob(g, x - 3, y - 4, 3, 3, '#fff');
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, big, big + 2, 0, 0, 7); g.stroke();
  }
};
const mouth = (y = 0.78, w = 0.22) => (g, s) => { g.strokeStyle = INK; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); g.arc(s / 2, s * y - 6, s * w, 0.2, Math.PI - 0.2); g.stroke(); };
const both = (...fs) => (g, s) => fs.forEach((f) => f(g, s));

// ---------------------------------------------------------------- monsters
function hopper() {
  const { group, meshes, add, pivot } = ctx();
  const moss = ['#7cae48', '#4a7a2c'];
  const body = pivot(group, 0, 0.18, 0);
  const side = skin(...moss, { tufts: 1, c: '#2f5a1c' }), top = skin('#93c85a', '#5b9034', { tufts: 1, c: '#2f5a1c', seed: 3 });
  const front = skin(...moss, { c: '#2f5a1c' }, both(eyes('#fff3b0', '#241a0a', 8), (g, s) => { g.fillStyle = '#3b2210'; g.fillRect(s * 0.22, s * 0.68, s * 0.56, 7); g.fillStyle = '#e9d9a8'; for (let x = 0.26; x < 0.74; x += 0.12) g.fillRect(s * x, s * 0.68, 4, 4); }));
  add(body, 0.95, 0.72, 0.95, six(side, front, top, side), 0, 0.36, 0);
  // two bulging eyes on top
  for (const k of [-1, 1]) {
    const e = skin('#fff3b0', '#d9c26a', {}, (g, s) => { blob(g, s / 2, s / 2, 12, 14, '#1a1410'); blob(g, s / 2 - 4, s / 2 - 5, 4, 4, '#fff'); });
    add(body, 0.26, 0.26, 0.26, six(skin('#a8d36c', '#6a9a3c'), e, skin('#a8d36c', '#6a9a3c')), k * 0.26, 0.82, 0.22);
  }
  const foot = skin('#6a9a3c', '#3c6a24', { c: '#2f5a1c' });
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => { const p = pivot(group, sx * 0.34, 0.2, sz * 0.3); add(p, 0.24, 0.2, 0.28, one(foot), 0, -0.1, 0.02); return p; });
  return {
    group, meshes, head: body, legs, armL: null, armR: null,
    update(t, moving) { const h = moving ? Math.abs(Math.sin(t)) : 0; body.position.y = 0.18 + h * 0.3; body.scale.set(1 + (moving ? 0.08 * (1 - h) : 0), 1 - (moving ? 0.12 * (1 - h) : 0), 1 + (moving ? 0.08 * (1 - h) : 0)); },
  };
}

function crawler() {
  const { group, meshes, add, pivot } = ctx();
  const stone = ['#8f939b', '#575b66'];
  const top = skin(...stone, { plates: 1, rivets: 1, c: '#40444e', l: 'rgba(255,255,255,.28)' });
  const side = skin(...stone, { scuffs: 5, c: '#3a3e48' });
  add(group, 0.82, 0.42, 1.1, six(side, side, top, side, side), 0, 0.46, 0);
  const headMats = six(skin('#7d8189', '#4a4e58', { scuffs: 3, c: '#2f3239' }), skin('#7d8189', '#4a4e58', {}, both((g, s) => { g.fillStyle = '#5ff0ff'; g.fillRect(s * 0.18, s * 0.38, s * 0.2, 8); g.fillRect(s * 0.62, s * 0.38, s * 0.2, 8); g.fillStyle = '#2f3239'; g.fillRect(s * 0.3, s * 0.72, s * 0.4, 6); })));
  const head = add(group, 0.5, 0.36, 0.42, headMats, 0, 0.4, 0.72);
  // pincers
  for (const k of [-1, 1]) add(group, 0.1, 0.1, 0.3, one(skin('#9a9ea6', '#5a5e68')), k * 0.14, 0.3, 1.0);
  // the crystals on its back
  const cm = glow(0x5ff0ff), cm2 = glow(0xa8ffff);
  const crystals = [[0, 0.88, -0.1, 0.22, 0.5], [-0.22, 0.78, 0.18, 0.16, 0.34], [0.22, 0.78, -0.3, 0.16, 0.34]].map(([x, y, z, w, h], i) => {
    const m = add(group, w, h, w, i ? cm : cm2, x, y, z); m.rotation.y = 0.6 + i; m.rotation.z = (i - 1) * 0.15; return m;
  });
  const legs = [];
  for (const side2 of [-1, 1]) for (const zz of [-0.34, 0, 0.34]) {
    const p = pivot(group, side2 * 0.4, 0.42, zz);
    add(p, 0.5, 0.1, 0.12, one(skin('#6e727a', '#40444e', {}, null)), side2 * 0.25, -0.12, 0).rotation.z = side2 * -0.4;
    p.rotation.z = side2 * 0.2;
    legs.push(p);
  }
  return {
    group, meshes, head, legs, armL: null, armR: null,
    update(t, moving, striking) {
      legs.forEach((l, i) => { l.rotation.y = (i % 2 ? 1 : -1) * Math.sin(t + i) * (moving ? 0.45 : 0.04); });
      head.rotation.x = striking ? 0.3 : 0;
      crystals.forEach((c, i) => { c.scale.setScalar(1 + 0.08 * Math.sin(t * 0.7 + i * 2)); });
    },
  };
}

function wisp() {
  const { group, meshes, add, pivot } = ctx();
  const body = pivot(group, 0, 0.95, 0);
  const iron = skin('#4a4458', '#26222f', { rivets: 1, c: '#14111a', l: 'rgba(255,255,255,.2)' });
  const flame = glow(0xc9a0ff), core = glow(0xfff0ff);
  const front = skin('#3d3850', '#1f1b28', {}, both((g, s) => { g.fillStyle = '#7a5cc0'; g.fillRect(8, 8, s - 16, s - 16); g.fillStyle = '#e8d8ff'; g.fillRect(s * 0.3, s * 0.35, s * 0.4, s * 0.4); }, (g, s) => { g.fillStyle = '#12101a'; g.fillRect(s * 0.34, s * 0.46, 7, 9); g.fillRect(s * 0.58, s * 0.46, 7, 9); g.fillStyle = '#fff'; g.fillRect(s * 0.34 + 1, s * 0.46 + 1, 3, 3); g.fillRect(s * 0.58 + 1, s * 0.46 + 1, 3, 3); }));
  add(body, 0.56, 0.62, 0.56, six(skin('#3d3850', '#1f1b28', {}, (g, s) => { g.fillStyle = '#7a5cc0'; g.fillRect(8, 8, s - 16, s - 16); g.fillStyle = '#e8d8ff'; g.fillRect(s * 0.3, s * 0.3, s * 0.4, s * 0.4); }), front, iron, iron, skin('#3d3850', '#1f1b28', {}, (g, s) => { g.fillStyle = '#7a5cc0'; g.fillRect(8, 8, s - 16, s - 16); })), 0, 0, 0);
  add(body, 0.34, 0.34, 0.34, flame, 0, 0, 0);
  const inner = add(body, 0.18, 0.18, 0.18, core, 0, 0, 0);
  add(body, 0.16, 0.12, 0.16, iron, 0, 0.38, 0);   // the cap
  const ring = add(body, 0.22, 0.04, 0.22, one(skin('#6a6480', '#3a3548')), 0, 0.5, 0);
  const tails = [-1, 0, 1].map((k) => { const p = pivot(body, k * 0.16, -0.32, 0); add(p, 0.1, 0.5, 0.08, flame, 0, -0.22, 0); return p; });
  return {
    group, meshes, head: body, legs: tails, armL: null, armR: null,
    update(t, moving) {
      body.position.y = 0.95 + Math.sin(t * 0.5) * 0.12;
      tails.forEach((p, i) => { p.rotation.z = Math.sin(t * 0.9 + i * 1.7) * 0.35; p.rotation.x = Math.cos(t * 0.8 + i) * 0.2; });
      inner.scale.setScalar(1 + 0.18 * Math.sin(t * 1.6));
      ring.rotation.y = t * 0.3;
    },
  };
}

function golem() {
  const { group, meshes, add, pivot } = ctx();
  const rust = ['#b8683a', '#7a3d22'], steel = ['#8a8f99', '#555a66'];
  const plate = skin(...rust, { plates: 1, rivets: 1, scuffs: 4, c: '#5a2a14', l: 'rgba(255,200,150,.3)' });
  const side = skin(...rust, { rivets: 1, scuffs: 6, c: '#5a2a14' });
  const chest = skin(...rust, { rivets: 1, c: '#5a2a14' }, (g, s) => { blob(g, s / 2, s * 0.45, 15, 15, '#5a5f6a'); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(s / 2, s * 0.45, 15, 0, 7); g.stroke(); for (let a = 0; a < 8; a++) { g.fillStyle = '#7a808c'; g.fillRect(s / 2 + Math.cos(a * 0.785) * 15 - 2, s * 0.45 + Math.sin(a * 0.785) * 15 - 2, 5, 5); } blob(g, s / 2, s * 0.45, 5, 5, '#ffb347'); });
  const backPlate = skin('#a8adb8', '#6a6f7c', { rivets: 1, c: '#40444e' }, (g, s) => { g.fillStyle = '#e8b030'; g.fillRect(s * 0.3, s * 0.3, s * 0.4, s * 0.4); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(s * 0.3, s * 0.3, s * 0.4, s * 0.4); });
  const torso = pivot(group, 0, 0.78, 0);
  add(torso, 0.82, 0.86, 0.52, six(side, chest, plate, side, backPlate), 0, 0.43, 0);
  const headP = pivot(torso, 0, 0.86, 0.04);
  const face = skin(...steel, { rivets: 1, c: '#40444e' }, (g, s) => { g.fillStyle = '#1a1410'; g.fillRect(s * 0.18, s * 0.38, s * 0.64, 12); g.fillStyle = '#ff9a2a'; g.fillRect(s * 0.3, s * 0.4, s * 0.4, 7); });
  add(headP, 0.46, 0.36, 0.44, six(skin(...steel, { scuffs: 3, c: '#40444e' }), face, skin(...steel, { rivets: 1, c: '#40444e' }), skin(...steel)), 0, 0.18, 0);
  add(headP, 0.12, 0.3, 0.12, one(skin('#5a5f6a', '#34373f')), 0.14, 0.5, -0.1);   // a smokestack
  const arm = (k) => { const p = pivot(torso, k * 0.6, 0.78, 0); add(p, 0.3, 0.92, 0.3, one(skin(...rust, { rivets: 1, scuffs: 3, c: '#5a2a14' })), 0, -0.42, 0); add(p, 0.4, 0.34, 0.4, one(skin(...steel, { rivets: 1, c: '#40444e' })), 0, -0.98, 0); return p; };
  const armL = arm(1), armR = arm(-1);
  const leg = (k) => { const p = pivot(group, k * 0.22, 0.78, 0); add(p, 0.34, 0.62, 0.34, one(skin(...steel, { rivets: 1, c: '#40444e' })), 0, -0.3, 0); add(p, 0.4, 0.18, 0.5, one(skin(...rust, { scuffs: 3, c: '#5a2a14' })), 0, -0.7, 0.06); return p; };
  const legs = [leg(1), leg(-1)];
  return {
    group, meshes, head: headP, legs, armL, armR,
    update(t, moving, striking) {
      const sw = Math.sin(t) * (moving ? 0.55 : 0.02);
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
      const s = striking ? 1 : 0;
      armL.rotation.x = -sw * 0.7 - s * 1.5; armR.rotation.x = sw * 0.7 - s * 1.5;
      torso.rotation.y = moving ? Math.sin(t) * 0.08 : 0;
      headP.rotation.x = striking ? 0.25 : 0;
    },
  };
}

function imp() {
  const { group, meshes, add, pivot } = ctx();
  const green = ['#6f9a8a', '#3e6558'];
  const torso = pivot(group, 0, 0.28, 0);
  add(torso, 0.38, 0.48, 0.26, six(skin('#5a7a8a', '#34495a', { scuffs: 3, c: '#26343e' }), skin('#8a6a4a', '#5a3e28', { rivets: 1, c: '#3a2614' }, (g, s) => { g.fillStyle = '#c9a050'; g.fillRect(s * 0.3, s * 0.6, s * 0.4, 8); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(s * 0.3, s * 0.6, s * 0.4, 8); }), skin('#8a6a4a', '#5a3e28'), skin('#5a3e28', '#34261a'), skin('#8a6a4a', '#5a3e28', { scuffs: 4, c: '#3a2614' })), 0, 0.24, 0);
  const headP = pivot(torso, 0, 0.52, 0);
  const face = skin(...green, {}, both(eyes('#ffe45a', '#2a1a05', 9), mouth(0.8, 0.16)));
  add(headP, 0.5, 0.42, 0.44, six(skin(...green, { scuffs: 2, c: '#2a463c' }), face, skin(...green, { c: '#2a463c' }), skin(...green)), 0, 0.2, 0);
  const ears = [-1, 1].map((k) => { const e = add(headP, 0.3, 0.1, 0.06, one(skin('#7aa898', '#3e6558')), k * 0.34, 0.3, 0); e.rotation.z = k * -0.5; return e; });
  add(headP, 0.1, 0.1, 0.1, one(skin('#5a7a6a', '#34493e')), 0, 0.2, 0.26);   // a nose
  const arm = (k) => { const p = pivot(torso, k * 0.26, 0.42, 0); add(p, 0.14, 0.42, 0.14, one(skin('#6f9a8a', '#3e6558', { c: '#2a463c' })), 0, -0.2, 0); return p; };
  const armL = arm(1), armR = arm(-1);
  const pebble = add(armR, 0.16, 0.16, 0.16, one(skin('#9a9ea6', '#5a5e68', { scuffs: 2, c: '#3a3e48' })), 0, -0.46, 0.06);
  const leg = (k) => { const p = pivot(group, k * 0.1, 0.28, 0); add(p, 0.16, 0.28, 0.16, one(skin('#5a7a8a', '#34495a')), 0, -0.14, 0); add(p, 0.2, 0.08, 0.28, one(skin('#6a4a2e', '#3e2a18')), 0, -0.27, 0.05); return p; };
  const legs = [leg(1), leg(-1)];
  return {
    group, meshes, head: headP, legs, armL, armR,
    update(t, moving, striking) {
      const sw = Math.sin(t) * (moving ? 0.9 : 0.04);
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
      armL.rotation.x = -sw * 0.6; armR.rotation.x = striking ? -2.2 : sw * 0.6;
      ears.forEach((e, i) => { e.rotation.z = (i ? -0.5 : 0.5) + Math.sin(t * 0.6 + i) * 0.1; });
      torso.position.y = 0.28 + (moving ? Math.abs(Math.sin(t)) * 0.04 : 0);
    },
  };
}

// ---------------------------------------------------------------- animals
function cloudling() {
  const { group, meshes, add, pivot } = ctx();
  const cl = ['#f4f8ff', '#b9cde6'];
  const puff = skin(...cl, { fluff: 1, c: 'rgba(120,150,200,.35)', l: 'rgba(255,255,255,.7)' });
  const puffTop = skin('#ffffff', '#cfe0f4', { fluff: 1, c: 'rgba(120,150,200,.3)', l: 'rgba(255,255,255,.8)', seed: 4 });
  const body = pivot(group, 0, 0.5, 0);
  add(body, 0.86, 0.56, 0.86, six(puff, puff, puffTop, puff), 0, 0.28, 0);
  add(body, 0.62, 0.34, 0.62, six(puffTop, puffTop, puffTop, puff), -0.2, 0.68, -0.1);
  add(body, 0.5, 0.3, 0.5, six(puff, puff, puffTop, puff), 0.28, 0.62, 0.12);
  const face = skin('#e9d8c4', '#c9b098', {}, both(eyes('#fff', '#2a2430', 7), (g, s) => { blob(g, s * 0.2, s * 0.62, 6, 4, 'rgba(255,120,120,.45)'); blob(g, s * 0.8, s * 0.62, 6, 4, 'rgba(255,120,120,.45)'); mouth(0.82, 0.1)(g, s); }));
  const headP = pivot(body, 0, 0.3, 0.5);
  add(headP, 0.4, 0.36, 0.34, six(skin('#e0cdb8', '#bfa68e'), face, skin('#f4f8ff', '#cfe0f4', { fluff: 1, c: 'rgba(120,150,200,.3)', l: 'rgba(255,255,255,.8)' }), skin('#d8c4ae', '#b09880')), 0, 0, 0);
  const feet = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => { const p = pivot(group, sx * 0.28, 0.32, sz * 0.26); add(p, 0.16, 0.16, 0.16, one(skin('#d8c4ae', '#a89078')), 0, -0.06, 0); return p; });
  return {
    group, meshes, head: headP, legs: feet, armL: null, armR: null,
    update(t) { body.position.y = 0.5 + Math.sin(t * 0.45) * 0.07; body.rotation.z = Math.sin(t * 0.3) * 0.03; },
  };
}

function thumper(variant = 'brown') {
  const { group, meshes, add, pivot } = ctx();
  const pal = variant === 'rosy'
    ? { a: '#f0a8a4', b: '#c4706c', belly: '#fbe0d8', spot: '#d98a86' }
    : { a: '#a8764a', b: '#6e4528', belly: '#f2e2c4', spot: '#7a4e2e' };
  const side = skin(pal.a, pal.b, { spots: 4, c: pal.spot, seed: 2 }), top = skin(pal.a, pal.b, { stripes: 1, c: pal.spot });
  const belly = skin(pal.belly, '#d8c4a0');
  const body = pivot(group, 0, 0.3, 0);
  add(body, 0.8, 0.62, 0.92, six(side, side, top, belly, side), 0, 0.34, 0);
  const headP = pivot(body, 0, 0.42, 0.5);
  const face = skin(pal.a, pal.b, {}, both(eyes('#fff', '#1a1410', 6), (g, s) => { g.fillStyle = '#2a1a10'; blob(g, s * 0.5, s * 0.66, 11, 7, '#3a2418'); blob(g, s * 0.42, s * 0.66, 2, 2, '#c08a6a'); blob(g, s * 0.58, s * 0.66, 2, 2, '#c08a6a'); }));
  add(headP, 0.5, 0.44, 0.42, six(side, face, top, belly), 0, 0, 0);
  const ears = [-1, 1].map((k) => { const e = add(headP, 0.14, 0.2, 0.08, one(skin(pal.b, pal.spot)), k * 0.2, 0.3, -0.06); e.rotation.z = k * -0.3; return e; });
  const tail = add(body, 0.14, 0.14, 0.14, one(skin(pal.belly, '#d8c4a0')), 0, 0.5, -0.5);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => { const p = pivot(group, sx * 0.28, 0.32, sz * 0.32); add(p, 0.24, 0.32, 0.24, one(skin(pal.b, pal.spot, { c: pal.spot })), 0, -0.16, 0); return p; });
  return {
    group, meshes, head: headP, legs, armL: null, armR: null,
    update(t, moving) { ears.forEach((e, i) => { e.rotation.x = Math.sin(t * 0.7 + i) * 0.1; }); tail.position.y = 0.5 + Math.sin(t * 1.2) * 0.02; body.position.y = 0.3 + (moving ? Math.abs(Math.sin(t)) * 0.04 : 0); },
  };
}

function clockhen() {
  const { group, meshes, add, pivot } = ctx();
  const cream = ['#fff3d6', '#d8c49a'];
  const body = pivot(group, 0, 0.36, 0);
  const side = skin(...cream, { feathers: 1, c: 'rgba(160,120,60,.35)' }), top = skin('#fff8e4', '#e0cca0', { feathers: 1, c: 'rgba(160,120,60,.3)', seed: 2 });
  add(body, 0.46, 0.42, 0.56, six(side, side, top, skin('#d8c49a', '#b09868'), side), 0, 0.2, 0);
  add(body, 0.4, 0.3, 0.26, six(skin('#e8b04a', '#b87820', { feathers: 1, c: 'rgba(120,70,10,.35)' }), skin('#e8b04a', '#b87820'), skin('#f0c060', '#c88a28', { feathers: 1, c: 'rgba(120,70,10,.35)' })), 0, 0.34, -0.38).rotation.x = 0.4;   // the tail
  const headP = pivot(body, 0, 0.5, 0.26);
  const face = skin('#fff3d6', '#d8c49a', {}, both(eyes('#fff', '#1a1410', 5), (g, s) => { g.fillStyle = '#e8902a'; g.fillRect(s * 0.38, s * 0.62, s * 0.24, 10); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(s * 0.38, s * 0.62, s * 0.24, 10); }));
  add(headP, 0.28, 0.28, 0.28, six(side, face, top, skin('#d8c49a', '#b09868'), side), 0, 0.1, 0);
  add(headP, 0.12, 0.1, 0.18, one(skin('#f0a030', '#c07010')), 0, 0.02, 0.2);       // the beak
  add(headP, 0.06, 0.1, 0.16, one(skin('#e0453a', '#a02820')), 0, 0.3, 0.02);        // the comb
  // the wind-up key on its back
  const key = pivot(body, 0, 0.44, -0.04);
  const brass = skin('#f0c24a', '#b88a1c', { c: '#7a5a10' });
  add(key, 0.05, 0.14, 0.05, one(brass), 0, 0.07, 0);
  add(key, 0.26, 0.05, 0.05, one(brass), 0, 0.16, 0);
  add(key, 0.1, 0.1, 0.05, one(brass), 0.15, 0.16, 0);
  add(key, 0.1, 0.1, 0.05, one(brass), -0.15, 0.16, 0);
  const wings = [-1, 1].map((k) => { const w = pivot(body, k * 0.25, 0.28, 0); add(w, 0.08, 0.26, 0.36, one(skin('#e8d4a8', '#bfa874', { feathers: 1, c: 'rgba(160,120,60,.4)' })), k * 0.02, -0.1, 0); return w; });
  const mk = (x) => { const p = pivot(group, x, 0.2, 0); add(p, 0.06, 0.22, 0.06, one(skin('#f0a030', '#b86a10')), 0, -0.1, 0); add(p, 0.14, 0.04, 0.16, one(skin('#f0a030', '#b86a10')), 0, -0.2, 0.04); return p; };
  const legs = [mk(-0.1), mk(0.1), new THREE.Group(), new THREE.Group()];
  return {
    group, meshes, head: headP, legs, armL: null, armR: null,
    update(t, moving) {
      key.rotation.y = t * (moving ? 2.2 : 0.7);
      headP.position.z = 0.26 + (moving ? Math.sin(t * 2) * 0.03 : 0);
      wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (moving ? 0.1 : 0.04) * Math.sin(t * 3); });
      legs[0].rotation.x = Math.sin(t) * (moving ? 0.8 : 0); legs[1].rotation.x = -Math.sin(t) * (moving ? 0.8 : 0);
    },
  };
}

function fox() {
  const { group, meshes, add, pivot } = ctx();
  const orange = ['#e8883a', '#b05a1c'], white = ['#fff6e4', '#dccaa8'];
  const body = pivot(group, 0, 0.4, 0);
  const side = skin(...orange, { tufts: 1, c: '#8a4210' }), top = skin('#f09a4a', '#c0661e', { tufts: 1, c: '#8a4210', seed: 5 });
  add(body, 0.4, 0.4, 0.88, six(side, side, top, skin(...white), side), 0, 0.2, 0);
  const headP = pivot(body, 0, 0.3, 0.5);
  const face = skin(...orange, {}, both(eyes('#fff3b0', '#241a0a', 6), (g, s) => { blob(g, s * 0.5, s * 0.78, s * 0.28, s * 0.2, '#fff6e4'); blob(g, s * 0.5, s * 0.68, 5, 4, '#2a1a10'); mouth(0.95, 0.1)(g, s); }));
  add(headP, 0.4, 0.34, 0.36, six(side, face, top, skin(...white)), 0, 0, 0);
  add(headP, 0.2, 0.16, 0.22, six(skin(...orange), skin(...white, {}, (g, s) => { blob(g, s / 2, s * 0.45, 7, 6, '#2a1a10'); }), skin(...orange), skin(...white)), 0, -0.06, 0.28);
  const ears = [-1, 1].map((k) => { const e = add(headP, 0.14, 0.24, 0.08, one(skin('#e8883a', '#b05a1c', {}, (g, s) => { g.fillStyle = '#2a1a10'; g.fillRect(s * 0.3, s * 0.4, s * 0.4, s * 0.55); })), k * 0.14, 0.28, -0.04); e.rotation.z = k * -0.15; return e; });
  // the bushy tail, with its lantern at the tip
  const tail = pivot(body, 0, 0.3, -0.44);
  add(tail, 0.22, 0.22, 0.6, six(skin(...orange, { tufts: 1, c: '#8a4210' }), skin(...orange), skin('#f09a4a', '#c0661e', { tufts: 1, c: '#8a4210' })), 0, 0.02, -0.3).rotation.x = 0.3;
  const lantern = glow(0xffe36a);
  add(tail, 0.2, 0.2, 0.2, lantern, 0, 0.18, -0.64);
  add(tail, 0.26, 0.04, 0.26, one(skin('#4a4458', '#26222f')), 0, 0.3, -0.64);
  add(tail, 0.26, 0.04, 0.26, one(skin('#4a4458', '#26222f')), 0, 0.06, -0.64);
  const leg = (sx, sz) => { const p = pivot(group, sx * 0.14, 0.4, sz * 0.3); add(p, 0.14, 0.4, 0.14, six(skin('#2a1e1a', '#14100e'), skin('#e8883a', '#b05a1c'), skin('#2a1e1a', '#14100e'), skin('#14100e', '#0a0806')), 0, -0.2, 0); return p; };
  const legs = [leg(-1, 1), leg(1, 1), leg(-1, -1), leg(1, -1)];
  return {
    group, meshes, head: headP, legs, armL: null, armR: null,
    update(t, moving) { tail.rotation.y = Math.sin(t * (moving ? 1.6 : 0.6)) * 0.35; tail.rotation.x = -0.1 + Math.sin(t * 0.8) * 0.06; ears.forEach((e, i) => { e.rotation.x = Math.sin(t * 0.5 + i * 2) * 0.08; }); },
  };
}

function skywhale() {
  const { group, meshes, add, pivot } = ctx();
  const blue = ['#7aa0c8', '#46688e'], belly = ['#f4efe4', '#cfc6b4'];
  const body = pivot(group, 0, 1.3, 0);
  const side = skin(...blue, { spots: 6, c: '#34547a', l: 'rgba(255,255,255,.3)' }), top = skin('#8ab0d8', '#4e729c', { spots: 5, c: '#34547a', seed: 3 });
  const front = skin(...blue, {}, both(eyes('#fff', '#1a1410', 7), mouth(0.82, 0.3)));
  add(body, 1.5, 1.2, 2.0, six(side, front, top, skin(...belly, { stripes: 1, c: '#b8ae9a' }), side), 0, 0, 0.9);
  add(body, 1.2, 0.9, 1.6, six(side, side, top, skin(...belly), side), 0, -0.05, -0.9);
  const tail = pivot(body, 0, 0, -1.7);
  add(tail, 0.6, 0.5, 1.0, one(side), 0, 0, -0.4);
  const fluke = pivot(tail, 0, 0, -0.9);
  add(fluke, 2.0, 0.12, 0.7, six(skin(...blue), skin(...blue), top, skin(...belly)), 0, 0, -0.2);
  const fins = [-1, 1].map((k) => { const f = pivot(body, k * 0.78, -0.35, 0.9); add(f, 0.8, 0.1, 0.5, one(skin(...blue, { spots: 2, c: '#34547a' })), k * 0.4, 0, 0); return f; });
  return {
    group, meshes, head: body, legs: [], armL: null, armR: null,
    update(t) { body.position.y = 1.3 + Math.sin(t * 0.25) * 0.15; tail.rotation.x = Math.sin(t * 0.5) * 0.12; fluke.rotation.x = Math.sin(t * 0.5 - 0.6) * 0.2; fins.forEach((f, i) => { f.rotation.z = (i ? -1 : 1) * Math.sin(t * 0.5) * 0.25; }); },
  };
}

const BUILDERS = { hopper, crawler, wisp, golem, imp, cloudling, thumper, clockhen, fox, skywhale };
// Builds a creature: kind is one of CREATURE_KINDS; variant 'rosy' makes the pink Thumper.
export function buildCreature2(kind, variant) {
  return BUILDERS[kind](variant);
}
// How tall each creature stands, for hit tests and the preview (blocks)
export const CREATURE_HEIGHT = { hopper: 0.95, crawler: 0.9, wisp: 1.7, golem: 2.2, imp: 1.1, cloudling: 1.3, thumper: 1.0, clockhen: 0.9, fox: 0.95, skywhale: 2.6 };
