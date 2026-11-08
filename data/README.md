# Data

- `nexus/models.js`: the nine crew models from Nexus (`ruen`, `kyle`, `yuna`, `player`, `husk`, `brute`, `loader`, `enforcer`, `ceo`), copied from Nexus `js/models_data.js` as an ES module.
- `characters/`: models converted from `.glb` files with `tools/convert_glb.py` (created when you run it; not committed).
- `anims.js`: the Mixamo-derived clips (DW_ANIMS), in the format `src/mocap.js` plays. `gsJump` (Sword and Shield Jump, 0.97 s, apex at 0.5 s) was converted from an .fbx with `tools/fbx_to_clip.mjs`.
