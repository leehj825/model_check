# model_check

A small library for game characters. A character is either

1. **a custom mesh**: a rigged `.glb` converted once by `tools/convert_glb.py` into baked data (the same layout as Nexus's `js/models_data.js`), or
2. **a figure built in code**: primitives with sizes set by parameters (planned, Mode 2).

Both bind to the same 15-joint rig (`src/rig.js`), so any clip plays on either.

## Layout

```
src/rig.js        the joints, their parents, and the limb segments that can be resized
src/models.js     decodes baked characters into typed arrays (no three.js needed)
src/limbs.js      resizes limbs: length along a segment, width across it, blended through the skin weights
src/handposes.js  hand poses for models with finger joints (open, relaxed, fist, grip, point, peace, thumbs up, OK, rock): the clips drive only the 15 body joints
src/mocap.js      plays motion-capture clips on any rig (ported from Nexus js/mocap.js; needs three.js)
src/figure.js     Mode 2: a figure built in code, sized by part (the sliders are listed in PARTS)
src/viewer.js     the viewer page (both modes, clips, sizes)
src/builders/     characters ported from the games' own code: stranger.js (Nexus), vending.js (Vending Machine Tycoon),
                  nightfall.js (Nightfall Settlement leader), deepward.js (Deepward hero); index.js registers them.
                  deform.js sizes the three game figures (vending, Nightfall leader, Deepward hero) with the custom mesh's sliders:
                  each mesh moves with the joint it hangs from, and the joints move with it, so the clips still drive the body.
index.html        the viewer page
vendor/           three.js r128 (MIT, see LICENSE-three.txt), loaded as a global THREE
tools/vehicle_to_cmf.py   a vehicle .glb (one mesh, wheels included) -> data/vehicles/<name>.cmf with the wheels split off as parts (the cars face +z, the scooter -x)
tools/rig_by_transfer.py   gives an unrigged humanoid .glb a skeleton by copying the skin weights of a rigged one (used for Donna)
tools/convert_glb.py   .glb -> data/characters/<name>.js (Mode 1 converter; uses numpy and Pillow)
data/nexus/       the Nexus crew models
data/vehicles/    the vehicles of Smash Town (sedan, taxi, sports car, supercar, muscle car, pickup truck, limo, scooter) as .cmf: each wheel is a part with its axle centre and radius (shown in the Props list)
data/characters/*.cmf   the hero of Smash Town (smashtown_player) and its people (mr_park, bonnie, kane, mayor_bigsby, wealthy_bodyguard, street_brawler, civic, street_pedestrian_*, gang0..gang4), made with tools/convert_glb.py --cmf. The hero, a common model file (docs/CMF.md): 45 bones (the 15 of the rig and the fingers), 6,372 vertices, textured
data/anims.js     the clips from Nexus (DW_ANIMS), copied from js/anims*.js
data/anims_guns.js  93 gun clips from four Mixamo packs (pistol*, rifle*, pro*), see docs/GUN_ANIMATIONS.md
tests/            node --test (npm test)
```

## Converting a .glb

```sh
python3 tools/convert_glb.py path/to/model.glb <name> --out data/characters
```

Conventions: a skinned mesh with a Mixamo-style skeleton (Hips, Spine, Neck, Left/RightArm, ForeArm, Hand, UpLeg, Leg, Foot). Feet at y = 0, facing +Z, Left = +x. The arms are turned to hang straight down, and the height is set with `--height` (default 1.8 m).

`--rigid` gives hard skin weights: each vertex follows only its one strongest joint (the fingers go to the wrist), so every part (head, torso, upper arm, forearm, hand, thigh, shin, foot) bends on its own and never drags a neighbouring part. The Claymation (Tripo) character is converted this way (`python3 tools/convert_glb.py model.glb claymation_tripo --rigid`) and sits beside the other Claymation character in the viewer.

`tools/convert_parts.py` converts a different kind of .glb: a character made of separate parts (a T-pose, one mesh per part, no skeleton, thin connector rods between the parts). It removes the connector rods, cuts the parts where a rod sat, and binds every piece rigidly to one joint of the rig, so each piece moves on its own and never drags another. The pieces are also slid together along their limbs until neighbours touch (the hanging arms are also slid against the torso sides; `--keep-gaps` leaves them where the file has them, with the gaps the rods filled). The Claymation (parts) character is made this way (`python3 tools/convert_parts.py parts.glb claymation_parts`). Its parts were then resized by hand in the viewer and exported as `.cmf`; `python3 tools/cmf_to_dataset.py model.cmf claymation_parts --sink 0.04` (`--sink` lowers the torso, head and arms so the thigh tops reach into the body) turns such a file back into the dataset in `data/characters/`.

`tools/convert_part_meshes.py` converts a third kind of parts model: one mesh per part, each part with its own texture, and thin connector rods between them (the Claymation game's woman, man, guard and knight: `python3 tools/convert_part_meshes.py woman.glb claymation_woman`). It removes the rods (also the ones welded onto a part, and the loose scraps they leave), closes the holes the rods leave in the parts, gives every part to one joint at full weight, slides the parts so they touch, hangs the arms down and packs the textures into one atlas. The parts are scaled to the proportions of Claymation (parts) (legs, trunk, head and arms are the same share of the height, the thighs reach into the trunk, the arms hang against it; `--no-match` keeps the file's own sizes; the woman's rods are thicker than the others, so she is converted with `--rod-width 0.036`). The parts of each limb are lined up on one centre so the limbs are straight, and a guard's lower leg is cut into shin and boot. A long arm part is cut into upper arm and forearm, a forearm-and-hand part into forearm and hand; a sleeve and the bare upper arm stay together on the shoulder joint. They are in the picker as Claymation woman, man, guard, knight, shadow cultist, goblin and bandit. The iron and diamond armor models of the player (a whole armored figure, arms at an angle, the diamond helmet joined to its chestplate) are made with `--keep-wires --apose` (`--head-cut 0.745` for the diamond one): `--apose` turns each arm level about its shoulder first, and `--head-cut` cuts a mesh that holds both the body and the head.

`tools/convert_props.py` converts a .glb of weapons and tools (a dagger and a bag, a sword and a shield, a staff, a hammer, an axe) into one static module per prop, `data/characters/weapon_<name>.js`: the parts of a prop are packed into one texture, the prop is scaled to a length in metres and moved so that the point where a hand holds it is the origin, its length along +y (`python3 tools/convert_props.py sword.glb sword:0.85:0.14 shield:0.75:0.5`). They are not in the model list; they are the choices of Hand items.

In the mesh mode, **Hand items** puts a weapon or tool in either hand of the selected character: sword, dagger, axe, crystal staff, hammer, shield or bag. They ride on the wrist joints, so they follow every clip, and are held as the Claymation game holds them (the blade up and a little forward; a shield on the arm with its face out). The choice stays when you pick another character. It is not part of an exported `.cmf`.

## Creatures and props

- **Built in code > Spider, Wolf, Boar, Mimic (Deepward):** the game's own creature builders and motion (`src/builders/deepward.js`). Play makes them move, pause makes them idle.
- **Built in code > Ashen Oath (잿빛 서약):** the 18 characters of the game (warrior, dwarf, archer, mage, cleric, rogue, goblins, orc, skeleton, shield guard, ogre, Ash Knight, Ash Lord, necromancer, Ash Priest, refugee) from `src/builders/ashenoath/` (copies of the game's `src/entities/rig`), played with the game's own clips (`data/anims_ashenoath.js`: idle, idleSword, idleStaff, run, slash, slashHeavy, stab, shoot, cast, heal, hit, die).
- **Props:** the Nightfall Settlement buildings and structures (well, blacksmith, archery range, tent, tree, campfire, fence, wall), static, from `data/props/structures.js` (`src/props.js`). They can be exported as static `.cmf` files.
- **Ships:** four ships (merchant, fishing boat, large frigate, pirate) from `data/ships/*.glb`, each made of separate parts (`src/ships.js`, `src/shipRig.js`). In the Parts list you can tick a part to show or hide it (for example a barrel or a cannon), select one to move it, rename it, copy it (a second sail is one copy) or remove it. Export keeps the parts shown, merged into one static `.cmf`. Parts are named Part 1, Part 2 and so on, as the .glb gives them: rename them to keep track.
- Not yet: a general four-legged rig that takes the humanoid clips.

## Android debug APK

`android/` wraps the viewer in a full-screen WebView (the files at the repository root are copied into the APK when it is built). The workflow `.github/workflows/android-debug.yml` builds a debug APK on pushes and pull requests that touch the viewer or `android/`, and on demand (Actions > Android debug APK > Run workflow). Download the APK from the run's **model-check-debug-apk** artifact and install it on a phone. The app's id is `io.github.leehj825.modelcheck`, with `.debug` added for the debug build. The file picker in the WebView opens the phone's files, so GLB and .cmf files can be loaded on the device.

To build it yourself you need JDK 17, the Android SDK (platform 34) and Gradle 8.9: `cd android && gradle assembleDebug`.

## Exporting a model (.cmf)

In custom mode, "Export .cmf" saves the selected model as one common model file, with its rig, the current sizes and textures. The format is described in `docs/CMF.md`. The reader is `src/cmf.js`, which has no dependencies. The picker also opens `.cmf` files.

## Loading a GLB in the viewer

In custom mode, "Load a GLB model" takes a rigged (skinned) `.glb` file and converts it in the browser (`src/glb.js`, the same conversion as `tools/convert_glb.py`). The model is then listed and can be sized and animated like the others. It is kept only for the page's session: reloading the page clears it.

## Converted models

The Nexus crew Ruen, Kyle, Yuna, Jin (`player`), The CEO and Enforcer are converted from their source GLB files (`data/characters/*.js`) and replace the baked data for those keys. Husk, Husk Brute and Loader Mech stay on the baked data. The built-in figures each get a thumb and a block for the other four fingers on each hand (`src/builders/hands.js`).

## Converted models and the grab

`tools/convert_glb.py` also keeps the finger joints of a Mixamo-style skeleton (three per finger, both hands), so the hand size edits carry them. The viewer does not pose the fingers.

## Limb editing

The custom-mesh sliders work on regions of the body: head, neck, chest, waist, shoulders, hips, upper arms, forearms, hands, thighs, shins and feet. The neck, head, chest, shoulders, hands and feet are placed from the rest joints (`regions()` in `src/limbs.js`), so they are approximate; the others follow the bones.


```js
import { decode, editLimbs } from './src/index.js';
const char = decode(data, 'ruen');
const { pos, joints } = editLimbs(char, {
  upperArmL: { length: 1.1 },
  thighR: { length: 1.05, width: 0.9 },
});
```

Factors are relative to 1. Length changes stretch the segment and move the joints beyond it; width scales the rest of the segment across its axis. Large changes (beyond about ±25%) will look stretched, because the vertices are moved, not re-modelled.

## Viewer

Serve the folder and open it in a browser (no build step):

```sh
python3 -m http.server 8080
# then open http://localhost:8080/index.html
```

- **Custom mesh**: pick a Nexus crew member, play clips, and resize the body parts. The sizes blend the skin, so large changes stretch the mesh.
- **Built in code**: a figure from primitives (`src/figure.js`). Each size slider rebuilds the body, so it never stretches. The same clips play on it. Presets give the figure the proportions and colours of four characters from other projects: the Nexus Stranger, the Vending Machine Tycoon player, the Nightfall Settlement leader and the Deepward player. They are close approximations built from primitives, not exact copies.

## Tests

```sh
npm test
```
