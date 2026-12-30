// La pianta della stazione: un negozio con tre uscite, e da ogni uscita un
// braccio che si percorre tutto prima di trovare la porta che riporta qui.
//
// Il metodo e' a fasce, come prima: ogni fascia e' una fila di stanze
// affiancate, larghe a caso fra un minimo e quello che avanza, separate da un
// muro di una cella con una porta. Le fasce si incastrano una sotto l'altra e la
// porta fra due fasce sta sempre all'estremita' opposta, cosi' per passare alla
// fascia successiva bisogna attraversarla tutta: un braccio si percorre a
// zig-zag, una stanza per volta, fino in fondo.
//
// Le fasce alternate sono corridoi profondi una cella. Servono a due cose: il
// passo stretto e il soffitto vicino, che danno la misura del corpo, e la
// pausa fra una sala e l'altra.
//
// La differenza con prima e' il montaggio: i bracci si generano ognuno per
// conto suo, in coordinate locali, e poi si traducono al posto giusto della
// griglia. Il negozio sta in cima, largo quanto il braccio centrale, e i due
// corridoi laterali escono dai suoi fianchi e portano alle scale dei bracci di
// lato. Ogni braccio finisce con una porta sul muro di fondo: quella porta non
// chiude il gioco, riporta al negozio.
//
// Nessun import di three.js e nessun DOM: la pianta si puo' provare a piedi.
import { LAYOUT_SEED } from './config.js';
import {
  ROUTE, armX0, armsY0, gridWidth, isCorridorBand, isOutdoorBand, roomsNeeded, roomsPerBand,
} from './plan.js';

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

// Larghezze delle stanze di una fascia: si parte dal minimo e si distribuisce
// quello che avanza, una cella alla volta, a stanze pescate a caso.
function bandWidths(width, count, rng, firstRoomWide) {
  const free = width - (count - 1);
  const widths = new Array(count).fill(ROUTE.minWidth);
  let extra = free - ROUTE.minWidth * count;
  if (firstRoomWide && extra >= 2) {
    widths[0] += 2;
    extra -= 2;
  }
  while (extra > 0) {
    widths[Math.floor(rng() * count)] += 1;
    extra -= 1;
  }
  return widths;
}

const key = (x, y) => `${x},${y}`;

// Un braccio, in coordinate locali: le celle vanno da 1 a width in orizzontale
// e da 1 a height in verticale. Il montaggio lo sposta al suo posto.
export function generateArm({
  index = 0,
  width = ROUTE.armWidth,
  height = ROUTE.maxArmHeight,
  wings = ROUTE.wings,
  rng = mulberry32(LAYOUT_SEED),
} = {}) {
  const needed = roomsNeeded(wings);
  const perBand = roomsPerBand(width);
  const rooms = [];
  const doors = [];
  const order = [];
  const bands = [];
  const maxBands = Math.floor((height + 1) / (ROUTE.minBand + 1)) * ROUTE.corridorEvery;
  let y = 1;
  let indoor = 0;

  while (indoor < needed) {
    if (bands.length >= maxBands) {
      throw new Error(`braccio ${index}: ${height} righe non bastano per ${needed} stanze`);
    }
    const left = height - y + 1;
    const outdoor = isOutdoorBand(bands.length);
    const corridor = !outdoor && isCorridorBand(bands.length);
    const minDepth = outdoor
      ? ROUTE.outdoorMin
      : (corridor ? ROUTE.corridorDepth : ROUTE.minBand);
    const maxDepth = outdoor ? ROUTE.outdoorMax : (corridor ? ROUTE.corridorDepth : ROUTE.maxBand);
    const wanted = outdoor || corridor
      ? minDepth + Math.floor(rng() * (maxDepth - minDepth + 1))
      : ROUTE.minBand + Math.floor(rng() * (ROUTE.maxBand - ROUTE.minBand + 1));
    const depth = Math.min(maxDepth, left, wanted);
    if (depth < minDepth) {
      throw new Error(`braccio ${index}: la fascia ${bands.length} non entra`);
    }
    const widths = outdoor ? [width] : bandWidths(width, perBand, rng, bands.length === 0);
    const band = {
      index: bands.length, y0: y, y1: y + depth - 1, rooms: [], corridor, outdoor,
    };
    let x = 1;
    widths.forEach((roomWidth, slot) => {
      const rect = { x0: x, y0: y, x1: x + roomWidth - 1, y1: y + depth - 1 };
      const roomIndex = rooms.length;
      rooms.push({
        id: `r${roomIndex}`, local: roomIndex, band: band.index, slot,
        cells: rect, width: roomWidth, height: depth, corridor, outdoor,
      });
      band.rooms.push(roomIndex);
      if (!outdoor) indoor += 1;
      x = rect.x1 + 2;
    });

    // Una porta per ogni muro interno della fascia.
    for (let slot = 0; slot < band.rooms.length - 1; slot += 1) {
      const west = rooms[band.rooms[slot]];
      const doorY = west.cells.y0 + Math.floor(rng() * depth);
      doors.push({
        x: west.cells.x1 + 1,
        y: doorY,
        axis: 'x',
        band: band.index,
        between: [band.rooms[slot], band.rooms[slot + 1]],
      });
    }

    // La porta della fascia precedente sta al suo estremo: in fondo si entra
    // solo attraversando la fascia in tutta la sua lunghezza.
    if (bands.length > 0) {
      const previous = bands[bands.length - 1];
      const doorX = previous.index % 2 === 0 ? width : 1;
      const wallY = previous.y1 + 1;
      doors.push({
        x: doorX,
        y: wallY,
        axis: 'z',
        band: band.index,
        between: [order[order.length - 1], band.rooms[0]],
      });
    }

    // Ordine di cammino: fasce pari da sinistra a destra, dispari al contrario.
    const walk = band.index % 2 === 0 ? [...band.rooms] : [...band.rooms].reverse();
    order.push(...walk);
    bands.push(band);
    y = band.y1 + 2;
  }

  // Il fondo del braccio: l'ultima stanza percorsa. La porta sta sul suo muro
  // di fondo, quello che da' sul nero, e non si apre: si usa per tornare al
  // negozio.
  const lastLocal = order[order.length - 1];
  const last = rooms[lastLocal];
  const exit = {
    room: lastLocal,
    cell: { x: Math.floor((last.cells.x0 + last.cells.x1) / 2), y: last.cells.y1 + 1 },
    side: 's',
  };

  return { index, width, height, rooms, doors, order, bands, exit };
}

// Il montaggio: negozio in cima, due corridoi laterali, tre bracci sotto, e per
// ognuno una porta d'ingresso e una porta che riporta indietro.
export function generateStation({
  seed = LAYOUT_SEED,
  wings = ROUTE.wings,
  arms = ROUTE.arms,
} = {}) {
  const width = ROUTE.armWidth;
  const gridW = gridWidth(arms, width);
  const shopDepth = ROUTE.shopDepth;
  const armY = armsY0(shopDepth);
  const rng = mulberry32((seed ^ (width * 7919) ^ (wings * 104729) ^ (arms * 15485863)) >>> 0);

  const rooms = [];
  const doors = [];
  const bands = [];
  const order = [];

  const pushRoom = (room) => {
    const index = rooms.length;
    const placed = { ...room, index, id: `r${index}` };
    rooms.push(placed);
    return placed;
  };

  // Il negozio: il tronco, e una stanza sola. Prima era largo quanto il braccio
  // centrale -- 105 x 12,8 m, milleduecento metri quadri con due lampade -- e
  // non era un negozio, era una sala d'attesa buia. Adesso e' largo
  // `entranceWidth` celle e profondo tre, e sotto ha l'atrio.
  const middleX0 = armX0(1, width);
  const middleX1 = middleX0 + width - 1;
  const shopWidth = Math.max(4, Math.min(width - 2, ROUTE.entranceWidth));
  const shopX0 = middleX0 + Math.floor((width - shopWidth) / 2);
  const shopX1 = shopX0 + shopWidth - 1;
  const shop = pushRoom({
    band: -1,
    slot: 0,
    // Una fila di muro sotto, poi l'atrio: il negozio e' una stanza, non un
    // passaggio che il traffico attraversa.
    cells: { x0: shopX0, y0: 1, x1: shopX1, y1: shopDepth - 1 },
    width: shopWidth,
    height: shopDepth - 1,
    corridor: false,
    outdoor: false,
    shop: true,
    arm: -1,
  });
  order.push(shop.index);

  // L'atrio: una fascia di una cella sotto il negozio, larga quanto il braccio
  // centrale, da cui partono le tre uscite. Il negozio resta piccolo perche' e'
  // l'atrio a smistare, non lui.
  const foyer = pushRoom({
    band: -1,
    slot: 0,
    cells: { x0: middleX0, y0: shopDepth + 1, x1: middleX1, y1: shopDepth + 1 },
    width,
    height: 1,
    corridor: true,
    outdoor: false,
    shop: false,
    arm: -1,
  });
  order.push(foyer.index);

  // La porta del negozio: al centro, sulla fila di muro fra lui e l'atrio.
  doors.push({
    x: Math.floor((shopX0 + shopX1) / 2),
    y: shopDepth,
    axis: 'z',
    band: -1,
    between: [shop.index, foyer.index],
  });

  // I due corridoi d'ingresso: escono dall'atrio e corrono sopra i bracci
  // laterali. Sono corridoi veri, una cella di profondita'.
  const sideRooms = [];
  [0, 2].forEach((armIndex) => {
    if (armIndex >= arms) return;
    const x0 = armX0(armIndex, width);
    const corridor = pushRoom({
      band: -1,
      slot: 0,
      cells: { x0, y0: shopDepth + 1, x1: x0 + width - 1, y1: shopDepth + 1 },
      width,
      height: 1,
      corridor: true,
      outdoor: false,
      shop: false,
      arm: -1,
      side: armIndex,
    });
    sideRooms.push(corridor);
    order.push(corridor.index);
    // La porta dall'atrio al corridoio, sul fianco.
    const west = armIndex < 1;
    doors.push({
      x: west ? x0 + width : x0 - 1,
      y: shopDepth + 1,
      axis: 'x',
      band: -1,
      between: west ? [foyer.index, corridor.index] : [corridor.index, foyer.index],
    });
  });

  const generated = [];
  for (let a = 0; a < arms; a += 1) {
    const arm = generateArm({ index: a, width, height: ROUTE.maxArmHeight, wings, rng });
    const dx = armX0(a, width) - 1;
    const dy = armY - 1;
    const move = (cell) => ({ x: cell.x + dx, y: cell.y + dy });

    const armRooms = [];
    arm.rooms.forEach((room) => {
      const cells = {
        x0: room.cells.x0 + dx,
        y0: room.cells.y0 + dy,
        x1: room.cells.x1 + dx,
        y1: room.cells.y1 + dy,
      };
      const placed = pushRoom({
        band: room.band,
        slot: room.slot,
        cells,
        width: room.width,
        height: room.height,
        corridor: room.corridor,
        outdoor: room.outdoor,
        shop: false,
        arm: a,
      });
      armRooms[room.local] = placed.index;
    });

    arm.doors.forEach((door) => {
      const cell = move(door);
      doors.push({
        x: cell.x,
        y: cell.y,
        axis: door.axis,
        band: door.band,
        between: door.between.map((local) => armRooms[local]),
        arm: a,
      });
    });

    arm.bands.forEach((band) => {
      bands.push({
        index: bands.length,
        arm: a,
        y0: band.y0 + dy,
        y1: band.y1 + dy,
        corridor: band.corridor,
        outdoor: band.outdoor,
        rooms: band.rooms.map((local) => armRooms[local]),
      });
    });

    const armOrder = arm.order.map((local) => armRooms[local]);
    armOrder.forEach((index) => order.push(index));

    // L'ingresso del braccio: la porta che scende dal negozio o dal corridoio,
    // sopra la prima stanza percorsa.
    const first = rooms[armOrder[0]];
    doors.push({
      x: first.cells.x0 + 1,
      y: armY - 1,
      axis: 'z',
      band: -1,
      between: [a === 1 ? shop.index : sideRooms.find((room) => room.side === a).index, first.index],
      arm: a,
    });

    // L'uscita del braccio: porta sul muro di fondo dell'ultima stanza.
    const last = rooms[armOrder[armOrder.length - 1]];
    const exit = {
      id: `uscita${a}`,
      arm: a,
      room: last.index,
      side: 's',
      cell: { x: Math.floor((last.cells.x0 + last.cells.x1) / 2), y: last.cells.y1 + 1 },
    };

    generated.push({
      index: a,
      rooms: armOrder,
      doors: arm.doors.length,
      bands: arm.bands.length,
      x0: armX0(a, width),
      x1: armX0(a, width) + width - 1,
      y0: armY,
      y1: last.cells.y1,
      exit,
      order: armOrder,
    });
  }

  const exits = generated.map((arm) => arm.exit);
  const gridH = Math.max(...generated.map((arm) => arm.exit.cell.y + 1)) + 1;

  // La stanza in cui si entra per prima in ogni braccio: serve alla misura
  // della camminata, che parte dal negozio.
  generated.forEach((arm) => {
    const first = rooms[arm.rooms[0]];
    arm.entry = { x: first.cells.x0, y: first.cells.y0 };
  });

  const roomCells = (() => {
    const cells = new Set();
    rooms.forEach((room) => {
      for (let cy = room.cells.y0; cy <= room.cells.y1; cy += 1) {
        for (let cx = room.cells.x0; cx <= room.cells.x1; cx += 1) cells.add(key(cx, cy));
      }
    });
    return cells;
  })();

  return {
    seed,
    wings,
    width,
    arms: generated,
    gridW,
    gridH,
    grid: Math.max(gridW, gridH),
    rooms,
    doors,
    order,
    bands,
    shop: { index: shop.index, cells: shop.cells },
    exits,
    roomCells,
  };
}
