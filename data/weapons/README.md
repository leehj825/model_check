# Weapons pack (weapons.glb)
One mesh with 16 separate pieces on one texture atlas (see weapons_sheet.jpg). `python3 tools/split_weapons.py` writes one glb per weapon to data/weapons/split/ (each recentred on its own bounds, bottom at y=0).
Pieces (by order of x): 0 pistol, 1 fists, 2 bat, 3 SMG, 4 baton, 5+7 spike strip, 6 paintball gun, 8-10 stray scraps of the sheet (traffic light, sign, plate: not used), 11 shotgun, 12 C4, 13 smoke grenade, 14 rocket launcher, 15 grenade.
