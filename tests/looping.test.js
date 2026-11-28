import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

vm.runInThisContext(fs.readFileSync(new URL('../vendor/three.min.js', import.meta.url), 'utf8'));
const { buildSmashTownHero } = await import('../src/builders/smashtown.js');
const { sample, compile } = await import('../src/mocap.js');
const raw = {
  nexus: (await import('../data/anims.js')).default,
  guns: (await import('../data/anims_guns.js')).default,
  deepward: (await import('../data/anims_deepward.js')).default,
};
const sets = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, compile(v)]));

test('every clip has a positive length and a frame count', () => {
  for (const [set, clips] of Object.entries(sets)) for (const [name, c] of Object.entries(clips)) {
    assert.ok(c.d > 0 && c.n > 0 && Number.isFinite(c.d), `${set}/${name}`);
    assert.ok(c.y && c.z && c.y.length >= c.n + 1 && c.z.length >= c.n + 1, `${set}/${name} has a pelvis height and shift for every frame`);
  }
});

test('every clip can be sampled at any time (a minute, a hundred seconds, hours) without a NaN reaching a joint', () => {
  const rig = buildSmashTownHero();
  for (const [set, clips] of Object.entries(sets)) {
    for (const [name, c] of Object.entries(clips)) {
      for (const t of [0, c.d * 0.5, c.d, c.d * 1.0001, 59.9, 100, 100.3, 333.3, 1000, 12345.678, 3.6e6]) {
        sample(clips, rig, name, t);
        for (const o of Object.values(rig.j)) assert.ok(Number.isFinite(o.quaternion.x + o.quaternion.y + o.quaternion.z + o.quaternion.w), `${set}/${name} at ${t}s`);
        assert.ok(Number.isFinite(rig.hips.position.y + rig.hips.position.z), `${set}/${name} hips at ${t}s`);
      }
    }
  }
});

test('a looping clip gives the same pose one cycle later, however long it has run', () => {
  const rig = buildSmashTownHero();
  const clips = sets.nexus;
  const looping = Object.entries(clips).filter(([, c]) => c.loop).slice(0, 5);
  assert.ok(looping.length > 0);
  for (const [name, c] of looping) {
    sample(clips, rig, name, 1.3);
    const a = rig.j.torso.quaternion.clone();
    sample(clips, rig, name, 1.3 + c.d * 40);
    assert.ok(a.angleTo(rig.j.torso.quaternion) < 1e-3, name);
  }
});
