// Names for the parts of each ship, by the part's name in its .glb (tripo_part_N). A part not listed keeps its number ("Part N").
// The merchant names are guesses from each part's shape and place (tall thin flat = sail, small block on deck = cargo or barrel,
// long thin = mast or yard, large = hull and deck). Check them in the Ships mode and correct them here.
export default {
  merchant: {
    tripo_part_3: 'Sail (guess) 1', tripo_part_0: 'Sail (guess) 2', tripo_part_1: 'Sail (guess) 3', tripo_part_5: 'Sail (guess) 4', tripo_part_8: 'Sail (guess) 5', tripo_part_38: 'Sail (guess) 6',
    tripo_part_10: 'Main mast (guess)', tripo_part_24: 'Yard (guess) 1', tripo_part_27: 'Yard (guess) 2', tripo_part_28: 'Yard (guess) 3',
    tripo_part_9: 'Cargo (guess) 1', tripo_part_15: 'Barrel (guess) 1', tripo_part_16: 'Barrel (guess) 2', tripo_part_17: 'Barrel (guess) 3', tripo_part_21: 'Barrel (guess) 4',
    tripo_part_23: 'Barrel (guess) 5', tripo_part_25: 'Barrel (guess) 6', tripo_part_31: 'Barrel (guess) 7', tripo_part_32: 'Barrel (guess) 8', tripo_part_34: 'Barrel (guess) 9',
    tripo_part_26: 'Cannon? (guess) 1', tripo_part_30: 'Cannon? (guess) 2', tripo_part_33: 'Cannon? (guess) 3', tripo_part_36: 'Cannon? (guess) 4',
    tripo_part_2: 'Hull (guess) 1', tripo_part_4: 'Hull (guess) 2', tripo_part_6: 'Deck (guess) 1', tripo_part_7: 'Deck (guess) 2',
    tripo_part_11: 'Deck (guess) 3', tripo_part_12: 'Deck (guess) 4', tripo_part_14: 'Deck (guess) 5', tripo_part_22: 'Deck (guess) 6',
  },
  trading_merchant: {
    // hull and sails are large; the cabin sits on the deck; the small blocks are cargo; the thin spars are yards
    tripo_part_0: 'Hull (guess)', tripo_part_1: 'Sail (guess) 1', tripo_part_2: 'Sail (guess) 2', tripo_part_3: 'Sail (guess) 3',
    tripo_part_4: 'Sail (guess) 4', tripo_part_5: 'Top sail (guess)', tripo_part_6: 'Pennant? (guess)',
    tripo_part_7: 'Deckhouse (guess)', tripo_part_8: 'Cargo (guess) 1', tripo_part_9: 'Cargo (guess) 2', tripo_part_10: 'Cargo (guess) 3',
    tripo_part_11: 'Fitting (guess) port', tripo_part_12: 'Fitting (guess) starboard',
    tripo_part_13: 'Yard (guess) 1', tripo_part_14: 'Yard (guess) 2',
  },
};
