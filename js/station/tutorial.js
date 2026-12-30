// Il tutorial: sei inquadrature dentro il mondo che c'e', invece di un papiro
// sopra il gioco.
//
// Perche' cosi'. La pagina d'avvio spiegava il gioco con quattro paragrafi e una
// riga di tasti: chi non legge quattordici righe prima di cominciare non legge
// niente, e chi le legge ha letto un manuale di un posto che non ha ancora visto.
// Qui la stessa cosa si dice guardandola: la parete dei dischi, la cassa da cui
// sono usciti, la busta appesa, il ballatoio col vuoto sotto, la poltrona del
// salotto. Sono tutte cose che nel mondo ci sono gia' — nessun percorso nuovo,
// nessuna scena costruita per l'occasione — e ognuna viene inquadrata con la
// camera al posto degli occhi.
//
// Il modulo e' dati puri: le inquadrature sono punti e bersagli in metri, il
// testo sono righe corte, e il passo avanti e' un indice. Niente DOM e niente
// three, cosi' `smoke-tutorial.mjs` puo' chiedere che ogni inquadratura stia
// dentro la stanza che guarda senza accendere un browser.
import { COLLECTION, PROPS, ROOMS, BRIDGES, SPAWN, pointFree, isOpenCell } from './world.js';
import { CELL } from './config.js';

// Un punto da cui si puo' stare, intorno a una cosa. Serve alle inquadrature che
// non hanno un muro da cui partire: intorno alla cassa e alla poltrona il posto
// libero dipende da dove il mondo ha messo i mobili, e un punto scritto a mano
// vale finche' la pianta non cambia. Le direzioni si provano in ordine, la prima
// che regge vince, e se non regge nessuna si usa la prima lo stesso (un tutorial
// con la camera dentro un mobile e' peggio di nessun tutorial).
const freeSpot = (origin, distance, height) => {
  const angles = [90, 60, 120, 30, 150, 0, 180, 210, 330, 240, 300, 270];
  const fallback = { x: origin.x, y: height, z: origin.z + distance };
  for (const degrees of angles) {
    const angle = (degrees * Math.PI) / 180;
    const x = origin.x + Math.sin(angle) * distance;
    const z = origin.z + Math.cos(angle) * distance;
    if (!isOpenCell(Math.floor(x / CELL), Math.floor(z / CELL))) continue;
    if (!pointFree(x, z, 0.3)) continue;
    return { x, y: height, z };
  }
  return fallback;
};

const shop = ROOMS.find((room) => room.shop) || ROOMS[0];
const crate = PROPS.find((prop) => prop.kind === 'crateOpen');
// La busta della prima stanza di un disco: e' quella che si incontra per prima
// uscendo dal negozio, quindi e' quella che si puo' mostrare senza mentire.
const sleeves = PROPS.filter((prop) => prop.kind === 'sleeve');
const sleeve = sleeves.reduce((best, prop) => {
  if (!best) return prop;
  const far = Math.hypot(prop.x - SPAWN.x, prop.z - SPAWN.z);
  const near = Math.hypot(best.x - SPAWN.x, best.z - SPAWN.z);
  return far < near ? prop : best;
}, null);
const bridge = BRIDGES[0] || null;
const parlour = ROOMS.find((room) => room.theme.id === 'salottonero') || null;
const chair = parlour
  ? PROPS.find((prop) => prop.kind === 'armchair' && prop.room === parlour.id) || null
  : null;

// L'inquadratura di un pannello appeso: la camera sta davanti al muro, alla
// distanza che serve a leggere il titolo, e il dorso dell'oggetto e' contro la
// parete. Se il pannello non c'e' (un mondo senza buste, un test) il passo
// sparisce invece di puntare l'origine degli assi.
const facingShot = (prop, distance, height) => {
  if (!prop) return null;
  const normal = { x: Math.sin(prop.yaw), z: Math.cos(prop.yaw) };
  return {
    eye: {
      x: prop.x + normal.x * distance,
      y: height,
      z: prop.z + normal.z * distance,
    },
    look: { x: prop.x, y: prop.y + prop.height * 0.5, z: prop.z },
    fov: 54,
    // Un dondolio lentissimo di venti centimetri: un'inquadratura ferma sembra
    // uno screenshot, e questo gioco e' fermo abbastanza senza aiutarlo.
    drift: 0.22,
  };
};

const boardShot = () => {
  const centreX = (COLLECTION.x0 + COLLECTION.x1) / 2;
  const centreY = (COLLECTION.y0 + COLLECTION.y1) / 2;
  // Cinque metri e mezzo: la parete e' larga 5,8 e con un obiettivo da 54 gradi
  // a tre metri e mezzo ci stava dentro solo per tre quarti — la prima
  // inquadratura del gioco tagliava la collezione a meta'. A questa distanza ci
  // stanno anche la cassa, in basso, e il neon sulla destra.
  return {
    eye: { x: centreX + 1.2, y: 1.62, z: COLLECTION.z + 5.4 },
    look: { x: centreX + 1.2, y: centreY + 0.2, z: COLLECTION.z },
    fov: 58,
    drift: 0.35,
  };
};

const crateShot = () => {
  if (!crate) return null;
  return {
    eye: freeSpot({ x: crate.x, z: crate.z }, 1.9, 1.32),
    look: { x: crate.x, y: crate.y + 0.5, z: crate.z },
    fov: 56,
    drift: 0.12,
  };
};

const voidShot = () => {
  if (!bridge) return null;
  const cavity = bridge.void;
  const centreX = (cavity.x0 + cavity.x1) / 2;
  return {
    eye: { x: centreX - 1.1, y: 1.68, z: cavity.z0 - 1.25 },
    look: { x: centreX + 0.6, y: -3.4, z: cavity.z0 + 3.2 },
    fov: 62,
    drift: 0.16,
  };
};

const chairShot = () => {
  if (!chair || !parlour) return null;
  return {
    // Tre metri e mezzo: da due e mezzo la poltrona riempiva il quadro e non si
    // capiva che stanza fosse. Da qui si vedono la poltrona, il pavimento a
    // zigzag e la copertina sul muro di fianco.
    eye: freeSpot({ x: chair.x, z: chair.z }, 3.5, 1.55),
    look: { x: chair.x, y: chair.y + 0.7, z: chair.z },
    fov: 52,
    drift: 0.2,
  };
};

// Sei passi. Il testo e' in inglese come tutto quello che si legge nel gioco, e
// ogni riga dice una cosa sola: dove siamo, cosa si guarda, cosa si fa.
export const TUTORIAL = [
  {
    id: 'wall',
    kicker: 'THE SHOP',
    title: 'FIFTY-NINE SLOTS',
    body: 'One slot per record. They stay dark until you find the sleeve hanging in the room that belongs to that record.',
    shot: boardShot(),
  },
  {
    id: 'crate',
    kicker: 'THE CRATE',
    title: 'THEY CAME OUT OF HERE',
    body: 'The sleeves were carried in this box and hung up one room at a time. Nobody is going to file them back.',
    shot: crateShot(),
  },
  {
    id: 'sleeve',
    kicker: 'ONE ROOM, ONE RECORD',
    title: 'THE SLEEVE ON THE WALL',
    body: 'Stand in front of it and press Enter: the record is yours, and its slot on the wall lights up.',
    shot: facingShot(sleeve, 2.5, 1.66),
  },
  {
    id: 'void',
    kicker: 'THE GALLERY',
    title: 'THE FLOOR ENDS',
    body: 'Some courtyards have a walkway and no floor. The railing is the edge: you cannot fall, and you cannot cross the void.',
    shot: voidShot(),
  },
  {
    id: 'chair',
    kicker: 'THE PARLOURS',
    title: 'SIT DOWN FOR A MINUTE',
    body: 'Benches, armchairs and pews take your weight. The first step stands you up, and while you sit the torch does not drain.',
    shot: chairShot(),
  },
  {
    id: 'eyes',
    kicker: 'YOUR TURN',
    title: 'WASD TO WALK',
    body: 'The mouse looks around, E saves the track that is playing, H shows every command. The list you leave with is the point.',
    shot: null,
  },
].filter((step) => step.shot !== null || step.id === 'eyes');

// Il giro degli indici, in un posto solo: `main.js` chiama next() e chiede lo
// step, e il tutorial finito e' `index === count`, non un flag separato da
// tenere allineato.
export function createTutorial(steps = TUTORIAL) {
  let index = -1;
  return {
    count: steps.length,
    get index() { return index; },
    get active() { return index >= 0 && index < steps.length; },
    step() { return index >= 0 && index < steps.length ? steps[index] : null; },
    start() {
      index = steps.length ? 0 : steps.length;
      return steps.length ? steps[0] : null;
    },
    next() {
      if (index < 0) return null;
      index += 1;
      return index < steps.length ? steps[index] : null;
    },
    stop() { index = steps.length; },
  };
}

// Quanto e' largo l'obiettivo di un'inquadratura: il testo sotto non deve
// coprire quello che si guarda. Si usa nella scena per stringere il campo
// visivo quando la didascalia mangia la parte bassa dello schermo.
export const CAPTION_FRACTION = 0.24;
