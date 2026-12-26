import { SOLID, WALKABLE, NPC_TILES } from './tiles.js';

export const SCREEN_W = 20;
export const SCREEN_H = 18;

// Mondo 2x2 schermate, in ordine: alto-sinistra, alto-destra, basso-sinistra,
// basso-destra. Ogni schermata e' 20x18 tile da 8x8, come lo schermo GBC.
const SCREENS = [
  // Villaggio: quattro edifici, uno per release.
  [
    '####################',
    '#..................#',
    '#..RRR......RRR....#',
    '#..RRR......RRR....#',
    '#..W1W......W2W....#',
    '#...=........=.....#',
    '#...=....a...=.....#',
    '#===================',
    '#...=........=.....#',
    '#...=....K...=.....#',
    '#...=........=.....#',
    '#..ff......ff......#',
    '#..................#',
    '#..RRR......RRR....#',
    '#..RRR......RRR....#',
    '#..W3W......W4W....#',
    '#...=........=.....#',
    '####=########=######',
  ],
  // Parco: stagno, panchina, jukebox, secondo NPC.
  [
    '####################',
    '#..................#',
    '#...~~~~~~.........#',
    '#...~~~~~~.........#',
    '#...~~~~~~....b....#',
    '#...~~~~~~.........#',
    '#..................#',
    '====================',
    '#..................#',
    '#....K.............#',
    '#..................#',
    '#..S...............#',
    '#..................#',
    '#..ff....ff........#',
    '#..................#',
    '#..................#',
    '#..................#',
    '####################',
  ],
  // Bosco a sud.
  [
    '####=########=######',
    '#...=........=.....#',
    '#...=........=.....#',
    '#.rr=....rr..=.....#',
    '#...=....r...=.....#',
    '#...================',
    '#..................#',
    '#...rr.....rr......#',
    '#..................#',
    '#..................#',
    '#..S.....rr........#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '####################',
  ],
  // Riva: acqua a est, la strada arriva dal bosco.
  [
    '####################',
    '#..................#',
    '#.........~~~~~~~~~#',
    '#.........~~~~~~~~~#',
    '#.........~~~~~~~~~#',
    '====================',
    '#.........~~~~~~~~~#',
    '#..................#',
    '#..S...............#',
    '#..................#',
    '#..rr..............#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '####################',
  ],
];

export const WORLD_COLS = SCREEN_W * 2;
export const WORLD_ROWS = SCREEN_H * 2;

export function screenIndexOf(gridX, gridY) {
  const sx = Math.min(1, Math.max(0, Math.floor(gridX / SCREEN_W)));
  const sy = Math.min(1, Math.max(0, Math.floor(gridY / SCREEN_H)));
  return sy * 2 + sx;
}

export function screenRowsFor(gridX, gridY) {
  const sx = Math.min(1, Math.floor(gridX / SCREEN_W));
  const sy = Math.min(1, Math.floor(gridY / SCREEN_H));
  return SCREENS[sy * 2 + sx];
}

export function tileAt(gridX, gridY) {
  if (gridX < 0 || gridY < 0 || gridX >= WORLD_COLS || gridY >= WORLD_ROWS) return '#';
  const rows = screenRowsFor(gridX, gridY);
  const row = rows[gridY % SCREEN_H];
  return row[gridX % SCREEN_W];
}

export function isWalkable(gridX, gridY) {
  const char = tileAt(gridX, gridY);
  if (NPC_TILES.has(char)) return false;
  return WALKABLE.has(char) && !SOLID.has(char);
}

export const SCREEN_LABELS = ['VIL', 'PARK', 'WOOD', 'SHOR'];

export const NPCS = [
  {
    x: 9,
    y: 6,
    variant: 0,
    name: 'ARTIST',
    lines: [
      'THIS IS A MAP OF THE CATALOGUE, NOT A GAME.',
      'EVERY DOOR IS A RELEASE. PRESS Z TO WALK IN.',
      'ESC TAKES YOU BACK TO THE TITLE. THE REAL SITE IS THE HTML ONE.',
    ],
  },
  {
    x: 34,
    y: 4,
    variant: 1,
    name: 'ENGINEER',
    lines: [
      'THE STREAMS COME FROM FAIRCAMP, NOT FROM HERE.',
      'IF A TRACK WILL NOT START, LOOK AT THE SITE.',
      'THE CATALOGUE IS BUILT FROM CATALOG.JSON.',
    ],
  },
];

export const SIGN_TEXTS = {
  '23,11': ['TOMMASOCROCE.IT', 'THE REAL SITE IS THE HTML ONE.'],
  '3,28': ['WOODS', 'THE OTHER RELEASES COME AFTER THE POC.'],
  '23,26': ['SHORE', 'WATER TO THE EAST. NOTHING MORE.'],
};

export function signTextAt(gridX, gridY) {
  return SIGN_TEXTS[`${gridX},${gridY}`] || ['', ''];
}

export function npcAt(gridX, gridY) {
  return NPCS.find((npc) => npc.x === gridX && npc.y === gridY) || null;
}

// Validazione usata dai test: ogni schermata deve essere 18 righe da 20 tile.
export function validateWorld() {
  const problems = [];
  SCREENS.forEach((rows, index) => {
    if (rows.length !== SCREEN_H) problems.push(`screen ${index}: ${rows.length} rows`);
    rows.forEach((row, rowIndex) => {
      if (row.length !== SCREEN_W) {
        problems.push(`screen ${index} row ${rowIndex}: ${row.length} tiles`);
      }
    });
  });
  return problems;
}

export { SCREENS };
