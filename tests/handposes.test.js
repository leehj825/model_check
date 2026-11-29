import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

vm.runInThisContext(fs.readFileSync(new URL('../vendor/three.min.js', import.meta.url), 'utf8'));
const { HAND_POSES, hasFingers, applyHand } = await import('../src/handposes.js');
const { FINGERS } = await import('../src/rig.js');
const T = globalThis.THREE;

// a rig with the finger joints only (what the poses touch)
const rig = { j: {} };
for (const s of ['L', 'R']) for (const f of FINGERS) for (let k = 1; k <= 3; k++) rig.j[f + s + k] = new T.Object3D();
const angle = (b) => 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w)));

test('a rig with the finger joints is recognised, and one without them is left alone', () => {
  assert.ok(hasFingers(rig, 'L') && hasFingers(rig, 'R'));
  assert.ok(!hasFingers({ j: {} }, 'L'));
});

test('the poses close the fingers toward the palm, the left hand the mirror of the right', () => {
  applyHand(rig, 'L', 'fist'); applyHand(rig, 'R', 'fist');
  const l = rig.j.indexL1.quaternion, r = rig.j.indexR1.quaternion;
  assert.ok(l.z < -0.3 && r.z > 0.3 && Math.abs(l.z + r.z) < 1e-9);
  assert.ok(angle(rig.j.indexL1) > 1 && angle(rig.j.pinkyR2) > 1);
});

test('open and null leave every finger at rest, and a pose can be scaled', () => {
  applyHand(rig, 'L', 'open');
  for (const f of FINGERS) for (let k = 1; k <= 3; k++) assert.ok(angle(rig.j[f + 'L' + k]) < 1e-9);
  applyHand(rig, 'R', 'fist'); applyHand(rig, 'R', null);
  assert.ok(angle(rig.j.indexR1) < 1e-9);
  applyHand(rig, 'L', 'fist', 1); const full = angle(rig.j.middleL2);
  applyHand(rig, 'L', 'fist', 0.5); assert.ok(Math.abs(angle(rig.j.middleL2) - full / 2) < 1e-6);
});

test('each named pose has a curl for every finger, between 0 and 1', () => {
  assert.ok(Object.keys(HAND_POSES).length >= 8);
  for (const [name, p] of Object.entries(HAND_POSES)) for (const f of FINGERS) assert.ok(p.curl[f] >= 0 && p.curl[f] <= 1, `${name}/${f}`);
});

test('pointing leaves the index finger out and curls the others', () => {
  applyHand(rig, 'R', 'point');
  assert.ok(angle(rig.j.indexR1) < 1e-9 && angle(rig.j.middleR1) > 1 && angle(rig.j.ringR1) > 1);
});
