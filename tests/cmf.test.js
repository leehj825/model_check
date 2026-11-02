import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decode } from '../src/models.js';
import { encodeCmf, decodeCmf, cmfToDataset } from '../src/cmf.js';
import { PARENT } from '../src/rig.js';

const crew = (await import('../data/nexus/models.js')).default;
const ruen = decode(crew, 'ruen');
const model = {
  name: 'ruen', bones: ruen.bones, parents: Object.fromEntries(ruen.bones.map(b => [b, PARENT[b] ?? null])),
  joints: crew.meta.ruen.joints, headTop: ruen.headTop, nv: ruen.nv, nt: ruen.nt,
  position: ruen.pos, normal: ruen.nor, uv: ruen.uv, skinIndex: ruen.skinIndex, skinWeight: ruen.skinWeight, index: ruen.index,
  textures: { base: crew.meta.ruen.base, emissive: crew.meta.ruen.emissive },
};

test('a .cmf file reads back to the same model', () => {
  const back = decodeCmf(encodeCmf(model));
  assert.equal(back.name, 'ruen');
  assert.equal(back.nv, ruen.nv);
  assert.deepEqual(back.bones, ruen.bones);
  assert.deepEqual(back.parents, model.parents);
  assert.deepEqual(back.joints, crew.meta.ruen.joints);
  assert.deepEqual(Array.from(back.position), Array.from(ruen.pos));
  assert.deepEqual(Array.from(back.index), Array.from(ruen.index));
  assert.deepEqual(Array.from(back.skinIndex), Array.from(ruen.skinIndex));
  assert.equal(back.textures.base, crew.meta.ruen.base);
  assert.equal(back.textures.emissive, crew.meta.ruen.emissive);
});

test('a .cmf model converts back to the custom mesh layout within the quantising step', () => {
  const ds = cmfToDataset(decodeCmf(encodeCmf(model)), 'ruen');
  const again = decode(ds, 'ruen');
  assert.equal(again.nv, ruen.nv);
  let worst = 0;
  for (let i = 0; i < ruen.pos.length; i++) worst = Math.max(worst, Math.abs(again.pos[i] - ruen.pos[i]));
  assert.ok(worst < 1e-3, `largest position error ${worst}`);
  assert.deepEqual(Array.from(again.index), Array.from(ruen.index));
});

test('a file that is not a .cmf is refused', () => {
  assert.throws(() => decodeCmf(new Uint8Array([1, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0]).buffer), /not a .cmf/);
});

test('a static .cmf (a prop: no bones, no skin) reads back with its geometry', () => {
  const prop = { name: 'Box', nv: 4, nt: 2, position: new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,1,0]), normal: new Float32Array(12).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)),
    uv: new Float32Array([0,0, 1,0, 1,1, 0,1]), index: new Uint32Array([0,1,2, 0,2,3]) };
  const back = decodeCmf(encodeCmf(prop));
  assert.equal(back.name, 'Box');
  assert.equal(back.skinIndex, undefined);
  assert.deepEqual(back.bones, undefined);
  assert.deepEqual(Array.from(back.position), Array.from(prop.position));
  assert.deepEqual(Array.from(back.index), Array.from(prop.index));
});
