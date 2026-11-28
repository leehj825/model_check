// The Smash Town hero: an ordinary young person in a hoodie, jeans and sneakers, built in code in the manner of the Nexus Stranger
// (src/builders/stranger.js): the same human proportions and the same kind of parts (tapered torso that narrows to the waist, shoulder
// caps, sleeves with knees and elbows that bend, a face with eyes, brows, nose, ears and mouth, hands with a thumb, shoes with soles).
// Hung from the same 15 joints as every rig here, Left = +x, feet on the ground, facing +Z, so the clips and the size sliders work on it.
// Its game counterpart is the plain box figure in Smash Town's characters.ts; this one has the detail of a person.
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

// The hero's colours (the game's start look: red hoodie, jeans, white sneakers, dark hair)
export const LOOK = { shirt: 0xd93636, pants: 0x2a4a8a, skin: 0xe0ac69, shoe: 0xffffff, hair: 0x2a1a10 };

const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0.05, flatShading: true }, o));
const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
const joint = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// a box that is w0 by d0 at the top and w1 by d1 at the bottom
const tb = (w0, w1, h, d0, d1) => {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; p.setXYZ(i, p.getX(i) * (top ? w0 : w1), p.getY(i) * h, p.getZ(i) * (top ? d0 : d1)); }
  g.computeVertexNormals(); return g;
};
// a colour a little darker or lighter
const shade = (c, k) => { const o = new THREE.Color(c); o.multiplyScalar(k); return o.getHex(); };

// Proportions (metres): exactly the Stranger's (stranger.js), so the two stand side by side as the same build: 0.42 thigh, 0.42 shin, 0.6 chest,
// 0.2 to the shoulder, 0.1 to the hip, a head scaled 1.12. The ankle joint sits a hand's width above the floor so the sole rests on it.
const P = { thigh: 0.42, shin: 0.42, ankle: 0.1, torsoH: 0.6, shoulderW: 0.2, armR: 0.06, legR: 0.075, hipW: 0.1, headS: 1.12 };

function skeleton() {
  const root = new THREE.Group();
  const hips = joint(root, 0, P.thigh + P.shin + P.ankle, 0);   // the ankle joint is a hand's width above the floor (the sole hangs below it)
  const torso = joint(hips, 0, 0.1, 0);
  const head = joint(torso, 0, P.torsoH, 0);
  const c = { root, hips, torso, head, j: { hips, torso, head }, hipsRest: P.thigh + P.shin + P.ankle };
  head.scale.setScalar(P.headS);
  for (const side of [-1, 1]) {
    const k = side > 0 ? 'L' : 'R';
    c.j['hip' + k] = joint(hips, side * P.hipW, 0, 0);
    c.j['knee' + k] = joint(c.j['hip' + k], 0, -P.thigh, 0);
    c.j['ank' + k] = joint(c.j['knee' + k], 0, -P.shin, 0);
    c.j['sh' + k] = joint(torso, side * P.shoulderW, P.torsoH - 0.1, 0);
    c.j['el' + k] = joint(c.j['sh' + k], 0, -0.33, 0);
    c.j['wr' + k] = joint(c.j['el' + k], 0, -0.3, 0);
  }
  return c;
}

// The legs (jeans), the shoes and the arms (hoodie sleeves, hands)
function limbs(c, m) {
  const r = P.legR, a = P.armR;
  for (const k of ['L', 'R']) {
    const out = k === 'L' ? 1 : -1;
    add(c.j['hip' + k], tb(r * 2.3, r * 1.95, P.thigh, r * 2.3, r * 2.0), m.jeans, 0, -P.thigh / 2, 0);                  // thigh
    add(c.j['knee' + k], tb(r * 1.95, r * 1.6, P.shin, r * 2.0, r * 1.7), m.jeans, 0, -P.shin / 2, 0);                   // shin
    add(c.j['knee' + k], box(r * 1.9, r * 1.5, r * 2.0), m.jeans, 0, 0, 0);                                              // the knee
    add(c.j['knee' + k], box(r * 1.5, r * 0.5, 0.012), m.jeansLight, 0, 0.0, r * 1.02);                                  // worn patch at the knee
    add(c.j['hip' + k], box(0.012, P.thigh * 0.85, r * 0.5), m.jeansDark, out * r * 1.1, -P.thigh / 2, 0);               // outer seam
    add(c.j['ank' + k], tb(r * 1.65, r * 1.75, 0.07, r * 1.7, r * 1.8), m.jeans, 0, 0.1, 0);                             // hem, turned up
    add(c.j['ank' + k], tb(0.1, 0.1, 0.07, 0.11, 0.12), m.shoe, 0, 0.0, 0);                                              // ankle of the sneaker
    add(c.j['ank' + k], tb(0.13, 0.15, 0.08, 0.2, 0.27), m.shoe, 0, -0.05, 0.06);                                        // sneaker body, toe-heavy
    add(c.j['ank' + k], box(0.13, 0.035, 0.09), m.shoeToe, 0, -0.06, 0.15);                                              // toe cap
    add(c.j['ank' + k], box(0.16, 0.035, 0.3), m.sole, 0, -0.09, 0.06);                                                  // sole
    add(c.j['ank' + k], box(0.012, 0.04, 0.16), m.stripe, out * 0.075, -0.05, 0.04);                                     // side stripe
    add(c.j['sh' + k], box(a * 2.4, a * 2.2, a * 2.4), m.hoodie, 0, -0.01, 0);                                           // shoulder cap
    add(c.j['sh' + k], tb(a * 2.15, a * 1.85, 0.36, a * 2.15, a * 1.85), m.hoodie, 0, -0.18, 0);                         // upper sleeve
    add(c.j['el' + k], tb(a * 1.85, a * 1.5, 0.3, a * 1.85, a * 1.5), m.hoodie, 0, -0.15, 0);                            // forearm sleeve
    add(c.j['el' + k], box(a * 1.8, a * 1.6, a * 1.8), m.hoodie, 0, 0, 0);                                               // the elbow
    add(c.j['wr' + k], box(a * 1.75, 0.06, a * 1.75), m.rib, 0, 0.0, 0);                                                 // ribbed cuff
    add(c.j['wr' + k], box(a * 1.7, 0.11, a * 1.45), m.skin, 0, -0.07, 0);                                               // hand
    add(c.j['wr' + k], box(a * 0.55, 0.07, a * 0.7), m.skin, out * a * 0.95, -0.055, a * 0.35);                          // thumb
  }
}

function face(head, m) {
  const w = 0.25, d = 0.25, z = d / 2;
  add(head, box(0.1, 0.12, 0.1), m.skin, 0, 0.0, 0);                                                                     // neck
  add(head, tb(w, w * 0.8, 0.3, d, d * 0.9), m.skin, 0, 0.16, 0);                                                        // skull, narrowing to the jaw
  add(head, box(0.04, 0.055, 0.045), m.skin, 0, 0.125, z + 0.012);                                                       // nose
  for (const s of [-1, 1]) {
    add(head, box(0.03, 0.065, 0.045), m.skin, s * (w * 0.5 + 0.008), 0.155, 0);                                         // ears
    add(head, box(0.05, 0.03, 0.012), m.white, s * 0.063, 0.172, z + 0.002);                                             // eye white
    add(head, box(0.027, 0.03, 0.012), m.iris, s * 0.063, 0.172, z + 0.008);                                             // iris
    add(head, box(0.07, 0.016, 0.016), m.hair, s * 0.064, 0.21, z + 0.004).rotation.z = s * -0.1;                        // brows
  }
  add(head, box(0.06, 0.012, 0.012), m.mouth, 0, 0.075, z + 0.002);                                                      // mouth
}

function hair(head, m) {
  add(head, tb(0.265, 0.27, 0.09, 0.265, 0.27), m.hair, 0, 0.325, -0.006);                                               // the top
  add(head, box(0.255, 0.2, 0.05), m.hair, 0, 0.215, -0.118);                                                            // the back
  for (const s of [-1, 1]) add(head, box(0.03, 0.1, 0.17), m.hair, s * 0.128, 0.25, -0.03);                              // above the ears
  add(head, box(0.2, 0.04, 0.04), m.hair, -0.03, 0.29, 0.12).rotation.z = 0.12;                                         // a fringe across the forehead
  add(head, box(0.07, 0.035, 0.04), m.hair, 0.09, 0.285, 0.115);
}

function body(c, m) {
  const T = c.torso;
  add(T, tb(0.34, 0.29, 0.56, 0.215, 0.195), m.hoodie, 0, 0.29, 0);                                                      // the hoodie, narrowing to the waist
  add(T, tb(0.29, 0.3, 0.13, 0.2, 0.21), m.rib, 0, -0.07, 0);                                                            // ribbed hem
  add(T, box(0.21, 0.1, 0.035), m.hoodieDark, 0, 0.1, 0.108);                                                            // the kangaroo pocket
  add(T, tb(0.2, 0.24, 0.1, 0.17, 0.2), m.hoodie, 0, 0.6, -0.04);                                                        // the hood, bunched behind the neck
  add(T, tb(0.22, 0.26, 0.05, 0.16, 0.2), m.rib, 0, 0.58, 0.02);                                                         // the collar
  for (const s of [-1, 1]) add(T, box(0.012, 0.15, 0.012), m.white, s * 0.035, 0.5, 0.112);                              // drawstrings
  add(T, tb(0.3, 0.3, 0.1, 0.2, 0.2), m.jeans, 0, -0.1, 0);                                                              // the pelvis, in jeans (inside the hem)
  add(c.hips, tb(0.3, 0.27, 0.2, 0.2, 0.19), m.jeans, 0, -0.02, 0);                                                      // hips and seat
  for (const s of [-1, 1]) add(c.hips, box(0.1, 0.1, 0.012), m.jeansDark, s * 0.075, -0.02, -0.098);                    // back pockets
}

// The hero as a rig for the viewer (root, hips, j, hipsRest). `look` overrides any of the colours (shirt, pants, skin, shoe, hair).
export function buildSmashTownHero(look = {}) {
  const L = { ...LOOK, ...look };
  const m = {
    skin: std(L.skin, { roughness: 0.6 }), hair: std(L.hair), white: std(0xf2f2f2, { roughness: 0.4 }), iris: std(0x2a2118, { roughness: 0.4 }), mouth: std(0x9a4a48, { roughness: 0.6 }),
    hoodie: std(L.shirt), hoodieDark: std(shade(L.shirt, 0.82)), rib: std(shade(L.shirt, 0.7)),
    jeans: std(L.pants), jeansDark: std(shade(L.pants, 0.7)), jeansLight: std(shade(L.pants, 1.35)),
    shoe: std(L.shoe, { roughness: 0.5 }), shoeToe: std(shade(L.shoe, 0.88), { roughness: 0.5 }), sole: std(0xd6d6d6, { roughness: 0.6 }), stripe: std(0x2f6bd6),
  };
  const c = skeleton();
  limbs(c, m);
  body(c, m);
  face(c.head, m);
  hair(c.head, m);
  return { root: c.root, hips: c.hips, j: c.j, hipsRest: c.hipsRest, dispose() { for (const x of Object.values(m)) x.dispose(); } };
}
