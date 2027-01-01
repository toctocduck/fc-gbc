// Il mondo come dato: pianta delle stanze, celle aperte, muri, porte, terminali
// d'ascolto, arredi e luci. Nessuna dipendenza dal rendering, cosi' i test
// possono percorrerlo davvero senza browser.
import { shelves } from './shelves.js';
import { RECORDS } from './records.js';
import { localCover } from './covers.js';
import { CELL, DOOR_WIDTH, FOG_DENSITY, LAYOUT_SEED, RADIUS, SHOP, WALL_H, SIT } from './config.js';
import { ROUTE } from './plan.js';
import { CORRIDOR_THEMES, HALL_THEMES, OUTDOOR_THEMES, THEME_BY_ID } from './themes.js';
import { generateStation, mulberry32 } from './layout.js';
import { SAND as SHORE_SAND, WATER as SHORE_WATER, PROPS as SHORE_PROPS, FOG as SHORE_FOG } from './shore.js';
import { PROP_BOUNDS } from './bounds.js';

export const WALL_HEIGHT = WALL_H;

// Quante ali ha ogni braccio, e quanti bracci. Numeri fissi: la pianta non
// dipende piu' da quante release ci sono nel catalogo.
export const WINGS = ROUTE.wings;
export const ARMS = ROUTE.arms;

// La stazione: il negozio in cima, tre bracci sotto. Ogni braccio e' una
// camminata intera e finisce con la porta che riporta qui.
export const LAYOUT = generateStation({ seed: LAYOUT_SEED, wings: WINGS, arms: ARMS });
export const GRID_W = LAYOUT.gridW;
export const GRID_H = LAYOUT.gridH;
const gridW = GRID_W;
const gridH = GRID_H;

// Le tre porte di fondo, e le celle di muro che occupano.
const EXIT_CELLS = new Set(LAYOUT.exits.map((exit) => `${exit.cell.x},${exit.cell.y}`));
const EXIT_BY_ROOM = new Map(LAYOUT.exits.map((exit) => [exit.room, exit]));

// Il braccio che dà sul mare. E' quello di mezzo: e' quello che si prende per
// primo quando non si sa dove andare, ed e' giusto che il mare stia li'.
export const SHORE_ARM = Math.min(1, LAYOUT.arms.length - 1);
const SHORE_EXIT = LAYOUT.exits[SHORE_ARM];

// Il passaggio verso la sabbia. La porta di quel braccio e' l'unica che non e'
// murata: la sua cella e le due file di muro che stanno fra lei e la facciata
// sono aperte, e formano un budello di 3,2 metri per 9,6 che finisce sulla
// sabbia. Senza, la porta darebbe su un muro: la sabbia sarebbe li' e non ci si
// potrebbe arrivare.
const SHORE_PASSAGE = [];
for (let y = SHORE_EXIT.cell.y; y < gridH; y += 1) SHORE_PASSAGE.push({ x: SHORE_EXIT.cell.x, y });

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
SHORE_PASSAGE.forEach((cell) => OPEN.add(`${cell.x},${cell.y}`));

export const DOORS = LAYOUT.doors.map((door) => ({
  ...door,
  x: (door.x + 0.5) * CELL,
  z: (door.y + 0.5) * CELL,
}));

export function isOpenCell(cx, cy) {
  if (cx < 0 || cy < 0 || cx >= gridW || cy >= gridH) return false;
  return OPEN.has(`${cx},${cy}`);
}

export function cellCenter(cx, cy) {
  return { x: (cx + 0.5) * CELL, z: (cy + 0.5) * CELL };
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

// Temi: il negozio all'ingresso, e poi le stanze liminali pescate da tre
// sacchetti separati, uno per i corridoi, uno per le sale e uno per i cortili.
// Un albergo sta in un corridoio, un aeroporto in una sala: prima capitava il
// contrario e la stanza non tornava. Nessuna stanza ripete il tema della
// precedente.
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

  // Il giardino zen non lo decide il sorteggio: e' il posto dove ci si ferma, e
  // deve arrivare con un ritmo. Un cortile su tre, contando solo quelli
  // all'aperto: cosi' camminando un braccio lo si incontra due o tre volte,
  // sempre dopo una stanza chiusa.
  const garden = Object.values(THEME_BY_ID).find((theme) => theme.label === 'ZEN GARDEN');
  let courtyards = 0;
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
    if (room.outdoor && garden) {
      courtyards += 1;
      if (courtyards % 3 === 1) {
        last = garden.id;
        themes.set(room.id, garden);
        return;
      }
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

// Il canale non si aspetta dal sorteggio: due stanze di fila con la stessa
// acqua capitano una volta su cinquanta, e la piscina che passa sotto il muro e'
// la cosa che si deve vedere. Qui si decide, e si decide guardando le porte.
//
// Il vincolo non e' estetico, e' di percorso: l'acqua e' solida, quindi una
// stanza con il canale in mezzo ha due lati e non si passa da uno all'altro.
// Perche' il canale sia attraversabile, tutte le porte della stanza devono
// stare dallo stesso lato dell'acqua: si prova la riga centrale e si guarda
// dove cadono le porte. Le combinazioni che non lo rispettano si scartano, e la
// fascia resta una sala normale: meglio una piscina sola che un vicolo cieco.
const CANAL_PLAN = (() => {
  const groups = [];
  // Un canale per braccio, non tre sparsi: la piscina che passa sotto il muro e'
  // la cosa da vedere, e ogni camminata deve averne una. Dentro un braccio si
  // sceglie il gruppo piu' vicino a due terzi del percorso: abbastanza avanti da
  // arrivarci stanchi, non cosi' avanti da lasciarlo per ultimo.
  LAYOUT.arms.forEach((arm) => {
    const candidates = [];
    LAYOUT.bands.filter((band) => band.arm === arm.index).forEach((band) => {
      if (band.corridor || band.outdoor || band.rooms.length < 2) return;
      // La riga del canale puo' anche essere quella a ridosso del muro: allora
      // l'acqua costeggia la parete e il lato di servizio sparisce, e le porte
      // stanno tutte dall'altra parte.
      const rows = [];
      for (let k = band.y0; k <= band.y1; k += 1) rows.push(k);
      if (!rows.length) return;
      for (let startAt = 0; startAt < band.rooms.length; startAt += 1) {
        for (let length = 3; length >= 2; length -= 1) {
          const picked = band.rooms.slice(startAt, startAt + length);
          if (picked.length < length) continue;
          const rooms = picked.map((index) => LAYOUT.rooms[index]);
          if (rooms.some((room) => THEMES_BY_ROOM.get(room.id).id === 'shop')) continue;
          // Le porte che danno su queste stanze, per riga di cella.
          const ids = new Set(rooms.map((room) => room.id));
          const doorRows = [];
          DOORS.forEach((door) => {
            const row = Math.floor(door.z / CELL);
            const col = Math.floor(door.x / CELL);
            if (door.axis === 'x') {
              if (door.x < rooms[0].cells.x0 * CELL - CELL || door.x > (rooms[rooms.length - 1].cells.x1 + 2) * CELL) return;
              const west = CELL_ROOM.get(`${col - 1},${row}`);
              const east = CELL_ROOM.get(`${col + 1},${row}`);
              if (!ids.has(west) && !ids.has(east)) return;
            } else {
              // Anche le porte fra una fascia e l'altra contano: sono quelle che
              // mettono la stanza in mezzo al canale, e dividono il passaggio in
              // due. Prima si guardavano solo le porte sui fianchi.
              const north = CELL_ROOM.get(`${col},${row - 1}`);
              const south = CELL_ROOM.get(`${col},${row + 1}`);
              if (!ids.has(north) && !ids.has(south)) return;
            }
            doorRows.push(row);
          });
          if (!doorRows.length) continue;
          rows.forEach((k) => {
            const northFree = doorRows.every((row) => row < k);
            const southFree = doorRows.every((row) => row > k);
            if (!northFree && !southFree) return;
            // Il lato delle porte deve essere calpestabile per almeno una riga
            // intera: sotto i 3,2 m il corpo non passa fra l'acqua e il muro.
            const deck = (northFree ? k - band.y0 : band.y1 - k) * CELL;
            if (deck < CELL) return;
            candidates.push({ band, k, rooms: picked, length, deck });
          });
        }
      }
    });
    if (!candidates.length) return;
    const at = (index) => arm.order.indexOf(index);
    const target = arm.order.length * 0.6;
    const best = [...candidates].sort((a, b) => Math.abs(at(a.rooms[0]) - target) - Math.abs(at(b.rooms[0]) - target)
      || b.length - a.length || a.k - b.k)[0];
    if (best) groups.push(best);
  });
  if (!groups.length) return groups;
  // Il tema si cambia qui, prima che le stanze esistano: dopo sarebbe tardi,
  // la stanza ha gia' il suo tema addosso.
  groups.forEach((group) => group.rooms
    .forEach((index) => THEMES_BY_ROOM.set(LAYOUT.rooms[index].id, THEME_BY_ID.pool)));
  return groups;
})();

// Gli ambienti che si devono trovare, non che possono capitare. Con una
// ventina di stanze dietro il negozio il sorteggio ne mostra sei o sette: una
// cattedrale, un centro commerciale, un parco giochi e un gate possono benissimo
// restare fuori, e allora la richiesta di "aggiungi questi posti" diventa una
// richiesta non esaudita. Si assegnano a frazioni fisse del cammino, in ordine,
// su stanze che non sono ne' il negozio, ne' la porta in fondo, ne' un canale.
// Le stanze di un braccio in cui puo' entrare un ambiente firmato: sale, non
// corridoi, non l'ultima stanza (li' c'e' la porta che riporta al negozio), non
// il negozio, e non una stanza del canale, che ha gia' il suo tema per una
// ragione di percorso.
function signatureHalls(arm) {
  return arm.order.filter((index) => {
    const room = LAYOUT.rooms[index];
    if (room.corridor || room.outdoor) return false;
    if (index === LAYOUT.rooms[0].index) return false;
    if (EXIT_BY_ROOM.has(index)) return false;
    const theme = THEMES_BY_ROOM.get(room.id);
    return !!theme && theme.id !== 'pool';
  });
}

const SIGNATURE = (() => {
  // Quattro posti per braccio, sparsi lungo il cammino: la cattedrale, il centro
  // commerciale, il gate e il parco giochi non restano fuori dalla mappa, e ogni
  // braccio e' una camminata intera invece di un corridoio con una sorpresa.
  const plan = [
    [['gate', 0.18], ['mall', 0.45], ['parco', 0.65], ['cattedrale', 0.88]],
    [['mall', 0.18], ['gate', 0.45], ['cattedrale', 0.65], ['parco', 0.88]],
    [['cattedrale', 0.18], ['parco', 0.45], ['mall', 0.65], ['gate', 0.88]],
  ];
  const chosen = [];
  LAYOUT.arms.forEach((arm) => {
    const halls = signatureHalls(arm);
    (plan[arm.index] || []).forEach(([id, fraction]) => {
      const theme = THEME_BY_ID[id];
      if (!theme) return;
      const target = Math.min(halls.length - 1, Math.round(halls.length * fraction));
      let best = null;
      halls.forEach((index, position) => {
        if (chosen.includes(index)) return;
        const distance = Math.abs(position - target);
        if (!best || distance < best.distance) best = { index, distance };
      });
      if (!best) return;
      chosen.push(best.index);
      THEMES_BY_ROOM.set(LAYOUT.rooms[best.index].id, theme);
    });
  });
  // Le due logge sono un passaggio, non due stanze: si entra nella nera e si
  // esce dalla bianca, e in mezzo non ci deve essere niente. Per questo non si
  // pescano a frazione come le altre, si cerca una coppia di sale consecutive
  // nel cammino, unite da una porta, libere, il piu' vicino possibile a meta'
  // braccio. Se una coppia non si trova, il braccio resta senza logge: meglio
  // una camminata senza che due stanze uguali in due punti lontani.
  const joined = (a, b) => DOORS.some((door) => Array.isArray(door.between)
    && door.between.includes(a) && door.between.includes(b));
  LAYOUT.arms.forEach((arm) => {
    const halls = signatureHalls(arm);
    const target = (halls.length - 1) * 0.55;
    let best = null;
    for (let at = 0; at < halls.length - 1; at += 1) {
      const from = halls[at];
      const to = halls[at + 1];
      if (chosen.includes(from) || chosen.includes(to)) continue;
      if (!joined(from, to)) continue;
      const distance = Math.abs(at - target);
      if (!best || distance < best.distance) best = { from, to, distance };
    }
    if (!best) return;
    THEMES_BY_ROOM.set(LAYOUT.rooms[best.from].id, THEME_BY_ID.salottonero);
    THEMES_BY_ROOM.set(LAYOUT.rooms[best.to].id, THEME_BY_ID.salottobianco);
    chosen.push(best.from, best.to);
  });

  // Il giardino zen e' l'unico esterno che non e' una strada: uno per braccio,
  // in fondo, e l'ultimo braccio lo tiene per ultimo perche' li' c'e' la statua.
  LAYOUT.arms.forEach((arm) => {
    const outdoor = arm.order.filter((index) => LAYOUT.rooms[index].outdoor);
    if (!outdoor.length) return;
    const at = arm.index === LAYOUT.arms.length - 1 ? outdoor[outdoor.length - 1] : outdoor[0];
    THEMES_BY_ROOM.set(LAYOUT.rooms[at].id, THEME_BY_ID.zen);
  });
  return chosen;
})();

// La passerella non si sorteggia, si decide: un cortile per braccio, e non il
// primo (li' c'e' il giardino zen, che ha la precedenza). Un giardino piantato
// sopra un pozzo non sta in piedi, e un braccio con tre ponti e un altro senza
// sarebbe una pianta sbadata: la forma del percorso e' la cosa che si nota di
// piu', e deve arrivare con lo stesso ritmo in tutte e tre le camminate.
LAYOUT.arms.forEach((arm) => {
  const open = arm.order
    .filter((index) => LAYOUT.rooms[index].outdoor)
    .filter((index) => THEMES_BY_ROOM.get(LAYOUT.rooms[index].id).id !== 'zen');
  if (!open.length) return;
  const at = open[Math.floor(open.length / 2)];
  THEMES_BY_ROOM.set(LAYOUT.rooms[at].id, THEME_BY_ID.ponte);
});

// L'ordine di cammino di ogni stanza: 0 e' l'ingresso. Non coincide con
// l'indice, perche' le fasce dispari si percorrono al contrario.
const ORDER_OF = new Map(LAYOUT.order.map((index, position) => [index, position]));

// Il posto dentro il proprio braccio: 0 e' la prima stanza dopo il negozio. La
// misura di una camminata si fa su questo numero, non su quello globale, che
// somma i tre bracci uno dietro l'altro.
const ARM_OF = new Map();
const LEG_OF = new Map();
LAYOUT.arms.forEach((arm) => {
  arm.order.forEach((index, position) => {
    ARM_OF.set(index, arm.index);
    LEG_OF.set(index, position);
  });
});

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
  const area = (rect.x1 - rect.x0) * (rect.z1 - rect.z0);
  return {
    ...room,
    theme,
    label: theme.id === 'shop' ? SHOP.name
      : (EXIT_BY_ROOM.has(room.index) ? `${theme.label} / EXIT` : theme.label),
    kind: theme.id === 'shop' ? 'shop' : 'stanza',
    role: theme.id === 'shop' ? 'shop' : (room.outdoor ? 'esterno' : 'passaggio'),
    walk: ORDER_OF.get(room.index) ?? 0,
    // Il braccio di appartenenza e il posto dentro il braccio: -1 per il
    // negozio e per i due corridoi d'ingresso, che non sono ne' l'uno ne' l'altro.
    arm: ARM_OF.has(room.index) ? ARM_OF.get(room.index) : -1,
    leg: LEG_OF.has(room.index) ? LEG_OF.get(room.index) : -1,
    exit: EXIT_BY_ROOM.has(room.index),
    shop: !!room.shop,
    // All'aperto la stanza non ha soffitto: la scena lo salta, e sopra il
    // parapetto si vede il cielo invece di un piano grigio.
    outdoor: !!room.outdoor,
    // La passerella: un cortile all'aperto dove il pavimento e' una L e il
    // resto e' vuoto. Non e' un tema come gli altri, e' una forma di percorso.
    bridge: theme.id === 'ponte',
    ceiling: !room.outdoor,
    area,
    height: roomHeight(theme, room, area),
    rect,
    center: { x: mid(rect.x0, rect.x1), z: mid(rect.z0, rect.z1) },
  };
});

// --------------------------------------------------------------- la passerella
// Il pavimento di un cortile e' un rettangolo; quello di una passerella e' una
// L. Il ballatoio corre lungo la facciata da cui si entra, e in fondo, dove c'e'
// la porta che riporta al negozio, attraversa il vuoto fino alla facciata
// opposta. Il resto della fascia non e' pavimento, e' un pozzo: la collisione
// lo lascia libero perche' e' dentro la stanza, e sono le due ringhiere a
// fermare il passo. E' l'unico posto del mondo dove si cammina su una striscia
// di tre metri e mezzo con il vuoto di fianco.
export const DECK_W = 3.4;
export const PIT_DEPTH = 30;
const RAIL = 0.06;

export const BRIDGES = ROOMS.filter((room) => room.bridge).map((room) => {
  const { x0, x1, z0, z1 } = room.rect;
  // La porta del braccio sta all'estremo opposto a quella d'ingresso: la
  // campata che attraversa si mette dalla parte da cui si esce.
  const east = room.band % 2 === 0;
  const spanX0 = east ? x1 - DECK_W : x0;
  const spanX1 = east ? x1 : x0 + DECK_W;
  const cavity = {
    x0: east ? x0 : x0 + DECK_W,
    x1: east ? x1 - DECK_W : x1,
    z0: z0 + DECK_W,
    z1,
  };
  const inner = east ? cavity.x1 : cavity.x0;
  const legs = [
    { id: 'ballatoio', x0, x1, z0, z1: z0 + DECK_W },
    { id: 'attraversamento', x0: spanX0, x1: spanX1, z0, z1 },
  ];
  const rails = {
    // Lungo il ballatoio: tutta la facciata, dal muro di testa al punto in cui
    // si attraversa.
    gallery: { x0, x1: east ? inner : x1, z0: cavity.z0 - RAIL * 2, z1: cavity.z0 },
    // Il fianco interno dell'attraversamento.
    crossing: {
      x0: inner - RAIL * 2, x1: inner, z0: cavity.z0 - RAIL * 2, z1,
    },
  };
  if (!east) {
    rails.gallery = { x0: inner, x1, z0: cavity.z0 - RAIL * 2, z1: cavity.z0 };
    rails.crossing = { x0: inner, x1: inner + RAIL * 2, z0: cavity.z0 - RAIL * 2, z1 };
  }
  return {
    id: room.id, room, rect: { x0, x1, z0, z1 }, east, legs, void: cavity, rails,
    deck: DECK_W, depth: PIT_DEPTH,
  };
});

// Le ringhiere sono solide. Non sono arredi: non si spostano, non si contano
// fra i props, e la validazione le guarda come muri.
export const BRIDGE_RAILS = BRIDGES.flatMap((bridge) => [
  { ...bridge.rails.gallery, kind: 'ringhiera', bridge: bridge.id },
  { ...bridge.rails.crossing, kind: 'ringhiera', bridge: bridge.id },
]);

const BRIDGE_OF = new Map(BRIDGES.map((bridge) => [bridge.id, bridge]));

// ------------------------------------------------ il catalogo diventa la mappa
// Ogni stanza e' una release, e ogni release prende un numero di stanze
// proporzionale ai suoi minuti: il conto e' in shelves.js, qui si applica.
//
// Si applica DOPO che le stanze hanno un tema e un'altezza, perche' la release
// riscrive tutte e due le cose: l'etichetta della stanza diventa il titolo, e il
// soffitto diventa la durata (i minuti di quella parte divisi per sei, con un
// minimo di 3,2 m). Un album di ottantasette minuti in nove stanze ha parti da
// dieci minuti, quindi stanze da cinque metri: un singolo da tre minuti e' un
// sottoscala da 3,2. Camminando, il soffitto racconta quanto dura il disco.
// Solo le stanze vere prendono una release: i corridoi restano corridoi e i
// cortili restano cortili. Un corridoio intitolato a un disco sarebbe una
// etichetta appiccicata a un passaggio, e un cortile non ha soffitto da
// raccontare.
const releaseable = (index) => {
  const room = ROOMS[index];
  return room && room.arm >= 0 && !room.corridor && !room.outdoor && !room.shop;
};
const ARM_ORDER = [0, 1, 2].map((arm) => LAYOUT.order
  .filter((index) => LAYOUT.rooms[index].arm === arm && releaseable(index)));
const SHELVES = shelves({ arms: ARM_ORDER.length, roomsPerArm: ARM_ORDER.map((list) => list.length) });
SHELVES.forEach((shelf, arm) => {
  const walk = ARM_ORDER[arm];
  let cursor = 0;
  shelf.forEach(({ record, rooms }) => {
    const share = record.minutes / rooms;
    for (let part = 0; part < rooms; part += 1) {
      const room = ROOMS[walk[cursor]];
      cursor += 1;
      if (!room) throw new Error(`catalogo: il braccio ${arm} ha meno stanze di quelle assegnate`);
      room.release = {
        index: record.index,
        title: record.title,
        year: record.year,
        tracks: record.tracks,
        minutes: record.minutes,
        cover: record.cover,
        permalink: record.permalink,
        part,
        parts: rooms,
      };
      // Il nome della stanza e' la release: entrando, il gioco dice dove sei.
      // Le suite di piu' stanze si numerano come i lati di un disco.
      room.label = part === 0 ? record.title : `${record.title} / ${part + 1}`;
      room.signText = room.label;
      // Il soffitto racconta la durata, e la prima stanza della suite e' la piu'
      // alta: si entra in una sala e si prosegue in stanze piu' basse, che e'
      // come sta insieme un disco (la copertina davanti, i solchi dietro).
      // La cattedrale resta alta come l'ha fatta il tema: le vetrate sono
      // tagliate per quel soffitto (2,6 + 3,4 m) e senza di lui spariscono.
      // Per tutte le altre stanze il soffitto racconta la durata.
      if (room.theme.id !== 'cattedrale') {
        const height = 3.2 + share / 12 + (rooms > 1 && part === 0 ? 1.2 : 0);
        room.height = Math.max(3.2, Math.min(WALL_H - 0.6, height));
      }
    }
  });
  if (cursor !== walk.length) {
    throw new Error(`catalogo: braccio ${arm}, ${cursor} stanze assegnate su ${walk.length}`);
  }
});

const ROOM_BY_ID = new Map(ROOMS.map((room) => [room.id, room]));

// La vasca non e' un arredo appoggiato per terra: e' un buco nel pavimento. Si
// dichiara qui, una volta, e la usano la scena (pavimento, sponde, acqua) e le
// collisioni (non si cammina sull'acqua). Il bordo resta calpestabile: si gira
// intorno alla vasca, non ci si passa sopra. Due metri e mezzo di bordo sono il
// minimo per girarci senza strisciare contro la sponda (con 1,6 m il corpo passa
// ma il passo si incastra negli angoli).
const DECK = 2.5;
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

// Il canale: la stessa vasca in due o tre stanze di fila, larga una cella, che
// passa sotto i muri. Non e' una vasca piu' grande: e' una striscia d'acqua che
// entra da un muro ed esce dall'altro, e ai due estremi non ha bordo. Per
// attraversarla si cammina sui due lati, e sopra l'acqua il muro e' tagliato
// fino all'architrave: da una stanza si vede l'acqua dell'altra.
//
// La riga del canale e' una riga di celle, quindi combacia con i muri e con le
// buche nel pavimento senza mezze misure. Le porte hanno la precedenza: una
// porta che dà dentro l'acqua e' un passaggio chiuso, e queste sono le uniche
// stanze del percorso in cui si deve poter entrare da tutti i lati.
export const CANALS = CANAL_PLAN.map((plan, order) => {
  const rooms = plan.rooms.map((index) => ROOM_BY_ID.get(LAYOUT.rooms[index].id)).filter(Boolean);
  if (rooms.length < 2) return null;
  const z0 = plan.k * CELL;
  const z1 = (plan.k + 1) * CELL;
  const x0 = Math.min(...rooms.map((room) => room.rect.x0));
  const x1 = Math.max(...rooms.map((room) => room.rect.x1));
  rooms.forEach((room) => {
    room.basin = {
      x0: room.rect.x0,
      x1: room.rect.x1,
      z0,
      z1,
      depth: 1.65,
      water: -0.32,
      coping: 0,
      canal: order,
      room: room.id,
    };
  });
  const cells = rooms.slice(0, -1).map((room) => ({ x: room.cells.x1 + 1, y: plan.k }));
  return {
    id: order,
    rooms: rooms.map((room) => room.id),
    x0, x1, z0, z1,
    depth: 1.65,
    water: -0.32,
    width: z1 - z0,
    cells,
  };
}).filter(Boolean);

// Le celle di muro che il canale attraversa: non si disegnano come muri pieni.
export const CANAL_CELLS = new Set(CANALS.flatMap((canal) => canal.cells.map((cell) => `${cell.x},${cell.y}`)));

// La piscina di palline non e' un arredo: e' il pavimento che manca. Non e'
// solida, ci si cammina dentro, piano, e la testa scende di un terzo di metro.
// La zona prende la stanza intera meno il bordo: chi attraversa il parco giochi
// deve passarci per forza, e' il punto della stanza.
// Una piscina di palline per braccio, la prima che capita: il sacchetto dei temi
// pesca il parco cinque volte per braccio, e cinque stanze che rallentano il
// passo sono una punizione, non un posto.
const PIT_ARMS = new Set();
ROOMS.forEach((room) => {
  if (!room.theme.ballPit || room.corridor || room.outdoor) return;
  if (PIT_ARMS.has(room.arm)) return;
  PIT_ARMS.add(room.arm);
  const { x0, x1, z0, z1 } = room.rect;
  room.ballPit = {
    x0: x0 + 0.3, x1: x1 - 0.3, z0: z0 + 0.3, z1: z1 - 0.3, depth: 0.95, ball: 0.14,
  };
});

// Dove si cammina dentro qualcosa: palline. `speed` e' il moltiplicatore del
// passo, `sink` di quanto scende la testa. Nessun altro effetto: non si annega.
export const ZONES = ROOMS.filter((room) => room.ballPit).map((room) => ({
  room: room.id,
  x0: room.ballPit.x0,
  x1: room.ballPit.x1,
  z0: room.ballPit.z0,
  z1: room.ballPit.z1,
  speed: 0.45,
  sink: 0.34,
}));

export function zoneAt(x, z) {
  for (let i = 0; i < ZONES.length; i += 1) {
    const zone = ZONES[i];
    if (x >= zone.x0 && x <= zone.x1 && z >= zone.z0 && z <= zone.z1) return zone;
  }
  return null;
}

// Stanza sotto un punto, in metri.
export function roomAt(x, z) {  const id = CELL_ROOM.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
  return id ? ROOM_BY_ID.get(id) : null;
}

// Celle di muro che toccano una cella aperta: le uniche da disegnare.
export const WALL_CELLS = (() => {
  const cells = [];
  for (let y = 0; y < gridH; y += 1) {
    for (let x = 0; x < gridW; x += 1) {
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

// --------------------------------------------------------------------- uscita
// Il fondo di ogni braccio: una porta murata sul muro di fondo dell'ultima
// stanza, con davanti il punto in cui ci si mette per usarla. Non si apre: si
// usa. E siccome riporta al negozio, il giro non finisce mai: si esce da un
// braccio e si ricomincia da un altro.
function buildExit(exit) {
  const cell = { x: exit.cell.x, y: exit.cell.y };
  const centre = cellCenter(cell.x, cell.y);
  // Il muro sta a sud della stanza: la faccia interna e' lo z0 della cella di
  // muro, e `n` punta da li' dentro la stanza, verso nord.
  const n = { x: 0, z: -1 };
  const stand = { x: centre.x, z: cell.y * CELL - 0.9 };
  return { room: exit.room, cell, side: 's', x: centre.x, z: centre.z, n, stand, arm: exit.arm };
}

const EXIT_INFO = LAYOUT.exits.map((exit) => buildExit(exit));

// Le porte di fondo: la targa lontana dice EXIT? su tutte e tre, perche' nessuna
// promette niente. Da vicino due si smentiscono (NO EXIT), una sola diventa una
// promessa vera (EXIT) e si apre sul mare. Le prime due riportano comunque al
// negozio: mentono, ma non bloccano.
export const EXITS = EXIT_INFO.map((info, index) => ({
  id: `uscita${index}`,
  label: index === SHORE_ARM ? 'EXIT' : 'EXIT?',
  arm: info.arm,
  room: ROOMS[info.room].id,
  side: info.side,
  cell: info.cell,
  x: info.x,
  z: info.z,
  n: info.n,
  standX: info.stand.x,
  standZ: info.stand.z,
  target: index === SHORE_ARM ? 'shore' : 'shop',
  plate: { far: 'EXIT?', near: index === SHORE_ARM ? 'EXIT' : 'NO EXIT' },
}));

// Quante volte si e' passati da una porta che diceva di no: la scena lo scrive
// sotto la targa, il gioco non lo spiega.
export const SHORE_EXIT_ID = EXITS[SHORE_ARM].id;

// La prima uscita resta raggiungibile con il nome storico: i test che ne
// provano una sola usano questa.
export const EXIT = EXITS[0];

// Le porte che restano murate: sono quelle che dicono NO EXIT, e lo dicono sul
// serio, perche' non si aprono, si usano, e riportano dentro.
export const SEALED = EXITS.filter((exit) => exit.target !== 'shore')
  .map((exit) => ({ room: exit.room, side: exit.side, cell: exit.cell }));

// ---------------------------------------------------------------- la riva
// La spiaggia non e' un mondo a parte: comincia al filo esterno della facciata
// sud e arriva all'acqua in quarantasei metri. E' terreno del mondo come il
// pavimento di una stanza, con le sue coordinate assolute, e `pointFree` la
// conosce: ci si arriva a piedi dal passaggio della porta vera, e si torna
// indietro dalla stessa parte.
const SHORE_FACE_Z = gridH * CELL;
const SHORE_MOUTH_Z = (SHORE_EXIT.cell.y + 1) * CELL;
const SHORE_DOOR_X = EXITS[SHORE_ARM].x;

// shore.js ragiona in coordinate locali (x dalla porta, z dalla facciata):
// qui si sposta tutto nel mondo, una volta sola.
const shoreShift = (prop) => ({
  ...prop,
  x0: SHORE_DOOR_X + prop.x0,
  x1: SHORE_DOOR_X + prop.x1,
  z0: SHORE_FACE_Z + prop.z0,
  z1: SHORE_FACE_Z + prop.z1,
});

const SHORE_SAND_RECT = {
  // La sabbia copre tutta la facciata e venti metri per lato: se finisse prima
  // del palazzo, dal bordo ovest si vedrebbe il vuoto oltre il bordo del mondo.
  x0: -20,
  x1: gridW * CELL + 20,
  z0: SHORE_FACE_Z,
  z1: SHORE_FACE_Z + SHORE_SAND.z1,
};

export const SHORE = {
  arm: SHORE_ARM,
  // L'origine delle coordinate locali di shore.js.
  origin: { x: SHORE_DOOR_X, z: SHORE_FACE_Z },
  // La lingua di sabbia che risale nel passaggio: l'unico pezzo di spiaggia che
  // sta dentro la griglia, e l'unico punto in cui il muro di fondo e' aperto.
  passage: { x0: SHORE_DOOR_X - CELL / 2, x1: SHORE_DOOR_X + CELL / 2, z0: SHORE_MOUTH_Z, z1: SHORE_FACE_Z },
  sand: SHORE_SAND_RECT,
  water: {
    x0: SHORE_SAND_RECT.x0,
    x1: SHORE_SAND_RECT.x1,
    z0: SHORE_FACE_Z + SHORE_WATER.z0,
    z1: SHORE_FACE_Z + SHORE_WATER.z1,
  },
  waterline: SHORE_FACE_Z + SHORE_SAND.z1,
  props: SHORE_PROPS.map(shoreShift),
  solids: SHORE_PROPS.filter((prop) => prop.solid).map(shoreShift),
  fog: SHORE_FOG,
  // Uscire e rientrare: due passi, non un'altra parte del mondo. `out` e' dove
  // si mettono i piedi passata la soglia, `inside` dove si torna a stare dentro.
  doorway: {
    x: SHORE_DOOR_X,
    cell: { x: SHORE_EXIT.cell.x, y: SHORE_EXIT.cell.y },
    threshold: SHORE_MOUTH_Z,
    out: { x: SHORE_DOOR_X, z: SHORE_MOUTH_Z + 0.8 },
    inside: { x: SHORE_DOOR_X, z: SHORE_MOUTH_Z - 0.8 },
  },
};

// Si e' sulla riva quando si e' fuori dalla griglia, a sud, dentro la sabbia.
export function inShore(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const { sand, passage } = SHORE;
  if (z >= sand.z0 - 0.001) return x > sand.x0 && x < sand.x1 && z < sand.z1;
  return x > passage.x0 && x < passage.x1 && z > passage.z0 && z <= passage.z1 + 0.001;
}

// Sulla sabbia asciutta si sta in piedi; nell'acqua no. L'acqua e' solida come
// una vasca, e per la stessa ragione: non e' un piano di appoggio.
export function shoreFree(x, z, radius = RADIUS) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const { sand, passage } = SHORE;
  if (x < sand.x0 + radius || x > sand.x1 - radius) return false;
  if (z > SHORE.waterline - radius - 0.5) return false;
  // Contro la facciata non ci si passa, tranne che davanti al budello: li' il
  // muro e' aperto, e la sabbia comincia dove comincia il passaggio.
  const inMouth = x > passage.x0 + radius && x < passage.x1 - radius;
  const north = inMouth ? passage.z0 : sand.z0 + radius;
  if (z < north) return false;
  for (const box of SHORE.solids) {
    const nx = Math.min(Math.max(x, box.x0), box.x1);
    const nz = Math.min(Math.max(z, box.z0), box.z1);
    const dx = x - nx;
    const dz = z - nz;
    if (dx * dx + dz * dz < radius * radius) return false;
  }
  return true;
}

// Quanto e' lontana l'acqua, in metri: la scena la usa per la schiuma, i test
// per verificare che la battigia sia dove il disegno dice che e'.
export function distanceToWater(x, z) {
  return SHORE.waterline - z;
}

const shopRoom = ROOM_BY_ID.get(shopChoice.room.id);

// ---------------------------------------------------------------- le navate
// Una cattedrale non e' una sala con due colonne sparse in mezzo: e' una
// navata, cioe' un asse, due file di pilastri, delle campate, dei banchi e un
// altare in fondo. Le stanze di questa famiglia sono larghe fra i dieci e i
// sedici metri e lunghe fino a ventidue, quindi la navata ci sta: mancava solo
// che qualcuno la costruisse, invece di pescare colonne e banchi a caso dalla
// griglia degli arredi (che li metteva ovunque, sempre girati verso +Z).
// Questi numeri li leggono in due: `buildProps` per gli arredi, e quindi per la
// collisione, e `scene.js` per le arcate, il rosone e i gradini.
export const NAVE_HALF = 2.6;       // scostamento delle file di pilastri dall'asse
export const NAVE_BAY = 3.2;        // passo delle campate
export const NAVE_SPRING = 4.4;     // quota d'imposta degli archi, cioe' altezza dei pilastri
export const NAVE_CHANCEL = 4.8;    // profondita' del presbiterio
export const NAVE_PEW = 3.4;        // larghezza di un banco: la navata libera e' 4,1
export const NAVE_PIER = 1.1;       // lato del pilastro, come in SIZES.column
export const NAVE_MIN_LENGTH = 10.4;
export const NAVE_MIN_WIDTH = 8.4;

// Una distanza dall'abside e uno scostamento dall'asse diventano un punto della
// pianta. E' l'unico posto in cui vive questa convenzione, cosi' il disegno non
// puo' mettere un arco dove non c'e' il pilastro.
export function navePoint(nave, d, v) {
  const u = nave.apseCoord + nave.dir * d;
  const w = nave.midCoord + v;
  return nave.axis === 'x' ? { x: u, z: w } : { x: w, z: u };
}

function naveFor(room) {
  const rect = room.rect;
  const mine = (door) => Math.floor(door.x / CELL) >= room.cells.x0 - 1
    && Math.floor(door.x / CELL) <= room.cells.x1 + 1
    && Math.floor(door.z / CELL) >= room.cells.y0 - 1
    && Math.floor(door.z / CELL) <= room.cells.y1 + 1;
  const doors = DOORS.filter(mine);
  const wide = rect.x1 - rect.x0 >= rect.z1 - rect.z0;
  // L'asse lungo per primo, poi il corto: se una porta sta su tutti e due i
  // capi dell'asse lungo, una navata lunga di traverso e' meglio di un altare
  // piantato davanti a una porta.
  for (const useWide of [wide, !wide]) {
    const along0 = useWide ? rect.x0 : rect.z0;
    const along1 = useWide ? rect.x1 : rect.z1;
    const across0 = useWide ? rect.z0 : rect.x0;
    const across1 = useWide ? rect.z1 : rect.x1;
    const length = along1 - along0;
    const width = across1 - across0;
    if (length < NAVE_MIN_LENGTH || width < NAVE_MIN_WIDTH) continue;
    const mid = (across0 + across1) / 2;
    const du = (door) => (useWide ? door.x : door.z) - along0;
    const atEnd = (end, door) => Math.abs(du(door) - (end === 0 ? -CELL / 2 : length + CELL / 2)) < 0.9;
    const ends = [0, 1].map((end) => ({ end, count: doors.filter((door) => atEnd(end, door)).length }));
    ends.sort((a, b) => a.count - b.count);
    const apse = ends[0].end;
    const nave = {
      room: room.id,
      axis: useWide ? 'x' : 'z',
      apseCoord: apse === 0 ? along0 : along1,
      endCoord: apse === 0 ? along1 : along0,
      midCoord: mid,
      dir: apse === 0 ? 1 : -1,
      length,
      width,
      spring: NAVE_SPRING,
      half: NAVE_HALF,
      chancel: NAVE_CHANCEL,
      baysD: [],
      columns: [],
      pews: [],
      candles: [],
      altar: null,
      rose: null,
    };
    // Il verso in cui guarda un banco: verso l'altare, con lo schienale dietro.
    const face = useWide
      ? (apse === 0 ? -Math.PI / 2 : Math.PI / 2)
      : (apse === 0 ? Math.PI : 0);
    for (let d = NAVE_CHANCEL; d <= length - 2.8; d += NAVE_BAY) {
      nave.baysD.push(d);
      [-NAVE_HALF, NAVE_HALF].forEach((off) => nave.columns.push({ ...navePoint(nave, d, off), yaw: 0 }));
    }
    if (nave.baysD.length < 2) continue;
    // I banchi partono dopo la prima campata e si fermano prima del muro di
    // fondo: davanti all'ingresso serve un pezzo di pavimento libero, se no chi
    // entra non arriva nemmeno ai corridoi laterali. La fila si spartisce lo
    // spazio che resta invece di partire da un punto fisso: in una navata da
    // dodici metri otto banchi a passo 1,9 sarebbero due e basta.
    const from = NAVE_CHANCEL + 1.4;
    const to = length - 2.2;
    if (to - from >= 1.3) {
      const rows = Math.max(2, Math.floor((to - from) / 1.9) + 1);
      const gap = (to - from) / (rows - 1);
      for (let i = 0; i < rows; i += 1) {
        nave.pews.push({ ...navePoint(nave, from + gap * i, 0), yaw: face });
      }
    }
    nave.altar = { ...navePoint(nave, 2.0, 0), yaw: face };
    nave.candles = [-2.0, 2.0].map((off) => ({ ...navePoint(nave, 2.0, off), yaw: 0 }));
    nave.rose = { ...navePoint(nave, 0, 0), y: 5.6, radius: 1.25 };
    return nave;
  }
  return null;
}

export const NAVES = ROOMS
  .filter((room) => !room.outdoor && room.theme.id === 'cattedrale')
  .map((room) => {
    const nave = naveFor(room);
    // La stanza si porta dietro la sua navata: gli arredi si mettono da qui.
    if (nave) room.nave = nave;
    return nave;
  })
  .filter(Boolean);

export const SPAWN = (() => {
  const cells = shopChoice.room.cells;
  const center = cellCenter(Math.floor(mid(cells.x0, cells.x1)), Math.floor(mid(cells.y0, cells.y1)));
  return { x: center.x, z: center.z, yaw: 0 };
})();

// ---------------------------------------------------------------- la nebbia
// La nebbia di una stanza si misura sulla stanza, non e' un numero uguale per
// tutte. Con la densita' dei locali piccoli (0,032) un corridoio da cinquanta
// metri perde il muro di fondo nel fumo: a quaranta metri e' all'ottantuno per
// cento di nebbia, quindi il muro non c'e' finche' non ci si arriva a venti, e
// allora sembra comparire dal nulla in mezzo al passaggio. Qui la densita' e'
// quella dei locali piccoli fino a circa venti metri di diagonale, e poi scende
// con la diagonale: FOG_SIGHT e' "densita' per diagonale", e a 0,75 il muro di
// fondo della stanza in cui si sta e' ancora al 43 per cento di nebbia, cioe' si
// vede. Gli esterni tengono la nebbia del loro tema: li' e' il cielo a fare la
// profondita', e il cortile deve sparire nella foschia.
export const FOG_SIGHT = 0.75;
// Nessun locale resta senza nebbia: il minimo e' un velo, non un vetro pulito.
export const FOG_MIN_INDOOR = 0.0065;

export function fogDensityFor(room) {
  // Un tema puo' dichiarare la nebbia per il colore soltanto, come le due
  // logge: la nera ha una nebbia nera e la bianca una nebbia bianca, ma la
  // densita' resta quella misurata sulla stanza. Se la dichiara, vale quella.
  const themeDensity = room.theme.fog && room.theme.fog.density !== undefined
    ? room.theme.fog.density
    : FOG_DENSITY;
  if (room.outdoor) return themeDensity;
  const diagonal = Math.hypot(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0);
  const measured = FOG_SIGHT / Math.max(6, diagonal);
  return Math.max(FOG_MIN_INDOOR, Math.min(themeDensity, measured));
}

// Quanta nebbia c'e' a una certa distanza, con la formula di FogExp2: serve ai
// test e a chi vuole sapere se un muro si vede, senza tirare in mezzo three.
export function fogAt(density, distance) {
  const x = density * distance;
  return 1 - Math.exp(-x * x);
}

// Il rettangolo che contiene tutte le stanze.
export function stationBounds() {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  ROOMS.forEach((room) => {
    x0 = Math.min(x0, room.rect.x0);
    x1 = Math.max(x1, room.rect.x1);
    z0 = Math.min(z0, room.rect.z0);
    z1 = Math.max(z1, room.rect.z1);
  });
  return { x0, x1, z0, z1 };
}

// La citta' oltre il muro: quarantaquattro casamenti neri che si vedono solo dai
// cortili, oltre i parapetti. Devono stare fuori dalla pianta, non dentro.
// Prima erano su un anello di raggio 80-132 metri intorno al centro della
// griglia, e la griglia della stazione e' 329 x 186 metri: ventinove casamenti
// su quarantaquattro cadevano dentro le stanze. Da vicino erano lastre nere alte
// fino a trenta metri in mezzo al corridoio, e attraversabili, perche' un
// fondale non ha collisione. Adesso la posizione si calcola dalla pianta vera: un
// raggio che esce dal rettangolo delle stanze e poi va ancora fuori, quindi
// nessun blocco puo' toccare una stanza.
export const SKYLINE_COUNT = 44;
export const SKYLINE_MARGIN = 30;

export function skylineBlocks(count = SKYLINE_COUNT) {
  const rng = mulberry32(LAYOUT_SEED + 5501);
  const bounds = stationBounds();
  const centre = { x: (bounds.x0 + bounds.x1) / 2, z: (bounds.z0 + bounds.z1) / 2 };
  const halfW = (bounds.x1 - bounds.x0) / 2;
  const halfD = (bounds.z1 - bounds.z0) / 2;
  const blocks = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.09;
    const width = 8 + rng() * 18;
    const depth = 8 + rng() * 18;
    const height = 9 + rng() * 22;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    // Dove il raggio esce dal rettangolo delle stanze, e poi mezza diagonale
    // piu' in la': il casamento non puo' sporgere dentro.
    const toEdge = Math.min(
      halfW / Math.max(1e-4, Math.abs(dirX)),
      halfD / Math.max(1e-4, Math.abs(dirZ)),
    );
    const halfDiagonal = Math.hypot(width, depth) / 2;
    const out = toEdge + SKYLINE_MARGIN + halfDiagonal * (1 + rng() * 0.7);
    blocks.push({
      x: centre.x + dirX * out,
      z: centre.z + dirZ * out,
      width,
      depth,
      height,
      yaw: rng() * Math.PI,
    });
  }
  // La spiaggia non e' un quartiere: un casamento in mezzo alla sabbia sarebbe
  // una lastra nera alta trenta metri in riva al mare. Si tengono solo i blocchi
  // che stanno a nord della facciata, cioe' dietro al palazzo.
  const shoreBand = {
    x0: SHORE.sand.x0 - 40,
    x1: SHORE.sand.x1 + 40,
    z0: SHORE.sand.z0 - 1,
    z1: SHORE.water.z1,
  };
  return blocks.filter((block) => {
    const half = Math.hypot(block.width, block.depth) / 2;
    const inBand = block.x + half > shoreBand.x0 && block.x - half < shoreBand.x1
      && block.z + half > shoreBand.z0 && block.z - half < shoreBand.z1;
    return !inBand;
  });
}

// --------------------------------------------------------------------- arredi
// Ogni arredo dichiara dove puo' stare: 'wall' addossato a una parete, 'floor'
// in mezzo alla stanza, 'ceiling' appeso. Prima erano tutti 'floor' e finivano
// dove capitava: gli espositori di dischi in mezzo al pavimento, a metri dal
// muro piu' vicino, e ogni stanza sembrava arredata da qualcuno che se ne era
// andato via.
//
// `loose: kg` e' un'altra cosa da `solid`. `solid` dice che l'arredo ingombra il
// pavimento e va messo fra i SOLIDS, cioe' fra le cose che fermano il corpo del
// giocatore; `loose` dice che quell'arredo se ne puo' andare in giro, e allora
// non ha piu' un posto fisso da difendere. Le due cose non possono valere
// insieme: se una cassa si sposta e la collisione a piedi la crede ancora dove
// l'hai messa all'inizio, il giocatore attraversa l'aria dove non c'e' piu'
// niente e sbatte contro dove non c'e' mai stato. Quindi chi ha `loose` esce dai
// SOLIDS (vedi il filtro li' sotto) e a fermarlo ci pensa la fisica.
//
// Il numero e' la massa in chili, e conta: la spinta e' un impulso fisso di 11
// N*s, quindi sotto i 5 kg l'oggetto vola, sopra i 15 si sposta di venti
// centimetri e sembra pesante. Non sono chili veri, sono chili che si sentono.
const SIZES = {
  desk: { width: 1.8, depth: 0.8, height: 0.74, place: 'wall', solid: true, model: 'desk' },
  sign: { width: 2.6, depth: 0.06, height: 0.55, place: 'wall', y: 2.1, solid: false },
  window: { width: 4.0, depth: 0.06, height: 1.8, place: 'wall', y: 1.5, solid: false },
  pillar: { width: 0.9, depth: 0.9, height: 1, place: 'floor', full: true, solid: true },
  skylight: { width: 3.2, depth: 3.2, height: 0, place: 'ceiling', solid: false },
  puddle: { width: 2.4, depth: 1.6, height: 0.01, place: 'floor', solid: false },
  shutter: { width: 3.2, depth: 0.08, height: 2.4, place: 'wall', y: 1.2, solid: false },
  plant: { width: 0.7, depth: 0.7, height: 1.3, place: 'floor', solid: true, model: 'plant' },
  bench: { width: 2.6, depth: 0.5, height: 0.45, place: 'wall', solid: true, model: 'bench' },
  locker: { width: 2.0, depth: 0.5, height: 1.9, place: 'wall', solid: true },
  car: { width: 4.4, depth: 1.9, height: 1.4, place: 'floor', solid: true, model: 'car' },
  // Il reparto d'ospedale: letto e sedia a rotelle hanno un modello GLB
  // (remote.js); gli ingombri restano questi.
  // In un corridoio da 3,2 m la griglia del pavimento non ha punti: il letto
  // e la carrozzina vanno a parete, come in un reparto vero (larghezza lungo
  // il muro, profondita' dentro la stanza).
  bed: { width: 2.1, depth: 1.05, height: 0.6, place: 'wall', solid: true, model: 'bed' },
  wheelchair: { width: 0.7, depth: 0.95, height: 1.05, place: 'wall', solid: true, model: 'wheelchair' },
  door: { width: 1.0, depth: 0.06, height: 2.1, place: 'wall', y: 1.05, solid: false },
  seats: { width: 3.0, depth: 0.7, height: 0.8, place: 'wall', solid: true },
  shelfRow: { width: 3.0, depth: 0.6, height: 1.5, place: 'wall', solid: true },
  freezer: { width: 2.6, depth: 1.0, height: 0.9, place: 'floor', solid: true },
  cart: { width: 0.9, depth: 0.6, height: 0.95, place: 'floor', solid: true },
  // Arredi da esterno: albero, lampione, siepe, fioriera. Il lampione non e'
  // solo un palo: e' il punto in cui una stanza senza soffitto ha una luce
  // sua, e da lontano nella nebbia si vede prima quello del muro.
  tree: { width: 3.0, depth: 3.0, height: 5.6, place: 'floor', solid: true },
  lamp: { width: 0.45, depth: 0.45, height: 3.6, place: 'floor', solid: true, model: 'lamp' },
  hedge: { width: 3.6, depth: 0.8, height: 1.05, place: 'floor', solid: true },
  planter: { width: 1.0, depth: 1.0, height: 0.7, place: 'floor', solid: true },

  // Il gate: tre sedute affiancate verso la vetrata, il tabellone appeso sopra,
  // la porta a soffietto dove si imbarca. La seduta e' larga sei metri perche'
  // in aeroporto non si sta seduti da soli.
  gateSeats: { width: 6.0, depth: 1.1, height: 0.85, place: 'floor', solid: true },
  board: { width: 3.4, depth: 0.12, height: 1.5, place: 'wall', y: 3.1, solid: false },
  gateDoor: { width: 3.2, depth: 0.18, height: 2.7, place: 'wall', y: 1.35, solid: false },

  // La cattedrale: colonne che arrivano al soffitto, banchi, la vetrata, l'altare
  // e un cero. Le colonne sono l'unico arredo `full`: prendono l'altezza della
  // stanza, e sono quello che fa leggere una navata invece di una sala vuota.
  column: { width: 1.1, depth: 1.1, height: 4.4, place: 'floor', solid: true },
  pew: { width: 4.0, depth: 1.0, height: 0.95, place: 'floor', solid: true },
  // La vetrata arriva a 0,9 m dal pavimento e si ferma a 4,3: prima era alta
  // 4,2 e appesa a 3,4, cioe' da 1,3 a 5,5, e in una stanza da 7,2 non entrava
  // (`y + height` passava il soffitto), quindi `place` la scartava in silenzio
  // e in tutte le cattedrali del gioco non c'e' mai stata una vetrata.
  stainedGlass: { width: 2.6, depth: 0.12, height: 3.4, place: 'wall', y: 2.6, solid: false },
  // La busta del disco appesa al muro: un quadrato da 1,15 m a un metro e mezzo
  // da terra, cioe' all'altezza degli occhi di chi cammina. Non e' un mobile, e'
  // la copertina: la si guarda, non ci si sbatte contro.
  sleeve: { width: 1.15, depth: 0.06, height: 1.15, place: 'wall', y: 1.5, solid: false },
  altar: { width: 2.8, depth: 1.3, height: 1.1, place: 'floor', solid: true },
  candle: { width: 0.6, depth: 0.6, height: 1.4, place: 'floor', solid: true },

  // Il parco giochi: tutto sovradimensionato, e tutto dentro le palline.
  slide: { width: 4.2, depth: 6.0, height: 5.2, place: 'floor', solid: true, inPit: true, big: true },
  climbingFrame: { width: 3.6, depth: 3.6, height: 2.8, place: 'floor', solid: true, inPit: true },
  softBlock: { width: 2.2, depth: 2.2, height: 0.9, place: 'floor', solid: true, inPit: true, loose: 4.0 },

  // Il centro commerciale abbandonato: il chiosco in mezzo alla galleria. La
  // scala mobile e' stata tolta: nove metri di rampa in mezzo alla stanza che non
  // salivano a nessun piano, e letta di fianco era un muro messo di traverso.
  kiosk: { width: 4.0, depth: 3.0, height: 2.6, place: 'floor', solid: true, big: true },

  // Il giardino zen: il letto di sabbia rastrellata non e' solido (e' il
  // pavimento), le pietre e la lanterna si'.
  rakedBed: { width: 6.5, depth: 4.5, height: 0.06, place: 'floor', solid: false, big: true },
  // Il giardino zen non e' uno spiazzo: e' queste sei cose, ripetute e sfalsate.
  // Nessuna e' un piano con una texture sopra -- il muschio e' fatto di cuscinetti,
  // l'erba di fili, il bambù di fusti, i sassi di sassi. Da vicino si guardano.
  mossBed: { width: 2.6, depth: 2.2, height: 0.14, place: 'floor', solid: false },
  reedTuft: { width: 1.6, depth: 1.6, height: 0.95, place: 'floor', solid: false },
  bamboo: { width: 1.5, depth: 1.5, height: 3.6, place: 'floor', solid: true },
  stepStone: { width: 1.3, depth: 1.3, height: 0.07, place: 'floor', solid: false },
  pebbles: { width: 1.1, depth: 1.1, height: 0.2, place: 'floor', solid: false },
  gardenFence: { width: 3.2, depth: 0.16, height: 1.15, place: 'floor', solid: true },
  stone: { width: 1.8, depth: 1.5, height: 0.95, place: 'floor', solid: true },
  lantern: { width: 0.7, depth: 0.7, height: 1.9, place: 'floor', solid: true },

  // I due salotti. Le tende non sono piu' qui: sono la parete (vedi `curtain` in
  // themes.js), e un arredo che ripete la parete era il motivo per cui le stanze
  // sembravano quattro teli in una scatola. Resta il palco, che e' un rialzo di
  // venti centimetri e si calpesta — solido sarebbe un ostacolo in mezzo alla
  // sala — e la vasca del salotto bianco, che al contrario e' pietra e si gira
  // attorno.
  dais: { width: 6.0, depth: 4.0, height: 0.22, place: 'floor', solid: false, big: true },
  stoneBowl: { width: 3.4, depth: 3.4, height: 0.55, place: 'floor', solid: true, big: true },
  // La poltrona a schienale alto: la sagoma che si riconosce controluce. E' la
  // prima cosa che si vede entrando nella stanza rossa, e serve che sia una
  // poltrona e non una panca, perche' una panca non ha spalle.
  armchair: { width: 1.15, depth: 1.05, height: 1.55, place: 'floor', solid: true },
  // La lampada da terra: stelo sottile e paralume di stoffa, l'unica luce della
  // sala che non arriva dal soffitto.
  floorLamp: { width: 0.62, depth: 0.62, height: 1.8, place: 'floor', solid: true },

  // --------------------------------------------------- gli oggetti che non servono
  // Un oggetto per ambiente, e non e' un arredo: e' la cosa che qualcuno ha
  // lasciato li' e che nessuno ha piu' spostato. Sono piccoli di proposito:
  // devono stare in un angolo, non riempire la stanza. Fanno eccezione il
  // carosello, che e' un cerchio da due metri e mezzo, e la statua.
  umbrellaStand: { width: 0.9, depth: 0.9, height: 1.6, place: 'floor', solid: true, loose: 6.0 },
  chairWall: { width: 0.8, depth: 0.8, height: 1.1, place: 'floor', solid: true },
  ducks: { width: 2.0, depth: 1.0, height: 0.8, place: 'floor', solid: true },
  wetSign: { width: 0.7, depth: 0.6, height: 0.9, place: 'floor', solid: true, loose: 2.0 },
  trolley: { width: 1.1, depth: 0.7, height: 1.1, place: 'floor', solid: true, loose: 20.0 },
  machine: { width: 1.1, depth: 0.8, height: 1.6, place: 'floor', solid: true },
  cones: { width: 1.7, depth: 0.8, height: 0.75, place: 'floor', solid: false, loose: 3.0 },
  carousel: { width: 2.7, depth: 2.7, height: 1.2, place: 'floor', solid: true },
  boxes: { width: 1.5, depth: 1.0, height: 1.5, place: 'floor', solid: true, loose: 12.0 },
  // La cassa aperta: non e' un mobile del tema, e' un posto. Sta sotto il muro
  // dei dischi perche' e' da li' che sono usciti, ed e' la prima cosa che si
  // vede entrando — il negozio non e' un museo, e' appena stato aperto.
  crateOpen: { width: 1.35, depth: 1.0, height: 0.62, place: 'floor', solid: true },
  barrier: { width: 2.0, depth: 0.5, height: 1.0, place: 'floor', solid: false, loose: 6.0 },
  roofBox: { width: 0.9, depth: 0.7, height: 1.2, place: 'floor', solid: true, loose: 5.0 },
  // La sedia a sdraio sta dentro le palline come lo scivolo: e' il posto in cui
  // un adulto aspetta un bambino che non arrivera' mai.
  deckchair: { width: 1.0, depth: 1.8, height: 1.0, place: 'floor', solid: true, inPit: true, loose: 5.0 },
  gnome: { width: 0.7, depth: 0.7, height: 1.3, place: 'floor', solid: true, loose: 7.0 },
  busStop: { width: 0.7, depth: 0.7, height: 2.4, place: 'floor', solid: true },
  scarecrow: { width: 1.6, depth: 0.6, height: 2.1, place: 'floor', solid: true },
  rake: { width: 0.9, depth: 1.8, height: 1.5, place: 'floor', solid: false },
  postbox: { width: 0.8, depth: 0.8, height: 1.4, place: 'floor', solid: true },
  // La statua: `tall` vuol dire che non si taglia all'altezza della stanza.
  // E' l'unica cosa del percorso piu' alta di un uomo, ed e' all'aperto, dove
  // sopra il parapetto non c'e' nessun soffitto da sfondare.
  statue: { width: 2.6, depth: 1.7, height: 3.5, place: 'floor', solid: true, tall: true },

  // -------------------------------------------------------- quello che avanza
  // Gli arredi che non dicono che posto e' ma che in ogni posto vero ci sono:
  // il surplus di un magazzino, il secchio del mocio, il pacco di sedie
  // impilate. Non stanno in `props` di nessun tema, stanno in `extra`: ogni
  // stanza ne pesca uno, e due stanze dello stesso tema smettono di avere gli
  // stessi mobili. Il difetto da cui nascono e' quello segnalato giocando —
  // dodici stanze uguali a quattro arredi.
  //
  // Nessuno di questi e' `loose`: la fisica del negozio ha due corpi, e un
  // arredo spostabile in piu' e' una cosa da provare, non da aggiungere di
  // sfuggita dentro un giro di arredamento.
  crates: { width: 1.6, depth: 1.1, height: 1.3, place: 'floor', solid: true },
  pallets: { width: 1.5, depth: 1.0, height: 1.2, place: 'floor', solid: true },
  drum: { width: 1.1, depth: 0.7, height: 0.95, place: 'wall', solid: true },
  tyres: { width: 1.1, depth: 1.0, height: 0.9, place: 'wall', solid: true },
  reel: { width: 1.2, depth: 0.6, height: 1.05, place: 'wall', solid: true },
  // Scala, materasso, fusti, gomme, bobine e bici stanno appoggiati al muro:
  // `place: 'wall'` li mette a filo, che e' l'unico modo in cui una scala in un
  // magazzino si regge. E c'e' una ragione pratica: nei corridoi la griglia a
  // terra non ha punti, quindi un arredo da pavimento in un garage non compare
  // mai — questi li mette il muro.
  ladder: { width: 0.7, depth: 0.5, height: 2.3, place: 'wall', solid: true },
  mattress: { width: 2.0, depth: 0.42, height: 1.15, place: 'wall', solid: true },
  mannequin: { width: 0.62, depth: 0.5, height: 1.75, place: 'floor', solid: true },
  bin: { width: 0.9, depth: 0.8, height: 1.15, place: 'floor', solid: true },
  bicycle: { width: 1.45, depth: 0.55, height: 1.05, place: 'wall', solid: true },
  newspaperBox: { width: 0.7, depth: 0.5, height: 1.1, place: 'wall', solid: true },
  birdBath: { width: 1.2, depth: 1.2, height: 1.05, place: 'floor', solid: true },
  hoseReel: { width: 0.9, depth: 0.5, height: 1.0, place: 'wall', solid: true },
  // I cinque pezzi da muro: lavagna d'avvisi, orologio fermo, estintore,
  // termosifone, tubi. Appesi a un'altezza credibile, non a terra.
  noticeboard: { width: 1.5, depth: 0.08, height: 1.1, place: 'wall', y: 1.4, solid: false },
  clock: { width: 0.52, depth: 0.1, height: 0.52, place: 'wall', y: 2.3, solid: false },
  extinguisher: { width: 0.5, depth: 0.24, height: 0.72, place: 'wall', y: 1.05, solid: false },
  // Il termosifone non e' solido: e' spesso sedici centimetri e sta appoggiato
  // al muro, e un ingombro a terra cosi' sottile non ferma nessuno — ma la
  // camminata a piedi lo prende di striscio e si pianta. Il muro di li' e' gia'
  // solido: basta.
  radiator: { width: 1.2, depth: 0.16, height: 0.95, place: 'wall', y: 0, solid: false },
  pipes: { width: 2.2, depth: 0.18, height: 0.6, place: 'wall', y: 2.2, solid: false },
  vending: { width: 1.15, depth: 0.85, height: 1.95, place: 'floor', solid: true },
  stackChairs: { width: 1.2, depth: 1.2, height: 1.45, place: 'floor', solid: true },
  luggage: { width: 1.3, depth: 0.9, height: 1.0, place: 'floor', solid: true },
  tv: { width: 1.0, depth: 0.7, height: 1.2, place: 'wall', solid: true },
  mopBucket: { width: 0.8, depth: 0.65, height: 1.0, place: 'floor', solid: true },
};

export const PROP_SIZES = SIZES;


// Ingombro a terra, ruotato: serve alle collisioni e a capire se due arredi si
// pestano i piedi.
//
// La misura non e' piu' quella dichiarata in `SIZES` ma quella vera, misurata
// sul pezzo costruito (`bounds.js`, rigenerato con `npm run bounds`). La
// differenza era il difetto piu' grosso del gioco: `SIZES.width` faceva due
// mestieri — diceva al decoratore quanto doveva essere largo il mobile e al
// corpo del giocatore dove non poteva passare — e i due mestieri non
// coincidevano quasi mai. Il bidone dichiarato novanta centimetri e disegnato
// quarantotto lasciava un muro d'aria attorno alla lamiera; la cassa dichiarata
// uno e trentacinque e disegnata due e cinquantasette entrava nella nicchia
// sbagliata e dentro il mobile di fianco. Adesso c'e' una misura sola, ed e' la
// sagoma che si vede.
//
// La ruotata e' quella di three, sugli angoli: la scatola locale non e'
// simmetrica (un rastrello ha il manico da una parte) e quattro angoli bastano
// per il rettangolo che la contiene.
export function footprint(item) {
  const local = PROP_BOUNDS[item.kind];
  const halfW = (item.width ?? 0) / 2;
  const halfD = (item.depth ?? 0) / 2;
  const box = local ? scaledBore(item, local) : { x0: -halfW, x1: halfW, z0: -halfD, z1: halfD };
  const cos = Math.cos(item.yaw || 0);
  const sin = Math.sin(item.yaw || 0);
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  [[box.x0, box.z0], [box.x1, box.z0], [box.x0, box.z1], [box.x1, box.z1]].forEach(([x, z]) => {
    // Rotazione attorno a Y come three: x' = x cos + z sin, z' = -x sin + z cos.
    const turnedX = item.x + x * cos + z * sin;
    const turnedZ = item.z - x * sin + z * cos;
    x0 = Math.min(x0, turnedX); x1 = Math.max(x1, turnedX);
    z0 = Math.min(z0, turnedZ); z1 = Math.max(z1, turnedZ);
  });
  return { x0, x1, z0, z1 };
}

// La sagoma di un arredo disegnato piu' largo o piu' profondo del solito. Un
// banco di navata non e' largo quattro metri come quello del catalogo: il
// piazzamento gli passa `NAVE_PEW` e il decoratore lo costruisce di quella
// misura. La sagoma misurata a misura di catalogo va quindi scalata, se no il
// collider del banco resta quello del banco intero e i banchi non entrano piu'
// nella navata (tre su sei sparivano).
function scaledBore(item, local) {
  const size = SIZES[item.kind];
  const kx = size && size.width ? (item.width ?? size.width) / size.width : 1;
  const kz = size && size.depth ? (item.depth ?? size.depth) / size.depth : 1;
  return { x0: local.x0 * kx, x1: local.x1 * kx, z0: local.z0 * kz, z1: local.z1 * kz };
}

// Quanto spazio prende un arredo: la sagoma misurata, non la misura
// dichiarata. Chi deve decidere dove passa il corpo o dove finisce un mobile usa
// questa e non `SIZES`, che dice solo come e' disegnato.
export function boreOf(kind) {
  const bounds = PROP_BOUNDS[kind];
  if (bounds) return bounds;
  const size = SIZES[kind] || { width: 1, depth: 1 };
  return { x0: -size.width / 2, x1: size.width / 2, z0: -size.depth / 2, z1: size.depth / 2 };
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
// La sagoma, non la misura dichiarata: il dorso del mobile tocca il muro, e con
// la misura dichiarata una scala a pioli profonda sei centimetri e dichiarata
// cinquanta restava a ventidue centimetri dalla parete, per aria.
function wallSlot(run, t, box) {
  const span = runSpan(run);
  const width = box.x1 - box.x0;
  const free = (span.to - span.from) - width - 0.4;
  if (free < 0) return null;
  const at = span.from + 0.2 - box.x0 + free * Math.min(1, Math.max(0, t));
  const n = NORMALS[run.side];
  // Il dorso e' il bordo locale che guarda il muro: localmente il muro sta dal
  // lato opposto alla normale, cioe' verso z negativo.
  const back = -box.z0;
  return {
    x: span.horizontal ? at : span.line + n.x * back,
    z: span.horizontal ? span.line + n.z * back : at,
    yaw: Math.atan2(n.x, n.z),
    side: run.side,
  };
}

// Un oggetto assurdo per ambiente, e uno solo in tutto il percorso. Il primo
// locale di ogni tema se lo prende; gli altri restano com'erano, perche' la
// stessa battuta ripetuta in dodici stanze non e' una battuta, e' un arredo.
//
// Il testo e' inglese come tutto quello che si legge nel mondo: sono cartelli
// scritti da qualcun altro, non didascalie del gioco. La targa e' la ragione per
// cui l'oggetto sta li' invece di essere soltanto fuori posto.
const ABSURD = {
  shop: { kind: 'umbrellaStand', text: 'UMBRELLAS ONLY' },
  ascolto: { kind: 'chairWall', text: 'PLEASE LISTEN QUIETLY' },
  pool: { kind: 'ducks', text: 'NO DUCKS BEYOND THIS POINT' },
  backrooms: { kind: 'wetSign', text: 'FLOOR IS DRY' },
  mall: { kind: 'trolley', text: 'EVERY TROLLEY HAS ONE' },
  office: { kind: 'machine', text: 'PC LOAD LETTER' },
  garage: { kind: 'cones', text: 'RESIDENTS PARKING ONLY' },
  hotel: { kind: 'machine', text: 'ICE. OUT OF ORDER SINCE 1974' },
  hospital: { kind: 'machine', text: 'NOW SERVING B 42' },
  airport: { kind: 'carousel', text: 'PLEASE DO NOT TAKE' },
  supermarket: { kind: 'machine', text: 'UNEXPECTED ITEM IN BAGGING AREA' },
  storage: { kind: 'boxes', text: 'SPARE BOXES. 1 OF 1' },
  gate: { kind: 'barrier', text: 'PLEASE QUEUE HERE FOR NO REASON' },
  cattedrale: { kind: 'roofBox', text: 'FOR THE ROOF. THE ROOF IS FINE.' },
  parco: { kind: 'deckchair', text: 'ADULTS MUST BE ACCOMPANIED' },
  cortile: { kind: 'gnome', text: 'HE IS NOT REAL' },
  strada: { kind: 'busStop', text: 'ROUTE 0. NEXT BUS SOON' },
  giardino: { kind: 'scarecrow', text: 'BIRDS 0. SCARECROW 1.' },
  zen: { kind: 'rake', text: 'PLEASE DO NOT THINK' },
  piazzale: { kind: 'postbox', text: 'LAST COLLECTION 1897' },
  // Nelle due logge l'oggetto assurdo e' l'unica cosa che si puo' usare, ed e'
  // inutile in tutti e due i casi: un registratore che chiede la parola, una
  // buca delle lettere che restituisce tutto al mittente.
  salottonero: { kind: 'machine', text: 'PLEASE SPEAK ONE AT A TIME.' },
  salottobianco: { kind: 'postbox', text: 'RETURN TO SENDER. ALWAYS.' },
};
export const ABSURD_PROPS = ABSURD;
// Chi ha gia' ricevuto il suo oggetto: e' un insieme di temi, non di stanze.
const GAGGED = new Set();

function buildProps(room) {
  const rng = mulberry32(LAYOUT_SEED + room.index * 7919);
  const rect = room.rect;
  const props = [];
  const taken = [];

  // Posti che restano liberi comunque: davanti ai terminali, davanti alle porte,
  // addosso alla partenza. Un mobile li' e' un ostacolo, non un arredo.
  const reserved = [];
  DOORS.forEach((door) => {
    const far = Math.hypot(door.x - room.center.x, door.z - room.center.z) > 80;
    if (far) return;
    if (Math.floor(door.x / CELL) < room.cells.x0 - 1 || Math.floor(door.x / CELL) > room.cells.x1 + 1) return;
    if (Math.floor(door.z / CELL) < room.cells.y0 - 1 || Math.floor(door.z / CELL) > room.cells.y1 + 1) return;
    // Nella piscina di palline il posto davanti alla porta vale il doppio: uno
    // scivolo a un metro dal vano chiude l'ingresso, e con le palline alle
    // ginocchia non si scavalca niente.
    reserved.push(boxAround(door.x, door.z, room.ballPit ? 3.6 : 1.5));
  });
  reserved.push(boxAround(SPAWN.x, SPAWN.z, 1.3));
  // La parete della porta chiusa resta libera: il battente e la targa arrivano
  // dopo, e non devono finire dentro un cartello o un armadietto.
  const own = EXIT_BY_ROOM.get(room.index);
  if (own) {
    // La parete di fondo del braccio: il battente e la targa arrivano dopo e
    // non devono finire dentro un cartello o un armadietto.
    const wallX = (own.cell.x + 0.5) * CELL;
    reserved.push({ x0: wallX - 2.2, x1: wallX + 2.2, z0: rect.z1 - 1.8, z1: rect.z1 + 0.4 });
  }
  if (room.basin) reserved.push({ x0: room.basin.x0, x1: room.basin.x1, z0: room.basin.z0, z1: room.basin.z1 });
  // La copertina del disco si appende prima degli arredi, non dopo: e' la cosa
  // per cui la stanza esiste. Prima arrivava per ultima, e bastava un termosifone
  // o una bacheca sulla parete buona perche' restasse nel cassetto — cinque
  // copertine su trenta sono sparite cosi' quando gli arredi sono aumentati.
  // Qui si tiene libero il posto che le tocca; a metterla li' ci pensa
  // releaseSleeves(), che e' piu' in basso.
  if (room.release && room.ceiling && !room.corridor && !room.outdoor && !room.shop
    && SIZES.sleeve.y + SIZES.sleeve.height <= room.height - 0.1) {
    const wanted = wallRuns(room).filter((run) => runSpan(run).to - runSpan(run).from > 2.2);
    for (const run of wanted) {
      const slot = wallSlot(run, 0.5, boreOf('sleeve'));
      if (!slot) continue;
      reserved.push(boxAround(slot.x, slot.z, 0.95));
      break;
    }
  }
  // Nella piscina di palline ci vanno solo gli arredi che ci devono stare: lo
  // scivolo, la struttura, i cubi morbidi. Una panca in mezzo alle palline e'
  // un errore, e si vede.
  const pit = room.ballPit
    ? { ...room.ballPit, pit: true }
    : null;
  const blocked = pit ? [...reserved, pit] : reserved;

  const fits = (box, inPit = false) => !blocked.some((area) => (!inPit || !area.pit)
    && overlap(box, area, area.pit ? 0.25 : 0.1))
    && !taken.some((area) => overlap(box, area, 0.25));

  // Un arredo a terra deve stare dentro la stanza: prima un divano da sei metri
  // poteva sporgere di mezzo metro nel muro e la validazione lo lasciava passare.
  const insideRoom = (box) => box.x0 >= rect.x0 + 0.2 && box.x1 <= rect.x1 - 0.2
    && box.z0 >= rect.z0 + 0.2 && box.z1 <= rect.z1 - 0.2;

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
  // Quanti pezzi pescare dal calderone: mescola e prende i primi. Il seme e'
  // quello della stanza, quindi la stessa stanza ha sempre la stessa roba.
  const sample = (list, count) => shuffle(list).slice(0, Math.max(0, count));

  // Il calderone del tema, pescato a ruota invece che a caso: parte da un punto
  // diverso per ogni stanza e prende i pezzi successivi. Con il sorteggio puro
  // succede che un arredo su dieci non capiti in nessuna stanza — e un arredo
  // che non c'e' e' codice morto travestito da contenuto — mentre la ruota
  // garantisce che ogni pezzo esca, e due stanze vicine restano diverse.
  const spareTurn = (count, prefer = null) => {
    const pool = room.theme.extra || [];
    if (!pool.length) return [];
    // Un giro sulla ruota di una lista.
    const turn = (list, take) => {
      const picked = [];
      if (!list.length) return picked;
      const start = room.index % list.length;
      for (let i = 0; i < Math.min(take, list.length); i += 1) {
        picked.push(list[(start + i) % list.length]);
      }
      return picked;
    };
    if (!prefer) return turn(pool, count);
    // Con una preferenza si prende prima un pezzo che la rispetta e poi il
    // resto dal calderone intero: la stanza resta varia, ma ha quello che serve.
    // Serve ai corridoi: sui muri ci sono gia' i cartelli, e un orologio in piu'
    // non cambia una stanza — un mobile a terra si'.
    const preferred = turn(pool.filter(prefer), 1);
    return [...preferred, ...turn(pool.filter((kind) => !prefer(kind)), Math.max(0, count - preferred.length))];
  };

  // Una stanza stretta non si chiude. In un corridoio — una cella, 3,2 m di
  // profondita' — basta poco: un mucchio di gomme da un metro addossato a un
  // muro e un bancale dall'altra parte lasciano sessantasei centimetri, e le
  // spalle sono larghe 34 per lato. La misura che conta non e' l'ingombro, e'
  // che da un capo all'altro si passi ancora; e vale per tutti i rami di questa
  // funzione, non solo per quello a terra, perche' un arredo da muro profondo
  // mangia corridoio quanto uno da pavimento.
  //
  // Le due volte che ho provato a stimare il varco (un margine di qua, un
  // varco di la') la stima sbagliava di venti centimetri e quattordici corridoi
  // si chiudevano: la validazione piantava "uscita non raggiungibile" e aveva
  // ragione. Qui si misura: griglia da un quarto di metro, raggio del corpo
  // 0,34, muri e ingombri veri.
  const narrowRoom = Math.min(rect.x1 - rect.x0, rect.z1 - rect.z0) <= CELL + 0.01;
  // `clearance` e' quanto spazio si pretende ai lati del corpo (0,34). Per gli
  // arredi che un corridoio ce l'ha sempre avuti — il letto, la panca,
  // l'armadietto: roba appoggiata al muro — basta il corpo. Per quello che ci si
  // aggiunge sopra, no: si chiede un varco di un metro e quaranta.
  //
  // Il numero non e' gusto, e' la griglia: la validazione cammina a passi da
  // mezzo metro, quindi un varco piu' stretto di un metro e quaranta puo' cadere
  // tutto fra due punti e sembrare chiuso anche quando non lo e'. Con sessantotto
  // centimetri di gioco (le spalle e basta) un distributore in un corridoio
  // d'ospedale pieno di letti chiudeva l'ala; con un metro e quaranta il varco
  // contiene sempre un punto di passaggio, e la stanza resta aperta per davvero.
  const walkable = (box, clearance = 0.34) => {
    const along = (rect.x1 - rect.x0) >= (rect.z1 - rect.z0);
    const radius = clearance;
    const grid = 0.25;
    const cols = Math.floor((rect.x1 - rect.x0) / grid);
    const rows = Math.floor((rect.z1 - rect.z0) / grid);
    // Ostacoli veri: solo gli arredi solidi. Un cartello, una bacheca, i tubi
    // sono appesi al muro e nessuno ci sbatte; contandoli, un corridoio
    // d'ufficio risultava pieno anche quando la stanza era vuota.
    const areas = [...props
      .filter((prop) => SIZES[prop.kind] && SIZES[prop.kind].solid)
      .map((prop) => footprint(prop)), box];
    const open = (i, j) => {
      const x = rect.x0 + (i + 0.5) * grid;
      const z = rect.z0 + (j + 0.5) * grid;
      if (x < rect.x0 + radius || x > rect.x1 - radius) return false;
      if (z < rect.z0 + radius || z > rect.z1 - radius) return false;
      return !areas.some((area) => x > area.x0 - radius && x < area.x1 + radius
        && z > area.z0 - radius && z < area.z1 + radius);
    };
    const seen = new Set();
    const queue = [];
    const push = (i, j) => {
      if (i < 0 || j < 0 || i >= cols || j >= rows) return;
      const key = `${i},${j}`;
      if (seen.has(key) || !open(i, j)) return;
      seen.add(key);
      queue.push([i, j]);
    };
    // Si parte dalla prima fascia utile e si arriva all'ultima. "Utile" vuol
    // dire dentro il margine: le prime colonne di griglia stanno a dodici
    // centimetri dal muro, cioe' dentro il raggio, e partendo da li' non si
    // partiva mai — la misura diceva sempre no e nessun arredo entrava.
    const first = Math.ceil((radius - grid / 2) / grid);
    const last = Math.floor(((along ? rect.x1 - rect.x0 : rect.z1 - rect.z0) - radius - grid / 2) / grid);
    for (let k = 0; k < 2; k += 1) {
      for (let j = 0; j < rows; j += 1) push(along ? first + k : j, along ? j : first + k);
    }
    for (let head = 0; head < queue.length; head += 1) {
      const [i, j] = queue[head];
      push(i + 1, j);
      push(i - 1, j);
      push(i, j + 1);
      push(i, j - 1);
    }
    return [...seen].some((key) => {
      const [i, j] = key.split(',').map(Number);
      return along ? i >= last - 1 : j >= last - 1;
    });
  };

  const place = (kind, text = null, sides = null) => {
    const size = SIZES[kind];
    if (!size) return false;
    const base = {
      room: room.id,
      kind,
      width: size.width,
      depth: size.depth,
      // Un arredo puo' essere piu' alto del soffitto: si taglia. Prima uno
      // scivolo da 5,2 m in una stanza da 5,4 passava la chioma nel solaio.
      height: size.full ? room.height : Math.min(size.height, room.height - 0.3),
      color: room.theme.light,
      text: text ?? (kind === 'sign' ? (room.signText || room.theme.sign) : null),
      y: 0,
      side: null,
      model: size.model || null,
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
      const pool = sides ? runs.filter((run) => sides.includes(run.side)) : runs;
      const order = shuffle(facade.length ? facade : pool);
      const fractions = shuffle([0.5, 0.2, 0.8, 0.05, 0.95, 0.35, 0.65]);
      for (const run of order) {
        for (const t of fractions) {
          const slot = wallSlot(run, t, boreOf(kind));
          if (!slot) continue;
          const y = size.y ?? 0;
          const candidate = { ...base, x: slot.x, z: slot.z, yaw: slot.yaw, side: slot.side, y };
          // Un cartello appeso non deve passare per il soffitto.
          if (y + base.height > room.height - 0.1) continue;
          const box = footprint(candidate);
          if (!fits(box)) continue;
          // In un corridoio il varco si pretende largo anche per gli arredi da
          // muro, non solo per quelli che passano dal ramo a terra: due pezzi
          // uno di faccia all'altro lasciano 1,2 m, che il corpo passa ma il
          // reticolo da mezzo metro con cui si prova il giro a piedi no. Il
          // risultato era che ventotto stanze risultavano tagliate fuori per
          // colpa di un divano, e nel gioco ci si passava.
          if (size.solid && narrowRoom && !walkable(box, 0.7)) continue;
          props.push(candidate);
          taken.push(box);
          return true;
        }
      }
      return false;
    }

    if (size.place === 'ceiling') {
      // Un solo arredo a soffitto per stanza: il lucernario va al centro, e con
      // i giri che crescono con l'area ne verrebbero due nello stesso punto,
      // che la validazione vieta.
      if (props.some((prop) => SIZES[prop.kind] && SIZES[prop.kind].place === 'ceiling')) return false;
      const candidate = { ...base, x: room.center.x, z: room.center.z, yaw: 0, y: room.height - 0.05 };
      props.push(candidate);
      taken.push(footprint(candidate));
      return true;
    }

    // A terra, arredo grande: la scala mobile, il chiosco, lo scivolo, il letto
    // di sabbia. Non si pesca un punto a caso: si prova il centro della stanza e
    // qualche scarto sull'asse corto, nei due versi di rotazione, finche' entra.
    if (size.big) {
      // Un solo arredo grande per stanza: con i giri che crescono con l'area,
      // in un salotto enorme la vasca verrebbe posata due volte (il harness la
      // conta una per stanza), e un arredo che occupa la stanza non si sdoppia.
      if (props.some((prop) => SIZES[prop.kind] && SIZES[prop.kind].big)) return false;
      // Il verso lungo dell'arredo va sul verso lungo della stanza: una scala
      // mobile da nove metri messa di traverso in una sala da 9,6 e' un muro, e
      // infatti la prima volta tagliava la stanza in due.
      const along = rect.x1 - rect.x0 >= rect.z1 - rect.z0;
      const yaws = along ? [Math.PI / 2, 0] : [0, Math.PI / 2];
      const offsets = [0, 1.6, -1.6, 3.2, -3.2, 4.8, -4.8];
      for (const yaw of yaws) {
        for (const offset of offsets) {
          const candidate = {
            ...base,
            x: room.center.x + (yaw === 0 ? offset : 0),
            z: room.center.z + (yaw === 0 ? 0 : offset),
            yaw,
          };
          const box = footprint(candidate);
          if (!insideRoom(box)) continue;
          // Un arredo puo' occupare una stanza, non tutta: da qualche parte si
          // deve pur passare, e con le spalle larghe 34 cm non basta un filo.
          if ((box.x1 - box.x0) > (rect.x1 - rect.x0) * 0.72) continue;
          if ((box.z1 - box.z0) > (rect.z1 - rect.z0) * 0.72) continue;
          if (!fits(box, !!size.inPit)) continue;
          props.push(candidate);
          taken.push(box);
          return true;
        }
      }
      return false;
    }

    // A terra: si prova una griglia di punti interni, in ordine sparso. Il
    // margine di 2.6 m dal muro tiene l'arredo lontano dalle pareti e lascia
    // il giro attorno alla stanza.
    for (const point of shuffle(points)) {
      const candidate = { ...base, x: point.x, z: point.z, yaw: 0 };
      const box = footprint(candidate);
      if (!insideRoom(box)) continue;
      if (!fits(box, !!size.inPit)) continue;
      props.push(candidate);
      taken.push(box);
      return true;
    }

    // Il corridoio. La griglia qui sopra parte da 2,6 m dal muro e un corridoio
    // e' profondo 3,2: non ha nemmeno un punto. Per questo in cento stanze di
    // corridoio non c'era un mobile a terra, solo cartelli, ed e' la ragione per
    // cui attraversarle sembrava attraversare un disegno. Qui il pezzo piccolo si
    // appoggia al muro lungo, e `walkable` decide se ci puo' stare.
    const bore = boreOf(kind);
    const boreWidth = bore.x1 - bore.x0;
    const boreDepth = bore.z1 - bore.z0;
    if (narrowRoom && Math.max(boreWidth, boreDepth) <= 1.7) {
      const along = (rect.x1 - rect.x0) >= (rect.z1 - rect.z0);
      const length = along ? rect.x1 - rect.x0 : rect.z1 - rect.z0;
      const walls = along ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
      // Contro il muro, non a venti centimetri: `insideRoom` vuole un margine
      // che serve agli arredi in mezzo alla stanza, ma qui il muro e' il posto
      // giusto e il mobile ci va appoggiato.
      const hugging = (box) => box.x0 >= rect.x0 + 0.02 && box.x1 <= rect.x1 - 0.02
        && box.z0 >= rect.z0 + 0.02 && box.z1 <= rect.z1 - 0.02;
      for (const side of [0, 1]) {
        for (const at of [0.5, 0.3, 0.7, 0.42, 0.58, 0.2, 0.8]) {
          // Lo spessore va contato sull'asse corto: con la rotazione il lato
          // lungo dell'arredo finisce lungo il corridoio.
          const across = side === 0
            ? walls[0] + boreWidth / 2 + 0.04
            : walls[1] - boreWidth / 2 - 0.04;
          const candidate = {
            ...base,
            x: along ? rect.x0 + length * at : across,
            z: along ? across : rect.z0 + length * at,
            yaw: along ? Math.PI / 2 : 0,
          };
          const box = footprint(candidate);
          if (!hugging(box)) continue;
          if (!fits(box, !!size.inPit)) continue;
          if (size.solid && !walkable(box, 0.7)) continue;
          props.push(candidate);
          taken.push(box);
          return true;
        }
      }
    }
    return false;
  };

  // L'oggetto assurdo non lo piazza la griglia degli arredi: quella parte da 2,6
  // m dal muro, e in un corridoio da 3,2 m non esiste nemmeno un punto. Qui si
  // prova una griglia piu' fine e si parte dal muro, che e' dove sta la roba che
  // nessuno usa piu': il centro della stanza resta libero.
  const placeGag = (kind, text) => {
    const size = SIZES[kind];
    if (!size) return false;
    const base = {
      room: room.id,
      kind,
      width: size.width,
      depth: size.depth,
      height: size.full ? room.height : Math.min(size.height, room.height - 0.3),
      color: room.theme.light,
      text: text ?? null,
      y: 0,
      side: null,
      model: size.model || null,
    };
    // Le porte della stanza: nessun oggetto entra nei tre metri davanti a un
    // vano. Un carrello messo li' chiude la stanza, e la validazione lo dice.
    // Il corridoio d'ingresso di ogni porta: quattro metri dentro la stanza,
    // larghi quanto il vano piu' un margine. Un oggetto qui non blocca il muro,
    // blocca il passaggio, ed e' peggio: la stanza diventa un vicolo cieco e la
    // validazione lo scopre solo alla fine.
    const depth = 4.2;
    const halfW = 1.9;
    const mouths = DOORS.filter((door) => door.x > rect.x0 - 4 && door.x < rect.x1 + 4
      && door.z > rect.z0 - 4 && door.z < rect.z1 + 4).map((door) => {
      const inwardX = door.axis === 'x' ? Math.sign(room.center.x - door.x) || 1 : 0;
      const inwardZ = door.axis === 'z' ? Math.sign(room.center.z - door.z) || 1 : 0;
      const cx = door.x + (inwardX * depth) / 2;
      const cz = door.z + (inwardZ * depth) / 2;
      const ex = inwardX ? depth / 2 : halfW;
      const ez = inwardZ ? depth / 2 : halfW;
      return { x0: cx - ex, x1: cx + ex, z0: cz - ez, z1: cz + ez };
    });
    // Le posizioni si ricavano dalla parete verso dentro, non da una griglia:
    // la griglia misurava il centro, e un carrello da 2,7 m ha il centro a 1,35
    // m dal muro quando lo tocca. Partendo dalla sagoma (misurata una volta
    // sulla sagoma reale del modello, che non e' sempre larga e profonda come
    // dichiara SIZES) ogni oggetto resta appoggiato alla parete, qualunque
    // misura abbia, e la luce e' sempre la stessa.
    const GAP = 0.3;
    const probe = footprint({ ...base, x: room.center.x, z: room.center.z, yaw: 0 });
    const ox0 = probe.x0 - room.center.x;
    const ox1 = probe.x1 - room.center.x;
    const oz0 = probe.z0 - room.center.z;
    const oz1 = probe.z1 - room.center.z;
    const STEP = 0.9;
    const spots = [];
    const push = (x, z) => {
      if (mouths.some((area) => x > area.x0 - 0.4 && x < area.x1 + 0.4 && z > area.z0 - 0.4 && z < area.z1 + 0.4)) return;
      spots.push({ ...base, x, z, yaw: 0 });
    };
    for (let z = rect.z0 + GAP - oz0; z + oz1 <= rect.z1 - GAP; z += STEP) {
      push(rect.x0 + GAP - ox0, z);
      push(rect.x1 - GAP - ox1, z);
    }
    for (let x = rect.x0 + GAP - ox0; x + ox1 <= rect.x1 - GAP; x += STEP) {
      push(x, rect.z0 + GAP - oz0);
      push(x, rect.z1 - GAP - oz1);
    }
    for (const candidate of spots) {
      const box = footprint(candidate);
      if (!insideRoom(box)) continue;
      if (!fits(box, !!size.inPit)) continue;
      props.push(candidate);
      taken.push(box);
      return true;
    }
    return false;
  };

  // Un arredo in un punto preciso, non pescato a caso: fuori serve, perche' i
  // lampioni devono stare in fila e non dove capita.
  const put = (kind, x, z, yaw = 0, width = null, side = null) => {
    const size = SIZES[kind];
    if (!size) return false;
    const candidate = {
      room: room.id,
      kind,
      width: width ?? size.width,
      depth: size.depth,
      height: size.full ? room.height : size.height,
      color: room.theme.light,
      text: null,
      x,
      z,
      y: 0,
      yaw,
      // `side` dice contro quale muro sta il pezzo: senza, un mobile da parete
      // sembra messo in mezzo alla stanza anche quando tocca il muro.
      side,
    };
    if (!fits(footprint(candidate))) return false;
    props.push(candidate);
    taken.push(footprint(candidate));
    return true;
  };

  // Il contorno (gli arredi del calderone) si mette per ultimo, dopo l'oggetto
  // assurdo: quando arrivava prima, due dei ventuno oggetti del percorso
  // trovavano il loro posto occupato da un pacco di sedie e non comparivano piu'.
  // La battuta e' piu' rara della sedia, quindi la battuta passa avanti.
  let lateSpare = [];

  if (room.nave) {
    // La navata: pilastri in due file, banchi fra le file, altare e ceri in
    // fondo. Non passa dalla griglia degli arredi, che li sparpaglierebbe.
    const nave = room.nave;
    nave.columns.forEach((spot) => put('column', spot.x, spot.z, spot.yaw));
    nave.pews.forEach((spot) => put('pew', spot.x, spot.z, spot.yaw, NAVE_PEW));
    nave.candles.forEach((spot) => put('candle', spot.x, spot.z, spot.yaw));
    if (nave.altar) put('altar', nave.altar.x, nave.altar.z, nave.altar.yaw);
    // Le vetrate vanno sui muri lunghi, cioe' quelli dei corridoi laterali: sul
    // fondo ci sta il rosone, e due vetrate una dentro l'altra sarebbero un
    // errore che si vede da qualunque punto della navata.
    // La navata non passa dal giro degli arredi, quindi il calderone del tema
    // va pescato qui: due pezzi, e sono quelli che rendono una cattedrale un
    // posto in cui qualcuno e' stato l'ultima volta molto tempo fa. Vanno pero'
    // dopo le vetrate: sono l'unica cosa che una navata non puo' perdere, e
    // messi prima si prendevano la parete buona.
    lateSpare = spareTurn(2);
    const longs = nave.axis === 'x' ? ['n', 's'] : ['w', 'e'];
    longs.forEach((side) => {
      place('stainedGlass', null, [side]);
      place('stainedGlass', null, [side]);
    });
    place('sign');
  } else if (!room.bridge) {
    // La passerella salta il blocco generale: i suoi arredi stanno tutti sul
    // ballatoio, e qui li mette il ramo piu' sotto.
    // Una sala grande non ha gli stessi quattro mobili di un corridoio: il
    // numero di giri cresce con l'area della stanza.
    const area = (rect.x1 - rect.x0) * (rect.z1 - rect.z0);
    const reps = room.outdoor ? 1 : Math.min(4, Math.max(1, Math.round(area / 140)));
    const core = room.theme.props || [];
    const spare = room.theme.extra || [];
    // Il primo giro e' il tema: quegli arredi ci sono perche' dicono che posto
    // e' — un negozio senza banco non e' un negozio. Dal secondo in poi si pesca
    // anche dal calderone (`extra`), quindi due stanze dello stesso tema non
    // hanno gli stessi mobili. Prima ogni stanza ripeteva la stessa lista
    // identica, ed e' la ragione per cui il mondo sembrava dodici copie di
    // quattro arredi invece di un posto.
    for (let round = 0; round < reps; round += 1) {
      // Il tema va sempre, in ogni giro: prima il giro dopo il primo pescava dal
      // calderone *mescolato* al tema, e sei panche su centosessanta hanno perso
      // il posto da un pacco di sedie. Una panca e' un posto dove sedersi, il
      // pacco di sedie e' un pacco di sedie.
      const kinds = round === 0 ? core : [...shuffle(core), ...sample(spare, 1)];
      kinds.forEach((kind) => place(kind));
    }
    // E un pezzo che non tutte le stanze dello stesso tema hanno: e' quello che
    // si nota entrando nella seconda stanza, ed e' la differenza fra un tema e
    // una stanza. Nelle sale grandi ne arriva un secondo, perche' il pavimento
    // li' e' grande e due arredi non bastano a riempire il vuoto.
    // In un corridoio si guarda per terra: il muro e' gia' pieno di targhe,
    // quindi il pezzo preferito e' quello che sta sul pavimento.
    const narrowHere = Math.min(rect.x1 - rect.x0, rect.z1 - rect.z0) <= CELL + 0.01;
    const floorFirst = (kind) => SIZES[kind] && SIZES[kind].place === 'floor';
    if (!room.outdoor && spare.length) {
      lateSpare = spareTurn(narrowHere || area > 220 ? 2 : 1, narrowHere ? floorFirst : null);
    }
    // Nei corridoi i pezzi da parete si ripetono lungo il muro, uno ogni
    // 8 m circa: un solo cartello in 105 m di corridoio e' un corridoio vuoto.
    const narrow = Math.min(rect.x1 - rect.x0, rect.z1 - rect.z0) <= CELL + 0.01;
    if (narrow && !room.outdoor) {
      const longSide = Math.max(rect.x1 - rect.x0, rect.z1 - rect.z0);
      const cap = Math.max(2, Math.floor(longSide / 8));
      (room.theme.props || []).forEach((kind) => {
        if (!SIZES[kind] || SIZES[kind].place !== 'wall') return;
        for (let i = 0; i < cap; i += 1) {
          if (!place(kind)) break;
        }
      });
    }
  }

  // L'oggetto assurdo del tema, se questo e' il primo locale che lo incontra.
  const gag = ABSURD[room.theme.id];
  if (gag && !GAGGED.has(room.theme.id) && placeGag(gag.kind, gag.text)) {
    GAGGED.add(room.theme.id);
  }

  // Il contorno, adesso che le cose che devono esserci ci sono.
  lateSpare.forEach((kind) => place(kind));

  // All'aperto il kit si ripete e i lampioni si mettono in fila lungo l'asse
  // del cammino, uno ogni 16 m, alternati sui due lati. Nella nebbia si vede
  // prima il primo lampione, poi il secondo: e' il modo in cui un cortile lungo
  // cento metri si attraversa, e senza quella fila resterebbe un piazzale
  // vuoto con quattro oggetti in mezzo.
  // Sulla passerella il pavimento e' una L larga 3.4 m: gli arredi dei cortili
  // (alberi, siepi, lampioni in mezzo alla fascia) finirebbero nel vuoto. Qui
  // si mette solo quello che sta sul ballatoio, e in fila: i lampioni contro la
  // ringhiera come su un ponte vero, e nient'altro in mezzo ai piedi.
  const bridge = BRIDGE_OF.get(room.id);
  if (bridge) {
    const lineZ = bridge.rails.gallery.z0 - 0.85;
    for (let x = room.rect.x0 + 9; x <= room.rect.x1 - 9; x += 15) {
      put('lamp', x, lineZ);
    }
    // Panca e cartello stanno contro la facciata, non a un passo da essa: la
    // validazione vuole gli arredi da muro entro quindici centimetri dal muro,
    // ed e' una regola giusta (un mobile da parete staccato si vede).
    put('bench', room.center.x, room.rect.z0 + SIZES.bench.depth / 2, 0, null, 'n');
    put('cones', room.center.x - 7.5, room.rect.z0 + 1.1);
    put('board', room.center.x + 8.5, room.rect.z0 + SIZES.board.depth / 2, 0, null, 'n');
    return props;
  }

  if (room.outdoor) {
    (room.theme.props || []).forEach((kind) => place(kind));
    // All'aperto il kit e' corto (alberi, siepi, una panca) e senza questo ogni
    // cortile sarebbe lo stesso cortile: i due pezzi che avanzano sono l'unica
    // cosa che distingue un giardino da un piazzale quando la nebbia e' alta.
    // Due e non uno perche' gli esterni sono cinque per tema: con un pezzo solo,
    // e la ruota che cade sugli stessi resti, un arredo del calderone poteva non
    // uscire mai.
    lateSpare = spareTurn(2);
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


const BASE_PROPS = ROOMS.flatMap((room) => buildProps(room));

// ---------------------------------------------------------------- il monumento
// La statua di Grisbino, due volte il gatto vero, e' l'unica cosa del percorso
// che non e' un arredo di scena: e' un monumento a un gatto. Sta in un giardino
// zen, che e' l'unico posto del mondo dove una statua dorata non stona del
// tutto, e se il sorteggio non ha prodotto un giardino zen si ripiega su un
// altro esterno. Se non c'e' spazio per lei, non c'e': meglio nessuna statua che
// una statua dentro un muro.
export const STATUE_SCALE = 2;
const STATUE_PLAQUE = 'GRISBINO. PATRON OF THE UNFINISHED GAME.';

function statueProps() {
  const size = SIZES.statue;
  const candidates = [
    ...ROOMS.filter((room) => room.theme.id === 'zen'),
    ...ROOMS.filter((room) => room.outdoor && room.theme.id !== 'zen' && room.theme.id !== 'ponte'),
  ];
  for (const room of candidates) {
    const rect = room.rect;
    // Gli arredi gia' messi in questa stanza: il monumento non ci sale sopra.
    // Tutto quello che e' gia' a terra, non solo cio' che e' solido: il letto di
    // sabbia rastrellata non ferma nessuno, ma una statua piantata in mezzo alle
    // righe del rastrello e' un errore che si vede subito.
    const taken = BASE_PROPS
      .filter((prop) => prop.room === room.id && SIZES[prop.kind] && SIZES[prop.kind].place === 'floor')
      .map(footprint);
    const doors = DOORS.filter((door) => roomAt(door.x, door.z) === room);
    let best = null;
    for (let x = rect.x0 + 2.0; x <= rect.x1 - 2.0; x += 1.1) {
      for (let z = rect.z0 + 2.0; z <= rect.z1 - 2.0; z += 1.1) {
        const candidate = {
          room: room.id,
          kind: 'statue',
          width: size.width,
          depth: size.depth,
          height: size.height,
          color: 0xd8b23c,
          text: STATUE_PLAQUE,
          x,
          z,
          y: 0,
          yaw: Math.atan2(room.center.x - x, room.center.z - z),
          side: null,
        };
        const box = footprint(candidate);
        if (box.x0 < rect.x0 + 0.7 || box.x1 > rect.x1 - 0.7) continue;
        if (box.z0 < rect.z0 + 0.7 || box.z1 > rect.z1 - 0.7) continue;
        if (taken.some((area) => overlap(box, area, 0.5))) continue;
        if (doors.some((door) => Math.hypot(door.x - x, door.z - z) < 3.4)) continue;
        // Il posto piu' vicino al centro della stanza: un monumento si guarda
        // da lontano, non si trova in un angolo.
        const fromCentre = Math.hypot(x - room.center.x, z - room.center.z);
        if (!best || fromCentre < best.fromCentre) best = { candidate, fromCentre };
      }
    }
    if (best) return [best.candidate];
  }
  return [];
}

export const STATUE_PROPS = statueProps();

// Le porte che riportano al negozio: un battente murato e una targa, sul muro
// di fondo dell'ultima stanza di ogni braccio. Sono arredi come gli altri,
// quindi si disegnano con lo stesso codice che disegna tutto il resto.
function exitProps() {
  return EXITS.flatMap((exit) => {
    const room = ROOMS.find((item) => item.id === exit.room);
    if (!room) return [];
    const rect = room.rect;
    const x = exit.standX;
    const z = rect.z1 - 0.06;
    const yaw = Math.PI;
    return [
      {
        room: room.id,
        kind: 'door',
        x,
        z,
        yaw,
        side: exit.side,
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
        side: exit.side,
        width: 2.6,
        depth: 0.06,
        height: 0.55,
        y: Math.min(room.height - 0.4, 2.9),
        color: 0x53e8ff,
        text: exit.plate.far,
        // La targa cambia quando ci si avvicina: la scena ridisegna la texture.
        // Un cartello che dice sempre la stessa cosa non puo' smentirsi.
        plate: exit.plate,
        exit: exit.id,
      },
    ];
  });
}

// Una colonna per brano, nella stanza della sua parte. E' l'unica cosa che il
// catalogo costruisce: il numero di brani si vede come architettura prima di
// leggerlo da nessuna parte. Un singolo e' una stanza con una colonna sola; un
// album da ventiquattro brani in tre stanze e' un colonnato da otto.
//
// Le colonne non si mettono davanti a una porta ne' in mezzo al passaggio: il
// collo di bottiglia chiuso da un pilastro e' il difetto piu' facile da fare con
// una griglia, e `validateStation` lo direbbe solo a giochi fatti.
function releaseColumns() {
  const list = [];
  ROOMS.forEach((room) => {
    // Nella navata le colonne ci sono gia': sono i pilastri, e sono un'altra
    // cosa. Una colonna del catalogo in mezzo a loro sarebbe la nona.
    if (!room.release || !room.ceiling || room.corridor || room.outdoor || room.shop || room.nave) return;
    // Niente colonne nella piscina di palline ne' nella vasca: sono buchi nel
    // pavimento, e un pilastro che ci nasce dentro e' un arredo in mezzo
    // all'acqua (validateStation lo dice).
    if (room.theme.ballPit || room.basin) return;
    const size = SIZES.column;
    const mine = Math.ceil(room.release.tracks / room.release.parts);
    // Sei bastano: oltre, la stanza diventa un bosco e non si legge piu' niente.
    const count = Math.min(mine, 6);
    const { x0, x1, z0, z1 } = room.rect;
    const alongX = (x1 - x0) >= (z1 - z0);
    const span = (alongX ? (x1 - x0) : (z1 - z0)) - CELL * 2;
    if (span <= CELL * 0.5) return;
    const roomDoors = DOORS.filter((door) => door.between.includes(room.index));
    // Gli arredi gia' in stanza sono ostacoli: una colonna dentro il banco o
    // dentro un chiosco e' una sovrapposizione, e validateStation la conta.
    const mine0 = Math.hypot(size.width, size.depth) / 2 + 0.4;
    // Il contorno non ha la precedenza sulla colonna. Una colonna e' il catalogo
    // (una per brano, e la fila si legge attraversando la stanza); un pacco di
    // sedie e' contorno. Quando il calderone degli arredi e' cresciuto, queste
    // righe hanno cominciato a trovare il posto occupato e a rinunciare: le
    // stanze con una colonna sono scese da trenta a venticinque. Adesso, se sul
    // punto buono c'e' solo roba del calderone, quella si toglie e la colonna
    // entra; se c'e' un mobile del tema, la colonna lascia perdere.
    const spareKinds = new Set(ROOMS.flatMap((entry) => entry.theme.extra || []));
    // Cosa puo' spostare una colonna: il contorno, e anche i mobili del tema che
    // non sono un posto dove sedersi e non occupano una stanza intera. Una panca
    // no: e' un posto, e i posti sono gia' pochi. Il banco di un ufficio si'.
    const movable = (kind) => spareKinds.has(kind)
      || (SIT.eye[kind] === undefined && !(SIZES[kind] && (SIZES[kind].big || SIZES[kind].inPit)));
    const clashAt = (x, z) => BASE_PROPS.filter((other) => other.room === room.id
      && Math.hypot(other.x - x, other.z - z) < Math.hypot(other.width, other.depth) / 2 + mine0);
    // Le posizioni non sono piu' quelle di una formula (i-esimo su count): in una
    // stanza stretta il passo regolare metteva una colonna addosso a una porta o
    // al centro della stanza, e quella colonna spariva. Nei bracci larghi non si
    // vedeva — su quarantatre stanze grandi, diciassette avevano una colonna e
    // le altre no, senza una ragione leggibile. Adesso si prova una griglia
    // fitta di punti sulla linea lunga della stanza e si tengono i primi
    // `count` che passano: la fila resta una fila, ma si adatta alla stanza.
    const spots = [];
    for (let t = 0.1; t <= 0.9; t += 0.05) spots.push(t);
    for (const t of spots) {
      if (list.filter((prop) => prop.room === room.id && prop.kind === 'column').length >= count) break;
      const x = alongX ? x0 + CELL + t * span : room.center.x;
      const z = alongX ? room.center.z : z0 + CELL + t * span;
      if (roomDoors.some((door) => Math.hypot(door.x - x, door.z - z) < CELL * 1.5)) continue;
      if (Math.hypot(room.center.x - x, room.center.z - z) < CELL * 0.8) continue;
      const clash = clashAt(x, z);
      if (clash.some((other) => !movable(other.kind))) continue;
      clash.forEach((other) => {
        const at = BASE_PROPS.indexOf(other);
        if (at >= 0) BASE_PROPS.splice(at, 1);
      });
      // Due colonne a mezzo metro l'una dall'altra sarebbero un muro: si tiene
      // almeno una campata libera fra una e la successiva.
      if (list.some((prop) => prop.room === room.id && prop.kind === 'column'
        && Math.hypot(prop.x - x, prop.z - z) < CELL * 1.2)) continue;
      list.push({
        room: room.id,
        kind: 'column',
        width: size.width,
        depth: size.depth,
        height: Math.min(size.height, room.height - 0.3),
        color: room.theme.light,
        text: null,
        y: 0,
        side: null,
        model: null,
        x,
        z,
        yaw: 0,
      });
    }
  });
  return list;
}

export const RELEASE_PROPS = releaseColumns();

// La copertina appesa: in ogni stanza di una release, la busta del disco sul
// muro. E' la cosa che rende la discografia una mappa invece di un'etichetta —
// prima il disco era il nome della stanza, e il nome lo diceva solo la HUD;
// adesso e' un oggetto che si vede appeso, e due stanze dello stesso album
// hanno la stessa busta.
//
// Il muro lo sceglie `wallSlot`, lo stesso che appende le insegne e le vetrine,
// quindi la busta finisce dove finirebbe un quadro: al centro di un tratto
// libero, non davanti a una porta. Quello che c'e' gia' in stanza e' un
// ostacolo: una busta sopra una scaffalatura e' una sovrapposizione, e
// `validateStation` la conta.
function releaseSleeves() {
  const list = [];
  const size = SIZES.sleeve;
  ROOMS.forEach((room) => {
    if (!room.release || !room.ceiling || room.corridor || room.outdoor || room.shop) return;
    // In una stanza bassa la busta non ci sta: meglio nessuna copertina che una
    // copertina tagliata dal soffitto.
    if (size.y + size.height > room.height - 0.1) return;
    const taken = [...BASE_PROPS, ...RELEASE_PROPS]
      .filter((prop) => prop.room === room.id)
      .map((prop) => footprint(prop));
    const runs = wallRuns(room).filter((run) => runSpan(run).to - runSpan(run).from > 2.2);
    const fractions = [0.5, 0.25, 0.75, 0.4, 0.6, 0.12, 0.88];
    for (const t of fractions) {
      for (const run of runs) {
        const slot = wallSlot(run, t, boreOf('sleeve'));
        if (!slot) continue;
        const candidate = {
          room: room.id,
          kind: 'sleeve',
          width: size.width,
          depth: size.depth,
          height: size.height,
          color: room.theme.light,
          text: room.release.title,
          year: room.release.year,
          // L'indice della release: e' quello che il giocatore "prende" premendo
          // INVIO davanti alla busta, ed e' la chiave della casella sul muro del
          // negozio. Senza, la busta sarebbe solo un quadro.
          release: room.release.index,
          // La copertina vera: quella dell'm3u (`#EXTIMG`), ma servita da qui.
          // Il file locale esiste perche' tommascroce.it non manda il permesso
          // CORS che serve a WebGL; se un giorno manca, `localCover` torna null e
          // si ripiega sull'URL remoto, che a quel punto fallira' e lascera' la
          // busta dipinta. Una copertina non e' mai una dipendenza.
          cover: localCover(room.release.cover) || room.release.cover,
          // La parte serve al disegno solo per la numerazione nell'angolo: la
          // copertina e' la stessa in tutte le stanze dello stesso disco.
          part: room.release.part,
          parts: room.release.parts,
          y: size.y,
          side: slot.side,
          model: null,
          x: slot.x,
          z: slot.z,
          yaw: slot.yaw,
        };
        if (taken.some((box) => overlap(box, footprint(candidate), 0.06))) continue;
        list.push(candidate);
        return;
      }
    }
  });
  return list;
}

export const SLEEVE_PROPS = releaseSleeves();

// Il giardino: si riempie, non si decora. La regola che tiene insieme tutto e'
// che il centro della fascia resta libero -- e' la strada, e ci si cammina -- e
// il resto si semina con un caso fisso, cosi' lo stesso giardino e' lo stesso
// ogni volta che si torna.
//
// Le densita' sono contate in metri, non in "qualche oggetto": un ciuffo ogni
// metro e mezzo, un muschio ogni tre, un sasso ogni cinque, un bambu' ogni
// dodici, una lanterna ogni ventiquattro. Un giardino di cento metri ha
// sessanta ciuffi, trenta cuscinetti di muschio, venti sassi e un filare di
// pietre d'inciampo: e' quello che serve perche' non sembri vuoto.
export const GARDEN_PROPS = (() => {
  const list = [];
  const rng = mulberry32(LAYOUT_SEED ^ 0x51ed270b);
  // La griglia di occupazione: nessun arredo del giardino puo' finire dove ce
  // n'e' gia' uno, ne' sopra un arredo del tema (che e' gia' stato posato) ne'
  // addosso a un altro del giardino. Si tiene il raggio di ingombro, non il
  // rettangolo: e' piu' severo, e a un giardino serve spazio fra le cose.
  const taken = new Map();
  const radiusOf = (prop) => Math.hypot(prop.width || 1, prop.depth || 1) / 2;
  const claim = (roomId, prop) => {
    if (!taken.has(roomId)) {
      taken.set(roomId, BASE_PROPS.filter((other) => other.room === roomId)
        .map((other) => ({ x: other.x, z: other.z, r: radiusOf(other) })));
    }
    taken.get(roomId).push({ x: prop.x, z: prop.z, r: radiusOf(prop) });
  };
  const free = (roomId, x, z, r) => {
    if (!taken.has(roomId)) {
      taken.set(roomId, BASE_PROPS.filter((other) => other.room === roomId)
        .map((other) => ({ x: other.x, z: other.z, r: radiusOf(other) })));
    }
    return taken.get(roomId).every((other) => Math.hypot(other.x - x, other.z - z) > other.r + r + 0.2);
  };
  const put = (room, kind, x, z, yaw = 0, text = null) => {
    const size = SIZES[kind];
    if (!size) return;
    const r = Math.hypot(size.width, size.depth) / 2;
    // Il sentiero si tiene libero: le pietre sono piatte e possono stare in
    // mezzeria, tutto il resto no.
    if (kind !== 'stepStone' && Math.abs(z - room.center.z) < 2.4) return;
    if (!free(room.id, x, z, r)) return;
    list.push({
      room: room.id,
      kind,
      width: size.width,
      depth: size.depth,
      height: Math.min(size.height, room.height - 0.2),
      color: room.theme.light,
      text,
      y: 0,
      side: null,
      model: size.model || null,
      x,
      z,
      yaw,
    });
    claim(room.id, list[list.length - 1]);
  };
  ROOMS.forEach((room) => {
    if (room.theme.label !== 'ZEN GARDEN' || !room.outdoor) return;
    const { x0, x1, z0, z1 } = room.rect;
    const middle = room.center.z;
    const half = (z1 - z0) / 2;
    // La strada: niente sopra questa fascia, tranne le pietre, che sono piatte.
    const clear = 2.6;
    // `side(u)` distribuisce nei due lati: u=0 e u=1 sono i bordi della fascia,
    // u=0.5 e' il filo del sentiero. Cosi' una successione di u casuali riempie
    // tutta la profondita' senza mai finire nel muro.
    // Il margine tiene conto dell'ingombro: la vasca rastrellata e' profonda
    // 4,5 m, e un arredo che sborda dalla fascia e' un arredo dentro un muro
    // (validateStation lo conta una volta per ogni angolo).
    const deep = Math.max(0.4, half - clear - 2.6);
    const side = (u) => {
      const sign = u < 0.5 ? -1 : 1;
      const out = (u < 0.5 ? 0.5 - u : u - 0.5) * 2;
      return middle + sign * (clear + out * deep);
    };
    for (let x = x0 + 3; x <= x1 - 3; x += 2.4) {
      put(room, 'stepStone', x + (rng() - 0.5) * 0.4, middle + (rng() - 0.5) * 0.5, rng() * Math.PI);
    }
    // Le densita' sono state misurate: un ciuffo ogni tre metri costava diecimila
    // mesh in cinque giardini, e a quel punto il giardino e' bello e il gioco non
    // si muove. Queste sono le densita' che stanno in piedi sul Mac del 2015.
    for (let x = x0 + 4; x <= x1 - 4; x += 9.5) {
      put(room, 'reedTuft', x + (rng() - 0.5) * 1.5, side(rng()), rng() * Math.PI);
    }
    for (let x = x0 + 5; x <= x1 - 5; x += 15) {
      put(room, 'mossBed', x + (rng() - 0.5) * 1.4, side(rng() * 0.9), rng() * Math.PI);
    }
    for (let x = x0 + 6; x <= x1 - 6; x += 23) {
      put(room, 'pebbles', x + (rng() - 0.5) * 1.2, side(0.1 + rng() * 0.8), rng() * Math.PI);
      if (rng() > 0.35) put(room, 'stone', x + (rng() - 0.5) * 2, side(0.2 + rng() * 0.7), rng() * Math.PI);
    }
    for (let x = x0 + 8; x <= x1 - 8; x += 26) {
      put(room, 'bamboo', x + (rng() - 0.5) * 1.6, side(0.15 + rng() * 0.8), rng() * Math.PI);
    }
    // Le vasche di sabbia rastrellata: due per giardino, larghe, sui lati.
    for (let x = x0 + 12; x <= x1 - 10; x += 26) {
      // La vasca si appoggia al bordo, non al sentiero: e' larga 4,5 m e
      // misurata dalla fascia deve starci dentro per intero.
      // Sempre dritta: ruotata di novanta gradi i suoi 6,5 m corrono lungo la
      // profondita' della fascia, e ci stanno solo nei cortili piu' larghi.
      // Il suo bordo interno cade subito fuori dal sentiero, il resto al muro:
      // serve una fascia profonda almeno 15 m, e nelle altre il giardino vive
      // senza vasca invece di avere una vasca dentro il muro.
      if (half >= 7.4) put(room, 'rakedBed', x, middle + (rng() > 0.5 ? 1 : -1) * (clear + 2.25));
    }
    for (let x = x0 + 16; x <= x1 - 10; x += 30) {
      put(room, 'lantern', x, side(0.08), 0);
      // La siepe corre lungo la profondita' del giardino: con il centro a 1,6 m
      // dal muro i suoi 3,6 m entravano di venti centimetri nella parete, e si
      // vedeva una siepe tagliata a meta'. Due metri di distanza, e ci sta.
      put(room, 'hedge', x + 3, middle + (rng() > 0.5 ? 1 : -1) * (half - 2.05), Math.PI / 2);
      put(room, 'tree', x + 1.5, middle + (rng() > 0.5 ? 1 : -1) * (half - 1.9), rng() * Math.PI);
    }
    // Lo steccato solo dove serve un bordo: due tratti, non un filare continuo.
    [0.25, 0.75].forEach((at) => {
      const x = x0 + (x1 - x0) * at;
      put(room, 'gardenFence', x, z0 + 0.6);
      put(room, 'gardenFence', x, z1 - 0.6);
    });
  });
  return list;
})();

// Il piazzamento del giardino gira quando `RELEASE_PROPS` e `STATUE_PROPS` non
// esistono ancora, quindi non puo' vederli. Invece di riordinare il file (e
// rompere l'ordine in cui i dischi si scelgono) si toglie a valle: se un arredo
// del giardino e' finito addosso a una lampada o a una statua, vince l'arredo,
// perche' quello racconta il disco e il ciuffo d'erba no.
const baseLate = BASE_PROPS.filter((prop) => prop.kind === 'lamp');
const gardenProps = GARDEN_PROPS.filter((garden) => {
  const a = SIZES[garden.kind];
  return [...baseLate, ...RELEASE_PROPS, ...exitProps(), ...STATUE_PROPS].every((other) => {
    if (other.room !== garden.room) return true;
    const b = SIZES[other.kind] || { width: 0.6, depth: 0.6 };
    // Rettangoli, non cerchi: il validatore guarda gli ingombri veri, e un
    // cuscino di muschio largo 2,6 m sfiora la lampada con l'angolo anche
    // quando i due centri sono a distanza di sicurezza.
    return Math.abs(other.x - garden.x) > (a.width + b.width) / 2 + 0.3
      || Math.abs(other.z - garden.z) > (a.depth + b.depth) / 2 + 0.3;
  });
});

// Il giardino si pianta a mano con dei cicli — un ciuffo ogni tre metri, un
// sasso ogni ventitre — e due cicli possono finire addosso allo stesso angolo:
// i sassi dentro il bambu', i ciuffi dentro il muschio. Il validatore lo vede e
// la pianta non passa. Invece di fidarsi dell'ordine dei cicli, i pezzi del
// giardino si scartano fra loro: vince il primo piantato, e siccome l'elenco
// mette il giardino per ultimo non puo' mai scartare un disco.
const keepsClear = (props) => props.filter((prop, index) => {
  const mine = footprint(prop);
  for (let earlier = 0; earlier < index; earlier += 1) {
    const other = props[earlier];
    if (other.room !== prop.room) continue;
    // Uno appeso sopra l'altro non e' una sovrapposizione: la targa sta sopra
    // il battente, e va bene cosi'.
    if (Math.abs((other.y || 0) - (prop.y || 0)) > 0.3) continue;
    if (overlap(mine, footprint(other), 0.05)) return false;
  }
  return true;
});

// La cassa aperta sotto il muro dei dischi. Non e' fra gli arredi del tema
// perche' non deve capitare dove capita: sta li', a due metri dallo spawn, sotto
// le cinquantanove copertine, e dice in un colpo d'occhio da dove vengono.
const SHOP_CRATE = (() => {
  const shop = ROOMS.find((room) => room.shop);
  if (!shop) return [];
  const size = SIZES.crateOpen;
  return [{
    room: shop.id,
    kind: 'crateOpen',
    width: size.width,
    depth: size.depth,
    height: size.height,
    x: shop.rect.x0 + 3.6,
    z: shop.rect.z0 + 0.95,
    yaw: 0,
    y: 0,
    text: null,
    side: null,
    model: null,
  }];
})();

export const PROPS = [
  ...BASE_PROPS, ...SHOP_CRATE, ...RELEASE_PROPS, ...SLEEVE_PROPS, ...exitProps(),
  ...STATUE_PROPS, ...keepsClear(gardenProps),
];

export const SOLIDS = [
  ...DOOR_CHEEKS.map((cheek) => ({ ...cheek, kind: 'spalla' })),
  // Le ringhiere della passerella: fermano il passo sul bordo del vuoto. Sono
  // l'unico solido del mondo che non ha un arredo dietro: senza, si scende nel
  // pozzo e il gioco non ha piu' un pavimento sotto.
  ...BRIDGE_RAILS.map((rail) => ({ ...rail })),
  // `loose` esclude: un arredo che la fisica puo' spostare non ha un posto
  // fisso da difendere, e lasciarlo qui vorrebbe dire una collisione che mente
  // appena l'oggetto si muove di un metro.
  ...PROPS.filter((prop) => SIZES[prop.kind] && SIZES[prop.kind].solid && !SIZES[prop.kind].loose)
    .map((prop) => ({ ...footprint(prop), kind: prop.kind })),
  ...ROOMS.filter((room) => room.basin)
    .map((room) => ({ x0: room.basin.x0, x1: room.basin.x1, z0: room.basin.z0, z1: room.basin.z1, kind: 'vasca' })),
];

// Gli arredi che si possono spostare: ingombro, massa e stanza, quello che serve
// a costruire un corpo rigido. Sono pochi di proposito (una ventina in tutta la
// stazione): un mondo dove si sposta tutto e' un mondo dove niente ha un posto,
// e questi sono gli oggetti che in un posto del genere ci stanno per sbaglio.
export const LOOSE = PROPS
  .map((prop, index) => ({ prop, index }))
  .filter(({ prop }) => SIZES[prop.kind] && SIZES[prop.kind].loose)
  .map(({ prop, index }) => ({
    id: `p${index}`,
    kind: prop.kind,
    room: prop.room,
    x: prop.x,
    y: prop.y,
    z: prop.z,
    yaw: prop.yaw || 0,
    width: prop.width,
    depth: prop.depth,
    height: prop.height,
    mass: SIZES[prop.kind].loose,
  }));


// Battiscopa: un filo di 18 cm lungo ogni parete di ogni stanza. Sembra un
// dettaglio e invece e' quello che fa leggere la scala: senza, una parete da
// sette metri e' solo un muro grigio.
export const SKIRTS = ROOMS.filter((room) => !room.outdoor).flatMap((room) => {
  const spots = sideSpots(room);
  return ['n', 's', 'w', 'e'].flatMap((side) => (spots[side] || [])
    // Dove il canale passa sotto il muro non c'e' parete, quindi nemmeno il
    // battiscopa: restava un filo di 18 cm appeso sopra l'acqua.
    .filter((spot) => !CANAL_CELLS.has(`${spot.cx},${spot.cy}`))
    .map((spot) => {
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
// Gli ingombri in una griglia di celle: senza, ogni punto interrogato — il
// passo del giocatore, i centosessantamila della validazione a piedi — scorre
// duemila rettangoli. Con l'indice si guardano le nove celle intorno al corpo.
// L'indice si costruisce una volta sola: i solidi non si muovono (quelli che si
// spostano sono in LOOSE, e li' ci pensa la fisica).
let solidCells = null;
function solidIndex() {
  if (solidCells) return solidCells;
  const index = new Map();
  SOLIDS.forEach((solid) => {
    const cx0 = Math.floor(solid.x0 / CELL);
    const cx1 = Math.floor(solid.x1 / CELL);
    const cy0 = Math.floor(solid.z0 / CELL);
    const cy1 = Math.floor(solid.z1 / CELL);
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        const key = `${cx},${cy}`;
        const bucket = index.get(key);
        if (bucket) bucket.push(solid);
        else index.set(key, [solid]);
      }
    }
  });
  solidCells = index;
  return index;
}

// Costruito durante il caricamento e non alla prima domanda: la prima domanda e'
// il primo passo del giocatore, e non e' il momento di ordinare duemila
// rettangoli.
solidIndex();

export function pointFree(x, z, radius = RADIUS) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  // Fuori dalla griglia c'e' la riva: una regola sola per tutto il mondo, cosi'
  // il passo non cambia attraversando la porta, e non c'e' nessun punto in cui
  // una collisione dice si' e l'altra dice no.
  const inGrid = x > 0 && z > 0 && x < gridW * CELL && z < gridH * CELL;
  if (!inGrid) return shoreFree(x, z, radius);
  // Le celle fuori dalla griglia non sono muri: a sud c'e' la sabbia. Il ciclo
  // si ferma al bordo, e il pezzo di corpo che sporge lo valuta la riva.
  const minX = Math.max(0, Math.floor((x - radius) / CELL));
  const maxX = Math.min(gridW - 1, Math.floor((x + radius) / CELL));
  const minZ = Math.max(0, Math.floor((z - radius) / CELL));
  const maxZ = Math.min(gridH - 1, Math.floor((z + radius) / CELL));
  if (z + radius > gridH * CELL && !shoreFree(x, z, radius)) return false;
  if (z - radius < 0 || x - radius < 0 || x + radius > gridW * CELL) return false;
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
  const index = solidIndex();
  const cell0x = Math.floor(minX);
  const cell1x = Math.floor(maxX);
  const cell0z = Math.floor(minZ);
  const cell1z = Math.floor(maxZ);
  for (let cy = cell0z; cy <= cell1z; cy += 1) {
    for (let cx = cell0x; cx <= cell1x; cx += 1) {
      const bucket = index.get(`${cx},${cy}`);
      if (!bucket) continue;
      for (const solid of bucket) {
        const nearX = Math.min(Math.max(x, solid.x0), solid.x1);
        const nearZ = Math.min(Math.max(z, solid.z0), solid.z1);
        const dx = x - nearX;
        const dz = z - nearZ;
        if (dx * dx + dz * dz < radius * radius) return false;
      }
    }
  }
  return true;
}

// ------------------------------------------------------------ il muro dei dischi
// La collezione ha una forma. Sul muro di fondo del negozio, quello che si vede
// entrando, ci sono sessanta caselle: una per disco, tutte vuote finche' il disco
// non lo trovi. Non e' un contatore nell'angolo dello schermo, e' una parete che
// si riempie — la differenza fra un numero che sale e un posto che cambia.
//
// Le caselle stanno sotto l'insegna (che e' appesa a 2,1 m) e a destra non
// arrivano al centro del muro, perche' li' ci sara' sempre l'insegna. Tre file da
// venti, passo 29 cm e copertina 25: da vicino sono miniature, da lontano sono un
// mosaico, ed e' cosi' che un muro di dischi si guarda.
export const COLLECTION = (() => {
  const shop = ROOMS.find((room) => room.shop);
  const columns = 20;
  const rows = 3;
  const pitch = 0.29;
  const slot = 0.25;
  const width = columns * pitch;
  const height = rows * pitch;
  const x0 = shop.rect.x0 + 0.6;
  const y1 = 2.02;
  const y0 = y1 - height;
  const z = shop.rect.z0 + 0.05;
  const slots = RECORDS.map((record, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return {
      index,
      title: record.title,
      // Il file in casa, come per la busta appesa: la parete e la stanza mostrano
      // la stessa copertina, e se un file manca la casella resta vuota invece di
      // mostrare un quadrato nero.
      cover: localCover(record.cover) || record.cover,
      x: x0 + (column + 0.5) * pitch,
      // La prima fila e' quella in alto: si legge come una scaffalatura, non
      // come un elenco che parte dal basso.
      y: y0 + height - (row + 0.5) * pitch,
      z,
      yaw: 0,
    };
  });
  return {
    room: shop.id, x0, x1: x0 + width, y0, y1, z, columns, rows, pitch, slot, slots,
  };
})();

// ----------------------------------------------------------------------- luci
// ------------------------------------------------------------ il carattere della luce
// Centosettanta stanze illuminate allo stesso modo sono un corridoio disegnato:
// la lampadina appesa al centro dice "interno", e dopo la terza stanza non dice
// piu' niente. Tre caratteri bastano a rompere la fila, e sono tre cose che
// esistono davvero in un posto chiuso di notte:
//
// - `bulb`: la lampada appesa, quella di sempre, con il suo cono stretto;
// - `sky`: un lucernario. Nessun apparecchio: il quadrato chiaro sul soffitto, la
//   pozza sul pavimento, e la stanza illuminata dall'alto invece che dal mezzo;
// - `crack`: uno spiraglio. Nessun apparecchio: una riga di luce alla base di una
//   parete, e il resto della stanza al buio, cosi' si vede dove si sta andando
//   solo quando ci si arriva.
//
// La scelta e' deterministica (l'hash dell'id della stanza), perche' la mappa
// deve essere la stessa a ogni partita: la seconda volta che si passa di li' la
// stanza deve essere quella di prima, altrimenti non e' un posto, e' un dado.
export const LIGHT_MOODS = ['bulb', 'sky', 'crack'];

export function lightMoodFor(room) {
  if (room.outdoor) return 'sky';
  // Il negozio e' la prima stanza e la sua luce e' quella che si impara; i
  // salotti hanno gia' le tende che li distinguono; la cattedrale ha le vetrate,
  // quindi la luce dal cielo e' l'unica che non la traveste.
  if (room.theme.id === 'shop' || room.theme.id === 'ascolto') return 'bulb';
  if (room.theme.curtain) return 'bulb';
  if (room.theme.id === 'cattedrale') return 'sky';
  let hash = 0;
  for (let index = 0; index < room.id.length; index += 1) hash = (hash * 31 + room.id.charCodeAt(index)) % 1009;
  const roll = hash % 11;
  if (roll === 0) return 'sky';
  if (roll === 1) return 'crack';
  return 'bulb';
}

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
    // Sulla passerella la luce non si alterna sui due lati: un lato e' il
    // vuoto, e una lampada appesa al niente si vede. Resta sul ballatoio.
    const line = BRIDGE_OF.get(room.id) ? room.rect.z0 + 1.7 : null;
    return Array.from({ length: count }, (_, index) => ({
      x: room.rect.x0 + step * (index + 0.5),
      z: line ?? (index % 2 === 0 ? room.rect.z0 + (room.rect.z1 - room.rect.z0) * 0.32 : room.rect.z0 + (room.rect.z1 - room.rect.z0) * 0.68),
      y: line === null ? 4.6 : 3.9,
      ceil: null,
      outdoor: true,
      color: room.theme.light,
      intensity: room.theme.intensity,
      distance: room.theme.distance,
      room: room.id,
      mood: 'sky',
      outdoor: true,
    }));
  }
  // In una stanza alta la stessa lampada illumina meno: si compensa con
  // l'altezza, altrimenti i soffitti da sei metri restano neri in cima.
  const lift = Math.max(0, room.height - 3.2);
  const mood = lightMoodFor(room);
  // Il lucernario e' piu' alto e piu' largo della lampada: una stanza illuminata
  // dall'alto ha il centro chiaro e gli angoli che si perdono, che e' esattamente
  // il contrario di una lampadina appesa a tre metri.
  // Il lucernario non e' una lampada piu' forte: e' luce di cielo, quindi fredda
  // e larga, e non deve schiarire i muri piu' di prima — quello che cambia e'
  // dove sta la luce, non quanta ce n'e'. Con la tinta calda del tema la stanza
  // veniva fuori come una scatola illuminata da sotto, che e' il contrario.
  const base = mood === 'sky'
    ? {
      y: room.height - 0.05,
      ceil: room.height,
      color: 0xbdd2ff,
      intensity: room.theme.intensity * (1 + lift * 0.24) * 0.8,
      distance: (room.theme.distance + lift * 1.7) * 1.15,
      room: room.id,
      mood,
    }
    : mood === 'crack'
      // Lo spiraglio sta in basso, contro il muro, e non arriva lontano: la
      // stanza e' buia e la riga di luce e' l'unica cosa che si vede.
      ? {
        y: 0.25,
        ceil: room.height,
        color: room.theme.light,
        intensity: room.theme.intensity * 0.35,
        distance: Math.min(5, room.theme.distance * 0.4),
        room: room.id,
        mood,
      }
      : {
        y: room.height - 0.32,
        ceil: room.height,
        color: room.theme.light,
        intensity: room.theme.intensity * (1 + lift * 0.24),
        distance: room.theme.distance + lift * 1.7,
        room: room.id,
        mood,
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

  // Le uscite: una per braccio, sul fondo dell'ultima stanza, con davanti un
  // punto calpestabile. Due sono murate e riportano dentro; quella del braccio
  // di mezzo e' aperta, perche' da li' si esce davvero. E nessun braccio senza
  // porta: un braccio che non si chiude e' un vicolo cieco.
  if (EXITS.length !== ARMS) problems.push(`uscite: ${EXITS.length} per ${ARMS} bracci`);
  EXITS.forEach((exit) => {
    const tag = `uscita ${exit.id}`;
    const open = isOpenCell(exit.cell.x, exit.cell.y);
    if (exit.target === 'shore' && !open) problems.push(`${tag}: la porta sul mare e murata`);
    if (exit.target !== 'shore' && open) problems.push(`${tag}: la porta e aperta`);
    if (!isOpenCell(exit.cell.x + exit.n.x, exit.cell.y + exit.n.z)) problems.push(`${tag}: davanti non c e una cella aperta`);
    if (!pointFree(exit.standX, exit.standZ)) problems.push(`${tag}: davanti non ci si sta in piedi`);
    const armRooms = ROOMS.filter((room) => room.arm === exit.arm);
    const furthest = armRooms.reduce((best, room) => (room.leg > best.leg ? room : best), armRooms[0]);
    if (!furthest || exit.room !== furthest.id) problems.push(`${tag}: non e nell ultima stanza del braccio (${exit.room} / ${furthest && furthest.id})`);
    // La porta e' l'unica cosa murata del braccio: intorno deve restare un muro,
    // altrimenti si esce dal mondo invece di tornare al negozio.
    if (exit.cell.x <= 0 || exit.cell.x >= gridW - 1) problems.push(`${tag}: la porta e sul bordo della griglia`);
  });

  // Il passaggio e la riva: dal fondo della stanza all'acqua si deve poter
  // camminare senza salti, la sabbia deve cominciare dove finisce la griglia, e
  // l'acqua deve fermare il passo. Sono le quattro cose che rendono la spiaggia
  // un posto invece di un fondale.
  SHORE_PASSAGE.forEach((cell) => {
    if (!isOpenCell(cell.x, cell.y)) problems.push(`passaggio ${cell.x},${cell.y} chiuso`);
  });
  if (Math.abs(SHORE.sand.z0 - gridH * CELL) > 1e-6) problems.push('la sabbia non comincia dalla facciata');
  if (!pointFree(SHORE.doorway.out.x, SHORE.doorway.out.z)) problems.push('passata la porta sul mare non ci si sta');
  if (!pointFree(SHORE.doorway.inside.x, SHORE.doorway.inside.z)) problems.push('dal mare non si rientra');
  if (!pointFree(SHORE.doorway.x, SHORE.waterline - 1.2)) problems.push('la battigia non e calpestabile');
  if (pointFree(SHORE.doorway.x, SHORE.waterline + 1)) problems.push('si cammina sull acqua');
  if (pointFree(SHORE.sand.x0 - 1, SHORE.sand.z0 + 10)) problems.push('si esce dal bordo ovest della sabbia');
  if (pointFree(SHORE.sand.x1 + 1, SHORE.sand.z0 + 10)) problems.push('si esce dal bordo est della sabbia');
  SHORE.props.forEach((prop) => {
    if (prop.x0 < SHORE.sand.x0 || prop.x1 > SHORE.sand.x1) problems.push(`sulla sabbia ${prop.kind} esce di lato`);
    if (prop.z1 > SHORE.waterline) problems.push(`sulla sabbia ${prop.kind} sta nell acqua`);
  });
  SHORE.solids.forEach((prop) => {
    const cx = (prop.x0 + prop.x1) / 2;
    const cz = (prop.z0 + prop.z1) / 2;
    if (pointFree(cx, cz)) problems.push(`sulla sabbia si passa dentro ${prop.kind}`);
  });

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
    if (Math.hypot(prop.x - SPAWN.x, prop.z - SPAWN.z) < 1.0) problems.push(`arredo ${prop.kind} sulla partenza`);
    // Il battente e la targa della porta sono davanti alla porta per definizione.
    EXITS.forEach((exit) => {
      const isExitProp = (prop.kind === 'door' || prop.kind === 'sign') && prop.room === exit.room;
      if (isExitProp) return;
      if (Math.hypot(prop.x - exit.standX, prop.z - exit.standZ) < 1.0) problems.push(`arredo ${prop.kind} davanti all uscita ${exit.id}`);
    });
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
    if (room.basin && !room.basin.canal
      && (room.basin.x1 - room.basin.x0 < 4 || room.basin.z1 - room.basin.z0 < 3)) problems.push(`${room.id}: vasca troppo piccola`);
  });

  // Il canale: almeno due stanze, i due lati calpestabili, nessuna porta che
  // dà dentro l'acqua. Sono le tre cose che rendono una piscina attraversabile
  // invece di un muro liquido.
  if (!CANALS.length) problems.push('nessun canale');
  CANALS.forEach((canal) => {
    if (canal.rooms.length < 2) problems.push(`canale ${canal.id}: una stanza sola`);
    const depth = canal.z1 - canal.z0;
    if (depth < 2.8) problems.push(`canale ${canal.id}: largo ${depth.toFixed(1)} m`);
    canal.rooms.forEach((id) => {
      const room = ROOM_BY_ID.get(id);
      const north = canal.z0 - room.rect.z0;
      const south = room.rect.z1 - canal.z1;
      // Un lato puo' essere zero: l'acqua puo' costeggiare il muro. Quello che
      // non puo' mancare e' il lato su cui stanno le porte, altrimenti la stanza
      // diventa un vicolo cieco.
      if (Math.max(north, south) < 1.5) problems.push(`${room.id}: canale a filo del muro`);
    });
    DOORS.forEach((door) => {
      if (door.axis !== 'x') return;
      const west = roomAt(door.x - CELL, door.z);
      const east = roomAt(door.x + CELL, door.z);
      const near = [west, east].filter(Boolean).some((room) => canal.rooms.includes(room.id));
      if (!near) return;
      if (door.z > canal.z0 - 0.6 && door.z < canal.z1 + 0.6) problems.push(`canale ${canal.id}: una porta dà dentro l'acqua`);
    });
  });

  // La piscina di palline: c'e', e' una zona, e chi ci sta dentro e' un arredo
  // che deve starci. Una panca in mezzo alle palline sarebbe il primo segno che
  // la zona e' solo un numero.
  if (!ZONES.length) problems.push('nessuna piscina di palline');
  ZONES.forEach((zone) => {
    const room = ROOM_BY_ID.get(zone.room);
    if (!room || !room.ballPit) problems.push(`zona ${zone.room}: stanza senza piscina di palline`);
    if (!(zone.speed > 0.1 && zone.speed < 1)) problems.push(`zona ${zone.room}: velocita' ${zone.speed}`);
    const inside = PROPS.filter((prop) => prop.room === zone.room);
    inside.forEach((prop) => {
      const size = SIZES[prop.kind];
      if (!size || size.place !== 'floor') return;
      const box = footprint(prop);
      const overlaps = overlap(box, zone, 0.1);
      if (overlaps && !size.inPit) problems.push(`arredo ${prop.kind} dentro la piscina di palline`);
      if (!overlaps && size.inPit) problems.push(`arredo ${prop.kind} fuori dalla piscina di palline`);
    });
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
    if (room.cells.x1 - room.cells.x0 + 1 !== LAYOUT.width) problems.push(`${room.id}: cortile largo ${room.cells.x1 - room.cells.x0 + 1} celle, non tutto il braccio`);
  });
  if (LOW_WALLS.length < 4) problems.push(`parapetti: ${LOW_WALLS.length}`);
  // Le stanze all'aperto non devono mai essere l'ultima di un braccio: la porta
  // chiusa sta su un muro, non su un parapetto.
  LAYOUT.arms.forEach((arm) => {
    const rooms = ROOMS.filter((room) => room.arm === arm.index);
    const last = rooms.reduce((best, room) => (room.leg > best.leg ? room : best), rooms[0]);
    if (last && last.outdoor) problems.push(`braccio ${arm.index}: la porta chiusa finirebbe all aperto`);
  });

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

  // La passerella: il ballatoio e' la sola parte calpestabile, il resto e' un
  // pozzo, e quello che sta in mezzo al pozzo e' un arredo sospeso sul niente.
  // Si controlla qui perche' e' l'unico posto dove "dentro la stanza" non vuol
  // dire "in piedi su qualcosa".
  BRIDGES.forEach((bridge) => {
    const onDeck = (x, z) => bridge.legs.some((leg) => x >= leg.x0 && x <= leg.x1 && z >= leg.z0 && z <= leg.z1);
    if (bridge.void.x1 - bridge.void.x0 < 3) problems.push(`${bridge.id}: pozzo largo ${(bridge.void.x1 - bridge.void.x0).toFixed(1)} m`);
    if (bridge.void.z1 - bridge.void.z0 < 3) problems.push(`${bridge.id}: pozzo profondo ${(bridge.void.z1 - bridge.void.z0).toFixed(1)} m`);
    PROPS.filter((prop) => prop.room === bridge.id).forEach((prop) => {
      if (!onDeck(prop.x, prop.z)) problems.push(`arredo ${prop.kind} sospeso sul vuoto in ${bridge.id}`);
    });
    // Le due ringhiere devono chiudere il pozzo: una ringhiera corta lascia un
    // varco e il gioco perde il pavimento da quella parte.
    const gallery = bridge.rails.gallery;
    const crossing = bridge.rails.crossing;
    if (gallery.x1 - gallery.x0 < bridge.void.x1 - bridge.void.x0 - 0.1) problems.push(`${bridge.id}: ballatoio scoperto`);
    if (crossing.z1 - crossing.z0 < bridge.void.z1 - bridge.void.z0 - 0.1) problems.push(`${bridge.id}: attraversamento scoperto`);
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

  // Raggiungibilita' vera, con gli ingombri: una griglia, non le celle,
  // altrimenti i mobili non contano.
  //
  // Due reticoli, non uno. Il primo e' da mezzo metro ed e' quello che si usa
  // sempre: centosessantamila punti, mezzo secondo. Il secondo e' da un quarto e
  // costa quattro volte tanto, quindi si paga solo se il primo dice che una
  // porta non si raggiunge — e il primo lo dice anche quando non e' vero. Un
  // varco di novanta centimetri esiste (il corpo ne vuole sessantotto) ma un
  // reticolo da cinquanta ci puo' cadere di fianco, e allora il gioco si
  // dichiara rotto per colpa della griglia. E' successo davvero: cambiando i
  // collider di un divano, ventotto stanze sono diventate irraggiungibili per un
  // test, non per il giocatore. La seconda misura e' quella che decide.
  const free = (x, z) => pointFree(x, z);
  if (!free(SPAWN.x, SPAWN.z)) problems.push('la partenza e occupata');
  const walkTheWorld = (step) => {
    const start = {
      x: Math.round(SPAWN.x / step) * step,
      z: Math.round(SPAWN.z / step) * step,
    };
    const walkKey = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const walked = new Set([walkKey(start.x, start.z)]);
    const frontier = [start];
    for (let head = 0; head < frontier.length; head += 1) {
      const point = frontier[head];
      [[step, 0], [-step, 0], [0, step], [0, -step]].forEach(([dx, dz]) => {
        const nx = point.x + dx;
        const nz = point.z + dz;
        const key = walkKey(nx, nz);
        if (walked.has(key)) return;
        if (nx < 0 || nz < 0 || nx > gridW * CELL || nz > gridH * CELL) return;
        if (!free(nx, nz)) return;
        walked.add(key);
        frontier.push({ x: nx, z: nz });
      });
    }
    return (x, z) => walked.has(walkKey(x, z));
  };
  let reachable = walkTheWorld(0.5);
  const exitsBlocked = () => EXITS.filter((exit) => !reachable(exit.standX, exit.standZ));
  if (exitsBlocked().length) reachable = walkTheWorld(0.25);
  EXITS.forEach((exit) => {
    if (!reachable(exit.standX, exit.standZ)) problems.push(`uscita ${exit.id}: non e raggiungibile a piedi (ingombri)`);
  });
  // Una stanza deve essere calpestabile, non avere il centro libero: un tavolo
  // in mezzo alla sala e' un arredo, non un difetto. Si prova il centro e otto
  // punti attorno, e basta che uno sia raggiungibile.
  const roomSample = (room) => {
    const x0 = room.rect.x0 + 0.8;
    const x1 = room.rect.x1 - 0.8;
    const z0 = room.rect.z0 + 0.8;
    const z1 = room.rect.z1 - 0.8;
    const xs = [room.center.x, x0, x1, (x0 + room.center.x) / 2, (x1 + room.center.x) / 2];
    const zs = [room.center.z, z0, z1, (z0 + room.center.z) / 2, (z1 + room.center.z) / 2];
    const points = [];
    xs.forEach((x) => zs.forEach((z) => points.push({ x, z })));
    return points.some((point) => reachable(point.x, point.z));
  };
  ROOMS.forEach((room) => {
    if (!roomSample(room)) problems.push(`${room.id}: non ci si sta in piedi da nessuna parte`);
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
  return problems;
}

// Quanta strada c'e' dal negozio alla porta di fondo di ogni braccio, misurata
// sulle stanze nell'ordine in cui si attraversano. Serve a capire quanto dura
// una camminata senza farla a piedi: il conto vero lo fa il test che cammina.
export function armMetres(arm) {
  let total = 0;
  let previous = { x: SPAWN.x, z: SPAWN.z };
  arm.order.forEach((index) => {
    const room = ROOMS[index];
    total += Math.hypot(room.center.x - previous.x, room.center.z - previous.z);
    previous = room.center;
  });
  const exit = EXITS.find((item) => item.arm === arm.index);
  if (exit) total += Math.hypot(exit.standX - previous.x, exit.standZ - previous.z);
  return Math.round(total);
}

export const ARM_STATS = LAYOUT.arms.map((arm) => {
  const metres = armMetres(arm);
  return {
    arm: arm.index,
    rooms: arm.rooms.length,
    exit: `uscita${arm.index}`,
    metres,
    minutes: +(metres / 1.7 / 60).toFixed(1),
  };
});

function metreWalk() {
  return ARM_STATS.reduce((best, arm) => Math.max(best, arm.metres), 0);
}

export const STATS = {
  rooms: ROOMS.length,
  doors: DOORS.length,
  walls: WALL_CELLS.length,
  props: PROPS.length,
  lights: LIGHTS.length,
  wings: WINGS,
  arms: ARMS,
  bands: LAYOUT.bands.length,
  gridW: GRID_W,
  gridH: GRID_H,
  // La camminata piu' lunga: e' quella che dice se un braccio basta da solo.
  metres: metreWalk(),
  armMetres: ARM_STATS.map((arm) => arm.metres),
  armMinutes: ARM_STATS.map((arm) => arm.minutes),
  sealed: SEALED.length,
  exits: EXITS.length,
  shoreProps: SHORE.props.length,
  shoreSolids: SHORE.solids.length,
  waterline: SHORE.waterline,
  outdoor: ROOMS.filter((room) => room.outdoor).length,
  bridges: BRIDGES.length,
  bridgeVoid: Math.round(BRIDGES.reduce((sum, bridge) => sum + ((bridge.void.x1 - bridge.void.x0) * (bridge.void.z1 - bridge.void.z0)), 0)),
  lowWalls: LOW_WALLS.length,
  themes: new Set(ROOMS.map((room) => room.theme.id)).size,
  canals: CANALS.length,
  canalRooms: ROOMS.filter((room) => room.basin && room.basin.canal !== undefined).length,
  ballPits: ZONES.length,
  // A passo d'uomo, senza contare il rallentamento nelle palline: e' il numero
  // che dice se una camminata dura abbastanza.
  minutes: +(metreWalk() / 1.7 / 60).toFixed(1),
  totalMetres: ARM_STATS.reduce((sum, arm) => sum + arm.metres, 0),
};

// Le sedute, cioe' i posti. L'elenco si costruisce dagli arredi piazzati e non
// da una tabella a mano: se un tema mette una panca in piu', quella panca entra
// qui da sola e diventa un posto dove sedersi. La chiave e' il tipo, perche' e'
// il tipo che decide quanto si scende.
export const SEATS = PROPS
  .filter((prop) => SIT.eye[prop.kind] !== undefined)
  .map((prop) => ({
    room: prop.room,
    kind: prop.kind,
    x: prop.x,
    z: prop.z,
    yaw: prop.yaw || 0,
    eye: SIT.eye[prop.kind],
    // Dove si guarda per puntarla: il punto a meta' dello schienale, non il
    // centro del volume, che in una poltrona e' per terra.
    aimY: Math.min(1.1, (prop.height || 1.2) * 0.62),
  }));
