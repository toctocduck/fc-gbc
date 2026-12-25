// Il negozio come dato: griglia di celle, corsie, terminali d'ascolto, arredi,
// insegne, luci. Nessuna dipendenza dal rendering, cosi' i test possono
// percorrerlo davvero senza browser.
import { CELL, GRID, COLORS, SHOP } from './config.js';

export const WALL_HEIGHT = 3.0;

// Celle aperte: locale centrale, quattro locali per le release, quattro
// collegamenti di una cella. Tutto il resto e' muro.
const OPEN = [];
function openRect(x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) OPEN.push({ x, y });
  }
}
openRect(5, 5, 7, 7);   // banco centrale
openRect(4, 1, 8, 3);   // corsia nord
openRect(4, 9, 8, 11);  // corsia sud
openRect(1, 4, 3, 8);   // corsia ovest
openRect(9, 4, 11, 8);  // corsia est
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
  { id: 'nord', label: 'CORSIA NORD', slot: 0, cells: { x0: 4, y0: 1, x1: 8, y1: 3 } },
  { id: 'est', label: 'CORSIA EST', slot: 1, cells: { x0: 9, y0: 4, x1: 11, y1: 8 } },
  { id: 'sud', label: 'CORSIA SUD', slot: 2, cells: { x0: 4, y0: 9, x1: 8, y1: 11 } },
  { id: 'ovest', label: 'CORSIA OVEST', slot: 3, cells: { x0: 1, y0: 4, x1: 3, y1: 8 } },
  { id: 'centrale', label: 'BANCO', slot: null, cells: { x0: 5, y0: 5, x1: 7, y1: 7 } },
];

// Rettangolo in metri di un locale: serve agli arredi e alla scena.
export function roomRect(room) {
  return {
    x0: room.cells.x0 * CELL,
    x1: (room.cells.x1 + 1) * CELL,
    z0: room.cells.y0 * CELL,
    z1: (room.cells.y1 + 1) * CELL,
  };
}

// Lato di un locale, normale che entra nel locale e asse della normale:
// 'z' per i muri nord/sud (le posizioni scorrono lungo x), 'x' per est/ovest.
const SIDES = {
  n: { x: 0, z: 1, axis: 'z', plane: 'z0' },
  s: { x: 0, z: -1, axis: 'z', plane: 'z1' },
  w: { x: 1, z: 0, axis: 'x', plane: 'x0' },
  e: { x: -1, z: 0, axis: 'x', plane: 'x1' },
};

const mid = (a, b) => (a + b) / 2;
const hallRect = () => roomRect(ROOMS.find((room) => room.id === 'centrale'));

// I terminali sono a parete: niente collisione, si legge stando davanti.
// `n` e' la normale che esce dal muro verso il locale.
export const TERMINALS = [
  {
    id: 'nord', kind: 'release', slot: 0, room: 'nord',
    cell: { x: 6, y: 0 }, side: 's', n: { x: 0, z: 1 },
    stand: { cx: 6, cy: 1 },
    label: 'CORSIA NORD',
  },
  {
    id: 'est', kind: 'release', slot: 1, room: 'est',
    cell: { x: 12, y: 6 }, side: 'w', n: { x: -1, z: 0 },
    stand: { cx: 11, cy: 6 },
    label: 'CORSIA EST',
  },
  {
    id: 'sud', kind: 'release', slot: 2, room: 'sud',
    cell: { x: 6, y: 12 }, side: 'n', n: { x: 0, z: -1 },
    stand: { cx: 6, cy: 11 },
    label: 'CORSIA SUD',
  },
  {
    id: 'ovest', kind: 'release', slot: 3, room: 'ovest',
    cell: { x: 0, y: 6 }, side: 'e', n: { x: 1, z: 0 },
    stand: { cx: 1, cy: 6 },
    label: 'CORSIA OVEST',
  },
  {
    id: 'radio', kind: 'radio', slot: null, room: 'centrale',
    cell: { x: 5, y: 4 }, side: 's', n: { x: 0, z: 1 },
    stand: { cx: 5, cy: 5 },
    label: 'GIRADISCHI',
  },
  {
    id: 'placca', kind: 'credits', slot: null, room: 'centrale',
    cell: { x: 7, y: 8 }, side: 'n', n: { x: 0, z: -1 },
    stand: { cx: 7, cy: 7 },
    label: 'TARGA',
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

// Una luce per locale, al centro del soffitto: tungsteno sul banco, neon nelle
// corsie. Poche luci puntuali, come su una console che non aveva shadow map.
export const LIGHTS = ROOMS.map((room) => {
  const rect = roomRect(room);
  const isHall = room.slot === null;
  return {
    x: mid(rect.x0, rect.x1),
    z: mid(rect.z0, rect.z1),
    y: 2.66,
    color: isHall ? COLORS.lamp : (room.slot % 2 === 0 ? COLORS.neon : COLORS.neonAlt),
    intensity: isHall ? 24 : 15,
    distance: isHall ? 16 : 12,
  };
});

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

// ------------------------------------------------------------------- arredi
// Regola: niente oggetti in mezzo alla corsia. Espositori addossati alle
// pareti, mensole e insegne in alto, tappeto per terra. Il corpo resta un
// cerchio contro la griglia, quindi nessuna collisione da imparare.
export const CRATES = ROOMS.filter((room) => room.slot !== null).flatMap((room) => {
  const rect = roomRect(room);
  const terminal = TERMINALS.find((item) => item.room === room.id && item.kind === 'release');
  const sides = terminal.n.x !== 0 ? ['n', 's'] : ['w', 'e'];
  const crates = [];
  sides.forEach((side) => {
    const edge = SIDES[side];
    const from = edge.axis === 'z' ? rect.x0 : rect.z0;
    const to = edge.axis === 'z' ? rect.x1 : rect.z1;
    const plane = rect[edge.plane];
    const length = Math.min(2.4, to - from - 2.2);
    [from + 1.0 + length / 2, to - 1.0 - length / 2].forEach((offset) => {
      crates.push({
        room: room.id,
        slot: room.slot,
        x: edge.axis === 'z' ? offset : plane + edge.x * 0.19,
        z: edge.axis === 'z' ? plane + edge.z * 0.19 : offset,
        length,
        depth: 0.38,
        height: 0.86,
        yaw: Math.atan2(edge.x, edge.z),
      });
    });
  });
  return crates;
});

// Mensole del banco: solo sui tratti di parete liberi, lontane da terminali e
// poster, cosi' nessuna texture si sovrappone a un'altra.
export const SHELVES = (() => {
  const hall = hallRect();
  const segment = (side, from, to) => {
    const edge = SIDES[side];
    const plane = hall[edge.plane];
    return {
      x: edge.axis === 'z' ? mid(from, to) : plane + edge.x * 0.14,
      z: edge.axis === 'z' ? plane + edge.z * 0.14 : mid(from, to),
      length: to - from - 0.4,
      depth: 0.26,
      y: 1.32,
      yaw: Math.atan2(edge.x, edge.z),
    };
  };
  return [
    segment('n', hall.x1 - CELL, hall.x1),
    segment('s', hall.x0, hall.x0 + CELL),
    segment('w', hall.z0, hall.z0 + CELL),
    segment('w', hall.z1 - CELL, hall.z1),
    segment('e', hall.z0, hall.z0 + CELL),
    segment('e', hall.z1 - CELL, hall.z1),
  ];
})();

// Insegne al neon: il nome del negozio, l'orario, due parole di servizio.
export const SIGNS = (() => {
  const hall = hallRect();
  const sign = (side, from, to, y, height, text, color) => {
    const edge = SIDES[side];
    const plane = hall[edge.plane];
    return {
      text,
      color,
      x: edge.axis === 'z' ? mid(from, to) : plane + edge.x * 0.05,
      z: edge.axis === 'z' ? plane + edge.z * 0.05 : mid(from, to),
      y,
      width: Math.min(3.0, to - from - 0.3),
      height,
      yaw: Math.atan2(edge.x, edge.z),
    };
  };
  return [
    sign('n', hall.x1 - CELL, hall.x1, 2.34, 0.6, SHOP.name, COLORS.neon),
    sign('w', hall.z1 - CELL, hall.z1, 2.06, 0.4, 'ASCOLTO LIBERO', COLORS.neonAlt),
    sign('e', hall.z0, hall.z0 + CELL, 2.34, 0.5, 'VINILE 33', COLORS.neonAlt),
    sign('s', hall.x0, hall.x0 + CELL, 2.06, 0.4, 'APERTO', COLORS.lamp),
  ];
})();

// Tappeto del banco: una decalcomania, non un ostacolo. Si cammina sopra.
export const RUGS = (() => {
  const hall = hallRect();
  return [{
    x: mid(hall.x0, hall.x1),
    z: mid(hall.z0, hall.z1),
    width: 6.4,
    depth: 6.4,
    color: COLORS.neon,
  }];
})();

// Plafoniere a striscia: una per locale, lungo l'asse piu' lungo.
export const STRIPS = ROOMS.map((room) => {
  const rect = roomRect(room);
  const wide = rect.x1 - rect.x0 >= rect.z1 - rect.z0;
  return {
    x: mid(rect.x0, rect.x1),
    z: mid(rect.z0, rect.z1),
    width: wide ? 3.2 : 0.42,
    depth: wide ? 0.42 : 3.2,
    color: room.slot === null ? COLORS.lamp : COLORS.neonAlt,
  };
});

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

  // Arredi: dentro il proprio locale, mai addosso a chi legge o alla partenza.
  CRATES.forEach((crate) => {
    const room = ROOMS.find((item) => item.id === crate.room);
    const rect = roomRect(room);
    const inside =
      crate.x > rect.x0 - 0.5 && crate.x < rect.x1 + 0.5 &&
      crate.z > rect.z0 - 0.5 && crate.z < rect.z1 + 0.5;
    if (!inside) problems.push(`espositore fuori da ${crate.room}`);
    if (!(crate.length > 1.2)) problems.push(`espositore corto in ${crate.room}`);
    if (Math.hypot(crate.x - SPAWN.x, crate.z - SPAWN.z) < 1.2) {
      problems.push('espositore sulla partenza');
    }
    TERMINALS.forEach((terminal) => {
      if (Math.hypot(crate.x - terminal.standX, crate.z - terminal.standZ) < 0.9) {
        problems.push(`espositore addosso al terminale ${terminal.id}`);
      }
    });
  });

  SIGNS.forEach((sign) => {
    if (!(sign.width > 0.5)) problems.push('insegna troppo stretta');
    if (!(sign.y > 1.4 && sign.y < WALL_HEIGHT)) problems.push('insegna fuori altezza');
  });

  return problems;
}
