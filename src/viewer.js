// The Model Check viewer. Two modes share one stage, one clip player and one set of size controls:
//   Custom mesh: a baked Nexus character (src/models.js); limbs are resized by blending the skin (src/limbs.js).
//   Built in code: a figure from primitives (src/figure.js); parts are resized by rebuilding the rest pose.
import { BONES, PARENT, SEGMENTS, FINGER_BONES } from './rig.js';
import { decode } from './models.js';
import { editLimbs } from './limbs.js';
import { compile, sample } from './mocap.js';
import { buildFigure, PARTS, PRESETS } from './figure.js';
import { buildCreature2 } from './builders/creatures.js';
import { convertGlb, jpegTexture, blankTexture, parseGlb } from './glb.js';
import { encodeCmf, decodeCmf, cmfToDataset } from './cmf.js';
import { buildCreature, animateCreature } from './builders/deepward.js';
import { PROPS, buildProp, buildPropFromModel } from './props.js';
import { parseShip, startParts, mergeParts, longAxis } from './ships.js';
import { buildShipRig, syncShip } from './shipRig.js';
import PART_NAMES from '../data/ships/part_names.js';
import { BUILDERS, buildBuilt } from './builders/index.js';
import { addHandPieces, DEFAULT_HAND } from './builders/hands.js';
import { HAND_POSES, hasFingers, applyHand } from './handposes.js';
import crew from '../data/nexus/models.js';
import knight from '../data/characters/medieval_knight.js';
// The Nexus characters with source GLB files, converted (tools/convert_glb.py): they replace the baked crew data for these keys
import yuna from '../data/characters/yuna.js';
import kyle from '../data/characters/kyle.js';
import player from '../data/characters/player.js';
import ruen from '../data/characters/ruen.js';
import ceo from '../data/characters/ceo.js';
import enforcer from '../data/characters/enforcer.js';
import man from '../data/characters/medieval_man.js';
import claymation from '../data/characters/claymation.js';
// The Tripo version of the Claymation character (a Mixamo-style .glb), converted with tools/convert_glb.py --rigid so each part bends on its own. It is an extra choice beside the one above.
import claymationTripo from '../data/characters/claymation_tripo.js';
// The Claymation parts model: a T-pose made of separate pieces, with the connector wires removed, each piece on its own joint (tools/convert_parts.py)
import claymationParts from '../data/characters/claymation_parts.js';
import claymationWoman from '../data/characters/claymation_woman.js';
import claymationMan from '../data/characters/claymation_man.js';
import claymationGuard from '../data/characters/claymation_guard.js';
import claymationKnight from '../data/characters/claymation_knight.js';
import claymationCultist from '../data/characters/claymation_cultist.js';
import claymationGoblin from '../data/characters/claymation_goblin.js';
import claymationBandit from '../data/characters/claymation_bandit.js';
import claymationIron from '../data/characters/claymation_iron.js';
import claymationDiamond from '../data/characters/claymation_diamond.js';
import weaponDagger from '../data/characters/weapon_dagger.js';
import weaponBag from '../data/characters/weapon_bag.js';
import weaponSword from '../data/characters/weapon_sword.js';
import weaponShield from '../data/characters/weapon_shield.js';
import weaponStaff from '../data/characters/weapon_staff.js';
import weaponHammer from '../data/characters/weapon_hammer.js';
import weaponAxe from '../data/characters/weapon_axe.js';
import anims from '../data/anims.js';
import animsDeepward from '../data/anims_deepward.js';
import animsAshenOath from '../data/anims_ashenoath.js';
import animsGuns from '../data/anims_guns.js';

const THREE = globalThis.THREE;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// The clip sets: the Nexus clips, and the Deepward hero's own (its sword is in the other hand)
const CLIP_SETS = { nexus: { ...anims, ...animsGuns }, deepward: animsDeepward, ashenoath: animsAshenOath };   // the gun clips (pistol*, rifle*, pro*) join the Nexus set
const COMPILED = {};
let CLIPS = null, CLIP_NAMES = [];
function useClips(name) {
  if (!COMPILED[name]) COMPILED[name] = compile(CLIP_SETS[name]);
  if (CLIPS === COMPILED[name]) return;
  CLIPS = COMPILED[name];
  CLIP_NAMES = Object.keys(CLIP_SETS[name]).sort();
  if (!CLIP_NAMES.includes(state.clip)) state.clip = CLIP_NAMES.includes('idle') ? 'idle' : CLIP_NAMES[0];
}
// The custom meshes: the Nexus crew, and the converted models (each in its own data file, from tools/convert_glb.py)
const DATA = { ...Object.fromEntries(Object.keys(crew.meta).map(k => [k, crew])), yuna, kyle, player, ruen, ceo, enforcer, medieval_knight: knight, medieval_man: man, claymation, claymation_tripo: claymationTripo, claymation_parts: claymationParts, claymation_woman: claymationWoman, claymation_man: claymationMan, claymation_guard: claymationGuard, claymation_knight: claymationKnight, claymation_cultist: claymationCultist, claymation_goblin: claymationGoblin, claymation_bandit: claymationBandit, claymation_iron: claymationIron, claymation_diamond: claymationDiamond, weapon_dagger: weaponDagger, weapon_bag: weaponBag, weapon_sword: weaponSword, weapon_shield: weaponShield, weapon_staff: weaponStaff, weapon_hammer: weaponHammer, weapon_axe: weaponAxe };
// The Claymation models stay in the code and in DATA, but are not shown in the lists (set SHOW_CLAYMATION to bring them back)
const SHOW_CLAYMATION = false;
const hidden = (key, label = '') => !SHOW_CLAYMATION && (key.startsWith('claymation') || /claymation/i.test(label));
let KINDS = Object.keys(DATA).filter(k => !k.startsWith('weapon_') && !hidden(k));      // the weapons are in DATA for the hand items, not in the model list
let uploads = 0;
// Custom models kept in the code (data/characters): loaded when the page starts, and listed with the others
// (smashtown_player.cmf: the hero of the game Smash Town, listed first)
// (the people of Smash Town, from the game's .glb files: tools/convert_glb.py --cmf)
const SMASH_TOWN_PEOPLE = { mr_park: 'Mr. Park', donna: 'Donna', bonnie: 'Bonnie', kane: 'Kane', mayor_bigsby: 'Mayor Bigsby', wealthy_bodyguard: 'Wealthy bodyguard', street_brawler: 'Street brawler', civic: 'Civic official', street_pedestrian_female: 'Pedestrian (woman)', street_pedestrian_male: 'Pedestrian (man)', gang0: 'Gang 0', gang1: 'Gang 1', gang2: 'Gang 2', gang3: 'Gang 3', gang4: 'Gang 4', paramedic: 'Paramedic', firefighter: 'Firefighter', old_pete: 'Old Pete', rosa: 'Rosa', captain_lou: 'Captain Lou', jay: 'Jay', kai: 'Kai', police_officer: 'Police officer', grandma_may: 'Grandma May', mechanic: 'Mechanic', student_girl: 'Student (girl)', taxi_passenger: 'Taxi passenger', hale: 'Deputy Hale', dave: 'Dave', leo: 'Leo', ranger_ted: 'Ranger Ted' };
// (the vehicles of Smash Town, with their wheels split off as parts: tools/vehicle_to_cmf.py; shown in the Props list)
const VEHICLES = { sedan: 'Vehicle: sedan', taxi: 'Vehicle: taxi', sports_car: 'Vehicle: sports car', supercar: 'Vehicle: supercar', musclecar: 'Vehicle: muscle car', pickup_truck: 'Vehicle: pickup truck', limo: 'Vehicle: limo', scooter: 'Vehicle: scooter', police_car: 'Vehicle: police car', interceptor: 'Vehicle: interceptor', swat_truck: 'Vehicle: SWAT truck', ambulance: 'Vehicle: ambulance', fire_truck: 'Vehicle: fire truck', bus: 'Vehicle: bus', motorbike: 'Vehicle: motorbike', bicycle: 'Vehicle: bicycle' };
// (the weapons of Smash Town, one .cmf each, cut from data/weapons/weapons.glb: tools/weapons_to_cmf.py; shown in the Props list)
const WEAPONS = { fists: 'Weapon: fists', bat: 'Weapon: baseball bat', baton: 'Weapon: nightstick', pistol: 'Weapon: pistol', smg: 'Weapon: SMG', shotgun: 'Weapon: shotgun', paintball_gun: 'Weapon: paintball gun', rocket_launcher: 'Weapon: rocket launcher', grenade: 'Weapon: grenade', smoke_grenade: 'Weapon: smoke grenade', c4: 'Weapon: C4', spike_strip: 'Weapon: spike strip' };
const BUILT_IN_CMF = ['smashtown_player.cmf', ...Object.keys(SMASH_TOWN_PEOPLE).map(k => k + '.cmf'), 'rogue_cape.cmf'];
async function loadBuiltIns() {
  for (const file of BUILT_IN_CMF) {
    const key = file.replace(/\.cmf$/i, '');
    try {
      const model = decodeCmf(await (await fetch('data/characters/' + file)).arrayBuffer());
      DATA[key] = cmfToDataset(model, key);
      NAMES[key] = SMASH_TOWN_PEOPLE[key] || model.name;
      if (!KINDS.includes(key)) KINDS = key === 'smashtown_player' ? [key, ...KINDS] : [...KINDS, key];
    } catch (err) {
      console.warn(`could not load ${file}: ${err.message}`);
    }
  }
  for (const [key, label] of Object.entries(VEHICLES)) {
    try {
      const model = decodeCmf(await (await fetch('data/vehicles/' + key + '.cmf')).arrayBuffer());
      model.name = label;
      USER_PROPS['vehicle_' + key] = model;
    } catch (err) {
      console.warn(`could not load vehicle ${key}: ${err.message}`);
    }
  }
  for (const [key, label] of Object.entries(WEAPONS)) {
    try {
      const model = decodeCmf(await (await fetch('data/weapons/' + key + '.cmf')).arrayBuffer());
      model.name = label;
      USER_PROPS['weapon_' + key] = model;
      const w = model.weapon, g = GUNS[key];
      if (w && g && !g.stick && w.grip) { g.len = w.len; g.grip = w.grip; if (w.two) g.two = w.two; }   // how this model is held (the guns lie at an angle on the sheet: tools/weapons_to_cmf.py turns them straight)
    } catch (err) {
      console.warn(`could not load weapon ${key}: ${err.message}`);
    }
  }
  renderKinds();
}
const USER_PROPS = {};   // static .cmf files opened in the app, by key
const propLabel = (k) => USER_PROPS[k]?.name || PROPS[k] || k;

// Ships: the four .glb ships (data/ships), each loaded when first chosen. Their parts (shown, moved, copied) are in state.shipParts.
// (a static .glb opened in the app is added here too, by its key)
const SHIP_FILES = { merchant: 'Merchant ship', trading_merchant: 'Trading merchant', fishing_boat: 'Fishing boat', frigate: 'Large frigate', pirate: 'Pirate ship' };
const SHIPS = {};
async function loadShip(key) {
  if (!SHIPS[key]) SHIPS[key] = parseShip(await (await fetch(`data/ships/${key}.glb`)).arrayBuffer(), SHIP_FILES[key]);
  return SHIPS[key];
}
const partsOf = () => (state.shipParts[state.ship] ||= startParts(SHIPS[state.ship], PART_NAMES[state.ship]));
let shipIds = 0;

// Saves the selected custom model as a .cmf file (the edited sizes and the current mesh, with its rig and textures)
function exportCmf() {
  if (state.mode === 'ships') {
    const model = mergeParts(SHIPS[state.ship], partsOf());
    if (!model) { $('glbStatus').textContent = 'Show at least one part to export.'; return; }
    return saveBytes(encodeCmf(model), exportFileName(model.name));
  }
  if (state.mode === 'props') {
    const g = rig.propMesh.geometry, { prop } = rig;
    const bytes = encodeCmf({ name: prop.label, nv: prop.nv, nt: g.index.count / 3, position: g.attributes.position.array, normal: g.attributes.normal.array, uv: g.attributes.uv.array, index: g.index.array, textures: { base: prop.texture } });
    return saveBytes(bytes, exportFileName(prop.label));
  }
  if (state.mode !== 'mesh' || !rig.mesh) return;
  const char = rig.char, meta = DATA[state.kind].meta[state.kind], name = NAMES[state.kind] || state.kind;
  const bytes = encodeCmf({
    name, bones: char.bones, parents: Object.fromEntries(char.bones.map(b => [b, PARENT[b] ?? null])),
    joints: rig.editedJoints || char.joints, headTop: char.headTop, nv: char.nv, nt: char.nt,
    position: rig.mesh.geometry.attributes.position.array, normal: char.nor, uv: char.uv,
    skinIndex: char.skinIndex, skinWeight: char.skinWeight, index: char.index,
    textures: { base: meta.base, emissive: meta.emissive },
  });
  saveBytes(bytes, exportFileName(name));
}

// The file name the user typed, cleaned for a file system, with .cmf at the end
function exportFileName(fallback) {
  const typed = $('exportName').value.replace(/[\\/:*?"<>|\x00-\x1f]/g, '').trim() || fallback;
  return /\.cmf$/i.test(typed) ? typed : typed + '.cmf';
}

function saveBytes(data, filename) {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
  if (window.AndroidSave) {                             // the Android app saves the file to Downloads itself, in chunks
    window.AndroidSave.begin();
    const CHUNK = 0x30000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      const part = bytes.subarray(i, i + CHUNK);
      let text = '';
      for (let j = 0; j < part.length; j += 0x8000) text += String.fromCharCode.apply(null, part.subarray(j, j + 0x8000));
      window.AndroidSave.append(btoa(text));
    }
    window.AndroidSave.end(filename);
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const NAMES = { ruen: 'Ruen', kyle: 'Kyle', yuna: 'Yuna', player: 'Jin', husk: 'Husk', brute: 'Husk Brute', loader: 'Loader Mech', enforcer: 'Enforcer', ceo: 'The CEO', medieval_knight: 'Medieval knight', medieval_man: 'Medieval man', claymation: 'Claymation character', claymation_tripo: 'Claymation (Tripo)', claymation_parts: 'Claymation (parts)', claymation_woman: 'Claymation woman', claymation_man: 'Claymation man', claymation_guard: 'Claymation guard', claymation_knight: 'Claymation knight', claymation_cultist: 'Claymation shadow cultist', claymation_goblin: 'Claymation goblin', claymation_bandit: 'Claymation bandit', claymation_iron: 'Claymation iron armor', claymation_diamond: 'Claymation diamond armor', weapon_dagger: 'Weapon: dagger', weapon_bag: 'Weapon: bag', weapon_sword: 'Weapon: sword', weapon_shield: 'Weapon: shield', weapon_staff: 'Weapon: staff', weapon_hammer: 'Weapon: hammer', weapon_axe: 'Weapon: axe' };
// Custom-mesh sliders: one per body part. Parts with two sides apply to both (the torso, neck, head and chest have one).
// linked: the length and the width move together (the hips: their overall width, with no length of their own).
const MESH_PARTS = [
  { id: 'head', label: 'Head', length: [0.8, 1.25], width: [0.7, 1.3], names: { length: 'Length (height)', width: 'Width' } },
  { id: 'neck', label: 'Neck', length: [0.6, 1.8], width: [0.6, 1.5], names: { length: 'Length', width: 'Width' } },
  { id: 'chest', label: 'Chest', length: [0.8, 1.2], width: [0.7, 1.3], depth: [0.7, 1.3], names: { length: 'Length (height)', width: 'Width (side)', depth: 'Depth (front–back)' } },
  { id: 'torso', label: 'Waist', length: [0.7, 1.3], width: [0.6, 1.4] },
  { id: 'shoulder', label: 'Shoulders', length: [0.7, 1.3], width: [0.6, 1.4], names: { length: 'Length from neck', width: 'Thickness (front–back)' } },
  { id: 'pelvis', label: 'Hips', length: null, width: [0.7, 1.3], linked: true, names: { width: 'Width (overall)' } },
  { id: 'upperArm', label: 'Upper arms', length: [0.75, 1.25], width: [0.6, 1.4] },
  { id: 'forearm', label: 'Forearms', length: [0.75, 1.25], width: [0.6, 1.4] },
  { id: 'hand', label: 'Hands', length: [0.6, 1.6], width: [0.6, 1.5] },
  { id: 'thigh', label: 'Thighs', length: [0.75, 1.25], width: [0.6, 1.4] },
  { id: 'shin', label: 'Shins', length: [0.75, 1.25], width: [0.6, 1.4] },
  { id: 'foot', label: 'Feet', length: [0.6, 1.6], width: [0.6, 1.5], height: [0.6, 1.5] },
];
const sides = id => (['torso', 'neck', 'head', 'chest'].includes(id) ? [id] : [id + 'L', id + 'R']);

const state = { mode: 'mesh', kind: 'ruen', preset: 'default', prop: 'well', ship: 'merchant', shipParts: {}, shipSel: null, clip: 'idle', t: 0, playing: true, speed: 1, loop: true, bones: false, wire: false, edits: {}, figure: {}, hands: { R: '', L: '' }, fingers: { R: '', L: '' } };
let rig = null, yaw = 0.5, pitch = 0.2, dist = 4.2;
const target = new THREE.Vector3(0, 0.9, 0);

// ------------------------------------------------------------------ stage
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
$('stage').append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0f1c);
scene.add(new THREE.HemisphereLight(0x9fb8ff, 0x261c16, 1.0));
const key = new THREE.DirectionalLight(0xfff0dc, 1.1); key.position.set(3, 5, 4); scene.add(key);
const rim = new THREE.DirectionalLight(0x3ff0ff, 0.8); rim.position.set(-4, 3, -4); scene.add(rim);
const grid = new THREE.GridHelper(16, 32, 0x3ff0ff, 0x1f3040); grid.material.transparent = true; grid.material.opacity = 0.5; scene.add(grid);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

// The joints as lines, drawn the way a person's skeleton is (as in Nexus Model Check): the collar bones run from the neck
// joint out to each shoulder, the spine from the pelvis through the waist to the neck, and the head bone runs up to the top of the head.
let overlay = null;
const drawnParent = b => (b === 'shL' || b === 'shR' ? 'head' : PARENT[b]);
function makeOverlay() {
  if (overlay) { scene.remove(overlay); overlay.geometry.dispose(); }
  const n = BONES.filter(b => PARENT[b]).length + 1;
  overlay = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(Array.from({ length: n * 2 }, () => new THREE.Vector3())),
    new THREE.LineBasicMaterial({ color: 0xffd24a, depthTest: false, transparent: true }));
  overlay.renderOrder = 10; overlay.frustumCulled = false; overlay.visible = state.bones; scene.add(overlay);
}
const pa = new THREE.Vector3(), pb = new THREE.Vector3();
function updateOverlay() {
  if (!overlay || !rig || rig.static || rig.creature) return;
  const pts = overlay.geometry.attributes.position;
  let i = 0;
  for (const b of BONES) {
    if (!PARENT[b]) continue;
    rig.j[b].getWorldPosition(pb); rig.j[drawnParent(b)].getWorldPosition(pa);
    pts.setXYZ(i++, pa.x, pa.y, pa.z); pts.setXYZ(i++, pb.x, pb.y, pb.z);
  }
  // the head bone: from the neck joint up to the top of the head (headTop is measured from the feet, as in the Nexus data)
  rig.j.head.getWorldPosition(pa);
  pb.set(0, rig.headTop - rig.joints.head[1], 0); rig.j.head.localToWorld(pb);
  pts.setXYZ(i++, pa.x, pa.y, pa.z); pts.setXYZ(i++, pb.x, pb.y, pb.z);
  pts.needsUpdate = true;
}

// ------------------------------------------------------------------ characters
function meshMaterial(char) {
  const tex = src => { const t = new THREE.TextureLoader().load(src); t.flipY = false; t.encoding = THREE.sRGBEncoding; return t; };
  return new THREE.MeshStandardMaterial({ map: tex(char.base), emissiveMap: tex(char.emissive), emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.85, metalness: 0, skinning: true });
}

function buildMeshRig() {
  const char = decode(DATA[state.kind], state.kind), bones = char.bones;
  const root = new THREE.Group(), j = {};
  for (const b of bones) { j[b] = new THREE.Group(); j[b].name = b; }
  for (const b of bones) { if (PARENT[b]) j[PARENT[b]].add(j[b]); else root.add(j[b]); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(char.pos), 3));   // a copy: the edits write into it
  geo.setAttribute('normal', new THREE.BufferAttribute(char.nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(char.uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(char.skinIndex), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(char.skinWeight, 4));
  geo.setIndex(new THREE.BufferAttribute(char.index, 1));
  const mesh = new THREE.SkinnedMesh(geo, meshMaterial(char));
  mesh.frustumCulled = false;
  root.add(mesh);
  return { kind: 'mesh', char, bones, root, mesh, j, hips: j.hips, tilt: char.tilt, hipsRest: char.joints.hips[1], headTop: char.headTop, joints: char.joints };
}

// Re-poses a custom mesh for the current limb edits: the vertices move, the bones move to the new joints, and the skin is rebound
function applyMeshEdits() {
  const { pos, joints } = editLimbs(rig.char, state.edits);
  const attr = rig.mesh.geometry.attributes.position;
  attr.array.set(pos); attr.needsUpdate = true;
  for (const b of rig.bones) {
    const p = PARENT[b];
    rig.j[b].position.fromArray(p ? joints[b].map((v, i) => v - joints[p][i]) : joints[b]);
    rig.j[b].quaternion.identity();
  }
  rig.root.updateMatrixWorld(true);
  rig.mesh.bind(new THREE.Skeleton(rig.bones.map(b => rig.j[b])));
  rig.hipsRest = joints.hips[1];
  rig.editedJoints = joints;
}

// ------------------------------------------------------------------ hand items
// A weapon or tool in each hand of a character: the baked models of data/characters/weapon_*.js, each with its grip at the origin and
// its length along +y. They ride on the wrist joints (so they follow the clips) and are held as the Claymation game holds them: the
// right hand tilted so the blade stands up and a little forward, the left hand the mirror of it, a shield on the arm with its face out.
const HAND_ITEMS = [['sword', 'Sword'], ['dagger', 'Dagger'], ['axe', 'Axe'], ['staff', 'Crystal staff'], ['hammer', 'Hammer'], ['shield', 'Shield'], ['bag', 'Bag']];
// The Smash Town weapons (data/weapons/*.cmf, longest side 1, barrel/blade along +x for the guns and +y for the sticks). `len` is the real length in metres,
// `grip` the point that sits in the fist (in the model's own units), `two` the other hand's grip on the weapon (a two-handed weapon is held with both:
// it takes both hands and the clip is switched to a rifle stance, in which the left hand reaches the front of the weapon).
const GUNS = {
  pistol:          { text: 'Pistol',          len: 0.20, grip: [-0.30, 0.32], clip: 'pistolIdle' },
  smg:             { text: 'SMG',             len: 0.38, grip: [-0.07, 0.42], two: [0.26, 0.55], clip: 'rifleAimIdle' },
  shotgun:         { text: 'Shotgun',         len: 0.95, grip: [-0.25, 0.13], two: [0.22, 0.12], clip: 'rifleAimIdle' },
  paintball_gun:   { text: 'Paintball gun',   len: 0.70, grip: [-0.20, 0.30], two: [0.12, 0.43], clip: 'rifleAimIdle' },
  rocket_launcher: { text: 'Rocket launcher', len: 0.90, grip: [-0.04, 0.16], two: [0.12, 0.16], clip: 'rifleAimIdle' },
  bat:             { text: 'Baseball bat',    len: 0.85, grip: [0, 0.15], stick: true },
  baton:           { text: 'Nightstick',      len: 0.60, grip: [-0.10, 0.17], gripX: -0.10, stick: true },
  grenade:         { text: 'Grenade',         len: 0.10, grip: [0, 0.5] },
  smoke_grenade:   { text: 'Smoke grenade',   len: 0.15, grip: [0, 0.5] },
  c4:              { text: 'C4',              len: 0.18, grip: [0, 0.5] },
};
for (const [k, g] of Object.entries(GUNS)) HAND_ITEMS.push(['gun_' + k, g.text]);
const AXE_ROLL = 0;                           // how the axe's blade is turned about its handle: its head faces forward and hangs down
const handCache = {};
// where a stick's axis is (the model's x) at the height y, from its vertices: the grip goes there
function stickCentre(key, y) {
  const m = USER_PROPS['weapon_' + key]; if (!m) return 0;
  let sum = 0, n = 0;
  for (let i = 0; i < m.position.length; i += 3) if (Math.abs(m.position[i + 1] - y) < 0.03) { sum += m.position[i]; n++; }
  return n ? sum / n : 0;
}
function gunObject(key) {
  const m = USER_PROPS['weapon_' + key]; if (!m) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.position), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.normal), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uv), 2));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(m.index), 1));
  const t = handTexture(m.textures.base);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0.1, side: THREE.DoubleSide }));
}
function handObject(key) {
  const name = 'weapon_' + key, char = handCache[key] || (handCache[key] = decode(DATA[name], name));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(char.pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(char.nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(char.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(char.index, 1));
  const mat = new THREE.MeshStandardMaterial({ map: handTexture(char.base), roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  return new THREE.Mesh(geo, mat);
}
const handTextures = {};
function handTexture(src) { return handTextures[src] || (handTextures[src] = (() => { const t = new THREE.TextureLoader().load(src); t.flipY = false; t.encoding = THREE.sRGBEncoding; return t; })()); }

// Each frame: a gun lies along the way the character aims: from the middle of the shoulders to the middle of the hands, level (the stance turns the body, so the way the
// character faces is not the way the arms point), its top up; held in one hand the grip is in the fist, in two the middle of the two grips is between the hands.
const _p = { R: new THREE.Vector3(), L: new THREE.Vector3(), sR: new THREE.Vector3(), sL: new THREE.Vector3() };
globalThis.__modelCheck = { rig: () => rig, state: () => state, camera: () => camera };   // (for tests and debugging)
function placeGuns() {
  if (!rig || !rig.guns || !rig.j) return;
  rig.root.updateMatrixWorld(true);
  const hand = (j, out) => rig.root.worldToLocal(j.localToWorld(out.set(-0.003, -0.09, -0.002)));
  const at = (j, out) => rig.root.worldToLocal(j.getWorldPosition(out));
  hand(rig.j.wrR, _p.R);
  // the supporting hand is open: its palm (where the gun rests) is further down the hand than the middle of a fist
  if (rig.j.wrL) rig.root.worldToLocal(rig.j.wrL.localToWorld(_p.L.set(-0.003, -0.15, -0.002))); else _p.L.copy(_p.R);
  at(rig.j.shR, _p.sR); at(rig.j.shL, _p.sL);
  const aim = _p.R.clone().add(_p.L).multiplyScalar(0.5).sub(_p.sR.clone().add(_p.sL).multiplyScalar(0.5));
  const X = new THREE.Vector3(aim.x, 0, aim.z);
  if (X.lengthSq() < 1e-4) X.set(0, 0, 1);
  X.normalize();
  // The gun rests on the supporting hand: the barrel points from the grip hand over the other hand, when that is a way the arms aim (the hands close together and the
  // line between them within about 70 degrees of the aim); otherwise it points the way the arms aim.
  const d = _p.L.clone().sub(_p.R), dh = Math.hypot(d.x, d.z);
  const twoHanded = rig.guns.some(q => q.g.two);   // a two-handed gun always lies along the line to the supporting hand (the stance puts that hand out to the side)
  if (d.length() > 0.12 && dh > 0.05 && (twoHanded || (d.x * X.x + d.z * X.z) / dh > 0.3)) X.copy(d).normalize();
  const Y = new THREE.Vector3(0, 1, 0); Y.addScaledVector(X, -Y.dot(X)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  for (const { obj, g, L, side } of rig.guns) {
    obj.quaternion.copy(q);
    const two = g.two && rig.j.wrL;
    const grip = two ? new THREE.Vector3((g.grip[0] + g.two[0]) / 2, (g.grip[1] + g.two[1]) / 2, 0) : new THREE.Vector3(g.grip[0], g.grip[1], 0);
    const at0 = two ? _p.R.clone().add(_p.L).multiplyScalar(0.5) : (side === 'R' ? _p.R : _p.L);
    obj.position.copy(at0).sub(grip.multiplyScalar(L).applyQuaternion(q));
    if (two) obj.position.y += 0.05;     // it rests on top of the supporting hand, not level with it
  }
}

function attachHandItems() {
  if (!rig || !rig.j || rig.static) return;
  for (const side of ['R', 'L']) {
    const key = state.hands[side], joint = rig.j['wr' + side];
    if (!key || !joint) continue;
    if (key.startsWith('gun_')) {                               // a Smash Town weapon: the grip in the fist, the barrel forward (+z), or a stick standing up
      const gk = key.slice(4), g = GUNS[gk], obj = gunObject(gk); if (!obj) continue;
      const holder = new THREE.Group(), sg = side === 'R' ? 1 : -1, L = g.len;
      obj.scale.setScalar(L);
      if (g.stick) {                                            // along +y, tilted up and a little forward as the blades are
        holder.quaternion.set(0.7931, -0.1585 * sg, 0.1425 * sg, 0.5706);
        obj.position.set(-(g.gripX ?? stickCentre(gk, g.grip[1])) * L, -g.grip[1] * L, 0);
      } else {
        // A gun is not fixed to the wrist: each frame it is laid along the way the stance aims (placeGuns), so it follows a run as well as a pose held still.
        (rig.guns ||= []).push({ obj, g, L, side }); rig.root.add(obj); continue;
      }
      holder.position.set(-0.003 * sg, -0.09, -0.002);
      holder.add(obj); joint.add(holder); continue;
    }
    const mesh = handObject(key), holder = new THREE.Group(), sg = side === 'R' ? 1 : -1;
    // The model's side of the body: the right hand is at -x, the left at +x, so 'out' is -sg.
    if (key === 'shield') {                                     // strapped to the outside of the arm, its face out and its top up
      // its face out (along 'out') and its top towards the front (+z), not up towards the shoulder
      const out = -sg;
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, out, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(out, 0, 0)));
      mesh.scale.setScalar(0.62 / 0.75);
      holder.position.set(-0.12 * sg, -0.12, 0.02);
    } else if (key === 'bag') {                                 // carried: it hangs from the fist
      holder.position.set(0, -0.2, 0);
    } else {
      holder.quaternion.set(0.7931, -0.1585 * sg, 0.1425 * sg, 0.5706);    // blade up and a little forward from the forearm
      holder.position.set(-0.003 * sg, -0.09, -0.002);
      mesh.rotation.y = ['sword', 'dagger'].includes(key) ? Math.PI / 2 : key === 'axe' ? AXE_ROLL : key === 'hammer' ? Math.PI / 2 : 0;
    }
    holder.add(mesh); joint.add(holder);
  }
}

// Built figures are rebuilt from the sizes; the viewer keeps the wireframe setting
function rebuild() {
  if (rig) scene.remove(rig.root);
  rig = null;
  const preset = PRESETS[state.preset];
  if (state.mode === 'ships') {                         // no clips for a ship: it is still, and its parts are the edit
    CLIPS = {}; CLIP_NAMES = [];
    if (SHIPS[state.ship]) { rig = buildShipRig(SHIPS[state.ship]); scene.add(rig.root); syncShip(rig, partsOf(), state.shipSel); }
  } else {
    useClips(state.mode === 'mesh' ? 'nexus' : (preset.clips || 'nexus'));
    if (state.mode === 'mesh') rig = buildMeshRig();
    else if (state.mode === 'props') rig = USER_PROPS[state.prop] ? buildPropFromModel(USER_PROPS[state.prop], state.prop, !!USER_PROPS[state.prop].vehicle || state.prop.startsWith('weapon_')) : buildProp(state.prop);
    else if (preset.creature) { rig = buildCreature(preset.creature); rig.creature = true; }
    else if (preset.own) { const c = buildCreature2(preset.own, preset.variant); rig = { root: c.group, own: c, t: 0, creature: true }; }
    else if (preset.builder) rig = buildBuilt(preset.builder, BUILDERS[preset.builder].deform ? state.edits : state.figure);
    else rig = addHandPieces(buildFigure(state.figure, preset), preset.colours?.skin ?? 0x8fa0bb, DEFAULT_HAND);
    scene.add(rig.root);
    if (rig.mesh) applyMeshEdits();
    attachHandItems();
  }
  renderFingers();
  makeOverlay();
  overlay.visible = state.bones && !!rig && !rig.static && !rig.creature;
  $('exportName').value = !rig ? (SHIPS[state.ship]?.name || '') : rig.static ? (rig.prop.label || '') : (NAMES[state.kind] || state.kind);
  setWire(state.wire);
  updateOverlay();
}

// Frames a ship (it is long and low): the camera backs off and looks at its middle
function frameShip() { yaw = 0.5; pitch = 0.35; dist = 13; target.set(0, 1.2, 0); }

// Mirrors the arm lean of a custom mesh so the arms hang straight down, as the clips assume (ported from Nexus characters.js)
const zq = new THREE.Quaternion(), zn = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
function undoAPose(r) {
  if (!r.tilt) return;
  for (const k of ['L', 'R']) {
    const [up, fore, hand] = r.tilt[k];
    r.j['sh' + k].quaternion.multiply(zn.setFromAxisAngle(Z, -up));
    r.j['el' + k].quaternion.premultiply(zq.setFromAxisAngle(Z, up)).multiply(zn.setFromAxisAngle(Z, -fore));
    r.j['wr' + k].quaternion.premultiply(zq.setFromAxisAngle(Z, fore)).multiply(zn.setFromAxisAngle(Z, -hand));
  }
}

function setWire(on) {
  state.wire = on;
  if (!rig) return;
  rig.root.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.wireframe = on; }); });
}

// ------------------------------------------------------------------ motion
function pose(dt) {
  const c = CLIPS[state.clip];
  if (!c) return;
  if (state.playing) state.t += dt * state.speed;
  // A bad time (NaN from a zero-length clip, a stuck slider or a huge frame gap) would poison every joint and make all models vanish
  // until the page was reloaded, so it is put back to the start; and a looping clip's time is kept inside one cycle so it never grows.
  if (!Number.isFinite(state.t) || !(c.d > 0)) state.t = 0;
  if (c.loop) state.t %= c.d;
  else if (state.loop) state.t %= c.d;           // a one-shot clip wraps when Loop is on, and holds its last frame when it is off
  else state.t = Math.min(state.t, c.d);
  for (const b of rig.bones || BONES) rig.j[b].quaternion.identity();
  sample(CLIPS, rig, state.clip, state.t);
  placeGuns();
  undoAPose(rig);
  for (const side of ['R', 'L']) if (hasFingers(rig, side)) applyHand(rig, side, state.fingers[side]);   // the finger joints (a model that has them): the chosen hand pose
}


// ------------------------------------------------------------------ panel
const chip = (text, on, pick) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.classList.toggle('on', on); b.addEventListener('click', pick); return b; };

function renderKinds() {
  const box = $('kinds'); box.textContent = '';
  for (const k of KINDS) box.append(chip(NAMES[k] || k, k === state.kind, () => { state.kind = k; rebuild(); renderKinds(); updateInfo(); }));
}

function renderHands() {
  const box = $('hands'); box.textContent = '';
  for (const [side, label] of [['R', 'Right hand'], ['L', 'Left hand']]) {
    const row = document.createElement('div'); row.className = 'chips';
    const name = document.createElement('span'); name.className = 'note'; name.textContent = label + ': '; row.append(name);
    row.append(chip('None', !state.hands[side], () => { state.hands[side] = ''; rebuild(); renderHands(); }));
    for (const [k, text] of HAND_ITEMS) row.append(chip(text, state.hands[side] === k, () => {
      const g = k.startsWith('gun_') ? GUNS[k.slice(4)] : null, other = side === 'R' ? 'L' : 'R';
      if (g && g.two) { state.hands.R = k; state.hands.L = ''; }              // held in both hands: the weapon rides on the right, the left reaches for its front
      else { state.hands[side] = k; if (g && g.clip && state.hands[other] && state.hands[other].startsWith('gun_')) state.hands[other] = ''; }
      const want = g ? (g.clip || (g.stick ? 'idle' : null)) : null;
      if (want && CLIP_NAMES.includes(want)) { state.clip = want; state.t = 0; }
      rebuild(); renderHands(); updateInfo();
    }));
    box.append(row);
  }
}

// Hand poses, for a model with finger joints (the Smash Town player has them)
function renderFingers() {
  const box = $('fingers'); if (!box) return;
  box.textContent = '';
  const has = state.mode === 'mesh' && rig && !rig.static && ['R', 'L'].some(s => hasFingers(rig, s));
  if (!has) return;
  for (const [side, label] of [['R', 'Right hand pose'], ['L', 'Left hand pose']]) {
    if (!hasFingers(rig, side)) continue;
    const row = document.createElement('div'); row.className = 'chips';
    const name = document.createElement('span'); name.className = 'note'; name.textContent = label + ': '; row.append(name);
    row.append(chip('Model\'s own', !state.fingers[side], () => { state.fingers[side] = ''; renderFingers(); }));
    for (const [k, p] of Object.entries(HAND_POSES)) row.append(chip(p.label, state.fingers[side] === k, () => { state.fingers[side] = k; renderFingers(); }));
    box.append(row);
  }
}

function renderPresets() {
  const box = $('presets'); box.textContent = '';
  if (state.mode === 'ships') {
    for (const [id, label] of Object.entries(SHIP_FILES)) box.append(chip(label, id === state.ship, () => selectShip(id)));
    return;
  }
  if (state.mode === 'props') {
    for (const [id, label] of [...Object.entries(PROPS), ...Object.entries(USER_PROPS).map(([k, m]) => [k, m.name])]) box.append(chip(label, id === state.prop, () => { state.prop = id; rebuild(); renderPresets(); updateInfo(); }));
    return;
  }
  for (const [id, p] of Object.entries(PRESETS)) if (!hidden(id, p.label)) box.append(chip(p.label, id === state.preset, () => { state.preset = id; state.figure = {}; rebuild(); renderPresets(); renderClips(); renderSliders(); updateInfo(); }));
}

// Clip groups, by name (the first that matches), so the list can be narrowed to one kind of motion
const CLIP_GROUPS = [
  ['Idle & rest', /^(idle|kneel|seatWork|pullPlant|plant)/], ['Magic', /^mg/], ['Greatsword', /^gs/], ['Brawl', /^brawl/],
  ['Locomotion', /^(walk|run|strafe)/], ['Combat', /^(attack|slash|kick|block|impact|die|dive|dodge|shoot)/],
  ['Pistol', /^pistol/], ['Rifle', /^rifle/], ['Pro rifle', /^pro[A-Z]/],
];
const groupOf = (n) => (CLIP_GROUPS.find(([, re]) => re.test(n)) || ['Other'])[0];
state.clipGroup = 'All';

// The clips in the current group and matching the filter, in order (the list and the previous / next buttons use it)
function visibleClips() {
  const q = $('clipFilter').value.trim().toLowerCase();
  return CLIP_NAMES.filter(n => (state.clipGroup === 'All' || groupOf(n) === state.clipGroup) && (!q || n.toLowerCase().includes(q)));
}

function renderClips() {
  const box = $('clipGroups'), sel = $('clip');
  const names = ['All', ...CLIP_GROUPS.map(g => g[0]), 'Other'].filter(g => g === 'All' || CLIP_NAMES.some(n => groupOf(n) === g));
  box.textContent = '';
  for (const g of names) box.append(chip(g, g === state.clipGroup, () => { state.clipGroup = g; renderClips(); }));
  const list = visibleClips();
  sel.textContent = '';
  for (const n of list) {
    const o = document.createElement('option'); o.value = n; o.textContent = n; o.selected = n === state.clip; sel.append(o);
  }
  $('clipCount').textContent = `${list.length} clip${list.length === 1 ? '' : 's'}`;
}

// Steps to the previous or next clip in the visible list (wrapping round)
function stepClip(dir) {
  const list = visibleClips();
  if (!list.length) return;
  const i = list.indexOf(state.clip);
  state.clip = list[(i + dir + list.length) % list.length];
  state.t = 0; renderClips(); updateInfo();
}

// The body regions the size sliders are grouped under (each a collapsible section, so the list stays short)
const REGIONS = [['Head & neck', ['head', 'neck']], ['Torso', ['chest', 'torso', 'shoulder', 'pelvis']], ['Arms', ['upperArm', 'forearm', 'hand']], ['Legs & feet', ['thigh', 'shin', 'foot']]];
const openRegions = new Set();   // which regions are open, kept across redraws

// Chooses a ship: loads it the first time, then shows it with its own parts
async function selectShip(key) {
  if (key !== state.ship) state.shipSel = null;
  state.ship = key; renderPresets();
  try { await loadShip(key); } catch (err) { $('glbStatus').textContent = `Could not load ${SHIP_FILES[key]}: ${err.message}`; return; }
  if (state.ship !== key || state.mode !== 'ships') return;     // the user picked another ship, or left the mode, meanwhile
  frameShip(); rebuild(); renderPresets(); renderSliders(); updateInfo();
}

// The ship's parts: tick to show a part, click one to select it. The selected part can be moved, renamed, copied (a second sail,
// another barrel) or removed. Copies share the source's geometry, so they cost little.
function renderShipPanel() {
  const box = $('sliders'), old = box.querySelector('.shiplist');
  const keepScroll = old ? old.scrollTop : 0;
  box.textContent = '';
  if (!SHIPS[state.ship]) { const n = document.createElement('p'); n.className = 'note'; n.textContent = 'Loading the ship...'; box.append(n); return; }
  const parts = partsOf(), sel = parts.find(p => p.id === state.shipSel), ship = SHIPS[state.ship];
  const btn = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', fn); return b; };
  const note = (text) => { const n = document.createElement('p'); n.className = 'note'; n.textContent = text; return n; };
  const refresh = () => { syncShip(rig, partsOf(), state.shipSel); renderShipPanel(); };

  box.append(note('Tick a part to show or hide it. Click a part to select it: move, rename, copy or remove it.'));
  const row = document.createElement('div'); row.className = 'row';
  const count = document.createElement('span'); count.className = 'note';
  count.textContent = `${parts.filter(p => p.visible).length} of ${parts.length} shown`;
  row.append(btn('Show all', () => { parts.forEach(p => { p.visible = true; }); refresh(); }),
             btn('Reset parts', () => { state.shipParts[state.ship] = startParts(ship, PART_NAMES[state.ship]); state.shipSel = null; refresh(); }), count);
  box.append(row);

  const list = document.createElement('div'); list.className = 'shiplist';
  parts.forEach((p, i) => {
    const r = document.createElement('div'); r.className = 'shiprow' + (p.id === state.shipSel ? ' sel' : '');
    const cb = Object.assign(document.createElement('input'), { type: 'checkbox', checked: p.visible });
    cb.addEventListener('click', e => e.stopPropagation());
    cb.addEventListener('change', () => {                         // only the mesh changes: the list keeps its place
      p.visible = cb.checked; syncShip(rig, partsOf(), state.shipSel);
      count.textContent = `${parts.filter(x => x.visible).length} of ${parts.length} shown`;
    });
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = p.name;
    const sz = document.createElement('span'); sz.className = 'sz';
    const s = ship.parts[p.src].size; sz.textContent = `${s[0]}×${s[1]}×${s[2]} m`;
    r.append(cb, nm, sz);
    r.addEventListener('click', () => { state.shipSel = p.id; renderShipPanel(); });
    list.append(r);
  });
  box.append(list);
  list.scrollTop = keepScroll;

  if (!sel) { box.append(note('Select a part in the list to move, rename, copy or remove it.')); return; }
  const editor = document.createElement('div'); editor.className = 'part';
  const h = document.createElement('h3'); h.textContent = `Selected: ${sel.name}`;
  editor.append(h);
  const name = Object.assign(document.createElement('input'), { type: 'text', value: sel.name, placeholder: 'Name, for example Sail 2' });
  name.addEventListener('change', () => { sel.name = name.value.trim() || sel.name; renderShipPanel(); });
  editor.append(name);
  // move along each axis: x is across the ship, y up, z along it (or the other way round, as the ship is built)
  for (const [a, label] of [[0, 'Across (X)'], [1, 'Up (Y)'], [2, 'Along (Z)']]) {
    const r = document.createElement('div'); r.className = 'slider';
    const range = Object.assign(document.createElement('input'), { type: 'range', min: -6, max: 6, step: 0.05, value: sel.offset[a] });
    const num = Object.assign(document.createElement('input'), { type: 'number', min: -6, max: 6, step: 0.05, value: sel.offset[a].toFixed(2), className: 'num' });
    const put = (v) => { sel.offset[a] = v; range.value = v; num.value = v.toFixed(2); syncShip(rig, partsOf(), state.shipSel); };
    range.addEventListener('input', () => put(+range.value));
    num.addEventListener('change', () => put(clamp(+num.value || 0, -6, 6)));
    const lab = document.createElement('span'); lab.textContent = label;
    r.append(lab, range, num);
    editor.append(r);
  }
  const acts = document.createElement('div'); acts.className = 'row';
  acts.append(
    btn('Copy', () => {
      const c = { ...sel, id: 'c' + (++shipIds), name: `${sel.name} copy`, offset: [...sel.offset] };
      c.offset[longAxis(ship)] += 1;                            // one metre further along the ship, to be moved from there
      parts.splice(parts.indexOf(sel) + 1, 0, c);
      state.shipSel = c.id; refresh();
    }),
    btn('Remove', () => { parts.splice(parts.indexOf(sel), 1); state.shipSel = null; refresh(); }),
    btn('Back to place', () => { sel.offset = [0, 0, 0]; refresh(); }),
  );
  editor.append(acts);
  box.append(editor);
}

// The size sliders for the current mode. Each one writes into the edits (mesh) or the factors (figure) and updates the body.
function renderSliders() {
  const box = $('sliders'); box.textContent = '';
  if (state.mode === 'ships') { renderShipPanel(); return; }
  if (state.mode === 'props' || (PRESETS[state.preset].creature || PRESETS[state.preset].own) && state.mode === 'figure') {
    const n = document.createElement('p'); n.className = 'note';
    n.textContent = state.mode === 'props' ? 'Buildings are fixed, as the game builds them.' : 'Creatures are fixed, as the game builds them.';
    box.append(n); return;
  }
  // Custom meshes and the deformable built figures take the custom mesh's sliders; the stranger has its own.
  const deformed = state.mode === 'figure' && !!PRESETS[state.preset].builder && !!BUILDERS[PRESETS[state.preset].builder].deform;
  const meshStyle = state.mode === 'mesh' || deformed;
  const sup = state.mode === 'figure' && !deformed && PRESETS[state.preset].builder ? BUILDERS[PRESETS[state.preset].builder].supports : null;
  const list = (meshStyle ? MESH_PARTS : PARTS).filter(p => !sup || sup[p.id]);
  const keysOf = p => ['length', 'width', 'depth', 'height'].filter(k => p[k] && (!sup || sup[p.id].includes(k)));
  const get = (id, k) => meshStyle ? (state.edits[sides(id)[0]]?.[k] ?? 1) : (state.figure[id]?.[k] ?? 1);
  const set = (id, k, v) => {
    if (meshStyle) {
      const part = list.find(x => x.id === id), keys = part.linked ? ['length', 'width'] : [k];
      for (const s of sides(id)) { const e = { ...state.edits[s] }; for (const key of keys) e[key] = v; state.edits[s] = e; }
      if (rig.mesh) applyMeshEdits(); else rebuild();
    }
    else { state.figure[id] = { ...state.figure[id], [k]: v }; rebuild(); }
  };
  // reset one part: its factors go back to 1
  const resetPart = (id) => {
    if (meshStyle) { for (const s of sides(id)) delete state.edits[s]; if (rig.mesh) applyMeshEdits(); else rebuild(); }
    else { delete state.figure[id]; rebuild(); }
    renderSliders();
  };
  const row = (p, k, label) => {
    const [lo, hi] = p[k], r = document.createElement('div'); r.className = 'slider';
    const range = Object.assign(document.createElement('input'), { type: 'range', min: lo, max: hi, step: 0.01, value: get(p.id, k) });
    const num = Object.assign(document.createElement('input'), { type: 'number', min: lo, max: hi, step: 0.01, value: get(p.id, k).toFixed(2), className: 'num' });
    const name = document.createElement('span'); name.textContent = p.names?.[k] ?? label;
    const put = (v) => { set(p.id, k, v); range.value = v; num.value = v.toFixed(2); };
    range.addEventListener('input', () => put(+range.value));
    num.addEventListener('change', () => { const v = Math.min(hi, Math.max(lo, +num.value || 1)); put(v); });
    r.append(name, range, num);
    return r;
  };
  for (const [region, ids] of REGIONS) {
    const parts = list.filter(p => ids.includes(p.id));
    if (!parts.length) continue;
    const details = document.createElement('details'); details.className = 'region';
    details.open = openRegions.has(region);
    details.addEventListener('toggle', () => { if (details.open) openRegions.add(region); else openRegions.delete(region); });
    const summary = document.createElement('summary'); summary.textContent = region; details.append(summary);
    for (const p of parts) {
      const group = document.createElement('div'); group.className = 'part';
      const head = document.createElement('div'); head.className = 'part-head';
      const h = document.createElement('h3'); h.textContent = p.label;
      const rst = document.createElement('button'); rst.type = 'button'; rst.className = 'mini'; rst.textContent = 'Reset';
      rst.addEventListener('click', () => resetPart(p.id));
      head.append(h, rst); group.append(head);
      for (const [k, label] of [['length', 'Length'], ['width', 'Width'], ['depth', 'Depth'], ['height', 'Height']].filter(([k]) => keysOf(p).includes(k))) {
        if (p[k]) group.append(row(p, k, label));
      }
      details.append(group);
    }
    box.append(details);
  }
  const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'reset'; reset.textContent = 'Reset all sizes';
  reset.addEventListener('click', () => { if (meshStyle) { state.edits = {}; if (rig.mesh) applyMeshEdits(); else rebuild(); } else { state.figure = {}; rebuild(); } renderSliders(); });
  box.append(reset);
}

function renderModes() {
  $('modeMesh').classList.toggle('on', state.mode === 'mesh');
  $('modeFigure').classList.toggle('on', state.mode === 'figure');
  $('kinds').hidden = state.mode !== 'mesh';
  $('handsHead').hidden = $('hands').hidden = state.mode !== 'mesh';
  $('presets').hidden = state.mode !== 'figure' && state.mode !== 'props' && state.mode !== 'ships';
  $('presetsHead').hidden = state.mode === 'mesh';
  $('presetsHead').textContent = state.mode === 'props' ? 'Props' : state.mode === 'ships' ? 'Ships' : 'Body';
  $('modeProps').classList.toggle('on', state.mode === 'props');
  $('modeShips').classList.toggle('on', state.mode === 'ships');
  $('motion').hidden = state.mode === 'props' || state.mode === 'ships';   // static models: no clips to play
  $('sizesHead').textContent = state.mode === 'ships' ? 'Parts' : 'Sizes';
  $('exportCmf').hidden = state.mode === 'figure';
  $('modeNote').textContent = state.mode === 'mesh'
    ? 'Custom meshes from the Nexus crew. Sizes blend the skin, so big changes stretch the mesh.'
    : state.mode === 'props'
      ? 'Buildings and structures from Nightfall Settlement. They are static: no sizes or motion.'
      : state.mode === 'ships'
        ? 'Ships, each made of separate parts (sails, barrels, cannons). Hide a part, copy one for more, or remove it. Export keeps what is shown.'
        : (PRESETS[state.preset].creature || PRESETS[state.preset].own)
          ? 'A creature from Deepward, moving with its own code. Play makes it move; pause makes it idle.'
          : 'A figure built in code from primitives. Sizes rebuild the body, so it never stretches.';
}

function setMode(m) {
  if (state.mode === m) return;
  state.mode = m; rebuild(); renderModes(); renderPresets(); renderSliders(); updateInfo();
  if (m === 'ships') selectShip(state.ship);                   // loads the ship if it is not loaded yet
}

function updateInfo() {
  const c = CLIPS[state.clip];
  const label = state.mode === 'mesh' ? (NAMES[state.kind] || state.kind) : state.mode === 'props' ? propLabel(state.prop)
    : state.mode === 'ships' ? (SHIP_FILES[state.ship] || state.ship) : PRESETS[state.preset].label;
  let mid = state.clip;
  if (state.mode === 'ships') mid = SHIPS[state.ship] ? `${partsOf().filter(p => p.visible).length} of ${partsOf().length} parts` : '';
  else if (state.mode === 'props') mid = '';
  else if (state.mode === 'figure' && (PRESETS[state.preset].creature || PRESETS[state.preset].own)) mid = state.playing ? 'move' : 'idle';
  const time = state.mode === 'ships' ? '' : `${state.t.toFixed(2)} / ${c ? c.d.toFixed(2) : '0'} s`;
  const guns = rig && rig.guns && rig.guns.length ? 'guns v8' : '';   // (which version of the gun placement this is: so a screenshot shows what it ran)
  $('info').textContent = [label, mid, time, guns].filter(Boolean).join(' · ');
  if (c) { $('scrub').max = c.d; $('scrub').value = Math.min(state.t, c.d); }
  $('play').textContent = state.playing ? '❚❚ Pause' : '▶ Play';
}

function wirePanel() {
  $('modeMesh').addEventListener('click', () => setMode('mesh'));
  $('modeFigure').addEventListener('click', () => setMode('figure'));
  $('modeProps').addEventListener('click', () => setMode('props'));
  $('modeShips').addEventListener('click', () => setMode('ships'));
  $('clipFilter').addEventListener('input', renderClips);
  $('prevClip').addEventListener('click', () => stepClip(-1));
  $('nextClip').addEventListener('click', () => stepClip(1));
  $('clip').addEventListener('change', e => { state.clip = e.target.value; state.t = 0; updateInfo(); });
  $('play').addEventListener('click', () => { state.playing = !state.playing; updateInfo(); });
  $('restart').addEventListener('click', () => { state.t = 0; updateInfo(); });
  $('loop').addEventListener('change', e => { state.loop = e.target.checked; });
  $('speed').addEventListener('input', e => { state.speed = +e.target.value; $('speedV').textContent = state.speed.toFixed(2) + '×'; });
  $('scrub').addEventListener('input', e => { state.playing = false; state.t = +e.target.value; updateInfo(); });
  $('bones').addEventListener('change', e => { state.bones = e.target.checked; if (overlay) overlay.visible = state.bones && !!rig && !rig.static && !rig.creature; });
  $('wire').addEventListener('change', e => setWire(e.target.checked));
  $('exportCmf').addEventListener('click', exportCmf);
  $('glbFile').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    const status = $('glbStatus');
    status.textContent = `Converting ${file.name}...`;
    try {
      const key = 'upload' + (++uploads), buffer = await file.arrayBuffer();
      if (/\.cmf$/i.test(file.name)) {
        if (buffer.byteLength < 16) throw new Error(`the file is empty or incomplete (${buffer.byteLength} bytes): export it again`);
        const model = decodeCmf(buffer);
        if (!model.skinIndex) {                          // a static model (a prop): it opens in Props
          USER_PROPS[key] = model;
          state.mode = 'props'; state.prop = key;
          rebuild(); renderModes(); renderPresets(); renderSliders(); updateInfo();
          status.textContent = `Opened ${file.name} as a prop`;
          e.target.value = '';
          return;
        }
        DATA[key] = cmfToDataset(model, key);
        NAMES[key] = model.name;
      } else if (!(parseGlb(buffer).json.skins || []).length) {
        // no skeleton: a static model (a ship, a building), opened in Ships mode with its parts
        SHIP_FILES[key] = file.name.replace(/\.glb$/i, '');
        SHIPS[key] = parseShip(buffer, SHIP_FILES[key]);
        state.mode = 'ships'; state.ship = key; state.shipSel = null;
        frameShip(); rebuild(); renderModes(); renderPresets(); renderSliders(); updateInfo();
        status.textContent = `Opened ${file.name} as a ship`;
        e.target.value = '';
        return;
      } else {
        DATA[key] = await convertGlb(buffer, key, { height: 1.8, texture: { encode: jpegTexture, blank: blankTexture } });
        NAMES[key] = file.name.replace(/\.glb$/i, '');
      }
      KINDS = [...KINDS, key];
      state.mode = 'mesh'; state.kind = key;
      rebuild(); renderKinds(); renderModes(); renderSliders(); updateInfo();
      status.textContent = `Loaded ${file.name}`;
    } catch (err) {
      status.textContent = `Could not load ${file.name}: ${err.message}`;
    }
    e.target.value = '';
  });
}

// ------------------------------------------------------------------ camera and loop
function placeCamera() {
  camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(target);
}

function resize() {
  const el = $('stage');
  const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  camera.aspect = w / h; camera.fov = h > w ? 55 : 40; camera.updateProjectionMatrix();
}

function wireCamera() {
  const cv = renderer.domElement;
  const pts = new Map();          // the fingers (or the mouse) on the canvas, by pointer id
  let drag = null, pinch = null;

  // Moves the look-at point across the screen by (dx, dy) pixels: fingers moving right move the model right
  const panBy = (dx, dy) => {
    const k = dist * 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, cv.clientHeight);
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
    target.x = clamp(target.x - right[0] * dx * k, -6, 6);
    target.z = clamp(target.z - right[2] * dx * k, -6, 6);
    target.y = clamp(target.y + dy * k, -0.5, 3);
  };
  // The two points: their distance (for zoom) and their middle (for pan)
  const two = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  cv.addEventListener('pointerdown', e => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* already released */ }
    if (pts.size === 2) { pinch = two(); drag = null; }
    else if (pts.size === 1) drag = { x: e.clientX, y: e.clientY };
  });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const now = two();
      dist = clamp(dist * pinch.d / now.d, 1.5, 14);          // spreading the fingers zooms in
      panBy(now.x - pinch.x, now.y - pinch.y);                 // moving them together pans
      pinch = now;
    } else if (pts.size === 1 && drag) {
      yaw -= (e.clientX - drag.x) * 0.008; pitch = clamp(pitch + (e.clientY - drag.y) * 0.006, -0.2, 1.3);
      drag = { x: e.clientX, y: e.clientY };
    }
  });
  const end = e => {
    pts.delete(e.pointerId);
    pinch = null;
    if (pts.size === 1) { const [p] = pts.values(); drag = { x: p.x, y: p.y }; }
    else drag = null;
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { e.preventDefault(); dist = clamp(dist * (1 + e.deltaY * 0.001), 1.5, 14); }, { passive: false });
  cv.addEventListener('dblclick', () => { yaw = 0.5; pitch = 0.2; dist = 4.2; target.set(0, 0.9, 0); });
  window.addEventListener('resize', resize);
}

let last = performance.now();
function frame(now) {
  const gap = (now - last) / 1000; last = now;
  const dt = Number.isFinite(gap) ? Math.max(0, Math.min(0.05, gap)) : 0;   // never negative, never NaN
  if (rig) {
    if (rig.own) {
      // one of our own creatures: it walks while playing and idles when paused
      rig.t += dt * (state.playing ? 9 : 2.5);
      const c = rig.own, moving = state.playing, w = Math.sin(rig.t) * (moving ? 0.7 : 0);
      if (c.legs.length === 4 && ['thumper', 'fox', 'cloudling'].includes(PRESETS[state.preset].own)) { c.legs[0].rotation.x = w; c.legs[3].rotation.x = w; c.legs[1].rotation.x = -w; c.legs[2].rotation.x = -w; }
      c.update(rig.t, moving, false);
      updateInfo();
    } else if (rig.creature) animateCreature(rig, { mode: state.playing ? 'move' : 'idle', speed: 1 }, dt);
    else if (!rig.static) { pose(dt); updateOverlay(); }
    updateInfo();
  }
  placeCamera();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ start
resize(); wireCamera(); wirePanel();
rebuild(); renderKinds(); renderHands(); renderPresets(); renderClips(); renderModes(); renderSliders(); updateInfo();
requestAnimationFrame(frame);
loadBuiltIns();
