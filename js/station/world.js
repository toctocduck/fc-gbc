// Il mondo come dato: pianta delle stanze, celle aperte, muri, porte, terminali
// d'ascolto, arredi e luci. Nessuna dipendenza dal rendering, cosi' i test
// possono percorrerlo davvero senza browser.
import { CELL, DOOR_WIDTH, GRID, LAYOUT_SEED, RADIUS, SHOP, WALL_H } from './config.js';
import { ROUTE } from './plan.js';
import { CORRIDOR_THEMES, HALL_THEMES, LIMINAL_THEMES, OUTDOOR_THEMES, THEME_BY_ID } from './themes.js';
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
// mezzo le stanze liminali pescate da due sacchetti separati, uno per i corridoi
// e uno per le sale. Un albergo sta in un corridoio, un aeroporto in una sala:
// prima capitava il contrario e la stanza non tornava. Nessuna stanza ripete il
// tema della precedente.
function bagOf(list, rng) {
  let bag = [];
  return (last) => {
    if (!bag.length) {
      bag = [...list];
      for (let i = bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag.length > 1 && bag[bag.length - 1].id === last) {
        [bag[bag.length - 1], bag[0]] = [bag[0], bag[bag.length - 1]];
      }
    }
    return bag.pop();
  };
}

function assignThemes() {
  const rng = mulberry32(LAYOUT_SEED ^ 0x9e3779b9);
  const themes = new Map([[LAYOUT.rooms[0].id, THEME_BY_ID.shop]]);

  const listening = new Set(LAYOUT.releaseRooms.map((entry) => LAYOUT.rooms[entry.index].id));
  listening.forEach((id) => themes.set(id, THEME_BY_ID.ascolto));

  const corridorBag = bagOf(CORRIDOR_THEMES, rng);
  const hallBag = bagOf(HALL_THEMES, rng);
  const outdoorBag = bagOf(OUTDOOR_THEMES, rng);
  let last = THEME_BY_ID.shop.id;

  // L'ordine di cammino decide la sequenza dei temi, non l'indice della stanza:
  // cosi' il cambio di ambiente segue chi cammina.
  LAYOUT.order.forEach((index) => {
    const room = LAYOUT.rooms[index];
    if (themes.has(room.id)) {
      last = themes.get(room.id).id;
      return;
    }
    const theme = room.outdoor
      ? outdoorBag(last)
      : (room.corridor ? corridorBag(last) : hallBag(last));
    last = theme.id;
    themes.set(room.id, theme);
  });
  return themes;
}

const THEMES_BY_ROOM = assignThemes();

// L'ordine di cammino di ogni stanza: 0 e' l'ingresso. Non coincide con
// l'indice, perche' le fasce dispari si percorrono al contrario.
const ORDER_OF = new Map(LAYOUT.order.map((index, position) => [index, position]));
const SLOT_OF = new Map(LAYOUT.releaseRooms.map((entry) => [entry.index, entry.slot]));

// Il soffitto di una stanza nasce dalla sua forma, non solo dal tema: un
// ambiente da 18x12 m con il soffitto a 2.4 m era una cantina, non una sala.
// I corridoi tengono il soffitto basso perche' sono stretti; le sale partono
// dal tema e salgono se sono grandi.
function roomHeight(theme, room, area) {
  // All'aperto non c'e' soffitto: `height` e' il parapetto, e resta basso.
  if (room.outdoor) return Math.min(3.6, Math.max(2.4, theme.height));
  if (room.corridor) return Math.min(3.6, Math.max(2.6, theme.height));
  let height = theme.height;
  if (area > 260) height = Math.max(height, 6.0);
  else if (area > 190) height = Math.max(height, 5.4);
  else if (area > 130) height = Math.max(height, 4.8);
  return Math.min(WALL_H - 0.4, height);
}

export const ROOMS = LAYOUT.rooms.map((room) => {
  const theme = THEMES_BY_ROOM.get(room.id);
  const rect = roomRect(room);
  const slot = SLOT_OF.has(room.index) ? SLOT_OF.get(room.index) : null;
  const area = (rect.x1 - rect.x0) * (rect.z1 - rect.z0);
  return {
    ...room,
    theme,
    label: theme.id === 'shop' ? SHOP.name : (LAYOUT.sealed.room === room.index ? `${theme.label} / PROSSIMA USCITA` : theme.label),
    kind: theme.id === 'shop' ? 'shop' : (slot !== null ? 'ascolto' : 'stanza'),
    role: theme.id === 'shop' ? 'shop' : (slot !== null ? 'ascolto' : (room.outdoor ? 'esterno' : 'passaggio')),
    releaseSlot: slot,
    walk: ORDER_OF.get(room.index) ?? 0,
    sealed: LAYOUT.sealed.room === room.index,
    // All'aperto la stanza non ha soffitto: la scena lo salta, e sopra il
    // parapetto si vede il cielo invece di un piano grigio.
    outdoor: !!room.outdoor,
    ceiling: !room.outdoor,
    area,
    height: roomHeight(theme, room, area),
    rect,
    center: { x: mid(rect.x0, rect.x1), z: mid(rect.z0, rect.z1) },
  };
});

const ROOM_BY_ID = new Map(ROOMS.map((room) => [room.id, room]));

// La vasca non e' un arredo appoggiato per terra: e' un buco nel pavimento. Si
// dichiara qui, una volta, e la usano la scena (pavimento, sponde, acqua) e le
// collisioni (non si cammina sull'acqua). Il bordo di 1.6 m resta calpestabile:
// si gira intorno alla vasca, non ci si passa sopra.
const DECK = 1.6;
ROOMS.forEach((room) => {
  if (!room.theme.basin || room.corridor || room.outdoor) return;
  const x0 = room.rect.x0 + DECK;
  const x1 = room.rect.x1 - DECK;
  const z0 = room.rect.z0 + DECK;
  const z1 = room.rect.z1 - DECK;
  if (x1 - x0 < 4 || z1 - z0 < 3) return;
  room.basin = {
    x0, x1, z0, z1, depth: 1.65, water: -0.32, coping: 0.26, room: room.id,
  };
});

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

// Muri bassi: dove una cella di muro tocca solo stanze all'aperto diventa un
// parapetto, non un muro da sette metri. E' quello che fa leggere l'uscita:
// sopra il muro si vede il cielo, e la citta' oltre il muro arriva dalla nebbia.
// I muri che toccano anche una stanza al chiuso restano alti: sono la facciata
// dell'edificio da cui si e' usciti.
export const LOW_WALLS = (() => {
  const list = [];
  WALL_CELLS.forEach((cell) => {
    const around = [
      [cell.x + 1, cell.y], [cell.x - 1, cell.y], [cell.x, cell.y + 1], [cell.x, cell.y - 1],
    ].filter(([x, y]) => isOpenCell(x, y));
    if (!around.length) return;
    const rooms = around.map(([x, y]) => roomAt((x + 0.5) * CELL, (y + 0.5) * CELL));
    // Una cella aperta senza stanza (una porta) vale come chiuso: sopra una
    // porta non si passa con il cielo in testa.
    if (rooms.some((room) => !room || !room.outdoor)) return;
    const height = Math.max(...rooms.map((room) => room.height));
    list.push({ x: cell.x, y: cell.y, height });
  });
  return list;
})();

const LOW_WALL_KEYS = new Set(LOW_WALLS.map((cell) => `${cell.x},${cell.y}`));

// Il muro di una cella: pieno, oppure parapetto se e' all'aperto.
export function wallHeightAt(cx, cy) {
  if (!LOW_WALL_KEYS.has(`${cx},${cy}`)) return WALL_H;
  return LOW_WALLS.find((cell) => cell.x === cx && cell.y === cy).height;
}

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
  const spots = sideSpots(room);
  const doorCell = LAYOUT.sealed;
  const doorCentre = cellCenter(doorCell.x, doorCell.y);
  // Il leggio sta davanti alla porta. Se la parete di fondo ha una cella sola
  // (succede nei corridoi) non ci sta anche il leggio: si usa la cella di muro
  // piu' vicina alla porta, anche su un altro lato.
  const candidates = [];
  ['n', 's', 'w', 'e'].forEach((side) => {
    (spots[side] || []).forEach((spot) => {
      const centre = cellCenter(spot.cx, spot.cy);
      const same = spot.cx === doorCell.x && spot.cy === doorCell.y && side === LAYOUT.sealed.side;
      candidates.push({ spot, distance: Math.hypot(centre.x - doorCentre.x, centre.z - doorCentre.z), same });
    });
  });
  const free = candidates.filter((entry) => !entry.same).sort((a, b) => a.distance - b.distance);
  const chosen = (free[0] || candidates[0] || {}).spot;
  if (!chosen) return null;
  const terminal = terminalFor(chosen, room, 'sealed', 'PROSSIMA USCITA', { id: 'porta-chiusa' });
  return { room, side: LAYOUT.sealed.side, cell: { x: doorCell.x, y: doorCell.y }, terminal };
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
// Ogni arredo dichiara dove puo' stare: 'wall' addossato a una parete, 'floor'
// in mezzo alla stanza, 'ceiling' appeso. Prima erano tutti 'floor' e finivano
// dove capitava: gli espositori di dischi in mezzo al pavimento, a metri dal
// muro piu' vicino, e ogni stanza sembrava arredata da qualcuno che se ne era
// andato via.
const SIZES = {
  records: { width: 2.4, depth: 0.4, height: 0.86, place: 'wall', solid: true },
  desk: { width: 1.8, depth: 0.8, height: 0.74, place: 'wall', solid: true },
  sign: { width: 2.6, depth: 0.06, height: 0.55, place: 'wall', y: 2.1, solid: false },
  window: { width: 4.0, depth: 0.06, height: 1.8, place: 'wall', y: 1.5, solid: false },
  pillar: { width: 0.9, depth: 0.9, height: 1, place: 'floor', full: true, solid: true },
  skylight: { width: 3.2, depth: 3.2, height: 0, place: 'ceiling', solid: false },
  puddle: { width: 2.4, depth: 1.6, height: 0.01, place: 'floor', solid: false },
  shutter: { width: 3.2, depth: 0.08, height: 2.4, place: 'wall', y: 1.2, solid: false },
  plant: { width: 0.7, depth: 0.7, height: 1.3, place: 'floor', solid: true },
  bench: { width: 2.6, depth: 0.5, height: 0.45, place: 'wall', solid: true },
  locker: { width: 2.0, depth: 0.5, height: 1.9, place: 'wall', solid: true },
  car: { width: 4.4, depth: 1.9, height: 1.4, place: 'floor', solid: true },
  door: { width: 1.0, depth: 0.06, height: 2.1, place: 'wall', y: 1.05, solid: false },
  seats: { width: 3.0, depth: 0.7, height: 0.8, place: 'wall', solid: true },
  shelfRow: { width: 3.0, depth: 0.6, height: 1.5, place: 'wall', solid: true },
  freezer: { width: 2.6, depth: 1.0, height: 0.9, place: 'floor', solid: true },
  cart: { width: 0.9, depth: 0.6, height: 0.95, place: 'floor', solid: true },
  // Arredi da esterno: albero, lampione, siepe, fioriera. Il lampione non e'
  // solo un palo: e' il punto in cui una stanza senza soffitto ha una luce
  // sua, e da lontano nella nebbia si vede prima quello del muro.
  tree: { width: 3.0, depth: 3.0, height: 5.6, place: 'floor', solid: true },
  lamp: { width: 0.45, depth: 0.45, height: 3.6, place: 'floor', solid: true },
  hedge: { width: 3.6, depth: 0.8, height: 1.05, place: 'floor', solid: true },
  planter: { width: 1.0, depth: 1.0, height: 0.7, place: 'floor', solid: true },
};

export const PROP_SIZES = SIZES;

// Ingombro a terra, ruotato: serve alle collisioni e a capire se due arredi si
// pestano i piedi.
export function footprint(item) {
  const cos = Math.abs(Math.cos(item.yaw));
  const sin = Math.abs(Math.sin(item.yaw));
  const halfX = (cos * item.width + sin * item.depth) / 2;
  const halfZ = (sin * item.width + cos * item.depth) / 2;
  return { x0: item.x - halfX, x1: item.x + halfX, z0: item.z - halfZ, z1: item.z + halfZ };
}

function overlap(a, b, margin = 0.3) {
  return a.x0 < b.x1 + margin && a.x1 > b.x0 - margin && a.z0 < b.z1 + margin && a.z1 > b.z0 - margin;
}

const boxAround = (x, z, radius) => ({ x0: x - radius, x1: x + radius, z0: z - radius, z1: z + radius });

// Le pareti libere di una stanza, spezzate in tratti continui: un tratto e' una
// fila di celle di muro senza porte, e li' ci sta un mobile lungo. Un tratto di
// una cella e' lungo 3.2 m, abbastanza per una panca ma non per uno scaffale.
function wallRuns(room) {
  const spots = sideSpots(room);
  const runs = [];
  ['n', 's', 'w', 'e'].forEach((side) => {
    const cells = [...(spots[side] || [])];
    if (!cells.length) return;
    const along = side === 'n' || side === 's' ? (cell) => cell.cx : (cell) => cell.cy;
    cells.sort((a, b) => along(a) - along(b));
    let current = [];
    cells.forEach((cell) => {
      const previous = current[current.length - 1];
      if (previous && along(cell) - along(previous) !== 1) {
        runs.push({ side, cells: current });
        current = [];
      }
      current.push(cell);
    });
    if (current.length) runs.push({ side, cells: current });
  });
  return runs;
}

// Il tratto in metri: dove corre la parete e quanto e' lungo.
function runSpan(run) {
  const horizontal = run.side === 'n' || run.side === 's';
  if (horizontal) {
    const xs = run.cells.map((cell) => cell.cx);
    const line = (run.side === 'n' ? run.cells[0].cy : run.cells[0].cy + 1) * CELL;
    return { horizontal: true, from: Math.min(...xs) * CELL, to: (Math.max(...xs) + 1) * CELL, line };
  }
  const ys = run.cells.map((cell) => cell.cy);
  const line = (run.side === 'w' ? run.cells[0].cx : run.cells[0].cx + 1) * CELL;
  return { horizontal: false, from: Math.min(...ys) * CELL, to: (Math.max(...ys) + 1) * CELL, line };
}

// Un posto lungo il tratto, alla frazione t: il mobile e' appoggiato alla
// parete, il suo spessore entra nella stanza. E' il punto che mancava prima.
function wallSlot(run, t, width, depth) {
  const span = runSpan(run);
  const free = (span.to - span.from) - width - 0.4;
  if (free < 0) return null;
  const at = span.from + 0.2 + width / 2 + free * Math.min(1, Math.max(0, t));
  const n = NORMALS[run.side];
  return {
    x: span.horizontal ? at : span.line + n.x * (depth / 2),
    z: span.horizontal ? span.line + n.z * (depth / 2) : at,
    yaw: Math.atan2(n.x, n.z),
    side: run.side,
  };
}

function buildProps(room) {
  const rng = mulberry32(LAYOUT_SEED + room.index * 7919);
  const rect = room.rect;
  const props = [];
  const taken = [];

  // Posti che restano liberi comunque: davanti ai terminali, davanti alle porte,
  // addosso alla partenza. Un mobile li' e' un ostacolo, non un arredo.
  const reserved = [];
  TERMINALS.filter((terminal) => terminal.room === room.id).forEach((terminal) => {
    reserved.push(boxAround(terminal.standX, terminal.standZ, 1.15));
    reserved.push(boxAround(terminal.x, terminal.z, 1.0));
  });
  DOORS.forEach((door) => {
    const far = Math.hypot(door.x - room.center.x, door.z - room.center.z) > 80;
    if (far) return;
    if (Math.floor(door.x / CELL) < room.cells.x0 - 1 || Math.floor(door.x / CELL) > room.cells.x1 + 1) return;
    if (Math.floor(door.z / CELL) < room.cells.y0 - 1 || Math.floor(door.z / CELL) > room.cells.y1 + 1) return;
    reserved.push(boxAround(door.x, door.z, 1.5));
  });
  reserved.push(boxAround(SPAWN.x, SPAWN.z, 1.3));
  // La parete della porta chiusa resta libera: il battente e la targa arrivano
  // dopo, e non devono finire dentro un cartello o un armadietto.
  if (sealedInfo && sealedInfo.room.id === room.id) {
    const wallX = sealedInfo.side === 'w' ? rect.x0 : rect.x1;
    const wallZ = (sealedInfo.cell.y + 0.5) * CELL;
    reserved.push({ x0: wallX - 1.7, x1: wallX + 1.7, z0: wallZ - 1.8, z1: wallZ + 1.8 });
  }
  if (room.basin) reserved.push({ x0: room.basin.x0, x1: room.basin.x1, z0: room.basin.z0, z1: room.basin.z1 });

  const fits = (box) => !reserved.some((area) => overlap(box, area, 0.1))
    && !taken.some((area) => overlap(box, area, 0.25));

  const runs = wallRuns(room).filter((run) => runSpan(run).to - runSpan(run).from > 2.2);
  const points = [];
  for (let x = rect.x0 + 2.6; x <= rect.x1 - 2.6; x += 3.1) {
    for (let z = rect.z0 + 2.6; z <= rect.z1 - 2.6; z += 3.1) {
      points.push({ x, z });
    }
  }
  const shuffle = (list) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const place = (kind) => {
    const size = SIZES[kind];
    if (!size) return false;
    const base = {
      room: room.id,
      kind,
      width: size.width,
      depth: size.depth,
      height: size.full ? room.height : size.height,
      color: room.theme.light,
      text: kind === 'sign' ? room.label : null,
      y: 0,
      side: null,
    };

    if (size.place === 'wall') {
      // Prima i tratti lunghi, poi le frazioni: il centro del muro libero e'
      // il posto naturale, i bordi servono quando il centro e' gia' preso.
      // Le vetrine di un cortile vanno sulla facciata lunga, non sui due lati
      // corti: li' fuori non c'e' niente da guardare, e una finestra illuminata
      // su un muro di recinzione e' un errore che si vede.
      const facade = room.outdoor && kind === 'window'
        ? runs.filter((run) => run.side === 'n' || run.side === 's')
        : [];
      const order = shuffle(facade.length ? facade : runs);
      const fractions = shuffle([0.5, 0.2, 0.8, 0.05, 0.95, 0.35, 0.65]);
      for (const run of order) {
        for (const t of fractions) {
          const slot = wallSlot(run, t, size.width, size.depth);
          if (!slot) continue;
          const y = size.y ?? 0;
          const candidate = { ...base, x: slot.x, z: slot.z, yaw: slot.yaw, side: slot.side, y };
          if (!fits(footprint(candidate))) continue;
          props.push(candidate);
          taken.push(footprint(candidate));
          return true;
        }
      }
      return false;
    }

    if (size.place === 'ceiling') {
      const candidate = { ...base, x: room.center.x, z: room.center.z, yaw: 0, y: room.height - 0.05 };
      props.push(candidate);
      return true;
    }

    // A terra: si prova una griglia di punti interni, in ordine sparso. Il
    // margine di 2.6 m dal muro tiene l'arredo lontano dalle pareti e lascia
    // il giro attorno alla stanza.
    for (const point of shuffle(points)) {
      const candidate = { ...base, x: point.x, z: point.z, yaw: 0 };
      if (!fits(footprint(candidate))) continue;
      props.push(candidate);
      taken.push(footprint(candidate));
      return true;
    }
    return false;
  };

  // Un arredo in un punto preciso, non pescato a caso: fuori serve, perche' i
  // lampioni devono stare in fila e non dove capita.
  const put = (kind, x, z, yaw = 0) => {
    const size = SIZES[kind];
    if (!size) return false;
    const candidate = {
      room: room.id,
      kind,
      width: size.width,
      depth: size.depth,
      height: size.full ? room.height : size.height,
      color: room.theme.light,
      text: null,
      x,
      z,
      y: 0,
      yaw,
      side: null,
    };
    if (!fits(footprint(candidate))) return false;
    props.push(candidate);
    taken.push(footprint(candidate));
    return true;
  };

  (room.theme.props || []).forEach(place);

  // All'aperto il kit si ripete e i lampioni si mettono in fila lungo l'asse
  // del cammino, uno ogni 16 m, alternati sui due lati. Nella nebbia si vede
  // prima il primo lampione, poi il secondo: e' il modo in cui un cortile lungo
  // cento metri si attraversa, e senza quella fila resterebbe un piazzale
  // vuoto con quattro oggetti in mezzo.
  if (room.outdoor) {
    (room.theme.props || []).forEach(place);
    const wide = room.rect.x1 - room.rect.x0 >= room.rect.z1 - room.rect.z0;
    const from = wide ? room.rect.x0 : room.rect.z0;
    const to = wide ? room.rect.x1 : room.rect.z1;
    const middle = wide ? room.center.z : room.center.x;
    const far = (wide ? room.rect.z1 - room.rect.z0 : room.rect.x1 - room.rect.x0) * 0.32;
    let side = 0;
    for (let at = from + 7; at <= to - 7; at += 16) {
      const offset = side % 2 === 0 ? -far : far;
      put('lamp', wide ? at : middle + offset, wide ? middle + offset : at);
      side += 1;
    }
  }

  // Il negozio ha due espositori in piu': e' il posto dove i dischi si vedono
  // davvero, e stanno appoggiati al muro come in un negozio vero.
  if (room.theme.id === 'shop') {
    place('records');
    place('records');
  }

  return props;
}

// ------------------------------------------------------------------ collisioni
// Prima i muri erano l'unica cosa solida: si attraversavano le vasche, gli
// scaffali, le auto. Adesso ogni arredo con `solid: true` lascia un ingombro a
// terra, e le porte hanno le spalle: il passaggio e' largo 1.7 m, non 3.2.
export const DOOR_CHEEKS = DOORS.flatMap((door) => {
  const half = CELL / 2;
  const cheek = Math.max(0.3, (CELL - DOOR_WIDTH) / 2);
  if (door.axis === 'x') {
    return [
      { door, x0: door.x - half, x1: door.x + half, z0: door.z - half, z1: door.z - half + cheek },
      { door, x0: door.x - half, x1: door.x + half, z0: door.z + half - cheek, z1: door.z + half },
    ];
  }
  return [
    { door, x0: door.x - half, x1: door.x - half + cheek, z0: door.z - half, z1: door.z + half },
    { door, x0: door.x + half - cheek, x1: door.x + half, z0: door.z - half, z1: door.z + half },
  ];
});

function pedestalBox(terminal) {
  const halfAlong = 0.55;
  const halfOut = 0.16;
  const halfX = Math.abs(terminal.n.x) * halfOut + Math.abs(terminal.n.z) * halfAlong;
  const halfZ = Math.abs(terminal.n.z) * halfOut + Math.abs(terminal.n.x) * halfAlong;
  const cx = terminal.x + terminal.n.x * 0.16;
  const cz = terminal.z + terminal.n.z * 0.16;
  return { x0: cx - halfX, x1: cx + halfX, z0: cz - halfZ, z1: cz + halfZ };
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
  const z = (sealedInfo.cell.y + 0.5) * CELL;
  return [
    {
      room: room.id,
      kind: 'door',
      x,
      z,
      yaw,
      side: sealedInfo.side,
      width: 1.4,
      depth: 0.08,
      height: 2.3,
      y: 1.15,
      color: 0x3a2a3a,
      text: null,
    },
    {
      room: room.id,
      kind: 'sign',
      x,
      z,
      yaw,
      side: sealedInfo.side,
      width: 2.6,
      depth: 0.06,
      height: 0.55,
      y: Math.min(room.height - 0.4, 2.9),
      color: 0xff4fa3,
      text: 'PROSSIMA USCITA',
    },
  ];
}

export const PROPS = [...BASE_PROPS, ...sealedProps()];

export const SOLIDS = [
  ...DOOR_CHEEKS.map((cheek) => ({ ...cheek, kind: 'spalla' })),
  ...TERMINALS.map((terminal) => ({ ...pedestalBox(terminal), kind: 'leggio' })),
  ...PROPS.filter((prop) => SIZES[prop.kind] && SIZES[prop.kind].solid)
    .map((prop) => ({ ...footprint(prop), kind: prop.kind })),
  ...ROOMS.filter((room) => room.basin)
    .map((room) => ({ x0: room.basin.x0, x1: room.basin.x1, z0: room.basin.z0, z1: room.basin.z1, kind: 'vasca' })),
];


// Battiscopa: un filo di 18 cm lungo ogni parete di ogni stanza. Sembra un
// dettaglio e invece e' quello che fa leggere la scala: senza, una parete da
// sette metri e' solo un muro grigio.
export const SKIRTS = ROOMS.filter((room) => !room.outdoor).flatMap((room) => {
  const spots = sideSpots(room);
  return ['n', 's', 'w', 'e'].flatMap((side) => (spots[side] || []).map((spot) => {
    const n = NORMALS[side];
    const center = cellCenter(spot.cx, spot.cy);
    return {
      room: room.id,
      x: center.x - n.x * (CELL / 2 - 0.035),
      z: center.z - n.z * (CELL / 2 - 0.035),
      yaw: Math.atan2(n.x, n.z),
      height: room.height,
    };
  }));
});

// ------------------------------------------------------------------ collisione
// Una funzione sola per tutto: muri e ingombri. La usano il movimento, la
// validazione e i test a piedi, cosi' non esiste il caso in cui il gioco dice
// che un mobile e' solido e il test dice di no.
export function pointFree(x, z, radius = RADIUS) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const minX = Math.floor((x - radius) / CELL);
  const maxX = Math.floor((x + radius) / CELL);
  const minZ = Math.floor((z - radius) / CELL);
  const maxZ = Math.floor((z + radius) / CELL);
  for (let cy = minZ; cy <= maxZ; cy += 1) {
    for (let cx = minX; cx <= maxX; cx += 1) {
      if (isOpenCell(cx, cy)) continue;
      const nearX = Math.min(Math.max(x, cx * CELL), (cx + 1) * CELL);
      const nearZ = Math.min(Math.max(z, cy * CELL), (cy + 1) * CELL);
      const dx = x - nearX;
      const dz = z - nearZ;
      if (dx * dx + dz * dz < radius * radius) return false;
    }
  }
  for (const solid of SOLIDS) {
    const nearX = Math.min(Math.max(x, solid.x0), solid.x1);
    const nearZ = Math.min(Math.max(z, solid.z0), solid.z1);
    const dx = x - nearX;
    const dz = z - nearZ;
    if (dx * dx + dz * dz < radius * radius) return false;
  }
  return true;
}

// ----------------------------------------------------------------------- luci
export const LIGHTS = ROOMS.flatMap((room) => {
  const area = (room.rect.x1 - room.rect.x0) * (room.rect.z1 - room.rect.z0);

  // All'aperto non c'e' una lampada appesa al soffitto: la luce viene dal
  // cielo, sta alta e illumina largo. In un cortile lungo cento metri una luce
  // sola lascerebbe metta' del selciato nera, quindi se ne mette una ogni 22 m,
  // alternata sui due lati come i lampioni veri.
  if (room.outdoor) {
    const span = room.rect.x1 - room.rect.x0;
    const count = Math.max(1, Math.round(span / 22));
    const step = span / count;
    return Array.from({ length: count }, (_, index) => ({
      x: room.rect.x0 + step * (index + 0.5),
      z: index % 2 === 0 ? room.rect.z0 + (room.rect.z1 - room.rect.z0) * 0.32 : room.rect.z0 + (room.rect.z1 - room.rect.z0) * 0.68,
      y: 4.6,
      ceil: null,
      outdoor: true,
      color: room.theme.light,
      intensity: room.theme.intensity,
      distance: room.theme.distance,
      room: room.id,
    }));
  }
  // In una stanza alta la stessa lampada illumina meno: si compensa con
  // l'altezza, altrimenti i soffitti da sei metri restano neri in cima.
  const lift = Math.max(0, room.height - 3.2);
  const base = {
    y: room.height - 0.32,
    ceil: room.height,
    color: room.theme.light,
    intensity: room.theme.intensity * (1 + lift * 0.24),
    distance: room.theme.distance + lift * 1.7,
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
    const minTall = room.corridor ? ROUTE.corridorDepth : ROUTE.minBand;
    if (cellsWide < 4 || cellsTall < minTall) problems.push(`${room.id}: stanza ${cellsWide}x${cellsTall} celle`);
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

  // Soffitti e luci coerenti, e ambiente adatto alla forma della stanza: un
  // albergo in una sala da 20 m non ha senso, una piscina in un corridoio
  // nemmeno.
  ROOMS.forEach((room) => {
    if (!(room.height > 2.4 && room.height <= WALL_H + 0.01)) problems.push(`${room.id}: soffitto ${room.height}`);
    if (!LIGHTS.some((light) => light.room === room.id)) problems.push(`${room.id}: nessuna luce`);
    if (room.corridor && !room.theme.low) problems.push(`${room.id}: ${room.theme.id} in un corridoio`);
    if (room.corridor && room.height > 3.7) problems.push(`${room.id}: corridoio alto ${room.height.toFixed(1)} m`);
    if (room.theme.basin && !room.basin) problems.push(`${room.id}: ${room.theme.id} senza vasca`);
    if (room.basin && (room.basin.x1 - room.basin.x0 < 4 || room.basin.z1 - room.basin.z0 < 3)) problems.push(`${room.id}: vasca troppo piccola`);
  });

  // All'aperto: nessun soffitto, parapetto basso, nessuna vasca, nessuna sala
  // d'ascolto. Una stanza all'aperto e' un passaggio, e il suo bello e' che
  // sopra il muro c'e' il cielo invece di un piano grigio a sette metri.
  const outdoors = ROOMS.filter((room) => room.outdoor);
  if (!outdoors.length) problems.push('nessuna stanza all aperto');
  outdoors.forEach((room) => {
    if (room.ceiling) problems.push(`${room.id}: stanza all aperto con soffitto`);
    if (room.height < 2.4 || room.height > 3.7) problems.push(`${room.id}: parapetto ${room.height.toFixed(1)} m`);
    if (!room.theme.outdoor) problems.push(`${room.id}: tema ${room.theme.id} non da esterno`);
    if (room.basin) problems.push(`${room.id}: vasca all aperto`);
    if (room.releaseSlot !== null) problems.push(`${room.id}: sala d ascolto all aperto`);
    if (room.cells.x1 - room.cells.x0 + 1 !== grid - 2) problems.push(`${room.id}: cortile largo ${room.cells.x1 - room.cells.x0 + 1} celle, non tutta la fascia`);
  });
  if (LOW_WALLS.length < 4) problems.push(`parapetti: ${LOW_WALLS.length}`);
  // Le stanze all'aperto non devono mai essere l'ultima del percorso: la porta
  // chiusa sta su un muro, non su un parapetto.
  const lastRoom = ROOMS.reduce((best, room) => (room.walk > best.walk ? room : best), ROOMS[0]);
  if (lastRoom.outdoor) problems.push('la porta chiusa finirebbe all aperto');

  // Gli arredi addossati alla parete devono toccarla: era il difetto da
  // correggere, e se qualcuno rimette un mobile in mezzo alla stanza il test lo
  // dice subito.
  PROPS.forEach((prop) => {
    const size = SIZES[prop.kind];
    if (!size || size.place !== 'wall') return;
    const room = ROOM_BY_ID.get(prop.room);
    const box = footprint(prop);
    const gaps = [box.x0 - room.rect.x0, room.rect.x1 - box.x1, box.z0 - room.rect.z0, room.rect.z1 - box.z1];
    if (Math.min(...gaps) > 0.15) problems.push(`arredo ${prop.kind} staccato dal muro in ${prop.room}`);
  });

  // Due arredi non si sovrappongono.
  for (let i = 0; i < PROPS.length; i += 1) {
    for (let j = i + 1; j < PROPS.length; j += 1) {
      if (PROPS[i].room !== PROPS[j].room) continue;
      // Uno appeso sopra l'altro non e' una sovrapposizione: la targa sta sopra
      // il battente, e va bene cosi'.
      if (Math.abs((PROPS[i].y || 0) - (PROPS[j].y || 0)) > 0.3) continue;
      if (overlap(footprint(PROPS[i]), footprint(PROPS[j]), 0.05)) {
        problems.push(`arredi sovrapposti: ${PROPS[i].kind} e ${PROPS[j].kind} in ${PROPS[i].room}`);
      }
    }
  }
  ROOMS.filter((room) => room.basin).forEach((room) => {
    PROPS.filter((prop) => prop.room === room.id && SIZES[prop.kind].place === 'floor').forEach((prop) => {
      if (overlap(footprint(prop), room.basin, 0.1)) problems.push(`arredo ${prop.kind} dentro la vasca`);
    });
  });

  // Raggiungibilita' vera, con gli ingombri: una griglia da mezzo metro, non le
  // celle, altrimenti i mobili non contano.
  const step = 0.5;
  const free = (x, z) => pointFree(x, z);
  const start = { x: SPAWN.x, z: SPAWN.z };
  if (!free(start.x, start.z)) problems.push('la partenza e occupata');
  const walkKey = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`;
  const walked = new Set([walkKey(start.x, start.z)]);
  const frontier = [start];
  while (frontier.length) {
    const point = frontier.shift();
    [[step, 0], [-step, 0], [0, step], [0, -step]].forEach(([dx, dz]) => {
      const nx = point.x + dx;
      const nz = point.z + dz;
      const key = walkKey(nx, nz);
      if (walked.has(key)) return;
      if (nx < 0 || nz < 0 || nx > grid * CELL || nz > grid * CELL) return;
      if (!free(nx, nz)) return;
      walked.add(key);
      frontier.push({ x: nx, z: nz });
    });
  }
  const reachable = (x, z) => walked.has(walkKey(x, z));
  TERMINALS.forEach((terminal) => {
    if (!reachable(terminal.standX, terminal.standZ)) problems.push(`${terminal.id}: non raggiungibile a piedi (ingombri)`);
  });
  ROOMS.forEach((room) => {
    if (!reachable(room.center.x, room.center.z) && !room.basin) problems.push(`${room.id}: centro non raggiungibile`);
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
  outdoor: ROOMS.filter((room) => room.outdoor).length,
  lowWalls: LOW_WALLS.length,
  themes: new Set(ROOMS.map((room) => room.theme.id)).size,
};
