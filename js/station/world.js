// Il mondo come dato: pianta delle stanze, celle aperte, muri, porte, terminali
// d'ascolto, arredi e luci. Nessuna dipendenza dal rendering, cosi' i test
// possono percorrerlo davvero senza browser.
import { CELL, GRID, LAYOUT_SEED, SHOP, WALL_H } from './config.js';
import { LIMINAL_THEMES, THEME_BY_ID } from './themes.js';
import { generateRoute, mulberry32 } from './layout.js';
import { RELEASE_COUNT } from './wings.js';

export const WALL_HEIGHT = WALL_H;

// Quante ali ha il percorso: una sala d'ascolto per release del catalogo.
export const WINGS = RELEASE_COUNT;

// La pianta dipende dal catalogo, non da un numero scritto a mano: quando la
// discografia cresce, il percorso si allunga di un'ala.
export const LAYOUT = generateRoute({ seed: LAYOUT_SEED, grid: GRID, wings: WINGS });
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
// Il negozio e' l'ingresso: prima stanza del percorso, con una parete libera
// abbastanza per il giradischi e la targa.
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

// Il negozio e' la prima stanza del percorso: si entra da li' e si cammina
// sempre in avanti. Deve avere pareti libere per il giradischi e la targa.
function pickShop() {
  const room = LAYOUT.rooms[0];
  const spots = sideSpots(room);
  const free = Object.values(spots).reduce((sum, list) => sum + list.length, 0);
  if (free < 2) throw new Error('la prima stanza non ha pareti libere per il negozio');
  return { room, spots };
}

const shopChoice = pickShop();

// Temi: il negozio all'ingresso, una sala d'ascolto per ogni release, e in
// mezzo le stanze liminali pescate da un sacchetto mescolato. Nessuna stanza
// ripete il tema della precedente: attraversare il percorso deve sembrare di
// cambiare edificio, non di girare in tondo.
function assignThemes() {
  const rng = mulberry32(LAYOUT_SEED ^ 0x9e3779b9);
  const themes = new Map([[LAYOUT.rooms[0].id, THEME_BY_ID.shop]]);

  const listening = new Set(LAYOUT.releaseRooms.map((entry) => LAYOUT.rooms[entry.index].id));
  listening.forEach((id) => themes.set(id, THEME_BY_ID.ascolto));

  let bag = [];
  let last = THEME_BY_ID.shop.id;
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

  // L'ordine di cammino decide la sequenza dei temi, non l'indice della stanza:
  // cosi' il cambio di ambiente segue chi cammina.
  LAYOUT.order.forEach((index) => {
    const room = LAYOUT.rooms[index];
    if (themes.has(room.id)) {
      last = themes.get(room.id).id;
      return;
    }
    themes.set(room.id, draw());
  });
  return themes;
}

const THEMES_BY_ROOM = assignThemes();

// L'ordine di cammino di ogni stanza: 0 e' l'ingresso. Non coincide con
// l'indice, perche' le fasce dispari si percorrono al contrario.
const ORDER_OF = new Map(LAYOUT.order.map((index, position) => [index, position]));
const SLOT_OF = new Map(LAYOUT.releaseRooms.map((entry) => [entry.index, entry.slot]));

export const ROOMS = LAYOUT.rooms.map((room) => {
  const theme = THEMES_BY_ROOM.get(room.id);
  const rect = roomRect(room);
  const slot = SLOT_OF.has(room.index) ? SLOT_OF.get(room.index) : null;
  return {
    ...room,
    theme,
    label: theme.id === 'shop' ? SHOP.name : (LAYOUT.sealed.room === room.index ? `${theme.label} / PROSSIMA USCITA` : theme.label),
    kind: theme.id === 'shop' ? 'shop' : (slot !== null ? 'ascolto' : 'stanza'),
    role: theme.id === 'shop' ? 'shop' : (slot !== null ? 'ascolto' : 'passaggio'),
    releaseSlot: slot,
    walk: ORDER_OF.get(room.index) ?? 0,
    sealed: LAYOUT.sealed.room === room.index,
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
// Un terminale e' un leggio davanti a una parete: il muro ha la copertina, il
// leggio lo schermo. Si legge da vicino, guardandolo.
function terminalFor(spot, room, kind, label, extra = {}) {
  const edge = cellEdge(spot.cx, spot.cy, spot.side);
  const stand = cellCenter(spot.cx, spot.cy);
  return {
    id: extra.id || kind,
    kind,
    slot: extra.slot ?? null,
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
}

// Il lato piu' lungo della stanza, con le celle prese a intervalli regolari.
function bestSpots(spots, count) {
  const side = Object.values(spots).sort((a, b) => b.length - a.length)[0] || [];
  if (side.length < count) return null;
  if (count === 1) return [side[Math.floor(side.length / 2)]];
  const step = (side.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, index) => side[Math.round(index * step)]);
}

// Nel negozio restano il giradischi e la targa: le release ora hanno una stanza
// ciascuna, in fondo al percorso.
const shopSpots = bestSpots(shopChoice.spots, 2) || [];

export const RELEASE_TERMINALS = LAYOUT.releaseRooms.map((entry) => {
  const room = LAYOUT.rooms[entry.index];
  const spots = bestSpots(sideSpots(room), 1);
  if (!spots) throw new Error(`la sala d'ascolto ${room.id} non ha una parete libera`);
  return terminalFor(spots[0], room, 'release', `ESPOSITORE ${entry.slot + 1}`, {
    id: `espositore-${entry.slot + 1}`,
    slot: entry.slot,
  });
});

// -------------------------------------------------------------- porta chiusa
// Il fondo del percorso. Oggi e' un muro con una porta murata e una targa: dice
// che il negozio non finisce qui, finisce dove finisce la discografia. Quando
// arriva una release nuova, la pianta si rigenera con un'ala in piu' e questa
// porta diventa il passaggio per la stanza successiva.
function buildSealed() {
  const room = LAYOUT.rooms[LAYOUT.sealed.room];
  const spots = [...(sideSpots(room)[LAYOUT.sealed.side] || [])].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  if (!spots.length) return null;
  const middle = Math.floor(spots.length / 2);
  const terminalSpot = spots[middle];
  const doorSpot = spots[middle - 1] || spots[middle + 1] || null;
  const signSpot = spots[middle + 1] || spots[middle - 1] || null;
  const terminal = terminalFor(terminalSpot, room, 'sealed', 'PROSSIMA USCITA', { id: 'porta-chiusa' });
  return { room, side: LAYOUT.sealed.side, cell: { x: LAYOUT.sealed.x, y: LAYOUT.sealed.y }, terminal, doorSpot, signSpot };
}

const sealedInfo = buildSealed();
export const SEALED = sealedInfo
  ? { room: sealedInfo.room.id, side: sealedInfo.side, cell: sealedInfo.cell, terminal: sealedInfo.terminal }
  : null;

export const TERMINALS = [
  ...(shopSpots[0] ? [terminalFor(shopSpots[0], shopChoice.room, 'radio', 'GIRADISCHI')] : []),
  ...(shopSpots[1] ? [terminalFor(shopSpots[1], shopChoice.room, 'credits', 'TARGA')] : []),
  ...RELEASE_TERMINALS,
  ...(sealedInfo ? [sealedInfo.terminal] : []),
];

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

const BASE_PROPS = ROOMS.flatMap((room) => buildProps(room));

// La porta chiusa: un battente murato e una targa, sulla parete di fondo
// dell'ultima stanza. Sono arredi come gli altri, quindi si disegnano con lo
// stesso codice: se un giorno diventa un passaggio, sparisce e restano le stanze.
function sealedProps() {
  if (!sealedInfo) return [];
  const room = ROOM_BY_ID.get(sealedInfo.room.id);
  const rect = room.rect;
  const west = sealedInfo.side === 'w';
  const x = west ? rect.x0 + 0.06 : rect.x1 - 0.06;
  const yaw = west ? Math.PI / 2 : -Math.PI / 2;
  const at = (spot) => cellEdge(spot.cx, spot.cy, spot.side).z;
  const props = [];
  if (sealedInfo.doorSpot) {
    props.push({
      room: room.id,
      kind: 'door',
      x,
      z: at(sealedInfo.doorSpot),
      yaw,
      side: sealedInfo.side,
      width: 1.0,
      depth: 0.08,
      height: 2.1,
      y: 1.05,
      color: 0x3a2a3a,
      text: null,
    });
  }
  if (sealedInfo.signSpot) {
    props.push({
      room: room.id,
      kind: 'sign',
      x,
      z: at(sealedInfo.signSpot),
      yaw,
      side: sealedInfo.side,
      width: 2.6,
      depth: 0.06,
      height: 0.55,
      y: 2.55,
      color: 0xff4fa3,
      text: 'PROSSIMA USCITA',
    });
  }
  return props;
}

export const PROPS = [...BASE_PROPS, ...sealedProps()];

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
  // Un espositore per release, e uno solo, nella sua sala d'ascolto.
  const releases = TERMINALS.filter((terminal) => terminal.kind === 'release');
  if (releases.length !== WINGS) problems.push(`espositori ${releases.length}, attesi ${WINGS}`);
  RELEASE_TERMINALS.forEach((terminal) => {
    const room = ROOM_BY_ID.get(terminal.room);
    if (!room || room.role !== 'ascolto') problems.push(`${terminal.id}: non sta in una sala d'ascolto`);
    if (room && room.releaseSlot !== terminal.slot) problems.push(`${terminal.id}: slot ${terminal.slot} in una stanza di slot ${room.releaseSlot}`);
  });
  const slots = new Set(releases.map((terminal) => terminal.slot));
  if (slots.size !== releases.length) problems.push('due espositori sullo stesso slot');

  // La porta chiusa: un muro, non un passaggio, e un terminale davanti.
  if (!SEALED) {
    problems.push('manca la porta chiusa in fondo al percorso');
  } else {
    if (isOpenCell(SEALED.cell.x, SEALED.cell.y)) problems.push('la porta chiusa e aperta');
    const last = ROOMS.reduce((best, room) => (room.walk > best.walk ? room : best), ROOMS[0]);
    if (SEALED.room !== last.id) problems.push(`la porta chiusa non e nell ultima stanza (${SEALED.room} / ${last.id})`);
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

// Quanta strada c'e' fra l'ingresso e la porta chiusa, misurata sulle stanze
// nell'ordine in cui si attraversano. Serve a capire quanto e' lungo il percorso
// senza farlo a piedi.
function metreWalk() {
  let total = 0;
  let previous = null;
  ROOMS.forEach((room) => {
    if (previous) total += Math.hypot(room.center.x - previous.center.x, room.center.z - previous.center.z);
    previous = room;
  });
  return Math.round(total);
}

export const STATS = {
  rooms: ROOMS.length,
  doors: DOORS.length,
  walls: WALL_CELLS.length,
  props: PROPS.length,
  lights: LIGHTS.length,
  wings: WINGS,
  bands: LAYOUT.bands.length,
  metres: metreWalk(),
  sealed: SEALED ? `${SEALED.cell.x},${SEALED.cell.y}` : null,
  themes: new Set(ROOMS.map((room) => room.theme.id)).size,
};
