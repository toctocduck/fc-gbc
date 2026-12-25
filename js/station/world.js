// La stazione come dato: griglia di celle, locali, terminali, poster, luci.
// Nessuna dipendenza dal rendering, cosi' i test possono percorrerla davvero.
import { CELL, GRID } from './config.js';

export const WALL_HEIGHT = 3.0;

// Celle aperte: locale centrale, quattro locali per le release, quattro
// collegamenti di una cella. Tutto il resto e' muro.
const OPEN = [];
function openRect(x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) OPEN.push({ x, y });
  }
}
openRect(5, 5, 7, 7);   // locale centrale
openRect(4, 1, 8, 3);   // nord
openRect(4, 9, 8, 11);  // sud
openRect(1, 4, 3, 8);   // ovest
openRect(9, 4, 11, 8);  // est
openRect(6, 4, 6, 4);   // collegamento nord
openRect(6, 8, 6, 8);   // collegamento sud
openRect(4, 6, 4, 6);   // collegamento ovest
openRect(8, 6, 8, 6);   // collegamento est

const OPEN_SET = new Set(OPEN.map((cell) => `${cell.x},${cell.y}`));

export function isOpenCell(cx, cy) {
  if (cx < 0 || cy < 0 || cx >= GRID || cy >= GRID) return false;
  return OPEN_SET.has(`${cx},${cy}`);
}

// Centro in metri di una cella.
export function cellCenter(cx, cy) {
  return { x: (cx + 0.5) * CELL, z: (cy + 0.5) * CELL };
}

// Bordo in metri di un lato di cella. side: 'n' | 's' | 'e' | 'w'
export function cellEdge(cx, cy, side) {
  const center = cellCenter(cx, cy);
  if (side === 'n') return { x: center.x, z: cy * CELL };
  if (side === 's') return { x: center.x, z: (cy + 1) * CELL };
  if (side === 'w') return { x: cx * CELL, z: center.z };
  return { x: (cx + 1) * CELL, z: center.z };
}

export const ROOMS = [
  { id: 'nord', label: 'MODULO NORD', slot: 0, cells: { x0: 4, y0: 1, x1: 8, y1: 3 } },
  { id: 'est', label: 'MODULO EST', slot: 1, cells: { x0: 9, y0: 4, x1: 11, y1: 8 } },
  { id: 'sud', label: 'MODULO SUD', slot: 2, cells: { x0: 4, y0: 9, x1: 8, y1: 11 } },
  { id: 'ovest', label: 'MODULO OVEST', slot: 3, cells: { x0: 1, y0: 4, x1: 3, y1: 8 } },
  { id: 'centrale', label: 'SALA CENTRALE', slot: null, cells: { x0: 5, y0: 5, x1: 7, y1: 7 } },
];

// I terminali sono a parete: niente collisione, si legge stando davanti.
// `n` e' la normale che esce dal muro verso il locale.
export const TERMINALS = [
  {
    id: 'nord', kind: 'release', slot: 0, room: 'nord',
    cell: { x: 6, y: 0 }, side: 's', n: { x: 0, z: 1 },
    stand: { cx: 6, cy: 1 },
    label: 'TERMINALE NORD',
  },
  {
    id: 'est', kind: 'release', slot: 1, room: 'est',
    cell: { x: 12, y: 6 }, side: 'w', n: { x: -1, z: 0 },
    stand: { cx: 11, cy: 6 },
    label: 'TERMINALE EST',
  },
  {
    id: 'sud', kind: 'release', slot: 2, room: 'sud',
    cell: { x: 6, y: 12 }, side: 'n', n: { x: 0, z: -1 },
    stand: { cx: 6, cy: 11 },
    label: 'TERMINALE SUD',
  },
  {
    id: 'ovest', kind: 'release', slot: 3, room: 'ovest',
    cell: { x: 0, y: 6 }, side: 'e', n: { x: 1, z: 0 },
    stand: { cx: 1, cy: 6 },
    label: 'TERMINALE OVEST',
  },
  {
    id: 'radio', kind: 'radio', slot: null, room: 'centrale',
    cell: { x: 5, y: 4 }, side: 's', n: { x: 0, z: 1 },
    stand: { cx: 5, cy: 5 },
    label: 'RADIO DI BORDO',
  },
  {
    id: 'placca', kind: 'credits', slot: null, room: 'centrale',
    cell: { x: 7, y: 8 }, side: 'n', n: { x: 0, z: -1 },
    stand: { cx: 7, cy: 7 },
    label: 'PLACCA',
  },
].map((terminal) => {
  const edge = cellEdge(terminal.cell.x, terminal.cell.y, terminal.side);
  const stand = cellCenter(terminal.stand.cx, terminal.stand.cy);
  return {
    ...terminal,
    x: edge.x,
    z: edge.z,
    standX: stand.x,
    standZ: stand.z,
    // Direzione che il giocatore deve guardare per leggere: opposta alla normale.
    look: { x: -terminal.n.x, z: -terminal.n.z },
  };
});

export const SPAWN = { x: 20.8, z: 27.0, yaw: 0 };

export const LIGHTS = [
  { x: 20.8, z: 20.8, y: 2.7, color: 0xffd0a0, intensity: 26, distance: 16 },
  { x: 20.8, z: 8.0, y: 2.7, color: 0xffc890, intensity: 18, distance: 12 },
  { x: 20.8, z: 34.0, y: 2.7, color: 0xbfd8ff, intensity: 18, distance: 12 },
  { x: 35.0, z: 20.8, y: 2.7, color: 0xbfd8ff, intensity: 18, distance: 12 },
  { x: 6.5, z: 20.8, y: 2.7, color: 0xffc890, intensity: 18, distance: 12 },
];

// Finestre: due per locale, ai lati del terminale, sul muro esterno.
export const WINDOWS = [
  { room: 'nord', cell: { x: 4, y: 0 }, side: 's', width: 2.0, height: 1.2, y: 1.7 },
  { room: 'nord', cell: { x: 8, y: 0 }, side: 's', width: 2.0, height: 1.2, y: 1.7 },
  { room: 'est', cell: { x: 12, y: 4 }, side: 'w', width: 2.0, height: 1.2, y: 1.7 },
  { room: 'est', cell: { x: 12, y: 8 }, side: 'w', width: 2.0, height: 1.2, y: 1.7 },
  { room: 'sud', cell: { x: 4, y: 12 }, side: 'n', width: 2.0, height: 1.2, y: 1.7 },
  { room: 'sud', cell: { x: 8, y: 12 }, side: 'n', width: 2.0, height: 1.2, y: 1.7 },
  { room: 'ovest', cell: { x: 0, y: 4 }, side: 'e', width: 2.0, height: 1.2, y: 1.7 },
  { room: 'ovest', cell: { x: 0, y: 8 }, side: 'e', width: 2.0, height: 1.2, y: 1.7 },
].map((item) => {
  const edge = cellEdge(item.cell.x, item.cell.y, item.side);
  const normal = { n: { x: 0, z: 1 }, s: { x: 0, z: -1 }, w: { x: 1, z: 0 }, e: { x: -1, z: 0 } }[item.side];
  return { ...item, x: edge.x, z: edge.z, n: normal };
});

// Celle di muro che toccano un locale aperto: sono le uniche da disegnare.
export const WALL_CELLS = (() => {
  const cells = [];
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (isOpenCell(x, y)) continue;
      const touches =
        isOpenCell(x - 1, y) || isOpenCell(x + 1, y) ||
        isOpenCell(x, y - 1) || isOpenCell(x, y + 1) ||
        isOpenCell(x - 1, y - 1) || isOpenCell(x + 1, y - 1) ||
        isOpenCell(x - 1, y + 1) || isOpenCell(x + 1, y + 1);
      if (touches) cells.push({ x, y });
    }
  }
  return cells;
})();

// Validazione usata dai test: locali coerenti, terminali leggibili, tutto
// raggiungibile a piedi dalla posizione iniziale.
export function validateStation() {
  const problems = [];

  ROOMS.forEach((room) => {
    const { x0, y0, x1, y1 } = room.cells;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (!isOpenCell(x, y)) problems.push(`${room.id}: cella ${x},${y} chiusa`);
      }
    }
  });

  TERMINALS.forEach((terminal) => {
    if (isOpenCell(terminal.cell.x, terminal.cell.y)) {
      problems.push(`${terminal.id}: il terminale sta in una cella aperta`);
    }
    if (!isOpenCell(terminal.stand.cx, terminal.stand.cy)) {
      problems.push(`${terminal.id}: la cella davanti (${terminal.stand.cx},${terminal.stand.cy}) e chiusa`);
    }
    const dist = Math.hypot(terminal.x - terminal.standX, terminal.z - terminal.standZ);
    if (dist > 2.2) problems.push(`${terminal.id}: troppo lontano da chi lo legge (${dist.toFixed(2)} m)`);
  });

  const seen = new Set();
  const startCell = { x: Math.floor(SPAWN.x / CELL), y: Math.floor(SPAWN.z / CELL) };
  if (!isOpenCell(startCell.x, startCell.y)) problems.push('la partenza non e in una cella aperta');
  const queue = [startCell];
  seen.add(`${startCell.x},${startCell.y}`);
  while (queue.length) {
    const { x, y } = queue.shift();
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
      const key = `${x + dx},${y + dy}`;
      if (seen.has(key) || !isOpenCell(x + dx, y + dy)) return;
      seen.add(key);
      queue.push({ x: x + dx, y: y + dy });
    });
  }
  TERMINALS.forEach((terminal) => {
    if (!seen.has(`${terminal.stand.cx},${terminal.stand.cy}`)) {
      problems.push(`${terminal.id}: non raggiungibile a piedi`);
    }
  });
  if (isOpenCell(SPAWN.x / CELL | 0, SPAWN.z / CELL | 0) === false) {
    problems.push('partenza in un muro');
  }
  return problems;
}
