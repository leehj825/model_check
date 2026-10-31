import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decode } from '../src/models.js';
import { editLimbs } from '../src/limbs.js';
import { BONES, PARENT } from '../src/rig.js';

const crew = (await import('../data/nexus/models.js')).default;
const ruen = decode(crew, 'ruen');
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('decodes a Nexus character into the expected shapes', () => {
  assert.equal(ruen.pos.length, ruen.nv * 3);
  assert.equal(ruen.index.length, ruen.nt * 3);
  assert.ok(Math.max(...ruen.index) < ruen.nv);
  assert.ok(ruen.skinIndex.every(i => i < BONES.length));
  for (let v = 0; v < ruen.nv; v++) {
    const s = ruen.skinWeight.slice(v * 4, v * 4 + 4).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(s - 1) < 1e-5, `vertex ${v} weights sum to ${s}`);
  }
});

test('all factors at 1 leave the mesh where it was', () => {
  const { pos, joints } = editLimbs(ruen, {});
  let worst = 0;
  for (let i = 0; i < pos.length; i++) worst = Math.max(worst, Math.abs(pos[i] - ruen.pos[i]));
  assert.ok(worst < 1e-4, `largest move ${worst}`);
  for (const b of BONES) assert.deepEqual(joints[b].map(x => +x.toFixed(6)), ruen.joints[b].map(x => +x.toFixed(6)));
});

test('a longer upper arm moves the elbow out by the same factor', () => {
  const { joints } = editLimbs(ruen, { upperArmL: { length: 1.2 } });
  const before = dist(ruen.joints.shL, ruen.joints.elL), after = dist(joints.shL, joints.elL);
  assert.ok(Math.abs(after / before - 1.2) < 1e-3, `ratio ${after / before}`);
});

test('a longer thigh carries the knee and the foot down with it', () => {
  const { joints } = editLimbs(ruen, { thighL: { length: 1.15 } });
  assert.ok(joints.ankL[1] < ruen.joints.ankL[1]);
  assert.ok(Math.abs(dist(joints.hipL, joints.kneeL) / dist(ruen.joints.hipL, ruen.joints.kneeL) - 1.15) < 1e-3);
});

test('a narrower forearm halves the distance of the skin between the elbow and the wrist from the forearm axis', () => {
  const { pos } = editLimbs(ruen, { forearmL: { width: 0.5 } });
  const a = ruen.joints.elL, b = ruen.joints.wrL, ab = dist(a, b);
  const along = p => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]) + (p[2] - a[2]) * (b[2] - a[2])) / (ab * ab);
  const offAxis = p => {
    const t = along(p);
    return dist(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  };
  let n = 0;
  for (let v = 0; v < ruen.nv; v++) {
    const p0 = [ruen.pos[v * 3], ruen.pos[v * 3 + 1], ruen.pos[v * 3 + 2]];
    const t = along(p0);
    const own = ['elL', 'wrL'].reduce((acc, b) => acc + (BONES[ruen.skinIndex[v * 4]] === b ? ruen.skinWeight[v * 4] : 0) + (BONES[ruen.skinIndex[v * 4 + 1]] === b ? ruen.skinWeight[v * 4 + 1] : 0), 0);
    if (own < 0.99 || t < 0.05 || t > 0.95 || offAxis(p0) < 1e-3) continue;   // the middle of the forearm, off the axis
    const p1 = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    assert.ok(Math.abs(offAxis(p1) / offAxis(p0) - 0.5) < 1e-3, `vertex ${v}: ${offAxis(p1) / offAxis(p0)}`);
    n++;
  }
  assert.ok(n > 10, `only ${n} forearm vertices`);
});

test('the forearm length moves the hand but leaves its size alone', () => {
  const { pos } = editLimbs(ruen, { forearmL: { length: 1.3 } });
  const hand = [];
  for (let v = 0; v < ruen.nv; v++) {
    const i = ruen.skinIndex.slice(v * 4, v * 4 + 4), w = ruen.skinWeight.slice(v * 4, v * 4 + 4);
    if (BONES[i[0]] === 'wrL' && w[0] > 0.99) hand.push(v);
  }
  assert.ok(hand.length > 10);
  const v = hand[0];
  const before = [ruen.pos[v * 3], ruen.pos[v * 3 + 1], ruen.pos[v * 3 + 2]];
  const after = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
  const shift = dist(before, after);
  assert.ok(shift > 0.05, `hand moved ${shift}`);
  // the distance between two hand vertices is unchanged (the hand is carried, not stretched)
  const u = hand[hand.length - 1];
  const d0 = dist(before, [ruen.pos[u * 3], ruen.pos[u * 3 + 1], ruen.pos[u * 3 + 2]]);
  const d1 = dist(after, [pos[u * 3], pos[u * 3 + 1], pos[u * 3 + 2]]);
  assert.ok(Math.abs(d1 - d0) < 0.02, `hand size ${d0} -> ${d1}`);
});

test('the hip width leaves the thigh alone', () => {
  const { pos } = editLimbs(ruen, { pelvisL: { width: 1.4 } });
  let n = 0;
  for (let v = 0; v < ruen.nv; v++) {
    if (BONES[ruen.skinIndex[v * 4]] !== 'kneeL' || ruen.skinWeight[v * 4] < 0.99) continue;
    n++;
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(pos[v * 3 + k] - ruen.pos[v * 3 + k]) < 1e-5, `thigh vertex ${v} moved`);
  }
  assert.ok(n > 10);
});

test('the neck and head are carried by the upper body', () => {
  const { joints } = editLimbs(ruen, { neck: { length: 1.2 } });
  assert.ok(joints.head[1] > ruen.joints.head[1]);
  assert.ok(Math.abs(joints.torso[1] - ruen.joints.torso[1]) < 1e-9, 'the waist does not move');
});

test('an unknown segment name is an error', () => {
  assert.throws(() => editLimbs(ruen, { nosuch: { length: 2 } }), /unknown segment/);
});

test('every bone in the rig has a parent that comes before it', () => {
  BONES.forEach((b, i) => { if (PARENT[b]) assert.ok(BONES.indexOf(PARENT[b]) < i, b); });
});

test('a converted sample model decodes too (only when the file is present)', { skip: !fs.existsSync(new URL('./knight_chop.js', import.meta.url)) }, async () => {
  const sample = (await import('./knight_chop.js')).default;
  const k = decode(sample, 'knight_chop');
  assert.ok(k.nv > 0 && k.nt > 0);
  assert.ok(k.skinIndex.every(i => i < BONES.length));
});
