import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { BONES, PARENT } from '../src/rig.js';

// the builders take three.js as a global (as the viewer loads it)
vm.runInThisContext(fs.readFileSync(new URL('../vendor/three.min.js', import.meta.url), 'utf8'));
const { buildSmashTownHero, LOOK } = await import('../src/builders/smashtown.js');

test('the Smash Town hero has the 15 rig joints, with the right parents and Left = +x', () => {
  const rig = buildSmashTownHero();
  for (const b of BONES) assert.ok(rig.j[b], 'missing joint ' + b);
  for (const b of BONES.slice(1)) assert.equal(rig.j[b].parent, rig.j[PARENT[b]], `${b} should hang from ${PARENT[b]}`);
  rig.root.updateMatrixWorld(true);
  const at = (b) => new globalThis.THREE.Vector3().setFromMatrixPosition(rig.j[b].matrixWorld);
  assert.ok(at('shL').x > 0 && at('shR').x < 0 && at('hipL').x > 0 && at('hipR').x < 0);
  assert.ok(Math.abs(rig.hipsRest - 0.94) < 1e-9);
});

test("it has the Stranger's build (about 2 m with the hair) with its feet on the ground", () => {
  const rig = buildSmashTownHero();
  rig.root.updateMatrixWorld(true);
  const box = new globalThis.THREE.Box3().setFromObject(rig.root);
  assert.ok(Math.abs(box.min.y) < 0.03, 'feet at ' + box.min.y);
  assert.ok(box.max.y > 1.95 && box.max.y < 2.1, 'height ' + box.max.y);
});

test('it is dressed in the game look, and the colours can be changed', () => {
  const cols = (rig) => { const s = new Set(); rig.root.traverse((o) => { if (o.isMesh) s.add(o.material.color.getHex()); }); return s; };
  const c = cols(buildSmashTownHero());
  for (const k of ['shirt', 'pants', 'skin', 'shoe', 'hair']) assert.ok(c.has(LOOK[k]), k);
  const green = cols(buildSmashTownHero({ shirt: 0x2fb87a }));
  assert.ok(green.has(0x2fb87a) && !green.has(LOOK.shirt));
});

test('it is registered as a builder and a preset (the builders index needs a browser, so the sources are read)', () => {
  const idx = fs.readFileSync(new URL('../src/builders/index.js', import.meta.url), 'utf8');
  const fig = fs.readFileSync(new URL('../src/figure.js', import.meta.url), 'utf8');
  assert.match(idx, /BUILDERS\.smashtown = \{ build: \(\) => buildSmashTownHero\(\), deform: true/);
  assert.match(fig, /PRESETS\.smashtown = \{[^}]*builder: 'smashtown'/);
});

test('the sliders resize it: a longer chest lifts the head, longer thighs lower the knees, a wider chest is wider, and the joints move with the body', async () => {
  const { deformRig } = await import('../src/builders/deform.js');
  const T = globalThis.THREE;
  const fresh = () => {   // what index.js's finish() does: world joint positions and the top of the head
    const rig = buildSmashTownHero();
    rig.root.updateMatrixWorld(true);
    rig.joints = {};
    for (const b of BONES) { const v = new T.Vector3(); rig.j[b].getWorldPosition(v); rig.joints[b] = [v.x, v.y, v.z]; }
    rig.headTop = new T.Box3().setFromObject(rig.root).max.y;
    return rig;
  };
  const base = fresh();
  const tall = deformRig(fresh(), { chest: { length: 1.2 } });
  assert.ok(tall.headTop > base.headTop, `${tall.headTop} vs ${base.headTop}`);
  assert.ok(tall.joints.head[1] > base.joints.head[1] + 0.05, 'the head joint moved up with the chest');
  const legs = deformRig(fresh(), { thighL: { length: 1.5 }, thighR: { length: 1.5 } });
  assert.ok(legs.joints.kneeL[1] < base.joints.kneeL[1] - 0.1, 'the knees moved down with the thighs');
  // thicker upper arms: the upper-arm box of the left side is wider (measured on its own mesh)
  const armBox = (r) => { const b = new T.Box3(); r.j.shL.children.filter((o) => o.isMesh).forEach((m) => { m.updateMatrixWorld(true); b.expandByObject(m); }); return b.max.x - b.min.x; };
  const thick = deformRig(fresh(), { upperArmL: { width: 2 }, upperArmR: { width: 2 } });
  assert.ok(armBox(thick) > armBox(base) + 0.05, `${armBox(thick)} vs ${armBox(base)}`);
});

test('the Smash Town player is a .cmf file: a skinned, textured mesh on the 15 rig joints and the fingers, about 1.8 m tall', async () => {
  const { decodeCmf } = await import('../src/cmf.js');
  const buf = fs.readFileSync(new URL('../data/characters/smashtown_player.cmf', import.meta.url));
  const m = decodeCmf(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.equal(m.name, 'Smash Town player');
  assert.ok(m.nv > 1000 && m.nt > 1000);
  for (const b of BONES) assert.ok(m.joints[b], 'joint ' + b);
  assert.ok(m.bones.length >= 15);
  let lo = Infinity; for (let i = 1; i < m.position.length; i += 3) lo = Math.min(lo, m.position[i]);
  assert.ok(Math.abs(lo) < 0.05, 'feet at ' + lo);
  assert.ok(Math.abs(m.headTop - 1.8) < 0.05, 'head top ' + m.headTop);
});
