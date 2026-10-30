# Data

- `nexus/models.js`: the nine crew models from Nexus (`ruen`, `kyle`, `yuna`, `player`, `husk`, `brute`, `loader`, `enforcer`, `ceo`), copied from Nexus `js/models_data.js` as an ES module.
- `characters/`: models converted from `.glb` files with `tools/convert_glb.py` (created when you run it; not committed).
- Animation clips (the Mixamo-derived `DW_ANIMS` table from Nexus) are not in this repo yet. They go in as `data/anims.js`, once the licence question is settled. `src/mocap.js` plays any table in that format.
