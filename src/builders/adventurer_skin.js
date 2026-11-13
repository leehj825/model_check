// The adventurer's painted body (from the game Claymation): an adventurer in an olive jacket over a red plaid shirt, with leather straps, brass buckles,
// patched brown trousers and strapped boots. Every face of every part is a small picture with its own dark outline, soft
// shading and a bright edge on the top and left, so the body needs no outline geometry.
import { SETS } from '../../data/skins/sets.js';
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

const INK = '#2a1a10';
const P = {
  jacket: ['#5f8a3e', '#3d5f2b'], jacketDark: '#2f4a22', plaid: ['#c0282c', '#7d1519'], trousers: ['#8a6a3f', '#5e4526'],
  leather: ['#9a6531', '#5f3b1c'], leatherDark: '#3d2410', brass: ['#f0c24a', '#b88a1c'], skin: ['#f0b98a', '#cf9066'], boot: ['#7a4c2a', '#4a2d17'],
  tan: ['#d2b078', '#a8854a'], hair: ['#5a3a26', '#33200f'],
};

function canvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if ('sRGBEncoding' in THREE) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}

// A face of a part: a diagonal gradient, a bright top-left edge, a dark bottom-right edge and a dark outline.
function panel(g, s, [c1, c2], edge = true) {
  const gr = g.createLinearGradient(0, 0, s, s);
  gr.addColorStop(0, c1);
  gr.addColorStop(1, c2);
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  if (edge) {
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.fillRect(3, 3, s - 6, 4);
    g.fillRect(3, 3, 4, s - 6);
    g.fillStyle = 'rgba(0,0,0,.22)';
    g.fillRect(3, s - 8, s - 6, 5);
    g.fillRect(s - 8, 3, 5, s - 6);
  }
}
function outline(g, s) {
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.strokeRect(2, 2, s - 4, s - 4);
}
function stitch(g, x0, y0, x1, y1, col = 'rgba(255,240,200,.55)') {
  g.save();
  g.strokeStyle = col;
  g.lineWidth = 1.5;
  g.setLineDash([4, 3]);
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  g.restore();
}
function patch(g, x, y, w, h, [c1, c2]) {
  g.fillStyle = c1;
  g.fillRect(x, y, w, h);
  g.fillStyle = c2;
  g.fillRect(x, y + h - 3, w, 3);
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
  stitch(g, x + 3, y + 3, x + w - 3, y + 3);
}
function buckle(g, x, y, w, h) {
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, P.brass[0]);
  gr.addColorStop(1, P.brass[1]);
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
  g.fillStyle = P.leatherDark;
  g.fillRect(x + w * 0.3, y + h * 0.3, w * 0.4, h * 0.4);
}
function wear(g, s, n, seed) {
  // a few scuffs and rips, so the clothes look lived in
  let r = seed;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  g.strokeStyle = 'rgba(30,20,10,.35)';
  g.lineWidth = 1.5;
  for (let i = 0; i < n; i++) {
    const x = 8 + rnd() * (s - 16), y = 8 + rnd() * (s - 16);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 3 + rnd() * 5, y + 2 + rnd() * 5);
    g.stroke();
  }
}

const jacketFlat = (seed) => canvas(64, (g, s) => { panel(g, s, P.jacket); wear(g, s, 5, seed); stitch(g, 32, 6, 32, s - 6); outline(g, s); });
const torsoFront = () => canvas(64, (g, s) => {
  panel(g, s, P.jacket);
  // the open jacket shows the red plaid shirt
  g.fillStyle = P.plaid[0];
  g.beginPath(); g.moveTo(22, 3); g.lineTo(42, 3); g.lineTo(38, 44); g.lineTo(26, 44); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
  for (let x = 24; x < 42; x += 5) { g.beginPath(); g.moveTo(x, 3); g.lineTo(x - 1, 44); g.stroke(); }
  for (let y = 8; y < 44; y += 6) { g.beginPath(); g.moveTo(22, y); g.lineTo(42, y); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(22, 3); g.lineTo(26, 44); g.moveTo(42, 3); g.lineTo(38, 44); g.stroke();
  // pockets with flaps
  for (const x of [5, 41]) { patch(g, x, 26, 18, 14, P.jacket); g.fillStyle = P.jacketDark; g.fillRect(x + 1, 27, 16, 5); }
  // the strap across the chest, with a buckle
  g.save(); g.translate(0, 0); g.rotate(0); g.fillStyle = P.leather[0]; g.beginPath(); g.moveTo(4, 3); g.lineTo(14, 3); g.lineTo(60, 40); g.lineTo(50, 46); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); g.restore();
  buckle(g, 28, 17, 10, 8);
  // the belt and its buckle
  g.fillStyle = P.leather[1]; g.fillRect(2, 48, s - 4, 11); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(2, 48, s - 4, 11);
  buckle(g, 25, 48, 14, 11);
  wear(g, s, 4, 11);
  outline(g, s);
});
const torsoBack = () => canvas(64, (g, s) => {
  panel(g, s, P.jacket);
  for (const x of [12, 44]) { g.fillStyle = P.leather[0]; g.fillRect(x, 3, 8, 50); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(x, 3, 8, 50); stitch(g, x + 4, 6, x + 4, 50); }
  g.fillStyle = P.leather[1]; g.fillRect(2, 48, s - 4, 11); g.strokeStyle = INK; g.strokeRect(2, 48, s - 4, 11);
  outline(g, s);
});
const sleeve = () => canvas(64, (g, s) => {
  panel(g, s, P.jacket);
  stitch(g, 8, 6, 8, 40); stitch(g, 56, 6, 56, 40);
  patch(g, 14, 12, 30, 18, P.tan); // an elbow patch
  g.fillStyle = P.tan[0]; g.fillRect(2, 44, s - 4, 16); g.fillStyle = P.tan[1]; g.fillRect(2, 54, s - 4, 6); // the rolled cuff
  g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(2, 44, s - 4, 16);
  wear(g, s, 5, 23);
  outline(g, s);
});
const bracer = () => canvas(64, (g, s) => {
  panel(g, s, P.leather);
  for (const y of [10, 32, 52]) { g.fillStyle = P.leather[1]; g.fillRect(2, y, s - 4, 8); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(2, y, s - 4, 8); }
  buckle(g, 24, 29, 14, 14);
  outline(g, s);
});
const glove = () => canvas(64, (g, s) => {
  panel(g, s, P.skin);
  g.fillStyle = P.leather[0]; g.fillRect(2, 2, s - 4, 24); g.fillStyle = P.leather[1]; g.fillRect(2, 20, s - 4, 6);
  g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(2, 2, s - 4, 24);
  for (const x of [22, 42]) { g.strokeStyle = 'rgba(80,40,20,.55)'; g.beginPath(); g.moveTo(x, 34); g.lineTo(x, 58); g.stroke(); }
  outline(g, s);
});
const trousers = (seed, kneePatch) => canvas(64, (g, s) => {
  panel(g, s, P.trousers);
  stitch(g, 32, 4, 32, s - 4);
  if (kneePatch) patch(g, 16, 22, 32, 22, P.leather);
  wear(g, s, 6, seed);
  outline(g, s);
});
const shin = () => canvas(64, (g, s) => {
  panel(g, s, P.trousers);
  g.fillStyle = P.leather[0]; g.fillRect(2, 4, s - 4, 14); g.fillStyle = P.leather[1]; g.fillRect(2, 13, s - 4, 5); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(2, 4, s - 4, 14);
  buckle(g, 40, 6, 12, 10);
  g.fillStyle = P.leather[0]; g.fillRect(2, 38, s - 4, 16); g.fillStyle = P.leather[1]; g.fillRect(2, 48, s - 4, 6); g.strokeRect(2, 38, s - 4, 16);
  outline(g, s);
});
const boot = (toe) => canvas(64, (g, s) => {
  panel(g, s, P.boot);
  if (toe) { g.fillStyle = '#a9a39a'; g.fillRect(6, 38, s - 12, 18); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(6, 38, s - 12, 18); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(8, 40, s - 16, 4); }
  g.fillStyle = P.leather[0]; g.fillRect(2, 14, s - 4, 10); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(2, 14, s - 4, 10);
  wear(g, s, 4, 31);
  outline(g, s);
});
const flatMat = (t) => new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.18 });
const six = (side, top, bottom, front, back) => [side, side, top, bottom, front, back].map(flatMat);

// Materials for each kind of part. Arrays are the six faces of a box: +x, -x, +y, -y, +z (front), -z (back).
export function bodyMaterials() {
  const j = jacketFlat(3);
  const t = trousers(5, true);
  const t2 = trousers(9, false);
  return {
    pelvis: six(t2, t2, t2, t2, t2, t2),
    torso: six(jacketFlat(7), j, j, torsoFront(), torsoBack()),
    sleeve: Array(6).fill(0).map(() => flatMat(sleeve())),
    arm: Array(6).fill(0).map(() => flatMat(bracer())),
    hand: Array(6).fill(0).map(() => flatMat(glove())),
    thigh: Array(6).fill(0).map(() => flatMat(t)),
    shin: Array(6).fill(0).map(() => flatMat(shin())),
    boot: Array(6).fill(0).map(() => flatMat(boot(true))),
    pack: Array(6).fill(0).map(() => flatMat(canvas(64, (g, s) => { panel(g, s, P.leather); g.fillStyle = P.leather[1]; g.fillRect(2, 8, s - 4, 14); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(2, 8, s - 4, 14); buckle(g, 26, 14, 12, 14); wear(g, s, 5, 41); outline(g, s); }))),
    roll: Array(6).fill(0).map(() => flatMat(canvas(64, (g, s) => { panel(g, s, P.tan); g.strokeStyle = 'rgba(80,50,20,.5)'; g.lineWidth = 3; for (let y = 8; y < s; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); } g.fillStyle = P.leather[0]; g.fillRect(8, 0, 6, s); g.fillRect(s - 14, 0, 6, s); outline(g, s); }))),
  };
}

// The head: the sheet's head map (data/skins/source/skin_sheet.jpg): the banded leather helmet with the face on
// the front. The back of the helmet is the same as its sides.
let headLoader = null;
const headTex = (name) => {
  headLoader = headLoader || new THREE.TextureLoader();
  const t = headLoader.load('data:image/jpeg;base64,' + SETS.adventurer[name]);
  if ('sRGBEncoding' in THREE) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
};
export function headMaterials() {
  return ['head_left', 'head_right', 'head_top', 'head_bottom', 'head_front', 'head_left'].map((n) => flatMat(headTex(n)));
}
