// The ported builders: each is a character built by its game's own code (see the file for which game), with its sizes as
// parameters. A builder returns a rig the viewer can pose: root, hips, j (the joints), hipsRest. finish() adds the rest joints
// and the top of the head that the skeleton overlay and the layout use.
import { BONES } from '../rig.js';
import { buildStranger, strangerParams } from './stranger.js';
import { buildVending } from './vending.js';
import { buildAdventurer } from './adventurer.js';
import { buildSmashTownHero } from './smashtown.js';
import { buildDeepwardHero } from './deepward.js';
import { buildLeader } from './nightfall.js';
import { buildAshenOath, ASHENOATH_IDS } from './ashenoath/index.js';
import { deformRig } from './deform.js';
import { addHandPieces, DEFAULT_HAND } from './hands.js';

const THREE = globalThis.THREE;

function finish(c) {
  c.j.hips = c.hips;
  c.root.updateMatrixWorld(true);
  c.joints = {};
  for (const b of BONES) { const v = new THREE.Vector3(); c.j[b].getWorldPosition(v); c.joints[b] = [v.x, v.y, v.z]; }
  c.headTop = new THREE.Box3().setFromObject(c.root).max.y;
  c.tilt = null;
  c.kind = 'figure';
  return c;
}

// The sizes each builder takes from the viewer's sliders: part -> the factors it uses
const lookup = factors => (id, k) => factors[id]?.[k] ?? 1;
export const BUILDERS = {
  leader: { build: () => buildLeader(), deform: true, skin: 0xe7ae88, hand: { w: 0.09, l: 0.11, dy: -0.02 } },
  deepward: { build: () => buildDeepwardHero(), deform: true, skin: 0xe2a982, hand: { w: 0.08, l: 0.1, dy: -0.02 } },
  vending: { build: () => buildVending(), deform: true, skin: 0xe2b88e, hand: { w: 0.15, l: 0.16, dy: 0.18 } },
  stranger: { skin: 0xd8b498, hand: { w: 0.1, l: 0.12, dy: 0 }, build: factors => buildStranger(strangerParams(lookup(factors))), supports: { thigh: ['length', 'width'], shin: ['length'], chest: ['length'], shoulder: ['length'], pelvis: ['width'], upperArm: ['width'], head: ['width'] } },
};

// The adventurer from the game Claymation
BUILDERS.adventurer = { build: () => buildAdventurer(), skin: 0xe6a97c, hand: { w: 0.001, l: 0.001, dy: 0 } };

// The hero of the game Smash Town (sized with the custom mesh's sliders, like the other game figures; its hands are part of the forearm boxes, so no extra hand pieces)
BUILDERS.smashtown = { build: () => buildSmashTownHero(), deform: true, skin: 0xe0ac69, hand: { w: 0.001, l: 0.001, dy: 0 } };

// The characters of Ashen Oath: one builder each (ashenoath_<id>)
for (const id of ASHENOATH_IDS) BUILDERS['ashenoath_' + id] = { build: () => buildAshenOath(id), skin: 0xf0c29a, hand: { w: 0.001, l: 0.001, dy: 0 } };

// factors: for a figure with the stranger's own sliders, its factors; for a deformable figure, the custom mesh's edits
export function buildBuilt(name, factors = {}) {
  const c = addHandPieces(finish(BUILDERS[name].build(factors)), BUILDERS[name].skin, BUILDERS[name].hand);
  return BUILDERS[name].deform ? deformRig(c, factors) : c;
}
