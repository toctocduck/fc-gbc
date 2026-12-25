// La pianta: non un negozio con qualche stanza dietro, ma un percorso.
//
// Il metodo e' a fasce: ogni fascia e' una fila di stanze affiancate, larghe a
// caso fra un minimo e quello che avanza, separate da un muro di una cella con
// una porta. Le fasce si incastrano una sotto l'altra e la porta fra due fasce
// sta sempre all'estremita' opposta, cosi' per passare alla fascia successiva
// bisogna attraversarla tutta: il negozio si percorre a zig-zag, una stanza per
// volta, fino in fondo.
//
// Le fasce alternate sono corridoi profondi una cella. Servono a due cose: il
// passo stretto e il soffitto vicino, che danno la misura del corpo, e la
// pausa fra una sala e l'altra. Una fila di stanze tutte larghe dodici metri e
// alte tre sembrava un capannone, non un negozio.
//
// Le stanze non si scelgono una per una: si generano finche' ogni release del
// catalogo non ha la sua sala d'ascolto, piu' due stanze di riserva per la porta
// chiusa in fondo. Aggiungere una release in data/catalog.json (e rifare la
// build, che riscrive js/station/wings.js) allunga il percorso di un'ala.
//
// Nessun import di three.js e nessun DOM: la pianta si puo' provare a piedi.
import { LAYOUT_SEED } from './config.js';
import { ROUTE, gridFor, isCorridorBand, isOutdoorBand, releasePositions, roomsNeeded, roomsPerBand } from './plan.js';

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
function bandWidths(grid, count, rng, firstRoomWide) {
  const free = grid - 2 - (count - 1);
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

// wings: quante sale d'ascolto servono. grid: lato della griglia in celle.
export function generateRoute({
  seed = LAYOUT_SEED,
  grid = null,
  wings = 1,
} = {}) {
  const count = Math.max(1, Math.floor(wings));
  const size = grid || gridFor(count);
  const needed = roomsNeeded(count);
  const perBand = roomsPerBand(size);
  const rng = mulberry32((seed ^ (size * 7919) ^ (count * 104729)) >>> 0);

  const rooms = [];
  const doors = [];
  const order = [];
  const bands = [];
  const maxBands = Math.floor((size - 1) / (ROUTE.minBand + 1)) * ROUTE.corridorEvery;
  let y = 1;
  let indoor = 0;

  // Le fasce all'aperto non contano fra le stanze necessarie: si generano
  // finche' le stanze al chiuso non bastano per tutte le sale d'ascolto. Una
  // fascia all'aperto e' una stanza sola, larga quanto la griglia: e' un
  // cortile, non una fila di stanze senza soffitto.
  while (indoor < needed) {
    if (bands.length >= maxBands) {
      throw new Error(`griglia ${size} troppo piccola per ${needed} stanze`);
    }
    const room = size - 2 - y + 1;
    const outdoor = isOutdoorBand(bands.length);
    const corridor = !outdoor && isCorridorBand(bands.length);
    const minDepth = outdoor
      ? ROUTE.outdoorMin
      : (corridor ? ROUTE.corridorDepth : ROUTE.minBand);
    const maxDepth = outdoor ? ROUTE.outdoorMax : (corridor ? ROUTE.corridorDepth : ROUTE.maxBand);
    const wanted = outdoor || corridor
      ? minDepth + Math.floor(rng() * (maxDepth - minDepth + 1))
      : ROUTE.minBand + Math.floor(rng() * (ROUTE.maxBand - ROUTE.minBand + 1));
    const height = Math.min(maxDepth, room, wanted);
    if (height < minDepth) {
      throw new Error(`griglia ${size}: la fascia ${bands.length} non entra`);
    }
    const widths = outdoor ? [size - 2] : bandWidths(size, perBand, rng, bands.length === 0);
    const band = {
      index: bands.length, y0: y, y1: y + height - 1, rooms: [], corridor, outdoor,
    };
    let x = 1;
    widths.forEach((width, slot) => {
      const rect = { x0: x, y0: y, x1: x + width - 1, y1: y + height - 1 };
      const index = rooms.length;
      rooms.push({
        id: `r${index}`, index, band: band.index, slot, cells: rect, width, height, corridor, outdoor,
      });
      band.rooms.push(index);
      if (!outdoor) indoor += 1;
      x = rect.x1 + 2;
    });

    // Una porta per ogni muro interno della fascia.
    for (let slot = 0; slot < band.rooms.length - 1; slot += 1) {
      const left = rooms[band.rooms[slot]];
      const doorY = left.cells.y0 + Math.floor(rng() * height);
      doors.push({ x: left.cells.x1 + 1, y: doorY, axis: 'x', band: band.index, between: [band.rooms[slot], band.rooms[slot + 1]] });
    }

    // La porta della fascia precedente sta al suo estremo: in fondo si entra
    // solo attraversando la fascia in tutta la sua lunghezza.
    if (bands.length > 0) {
      const previous = bands[bands.length - 1];
      const doorX = previous.index % 2 === 0 ? size - 2 : 1;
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

  // Le sale d'ascolto stanno solo nelle fasce larghe: un corridoio non ha
  // spazio per una panca ne' senso per fermarsi.
  const hallPositions = order
    .map((index, position) => (rooms[index].corridor || rooms[index].outdoor || position === 0 ? null : position))
    .filter((position) => position !== null);
  const positionRooms = releasePositions(hallPositions.length ? hallPositions : order.map((_, i) => i), count);
  const releaseRooms = positionRooms.map((position, slot) => ({
    slot,
    order: position,
    index: order[position],
  }));

  // La porta chiusa: sul fondo dell'ultima stanza del percorso, verso il muro
  // esterno. Oggi e' un muro con una porta murata; quando la discografia cresce
  // la pianta si allunga e quello spazio diventa una stanza vera.
  const lastIndex = order[order.length - 1];
  const lastRoom = rooms[lastIndex];
  const lastBand = bands[lastRoom.band];
  const side = lastBand.index % 2 === 0 ? 'e' : 'w';
  const sealed = {
    x: side === 'e' ? size - 1 : 0,
    y: lastRoom.cells.y0 + Math.floor(lastRoom.height / 2),
    side,
    room: lastIndex,
    order: order.length - 1,
  };

  return {
    seed,
    grid: size,
    wings: count,
    rooms,
    doors,
    order,
    bands,
    releaseRooms,
    sealed,
    roomCells: (() => {
      const cells = new Set();
      rooms.forEach((room) => {
        for (let cy = room.cells.y0; cy <= room.cells.y1; cy += 1) {
          for (let cx = room.cells.x0; cx <= room.cells.x1; cx += 1) cells.add(key(cx, cy));
        }
      });
      return cells;
    })(),
  };
}
