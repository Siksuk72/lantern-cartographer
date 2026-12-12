// gallery-data.js — the five flooded galleries Wren must chart, in order.
// Each entry is pure data: size, seed salt, gates, keepers, water allowance,
// and the palette the stone is painted with. Difficulty grows by size, by
// locked gates that force detours, and by keepers who patrol the corridors.

export const GALLERIES = [
  {
    name: 'The Drowned Antechamber',
    subtitle: 'where the river first learned the way in',
    cols: 13, rows: 9, salt: 101,
    gates: 0, keepers: ['Keeper Brine'], waterSeconds: 150,
    oilFonts: 2, chalk: 10,
    stone: '#1d4a4e', stoneDark: '#123338', floor: '#7e7a58', accent: '#e9b558',
  },
  {
    name: 'Gallery of Bells',
    subtitle: 'every corridor rings when the water moves',
    cols: 16, rows: 11, salt: 733,
    gates: 1, keepers: ['Keeper Brine', 'Keeper Silt'], waterSeconds: 165,
    oilFonts: 3, chalk: 12,
    stone: '#1c4653', stoneDark: '#102f3a', floor: '#7a7d5c', accent: '#f0c060',
  },
  {
    name: 'The Silt Library',
    subtitle: 'the books are gone; the shelves still argue',
    cols: 19, rows: 12, salt: 1499,
    gates: 2, keepers: ['Keeper Silt', 'Keeper Vane'], waterSeconds: 180,
    oilFonts: 3, chalk: 12,
    stone: '#23484a', stoneDark: '#153335', floor: '#837a56', accent: '#e5a94e',
  },
  {
    name: "Keeper's Crossing",
    subtitle: 'three lanterns went out here. Wren carries the fourth',
    cols: 22, rows: 14, salt: 2711,
    gates: 2, keepers: ['Keeper Brine', 'Keeper Silt', 'Keeper Vane'], waterSeconds: 195,
    oilFonts: 4, chalk: 14,
    stone: '#1a3f4c', stoneDark: '#0f2b36', floor: '#767c5e', accent: '#f2c66d',
  },
  {
    name: 'The Last Stair',
    subtitle: 'chart it, climb it, and let the water keep the rest',
    cols: 25, rows: 15, salt: 4093,
    gates: 3, keepers: ['Keeper Brine', 'Keeper Silt', 'Keeper Vane'], waterSeconds: 210,
    oilFonts: 4, chalk: 16,
    stone: '#173c46', stoneDark: '#0c2831', floor: '#7d7a5a', accent: '#ffd27a',
  },
];

export const KEEPER_LORE = {
  'Keeper Brine': 'smells of salt and old rope',
  'Keeper Silt': 'leaves muddy footprints, then none',
  'Keeper Vane': 'turns with every draught in the dark',
};
