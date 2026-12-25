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

export const SCREEN_LABELS = ['VIL', 'PAR', 'BOS', 'RIV'];

export const NPCS = [
  {
    x: 9,
    y: 6,
    variant: 0,
    name: 'ARTISTA',
    lines: [
      'QUESTA E UNA MAPPA DEL CATALOGO, NON UN GIOCO.',
      'OGNI PORTA E UNA RELEASE. PREMI Z PER ENTRARE.',
      'CON ESC TORNI AL TITOLO. IL SITO VERO E QUELLO HTML.',
    ],
  },
  {
    x: 34,
    y: 4,
    variant: 1,
    name: 'TECNICO',
    lines: [
      'GLI STREAM ARRIVANO DA FAIRCAMP, NON DA QUI.',
      'SE UN BRANO NON PARTE, GUARDA IL SITO.',
      'IL CATALOGO E GENERATO DA CATALOG.JSON.',
    ],
  },
];

export const SIGN_TEXTS = {
  '23,11': ['TOMMASOCROCE.IT', 'IL SITO VERO E QUELLO HTML.'],
  '3,28': ['BOSCO', 'LE ALTRE RELEASE ARRIVANO DOPO IL POC.'],
  '23,26': ['RIVA', 'ACQUA A EST. NULLA DI PIU.'],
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
    if (rows.length !== SCREEN_H) problems.push(`schermata ${index}: ${rows.length} righe`);
    rows.forEach((row, rowIndex) => {
      if (row.length !== SCREEN_W) {
        problems.push(`schermata ${index} riga ${rowIndex}: ${row.length} tile`);
      }
    });
  });
  return problems;
}

export { SCREENS };
