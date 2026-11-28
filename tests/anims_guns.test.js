// The gun clips (data/anims_guns.js, made by tools/fbx_pack_to_anims.mjs from three Mixamo packs) have the same shape as the Nexus clips.
import test from 'node:test';
import assert from 'node:assert/strict';
import guns from '../data/anims_guns.js';
import nexus from '../data/anims.js';

const BONES = ['hips', 'spine', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'handL', 'handR', 'hipL', 'hipR', 'kneeL', 'kneeR'];

test('93 gun clips, none clashing with the Nexus names', () => {
  assert.equal(Object.keys(guns).length, 93);
  for (const k of Object.keys(guns)) assert.ok(!(k in nexus), 'clashes with a Nexus clip: ' + k);
  assert.equal(Object.keys(guns).filter((k) => k.startsWith('pistol')).length, 20);
  assert.equal(Object.keys(guns).filter((k) => k.startsWith('rifle')).length, 24);
  assert.equal(Object.keys(guns).filter((k) => k.startsWith('pro')).length, 49);
});

test('every clip has all bones, one frame per n + 1, finite numbers', () => {
  for (const [name, c] of Object.entries(guns)) {
    assert.ok(c.d > 0 && c.n > 2, name);
    assert.equal(typeof c.loop, 'boolean', name);
    assert.equal(c.t.hipsY.length, c.n + 1, name + ' hipsY');
    assert.equal(c.t.hipsZ.length, c.n + 1, name + ' hipsZ');
    for (const b of BONES) {
      assert.equal(c.t[b].length, c.n + 1, `${name} ${b}`);
      for (const v of c.t[b]) { assert.equal(v.length, 3); assert.ok(v.every(Number.isFinite), `${name} ${b}`); }
    }
    assert.equal(c.root.length, 3, name + ' root');
  }
});

test('walks and runs are in place and loop; deaths do not loop', () => {
  for (const [name, c] of Object.entries(guns)) {
    if (/^(pistol|rifle|pro)(Walk|Run|Sprint|CrouchWalk)[FBLR]*$/.test(name)) {
      assert.ok(c.loop, name + ' should loop');
      assert.ok(Math.abs(c.t.hipsZ[c.n]) < 0.05, name + ' should be in place');
    }
    if (name.includes('Die')) assert.equal(c.loop, false, name);
  }
});

test('travel is recorded: forward clips go forward, strafes go sideways, left is positive', () => {
  const r = (n) => guns[n].root;
  assert.ok(r('proRunF')[1] > 1.5 && Math.abs(r('proRunF')[0]) < 0.1);
  assert.ok(r('proRunB')[1] < -1.5);
  assert.ok(r('proRunL')[0] > 1.5 && r('proRunR')[0] < -1.5);
  assert.ok(r('pistolStrafeL')[0] > 0.8 && r('pistolStrafeR')[0] < -0.8);
  assert.ok(r('rifleStrafeL')[0] > 0.8 && r('rifleStrafeR')[0] < -0.8);
  assert.ok(r('proTurnL90')[2] === 90 && r('proTurnR90')[2] === -90);
  assert.ok(r('proSprintF')[1] / guns.proSprintF.d > r('proRunF')[1] / guns.proRunF.d, 'sprint is faster than run');
});

test('the Basic Shooter Pack clips: a reload, a grenade throw that releases inside the clip, a hit reaction', () => {
  assert.ok(guns.rifleReload.d > 3 && !guns.rifleReload.loop);
  assert.ok(guns.rifleGrenade.hit > 1 && guns.rifleGrenade.hit < guns.rifleGrenade.d, 'the release is inside the throw');
  assert.ok(guns.rifleHit.d < 0.6 && !guns.rifleHit.loop);
  // the reload moves the left hand: its arm differs a lot between the start and the middle
  const e = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const mid = Math.floor(guns.rifleReload.n / 2);
  assert.ok(e(guns.rifleReload.t.elbowL[0], guns.rifleReload.t.elbowL[mid]) > 0.3 || e(guns.rifleReload.t.shoulderL[0], guns.rifleReload.t.shoulderL[mid]) > 0.3);
});
