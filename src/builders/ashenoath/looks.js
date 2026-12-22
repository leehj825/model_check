// 199a-equip-align verified: gear audit — all wr/el/sh/hip/knee offsets are standard; bone-midpoint fix moved only the visual cylinder, not the joint groups gear attaches to, so no piece floats or sticks out.
import { PARTY_LOOKS } from './looksWarrior.js';
import { RANGER_LOOKS } from './looksRanger.js';
import { CASTER_LOOKS } from './looksCaster.js';
import { ROGUE_LOOKS } from './looksRogue.js';
import { GOBLIN_LOOKS } from './looksGoblin.js';
import { UNDEAD_LOOKS } from './looksUndead.js';
import { BOSS_LOOKS } from './looksBoss.js';
import { PRIEST_LOOKS } from './looksPriest.js';
import { CIVILIAN_LOOKS } from './looksCivilian.js';

export const LOOKS = {};
Object.assign(LOOKS, PARTY_LOOKS);
Object.assign(LOOKS, RANGER_LOOKS);
Object.assign(LOOKS, CASTER_LOOKS);
Object.assign(LOOKS, ROGUE_LOOKS);
Object.assign(LOOKS, GOBLIN_LOOKS);
Object.assign(LOOKS, UNDEAD_LOOKS);
Object.assign(LOOKS, BOSS_LOOKS);
Object.assign(LOOKS, PRIEST_LOOKS);
Object.assign(LOOKS, CIVILIAN_LOOKS);
