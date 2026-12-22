// The characters of Ashen Oath (잿빛 서약), ported from its src/entities/rig: a 15-joint figure built from primitives, dressed by
// a "look" per character (gear, colours, proportions). Files here are copies of the game's, with `import * as THREE from 'three'`
// replaced by the global. The game's own clips are in data/anims_ashenoath.js (clip set 'ashenoath').
import { buildFigure } from './figure.js';
import { LOOKS } from './looks.js';

export const ASHENOATH_IDS = Object.keys(LOOKS);
export const buildAshenOath = id => buildFigure(LOOKS[id]);
