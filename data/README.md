# Data

- `nexus/models.js`: the nine crew models from Nexus (`ruen`, `kyle`, `yuna`, `player`, `husk`, `brute`, `loader`, `enforcer`, `ceo`), copied from Nexus `js/models_data.js` as an ES module.
- `characters/`: models converted from `.glb` files with `tools/convert_glb.py` (created when you run it; not committed).
- `anims.js`: the Mixamo-derived clips (DW_ANIMS), in the format `src/mocap.js` plays. `gsJump` (Sword and Shield Jump, 0.97 s, apex at 0.5 s) was converted from an .fbx with `tools/fbx_to_clip.mjs`.
- `skins/`: the adventurer from the game Claymation. `sets.js` holds the head pieces (the banded leather helmet and face, cut from `source/skin_sheet.jpg`); the body is painted in code by `src/builders/adventurer_skin.js`. In the viewer, pick Adventurer (Claymation) under Built in code.
- Slash-while-moving clips in `anims.js`: `slashWalk1`, `slashRun1`, `slashWalk3`, `slashRun3`. Each is `slash1` or `slash3` for the pelvis, back, head and arms, with the legs (hips and knees) taken from `walk` or `run`, which keeps stepping under the slash. Made by `tools/make_slash_moves.mjs`.
- Creatures from the game Claymation: `src/builders/creatures.js` builds ten, painted in code: the Moss Hopper, Crystal Crawler, Gloom Wisp, Rust Golem, Pebble Imp (monsters) and the Cloudling, Thumper (and a rosy one), Clockhen, Lantern Fox and Skywhale (animals). Pick them under Built in code; Play makes them walk and pause makes them idle.

- `characters/claymation.js`: the Claymation character, converted from a rigged Mixamo-style `.glb` (`tools/convert_glb.py`, default height 1.8 m). Listed in the viewer as "Claymation character".

- `anims_guns.js`: 93 gun clips from four Mixamo packs (Pistol / Handgun Locomotion, Shooter, Pro Rifle, Basic Shooter), converted by `tools/fbx_pack_to_anims.mjs` with the map in `tools/gun_clips.json`. Same format as `anims.js`, plus `root` (how far the hips travel). Names start with `pistol`, `rifle` or `pro`. The viewer merges them into the Nexus clip set. See `docs/GUN_ANIMATIONS.md`.
