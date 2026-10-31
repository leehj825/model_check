// The Nexus Stranger, ported from Nexus js/characters.js (skeleton, limbs, face, belt and the Stranger itself), so the
// geometry is the game's. Only the proportions are parameters (buildStranger's `over`); everything else is the original code.
// Ported as-is apart from that: the Chars wrapper is gone and the functions are plain module-level code.
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0.1, flatShading: true }, o));
  const lit = (c, k = 1.4) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: k, roughness: 0.4, flatShading: true });
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = false; parent.add(o); return o; };
  const joint = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const tb = (w0, w1, h, d0, d1) => {
    const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; p.setXYZ(i, p.getX(i) * (top ? w0 : w1), p.getY(i) * h, p.getZ(i) * (top ? d0 : d1)); }
    g.computeVertexNormals(); return g;
  };
  const dark = std(0x0d0f14, { roughness: 0.5 }), white = std(0xe6ecef, { roughness: 0.4 });
  const seg = (parent, len, r0, r1, m) => { if (m) add(parent, new THREE.CylinderGeometry(r0, r1, len, 6), m, 0, -len / 2, 0); return joint(parent, 0, -len, 0); };

  function skeleton(p) {
    const root = new THREE.Group();
    const hips = joint(root, 0, p.thigh + p.shin, 0);
    const torso = joint(hips, 0, 0.1, 0);
    const head = joint(torso, 0, p.torsoH, 0);
    const c = { root, hips, torso, head, j: {} };
    c.j.torso = torso; c.j.head = head; c.hipsRest = p.thigh + p.shin;   // the mocap clips write these joints
    head.scale.setScalar(p.headS || 1.1);                                   // the reference crew has big, readable heads
    for (const side of [-1, 1]) {
      const k = side > 0 ? 'L' : 'R';
      c.j['hip' + k] = joint(hips, side * (p.hipW || 0.12), 0, 0);
      c.j['knee' + k] = seg(c.j['hip' + k], p.thigh, p.legR, p.legR * 0.85, null);
      c.j['ank' + k] = seg(c.j['knee' + k], p.shin, p.legR * 0.85, p.legR * 0.7, null);
      c.j['sh' + k] = joint(torso, side * p.shoulderW, p.torsoH - 0.1, 0);
      c.j['el' + k] = seg(c.j['sh' + k], 0.34, p.armR, p.armR * 0.85, null);
      c.j['wr' + k] = seg(c.j['el' + k], 0.32, p.armR * 0.85, p.armR * 0.7, null);
    }
    return c;
  }

  function limbs(c, p, m) {
    const sole = m.sole || dark, hand = m.hand || m.skin, cuff = m.cuff || m.sleeve, r = p.legR, a = p.armR, bh = p.bootH || 0.17;
    for (const k of ['L', 'R']) {
      add(c.j['hip' + k], tb(r * 2.3, r * 1.95, p.thigh, r * 2.3, r * 2.0), m.pants, 0, -p.thigh / 2, 0);
      add(c.j['knee' + k], tb(r * 1.95, r * 1.6, p.shin, r * 2.0, r * 1.7), m.pants, 0, -p.shin / 2, 0);
      add(c.j['knee' + k], box(r * 1.9, r * 1.6, r * 2.0), m.pants, 0, 0, 0);                                                 // the knee
      add(c.j['ank' + k], tb(r * 1.85, r * 1.9, bh, r * 1.95, r * 2.0), m.shoes, 0, bh / 2 - 0.04, 0);                         // boot shaft
      add(c.j['ank' + k], tb(0.14, 0.16, 0.09, 0.2, 0.28), m.shoes, 0, -0.045, 0.065);                                         // boot body, toe-heavy
      add(c.j['ank' + k], box(0.17, 0.035, 0.31), sole, 0, -0.09, 0.065);                                                      // sole
      add(c.j['sh' + k], box(a * 2.3, a * 2.1, a * 2.3), m.sleeve, 0, -0.01, 0);                                              // shoulder
      add(c.j['sh' + k], tb(a * 2.1, a * 1.8, 0.34, a * 2.1, a * 1.8), m.sleeve, 0, -0.17, 0);
      add(c.j['el' + k], tb(a * 1.8, a * 1.5, 0.32, a * 1.8, a * 1.5), m.sleeve, 0, -0.16, 0);
      add(c.j['el' + k], box(a * 1.75, a * 1.6, a * 1.75), m.sleeve, 0, 0, 0);                                                 // the elbow
      add(c.j['wr' + k], box(a * 1.65, 0.05, a * 1.65), cuff, 0, 0.015, 0);                                                    // cuff
      add(c.j['wr' + k], box(a * 1.7, 0.11, a * 1.45), hand, 0, -0.06, 0);                                                     // the hand
      add(c.j['wr' + k], box(a * 0.55, 0.07, a * 0.7), hand, (k === 'L' ? -1 : 1) * a * 0.95, -0.045, a * 0.35);               // thumb
    }
  }

  function face(head, m, o = {}) {
    const w = o.w || 0.28, d = o.d || 0.27, z = d / 2;
    add(head, box(0.11, 0.12, 0.11), m.skin, 0, 0.0, 0);                                                                  // neck
    add(head, tb(w, w * 0.8, 0.3, d, d * 0.9), m.skin, 0, 0.16, 0);                                                      // skull, narrowing to the jaw
    add(head, box(0.04, 0.055, 0.045), m.skin, 0, 0.125, z + 0.012);                                                     // nose
    for (const s of [-1, 1]) {
      add(head, box(0.03, 0.065, 0.045), m.skin, s * (w * 0.5 + 0.008), 0.155, 0);                                       // ears
      if (o.simple) { add(head, box(0.034, 0.03, 0.012), o.eye || dark, s * 0.06, 0.168, z + 0.003); continue; }            // plain dark eyes
      add(head, box(0.052, 0.03, 0.012), white, s * 0.065, 0.178, z + 0.002);                                            // eye white
      add(head, box(0.028, 0.03, 0.012), o.eye || dark, s * 0.065 + (o.look || 0) * 0.01, 0.178, z + 0.008);             // iris
      add(head, box(0.07, o.browH || 0.016, 0.016), o.brow || m.hair, s * 0.066, 0.215, z + 0.004).rotation.z = s * -0.12 * (o.angry || 1);   // brow
    }
    add(head, box(o.simple ? 0.05 : 0.07, 0.012, 0.012), std(0x8a4a48, { roughness: 0.6 }), 0, 0.07, z + 0.002);                           // mouth
  }

  function belt(torso, m, w, d, y = 0.0) {
    add(torso, box(w, 0.06, d), m.belt || dark, 0, y, 0);
    add(torso, box(0.07, 0.05, 0.015), m.buckle || m.trim || white, 0, y, d / 2 + 0.003);
  }

  function pouch(parent, m, x, y, z, s = 1) { add(parent, box(0.07 * s, 0.09 * s, 0.05 * s), m, x, y, z); }

  export function buildStranger(over = {}) {
    const p = { thigh: 0.42, shin: 0.42, shoulderW: 0.2, torsoH: 0.6, armR: 0.06, legR: 0.075, hipW: 0.1, headS: 1.12, ...over };
    const m = {
      skin: std(0xd8b498, { roughness: 0.6 }), hair: std(0x3a2a22), coat: std(0x3e6068, { roughness: 0.6 }), coatB: std(0x2f4a52),
      zip: std(0xb8a888), strap: std(0xc0709a), pants: std(0x36494e), shoes: std(0x1e2224), sleeve: std(0x3e6068), cuff: std(0x2f4a52),
      hand: std(0xd8d4cc), cap: std(0xb09a7c, { roughness: 0.8 }), band: std(0x5a4c72), visor: lit(0x4ff0ff, 1.1), belt: std(0x1e2224),
    };
    const c = skeleton(p); limbs(c, p, m);
    c.kind = 'stand'; c.seed = 3.7;
    const T = c.torso;
    add(T, tb(0.34, 0.29, 0.56, 0.21, 0.19), m.coat, 0, 0.29, 0);
    add(T, box(0.035, 0.54, 0.012), m.zip, 0, 0.29, 0.103);                                                  // the zip stripe
    add(T, tb(0.29, 0.31, 0.18, 0.2, 0.21), m.coatB, 0, -0.06, 0);                                           // jacket hem
    belt(T, m, 0.3, 0.215, 0.03);
    add(T, tb(0.18, 0.22, 0.08, 0.17, 0.2), m.coatB, 0, 0.6, 0);                                             // collar
    add(T, box(0.06, 0.04, 0.24), m.strap, 0.1, 0.57, -0.01);                                                // backpack strap over the shoulder
    add(T, box(0.06, 0.4, 0.015), m.strap, 0.1, 0.38, 0.105);
    add(T, box(0.24, 0.32, 0.1), m.coatB, 0, 0.34, -0.15);                                                    // the pack
    const H = c.head;
    face(H, m, { w: 0.25, d: 0.25, eye: dark, simple: true });
    add(H, tb(0.26, 0.27, 0.12, 0.26, 0.27), m.cap, 0, 0.33, -0.005);                                        // the beanie
    add(H, box(0.27, 0.035, 0.27), m.band, 0, 0.255, 0.0);                                                  // its band
    add(H, box(0.265, 0.05, 0.03), m.visor, 0, 0.19, 0.125);                                                 // the visor over the eyes
    for (const s of [-1, 1]) add(H, box(0.025, 0.05, 0.2), m.visor, s * 0.13, 0.19, 0.03);
    add(H, box(0.26, 0.1, 0.04), m.hair, 0, 0.2, -0.115);
    return c;
  }

// Proportions from the viewer's size sliders (factors, all 1 by default), in the Stranger's own parameters
export function strangerParams(f) {
  return {
    thigh: 0.42 * f('thigh', 'length'), shin: 0.42 * f('shin', 'length'), legR: 0.075 * f('thigh', 'width'),
    torsoH: 0.6 * f('chest', 'length'), shoulderW: 0.2 * f('shoulder', 'length'), armR: 0.06 * f('upperArm', 'width'),
    hipW: 0.1 * f('pelvis', 'width'), headS: 1.12 * f('head', 'width'),
  };
}
