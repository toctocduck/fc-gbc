// Il mondo come dato: pianta delle stanze, celle aperte, muri, porte, terminali
// d'ascolto, arredi e luci. Nessuna dipendenza dal rendering, cosi' i test
// possono percorrerlo davvero senza browser.
import { CELL, LAYOUT_SEED, SHOP, WALL_H } from './config.js';
import { LIMINAL_THEMES, THEME_BY_ID } from './themes.js';
import { generateLayout, mulberry32 } from './layout.js';

export const WALL_HEIGHT = WALL_H;

export const LAYOUT = generateLayout({ seed: LAYOUT_SEED });
const { grid } = LAYOUT;

// ------------------------------------------------------------------ griglia
const OPEN = new Set();
const CELL_ROOM = new Map();
LAYOUT.rooms.forEach((room) => {
  const { x0, y0, x1, y1 } = room.cells;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      OPEN.add(`${x},${y}`);
      CELL_ROOM.set(`${x},${y}`, room.id);
    }
  }
});
LAYOUT.doors.forEach((door) => OPEN.add(`${door.x},${door.y}`));

export const DOORS = LAYOUT.doors.map((door) => ({
  ...door,
  x: (door.x + 0.5) * CELL,
  z: (door.y + 0.5) * CELL,
}));

export function isOpenCell(cx, cy) {
  if (cx < 0 || cy < 0 || cx >= grid || cy >= grid) return false;
  return OPEN.has(`${cx},${cy}`);
}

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

export function roomRect(room) {
  return {
    x0: room.cells.x0 * CELL,
    x1: (room.cells.x1 + 1) * CELL,
    z0: room.cells.y0 * CELL,
    z1: (room.cells.y1 + 1) * CELL,
  };
}

const mid = (a, b) => (a + b) / 2;

// ------------------------------------------------------------- scelta del negozio
// Il negozio deve stare piu' o meno al centro e avere almeno una parete lunga
// abbastanza per quattro espositori.
const NORMALS = { n: { x: 0, z: 1 }, s: { x: 0, z: -1 }, w: { x: 1, z: 0 }, e: { x: -1, z: 0 } };
const OUT_OF = { n: (cell) => ({ x: cell.x, y: cell.y - 1 }), s: (cell) => ({ x: cell.x, y: cell.y + 1 }), w: (cell) => ({ x: cell.x - 1, y: cell.y }), e: (cell) => ({ x: cell.x + 1, y: cell.y }) };

// Celle di parete libere per ogni lato: la cella dentro la stanza e il muro
// fuori. Le porte sono gia' aperte, quindi non sono pareti.
function sideSpots(room) {
  const { x0, y0, x1, y1 } = room.cells;
  const spots = { n: [], e: [], s: [], w: [] };
  const push = (side, cx, cy) => {
    const out = OUT_OF[side]({ x: cx, y: cy });
    if (isOpenCell(out.x, out.y)) return;
    spots[side].push({ side, cx, cy, out, n: NORMALS[side] });
  };
  for (let x = x0; x <= x1; x += 1) {
    push('n', x, y0);
    push('s', x, y1);
  }
  for (let y = y0; y <= y1; y += 1) {
    push('w', x0, y);
    push('e', x1, y);
  }
  return spots;
}

function chooseShop() {
  const center = (grid - 1) / 2;
  const ranked = [...LAYOUT.rooms]
    .map((room) => {
      const spots = sideSpots(room);
      const bestSide = Object.values(spots).sort((a, b) => b.length - a.length)[0] || [];
      const cx = mid(room.cells.x0, room.cells.x1);
      const cy = mid(room.cells.y0, room.cells.y1);
      const score = Math.abs(cx - center) + Math.abs(cy - center)
        + Math.max(0, room.width - 7) * 1.1
        + Math.max(0, room.height - 7) * 1.1
        + Math.max(0, 6 - room.width) * 0.6
        + Math.max(0, 6 - room.height) * 0.6;
      return { room, spots, bestSide, score };
    })
    .filter((item) => item.bestSide.length >= 4 && item.room.width >= 4 && item.room.height >= 4)
    .sort((a, b) => a.score - b.score);
  if (!ranked.length) throw new Error('nessuna stanza abbastanza grande per il negozio');
  return ranked[0];
}

const shopChoice = chooseShop();

// Temi: il negozio, poi le stanze in ordine di distanza dal negozio, pescando
// da un sacchetto mescolato. Nessuna stanza ripete il tema della precedente.
function assignThemes() {
  const rng = mulberry32(LAYOUT_SEED ^ 0x9e3779b9);
  const shopRoom = shopChoice.room;
  const shopCenter = { x: mid(shopRoom.cells.x0, shopRoom.cells.x1), y: mid(shopRoom.cells.y0, shopRoom.cells.y1) };
  const rest = LAYOUT.rooms
    .filter((room) => room.id !== shopRoom.id)
    .map((room) => ({
      room,
      distance: Math.abs(mid(room.cells.x0, room.cells.x1) - shopCenter.x)
        + Math.abs(mid(room.cells.y0, room.cells.y1) - shopCenter.y),
    }))
    .sort((a, b) => a.distance - b.distance);

  let bag = [];
  let last = null;
  const draw = () => {
    if (!bag.length) {
      bag = [...LIMINAL_THEMES];
      for (let i = bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag[bag.length - 1].id === last) [bag[bag.length - 1], bag[0]] = [bag[0], bag[bag.length - 1]];
    }
    last = bag.pop();
    return last;
  };

  const themes = new Map([[shopRoom.id, THEME_BY_ID.shop]]);
  rest.forEach((item) => themes.set(item.room.id, draw()));
  return themes;
}

const THEMES_BY_ROOM = assignThemes();

export const ROOMS = LAYOUT.rooms.map((room) => {
  const theme = THEMES_BY_ROOM.get(room.id);
  const rect = roomRect(room);
  return {
    ...room,
    theme,
    label: theme.id === 'shop' ? SHOP.name : theme.label,
    kind: theme.id === 'shop' ? 'shop' : (Math.max(room.width, room.height) >= room.width * 2.6 ? 'corridoio' : 'stanza'),
    height: Math.min(theme.height, WALL_H - 0.2),
    rect,
    center: { x: mid(rect.x0, rect.x1), z: mid(rect.z0, rect.z1) },
  };
});

const ROOM_BY_ID = new Map(ROOMS.map((room) => [room.id, room]));

// Stanza sotto un punto, in metri.
export function roomAt(x, z) {
  const id = CELL_ROOM.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
  return id ? ROOM_BY_ID.get(id) : null;
}

// Celle di muro che toccano una cella aperta: le uniche da disegnare.
export const WALL_CELLS = (() => {
  const cells = [];
  for (let y = 0; y < grid; y += 1) {
    for (let x = 0; x < grid; x += 1) {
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

// ------------------------------------------------------------------ terminali
function buildTerminals(room, spots) {
  const order = ['n', 'e', 's', 'w'];
  const bins = order
    .map((side) => ({ side, list: spots[side] }))
    .sort((a, b) => b.list.length - a.list.length)[0];

  const pickEven = (list, count) => {
    if (list.length <= count) return list;
    const step = (list.length - 1) / (count - 1);
    return Array.from({ length: count }, (_, index) => list[Math.round(index * step)]);
  };

  const used = new Set();
  const take = (spot) => {
    used.add(`${spot.cx},${spot.cy}`);
    return spot;
  };

  const binSpots = pickEven(bins.list, 4).map(take);
  const freeFor = (sides) => {
    for (const side of sides) {
      for (const spot of spots[side]) {
        if (used.has(`${spot.cx},${spot.cy}`)) continue;
        return spot;
      }
    }
    return null;
  };

  const turntable = freeFor(['w', 'e', 's', 'n']);
  if (turntable) take(turntable);
  const plaque = freeFor(['s', 'e', 'w', 'n']);
  if (plaque) take(plaque);

  const make = (spot, index, kind, label) => {
    const edge = cellEdge(spot.cx, spot.cy, spot.side);
    const stand = cellCenter(spot.cx, spot.cy);
    return {
      id: kind === 'release' ? `espositore-${index + 1}` : kind,
      kind,
      slot: kind === 'release' ? index : null,
      room: room.id,
      cell: spot.out,
      side: spot.side,
      n: spot.n,
      x: edge.x,
      z: edge.z,
      standX: stand.x,
      standZ: stand.z,
      stand: { cx: spot.cx, cy: spot.cy },
      look: { x: -spot.n.x, z: -spot.n.z },
      label,
    };
  };

  const terminals = binSpots.map((spot, index) => make(spot, index, 'release', `ESPOSITORE ${index + 1}`));
  if (turntable) terminals.push(make(turntable, 0, 'radio', 'GIRADISCHI'));
  if (plaque) terminals.push(make(plaque, 0, 'credits', 'TARGA'));
  return terminals;
}

export const TERMINALS = buildTerminals(shopChoice.room, shopChoice.spots);

const shopRoom = ROOM_BY_ID.get(shopChoice.room.id);

export const SPAWN = (() => {
  const cells = shopChoice.room.cells;
  const center = cellCenter(Math.floor(mid(cells.x0, cells.x1)), Math.floor(mid(cells.y0, cells.y1)));
  return { x: center.x, z: center.z, yaw: 0 };
})();

// --------------------------------------------------------------------- arredi
const SIZES = {
  records: { width: 2.4, depth: 0.4, height: 0.86, anchor: 'floor' },
  desk: { width: 1.8, depth: 0.8, height: 0.74, anchor: 'floor' },
  sign: { width: 2.6, depth: 0.06, height: 0.55, anchor: 'wall', y: 2.1 },
  window: { width: 4.0, depth: 0.06, height: 1.8, anchor: 'wall', y: 1.5 },
  pool: { width: 0, depth: 0, height: 0, anchor: 'fill' },
  pillar: { width: 0.9, depth: 0.9, height: 1, anchor: 'floor', full: true },
  skylight: { width: 3.2, depth: 3.2, height: 0, anchor: 'ceil' },
  puddle: { width: 2.4, depth: 1.6, height: 0.01, anchor: 'floor' },
  shutter: { width: 3.2, depth: 0.08, height: 2.4, anchor: 'wall', y: 1.2 },
  plant: { width: 0.7, depth: 0.7, height: 1.3, anchor: 'floor' },
  bench: { width: 2.6, depth: 0.5, height: 0.45, anchor: 'wall' },
  locker: { width: 2.0, depth: 0.5, height: 1.9, anchor: 'wall' },
  car: { width: 4.4, depth: 1.9, height: 1.4, anchor: 'floor' },
  door: { width: 1.0, depth: 0.06, height: 2.1, anchor: 'wall', y: 1.05 },
  seats: { width: 3.0, depth: 0.7, height: 0.8, anchor: 'wall' },
  shelfRow: { width: 3.0, depth: 0.6, height: 1.5, anchor: 'floor' },
  freezer: { width: 2.6, depth: 1.0, height: 0.9, anchor: 'floor' },
  cart: { width: 0.9, depth: 0.6, height: 0.95, anchor: 'floor' },
};

export const PROP_SIZES = SIZES;

function buildProps(room) {
  const rng = mulberry32(LAYOUT_SEED + room.index * 7919);
  const rect = room.rect;
  const inset = 0.9;
  const floorSlots = [
    { x: mid(rect.x0, rect.x1), z: mid(rect.z0, rect.z1), yaw: rng() * 0.6 - 0.3 },
    { x: mid(rect.x0, rect.x1), z: rect.z0 + inset + 1.0, yaw: 0 },
    { x: mid(rect.x0, rect.x1), z: rect.z1 - inset - 1.0, yaw: Math.PI },
    { x: rect.x0 + inset + 1.2, z: mid(rect.z0, rect.z1), yaw: Math.PI / 2 },
    { x: rect.x1 - inset - 1.2, z: mid(rect.z0, rect.z1), yaw: -Math.PI / 2 },
    { x: rect.x0 + 2.2, z: rect.z0 + 2.2, yaw: rng() * 0.8 },
    { x: rect.x1 - 2.2, z: rect.z1 - 2.2, yaw: rng() * 0.8 },
  ];
  const wallSlots = [
    { x: mid(rect.x0, rect.x1), z: rect.z0 + 0.05, yaw: 0, side: 'n' },
    { x: mid(rect.x0, rect.x1), z: rect.z1 - 0.05, yaw: Math.PI, side: 's' },
    { x: rect.x0 + 0.05, z: mid(rect.z0, rect.z1), yaw: Math.PI / 2, side: 'w' },
    { x: rect.x1 - 0.05, z: mid(rect.z0, rect.z1), yaw: -Math.PI / 2, side: 'e' },
  ];

  const blocked = (x, z) => {
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 1.2) return true;
    if (TERMINALS.some((terminal) => Math.hypot(x - terminal.standX, z - terminal.standZ) < 1.3)) return true;
    return DOORS.some((door) => Math.hypot(x - door.x, z - door.z) < 1.6);
  };

  const props = [];
  const takeSlot = (anchor, kind) => {
    const list = anchor === 'wall' ? wallSlots : floorSlots;
    for (let attempt = 0; attempt < list.length; attempt += 1) {
      const slot = list.splice(Math.floor(rng() * list.length), 1)[0];
      if (!slot) return null;
      if (!blocked(slot.x, slot.z)) return { ...slot, kind };
    }
    return null;
  };

  (room.theme.props || []).forEach((kind) => {
    const size = SIZES[kind];
    if (!size) return;
    // La vasca riempie la stanza: sta sempre al centro, non si sposta.
    const slot = size.anchor === 'fill'
      ? { x: mid(rect.x0, rect.x1), z: mid(rect.z0, rect.z1), yaw: 0 }
      : takeSlot(size.anchor, kind);
    if (!slot) return;
    // Un arredo spesso appoggiato alla parete va spostato dentro la stanza per
    // meta' del suo ingombro: altrimenti resta mezzo dentro il muro.
    let px = slot.x;
    let pz = slot.z;
    if (size.anchor === 'wall' && size.depth > 0.12) {
      px += Math.sin(slot.yaw) * (size.depth / 2 - 0.03);
      pz += Math.cos(slot.yaw) * (size.depth / 2 - 0.03);
    }
    props.push({
      room: room.id,
      kind,
      x: px,
      z: pz,
      yaw: slot.yaw,
      side: slot.side || null,
      width: size.anchor === 'fill' ? rect.x1 - rect.x0 - 1.2 : size.width,
      depth: size.anchor === 'fill' ? rect.z1 - rect.z0 - 1.2 : size.depth,
      height: size.full ? room.height : size.height,
      y: size.anchor === 'wall' || size.anchor === 'ceil' || size.anchor === 'fill'
        ? (size.anchor === 'ceil' ? room.height - 0.05 : (size.y ?? 0))
        : 0,
      color: room.theme.light,
      text: kind === 'sign' ? room.label : null,
    });
  });

  // Il negozio ha due espositori in piu' e qualche copertina appesa: e' il posto
  // dove i dischi si vedono davvero.
  if (room.theme.id === 'shop') {
    for (let index = 0; index < 2; index += 1) {
      const slot = takeSlot('floor', 'records');
      if (!slot) continue;
      props.push({
        room: room.id,
        kind: 'records',
        x: slot.x,
        z: slot.z,
        yaw: slot.yaw,
        side: null,
        width: SIZES.records.width,
        depth: SIZES.records.depth,
        height: SIZES.records.height,
        y: 0,
        color: room.theme.light,
      });
    }
  }

  return props;
}

export const PROPS = ROOMS.flatMap((room) => buildProps(room));

// ----------------------------------------------------------------------- luci
export const LIGHTS = ROOMS.flatMap((room) => {
  const area = (room.rect.x1 - room.rect.x0) * (room.rect.z1 - room.rect.z0);
  const base = {
    y: room.height - 0.32,
    color: room.theme.light,
    intensity: room.theme.intensity,
    distance: room.theme.distance,
    room: room.id,
  };
  if (area > 600) {
    return [
      { ...base, x: room.center.x - 7, z: room.center.z - 7 },
      { ...base, x: room.center.x + 7, z: room.center.z + 7 },
    ];
  }
  return [{ ...base, x: room.center.x, z: room.center.z }];
});

// --------------------------------------------------------------- validazione
export function validateStation() {
  const problems = [];

  // Ogni stanza deve essere piena di celle aperte.
  ROOMS.forEach((room) => {
    const { x0, y0, x1, y1 } = room.cells;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (!isOpenCell(x, y)) problems.push(`${room.id}: cella ${x},${y} chiusa`);
      }
    }
    const cellsWide = room.cells.x1 - room.cells.x0 + 1;
    const cellsTall = room.cells.y1 - room.cells.y0 + 1;
    if (cellsWide < 4 || cellsTall < 4) problems.push(`${room.id}: stanza ${cellsWide}x${cellsTall} celle`);
  });

  // Le stanze non devono sovrapporsi.
  const seen = new Map();
  ROOMS.forEach((room) => {
    for (let y = room.cells.y0; y <= room.cells.y1; y += 1) {
      for (let x = room.cells.x0; x <= room.cells.x1; x += 1) {
        const key = `${x},${y}`;
        if (seen.has(key)) problems.push(`cella ${key} in due stanze`);
        seen.set(key, room.id);
      }
    }
  });

  // Terminali: in una cella chiusa, con il posto davanti aperto e vicino.
  TERMINALS.forEach((terminal) => {
    if (isOpenCell(terminal.cell.x, terminal.cell.y)) problems.push(`${terminal.id}: terminale in una cella aperta`);
    if (!isOpenCell(terminal.stand.cx, terminal.stand.cy)) problems.push(`${terminal.id}: posto davanti chiuso`);
    const dist = Math.hypot(terminal.x - terminal.standX, terminal.z - terminal.standZ);
    if (dist > 2.2) problems.push(`${terminal.id}: troppo lontano (${dist.toFixed(2)} m)`);
  });
  if (TERMINALS.filter((terminal) => terminal.kind === 'release').length !== 4) {
    problems.push('servono quattro espositori');
  }

  // Arredi: dentro la stanza e non addosso a chi legge.
  PROPS.forEach((prop) => {
    const room = ROOM_BY_ID.get(prop.room);
    const rect = room.rect;
    const cos = Math.abs(Math.cos(prop.yaw));
    const sin = Math.abs(Math.sin(prop.yaw));
    const halfX = (cos * prop.width + sin * prop.depth) / 2;
    const halfZ = (sin * prop.width + cos * prop.depth) / 2;
    const insideX = prop.x - halfX >= rect.x0 - 0.6 && prop.x + halfX <= rect.x1 + 0.6;
    const insideZ = prop.z - halfZ >= rect.z0 - 0.6 && prop.z + halfZ <= rect.z1 + 0.6;
    if (!insideX || !insideZ) problems.push(`arredo ${prop.kind} fuori da ${prop.room}`);
    TERMINALS.forEach((terminal) => {
      if (Math.hypot(prop.x - terminal.standX, prop.z - terminal.standZ) < 1.0) {
        problems.push(`arredo ${prop.kind} addosso a ${terminal.id}`);
      }
    });
    if (Math.hypot(prop.x - SPAWN.x, prop.z - SPAWN.z) < 1.0) problems.push(`arredo ${prop.kind} sulla partenza`);
  });

  // Soffitti e luci coerenti.
  ROOMS.forEach((room) => {
    if (!(room.height > 2.0 && room.height <= WALL_H + 0.01)) problems.push(`${room.id}: soffitto ${room.height}`);
    if (!LIGHTS.some((light) => light.room === room.id)) problems.push(`${room.id}: nessuna luce`);
  });
  if (new Set(ROOMS.map((room) => room.theme.id)).size < 6) problems.push('meno di sei ambienti diversi');

  // Tutto raggiungibile a piedi dalla partenza, porte comprese.
  const startCell = { x: Math.floor(SPAWN.x / CELL), y: Math.floor(SPAWN.z / CELL) };
  if (!isOpenCell(startCell.x, startCell.y)) problems.push('la partenza non e in una cella aperta');
  const reached = new Set([`${startCell.x},${startCell.y}`]);
  const queue = [startCell];
  while (queue.length) {
    const { x, y } = queue.shift();
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
      const key = `${x + dx},${y + dy}`;
      if (reached.has(key) || !isOpenCell(x + dx, y + dy)) return;
      reached.add(key);
      queue.push({ x: x + dx, y: y + dy });
    });
  }
  ROOMS.forEach((room) => {
    const { x0, y0, x1, y1 } = room.cells;
    const any = reached.has(`${x0},${y0}`) || reached.has(`${x1},${y0}`)
      || reached.has(`${x0},${y1}`) || reached.has(`${x1},${y1}`)
      || reached.has(`${Math.floor((x0 + x1) / 2)},${Math.floor((y0 + y1) / 2)}`);
    if (!any) problems.push(`${room.id}: non raggiungibile a piedi`);
  });
  TERMINALS.forEach((terminal) => {
    if (!reached.has(`${terminal.stand.cx},${terminal.stand.cy}`)) problems.push(`${terminal.id}: non raggiungibile`);
  });

  return problems;
}

export const STATS = {
  rooms: ROOMS.length,
  doors: DOORS.length,
  walls: WALL_CELLS.length,
  props: PROPS.length,
  lights: LIGHTS.length,
  themes: new Set(ROOMS.map((room) => room.theme.id)).size,
};
