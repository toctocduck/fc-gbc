// La pianta: un negozio e, dietro, una serie di stanze che si diramano.
//
// Il metodo e' una partizione binaria ricorsiva: si prende un rettangolo, si
// taglia con un muro di una cella in un punto casuale ma non troppo decentrato,
// si lascia una porta in quel muro, e si ripete sui due lati. Il risultato e'
// sempre senza sovrapposizioni e cambia a ogni radice. E' la parte "a meta' tra
// randomico e frattale": stessa regola applicata a scale diverse, con un pizzico
// di caso dentro.
//
// Le porte pero' non si possono scegliere mentre si taglia: un taglio piu'
// profondo puo' finire proprio davanti a una porta gia' aperta. Per questo la
// porta viene solo annotata con la sua parete e, a pianta finita, spostata su
// una cella della stessa parete che abbia stanza da tutte e due le parti.
//
// Nessun import di three.js e nessun DOM: la pianta si puo' testare a piedi.
import { GRID, LAYOUT_SEED } from './config.js';

// Generatore deterministico: stessa radice, stessa sequenza di numeri.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const key = (x, y) => `${x},${y}`;

export function generateLayout({
  seed = LAYOUT_SEED,
  grid = GRID,
  minRoom = 4,
  maxDepth = 4,
} = {}) {
  const rng = mulberry32(seed);
  const leaves = [];
  const walls = [];
  const doorWalls = [];

  function carve(rect, depth) {
    const w = rect.x1 - rect.x0 + 1;
    const h = rect.y1 - rect.y0 + 1;
    const canX = w >= minRoom * 2 + 1;
    const canZ = h >= minRoom * 2 + 1;

    if (depth <= 0 || (!canX && !canZ)) {
      leaves.push(rect);
      return;
    }

    let axis;
    if (canX && !canZ) axis = 'x';
    else if (canZ && !canX) axis = 'z';
    else if (w >= h * 1.35) axis = 'x';
    else if (h >= w * 1.35) axis = 'z';
    else axis = rng() < 0.5 ? 'x' : 'z';

    // Punto del taglio: verso il centro, mai al bordo, mai a filo dei minimi.
    const along = axis === 'x' ? w : h;
    const count = along - minRoom * 2;
    const bias = (rng() - 0.5) * 0.7 + 0.5;
    const offset = Math.min(count - 1, Math.max(0, Math.round(bias * (count - 1))));

    if (axis === 'x') {
      const cut = rect.x0 + minRoom + offset;
      for (let y = rect.y0; y <= rect.y1; y += 1) walls.push({ x: cut, y });
      doorWalls.push({ axis, at: cut, from: rect.y0, to: rect.y1, hint: rect.y0 + Math.floor(rng() * h) });
      carve({ ...rect, x1: cut - 1 }, depth - 1);
      carve({ ...rect, x0: cut + 1 }, depth - 1);
    } else {
      const cut = rect.y0 + minRoom + offset;
      for (let x = rect.x0; x <= rect.x1; x += 1) walls.push({ x, y: cut });
      doorWalls.push({ axis, at: cut, from: rect.x0, to: rect.x1, hint: rect.x0 + Math.floor(rng() * w) });
      carve({ ...rect, y1: cut - 1 }, depth - 1);
      carve({ ...rect, y0: cut + 1 }, depth - 1);
    }
  }

  carve({ x0: 1, y0: 1, x1: grid - 2, y1: grid - 2 }, maxDepth);

  const rooms = leaves.map((cells, index) => ({
    id: `r${index}`,
    index,
    cells,
    width: cells.x1 - cells.x0 + 1,
    height: cells.y1 - cells.y0 + 1,
  }));

  const roomCells = new Set();
  rooms.forEach((room) => {
    for (let y = room.cells.y0; y <= room.cells.y1; y += 1) {
      for (let x = room.cells.x0; x <= room.cells.x1; x += 1) roomCells.add(key(x, y));
    }
  });
  const inRoom = (x, y) => roomCells.has(key(x, y));

  // Una porta e' valida se la cella e' muro e le due celle opposte sono stanza.
  const spans = (x, y, axis) => (axis === 'x'
    ? inRoom(x - 1, y) && inRoom(x + 1, y)
    : inRoom(x, y - 1) && inRoom(x, y + 1));

  const doors = [];
  const taken = new Set();
  doorWalls.forEach((wall) => {
    const candidate = wall.axis === 'x' ? { x: wall.at, y: wall.hint } : { x: wall.hint, y: wall.at };
    const valid = (cell) => !roomCells.has(key(cell.x, cell.y)) && !taken.has(key(cell.x, cell.y))
      && spans(cell.x, cell.y, wall.axis);
    let chosen = valid(candidate) ? candidate : null;
    if (!chosen) {
      for (let at = wall.from; at <= wall.to && !chosen; at += 1) {
        const cell = wall.axis === 'x' ? { x: wall.at, y: at } : { x: at, y: wall.at };
        if (valid(cell)) chosen = cell;
      }
    }
    if (!chosen) return;
    taken.add(key(chosen.x, chosen.y));
    doors.push({ x: chosen.x, y: chosen.y, axis: wall.axis });
  });

  return {
    seed,
    grid,
    minRoom,
    maxDepth,
    rooms,
    walls,
    doors,
  };
}
