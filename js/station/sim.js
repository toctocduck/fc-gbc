// Movimento e puntamento, senza rendering e senza DOM.
// Il passo e' separato sugli assi: contro un muro si scivola invece di
// incastrarsi, che e' il difetto classico di questi movimenti a griglia.
//
// C'e' un mondo solo. La stazione e' la griglia di celle, la riva e' la sabbia
// che comincia dove la griglia finisce: `pointFree` in world.js conosce tutte e
// due, quindi qui non serve nessun cambio di mondo, nessuna porta che sposta, e
// il passo e' lo stesso dal negozio all'acqua.
import { WALK, ACCEL, FRICTION, RADIUS, EYE, EXIT_REACH, EXIT_DOT } from './config.js';
import {
  pointFree, zoneAt, SPAWN, EXITS, SLEEVE_PROPS as SLEEVES, COLLECTION,
} from './world.js';

const clamp = (value) => Math.max(-1, Math.min(1, value));

// Le porte che si usano con Invio: solo quelle murate, che riportano dentro. La
// porta sul mare non e' in questo elenco perche' non c'e' niente da usare, c'e'
// un buco nel muro da attraversare a piedi.
export function activeDoors() {
  return EXITS.filter((exit) => exit.target !== 'shore');
}

export function createViewer(spawn = SPAWN) {
  return {
    x: spawn.x, z: spawn.z, yaw: spawn.yaw || 0, pitch: 0, vx: 0, vz: 0, speed: 0, bob: 0, eyeY: EYE,
    // Di quanto la testa e' sotto il livello normale: nelle palline si affonda.
    sink: 0,
  };
}

// Il corpo e' un cerchio. Muri, sabbia e ingombri stanno in world.pointFree,
// una funzione sola: se un arredo e' solido per il disegno lo e' anche qui.
export function canStand(x, z, radius = RADIUS) {
  return pointFree(x, z, radius);
}

// intent: { forward: -1..1, strafe: -1..1, speedMul }
// blocked: (x, z, radius) => true se li' c'e' un oggetto che la fisica sta
// spostando. E' un ostacolo che cambia posto, quindi non puo' stare nella
// griglia dei muri: la griglia e' la stessa per il giocatore e per il bot che
// prova il giro a piedi, e il bot la fisica non ce l'ha. Il controllo passa
// quindi da qui, dove vale solo per chi cammina davvero.
export function stepViewer(viewer, intent = {}, dt = 0.016, blocked = null) {
  const step = Math.min(Math.max(dt, 0), 0.05);
  const forward = clamp(intent.forward || 0);
  const strafe = clamp(intent.strafe || 0);

  const fx = -Math.sin(viewer.yaw);
  const fz = -Math.cos(viewer.yaw);
  const rx = Math.cos(viewer.yaw);
  const rz = -Math.sin(viewer.yaw);

  let wishX = fx * forward + rx * strafe;
  let wishZ = fz * forward + rz * strafe;
  const length = Math.hypot(wishX, wishZ);
  if (length > 0) {
    wishX /= length;
    wishZ /= length;
  }

  const multiplier = Math.max(0.4, Math.min(3, intent.speedMul || 1));
  // Nelle palline si cammina piano e si affonda: la zona e' il pavimento, non un
  // ostacolo, e il rallentamento e' quello che la fa sentire.
  const zone = zoneAt(viewer.x, viewer.z);
  const speed = WALK * multiplier * (zone ? zone.speed : 1);
  viewer.sink += ((zone ? zone.sink : 0) - (viewer.sink || 0)) * Math.min(1, step * 6);
  // Chi corre accelera anche piu' in fretta, altrimenti i primi passi sembrano frenati.
  const rate = length > 0 ? ACCEL * (0.6 + 0.4 * multiplier) : FRICTION;
  const blend = Math.min(1, rate * step);
  viewer.vx += (wishX * speed - viewer.vx) * blend;
  viewer.vz += (wishZ * speed - viewer.vz) * blend;

  // Chi e' gia' dentro un oggetto non e' piu' fermato da quell'oggetto: se un
  // urto lo fa scivolare sotto ai piedi, senza questa riga ogni direzione
  // sarebbe bloccata e il giocatore resterebbe fermo per sempre dentro la cassa.
  // Vale il contrario della regola dei muri, e per la stessa ragione: da un muro
  // non ci si entra, da un oggetto che ti e' finito addosso si esce.
  const stuck = Boolean(blocked && blocked(viewer.x, viewer.z, RADIUS));
  const free = (x, z) => canStand(x, z)
    && (stuck || !(blocked && blocked(x, z, RADIUS)));

  const nextX = viewer.x + viewer.vx * step;
  if (free(nextX, viewer.z)) viewer.x = nextX;
  else viewer.vx = 0;

  const nextZ = viewer.z + viewer.vz * step;
  if (free(viewer.x, nextZ)) viewer.z = nextZ;
  else viewer.vz = 0;

  const speedNow = Math.hypot(viewer.vx, viewer.vz);
  viewer.speed = speedNow;
  viewer.bob += speedNow * step * (speedNow > WALK * 1.2 ? 5.6 : 7.5);
  return { moved: speedNow * step, speed: speedNow };
}

// L'ampiezza del passo cresce con la velocita': a 3 m/s la testa balla di piu'.
// `bounce` a zero toglie il dondolio: serve a chi ha chiesto meno movimento al
// sistema. Il resto della camminata non cambia, la testa resta alta.
export function eyePosition(viewer, bounce = 1) {
  const speed = viewer.speed || 0;
  const amplitude = (0.018 + Math.min(0.026, speed * 0.007)) * Math.max(0, Math.min(1, bounce));
  const sink = Math.max(0, Math.min(0.6, viewer.sink || 0));
  return { x: viewer.x, y: viewer.eyeY - sink + Math.sin(viewer.bob) * amplitude, z: viewer.z };
}

// Le porte murate si usano da vicino e guardandole: distanza e cono, non un
// raggio che attraversa i muri. Sono l'unico oggetto con cui si interagisce,
// perche' l'iPod sta in mano e non si punta.
export function focusExit(viewer) {
  const fx = -Math.sin(viewer.yaw);
  const fz = -Math.cos(viewer.yaw);
  let best = null;
  activeDoors().forEach((exit) => {
    const dx = exit.x - viewer.x;
    const dz = exit.z - viewer.z;
    const dist = Math.hypot(dx, dz);
    if (dist > EXIT_REACH || dist < 0.2) return;
    const dot = (dx * fx + dz * fz) / dist;
    if (dot < EXIT_DOT) return;
    if (!best || dot > best.dot) best = { ...exit, distance: dist, dot };
  });
  return best;
}

// La busta appesa al muro, se la si sta guardando da vicino. Stessa geometria
// del fuoco sulle porte, ma in tre dimensioni, perche' qui l'altezza conta: due
// caselle una sopra l'altra sono allo stesso punto in pianta, e senza il pitch
// si prenderebbe sempre quella in alto.
//
// Il cono e' stretto apposta. Su una parete di cinquantanove caselle da 25 cm,
// un raggio largo vorrebbe dire "premi INVIO e succede qualcosa", che e' il
// contrario di guardare.
const REACH = 2.7;      // la busta: un oggetto, lo si tocca da vicino
const SLOT_REACH = 3.6; // la casella: una parete, la si guarda da piu' lontano
const AIM_DOT = 0.86; // circa trenta gradi: si guarda, non si sfiora

function aim(viewer) {
  const pitch = viewer.pitch || 0;
  const cos = Math.cos(pitch);
  return {
    x: -Math.sin(viewer.yaw) * cos,
    y: Math.sin(pitch),
    z: -Math.cos(viewer.yaw) * cos,
  };
}

function lookAt(viewer, x, y, z, reach) {
  const dx = x - viewer.x;
  const dy = y - viewer.eyeY;
  const dz = z - viewer.z;
  const span = Math.hypot(dx, dz);
  if (span > reach || span < 0.2) return null;
  const length = Math.hypot(dx, dy, dz) || 1;
  const forward = aim(viewer);
  return (dx * forward.x + dy * forward.y + dz * forward.z) / length;
}

export function focusSleeve(viewer) {
  let best = null;
  SLEEVES.forEach((sleeve) => {
    const dot = lookAt(viewer, sleeve.x, sleeve.y + sleeve.height / 2, sleeve.z, REACH);
    if (dot === null || dot < AIM_DOT) return;
    if (!best || dot > best.dot) best = { ...sleeve, dot, index: sleeve.release };
  });
  return best;
}

export function focusSlot(viewer) {
  let best = null;
  COLLECTION.slots.forEach((slot) => {
    const dot = lookAt(viewer, slot.x, slot.y, slot.z, SLOT_REACH);
    if (dot === null || dot < AIM_DOT) return;
    if (!best || dot > best.dot) best = { ...slot, dot };
  });
  return best;
}

// Solo per i test e per il rientro dal pannello: riporta il giocatore davanti a
// una porta senza attraversare muri.
export function standBeforeExit(viewer, exit = null, distance = 0) {
  const door = exit || activeDoors()[0];
  viewer.x = door.standX + door.n.x * distance;
  viewer.z = door.standZ + door.n.z * distance;
  // forward = (-sin yaw, -cos yaw) deve puntare al muro: sin yaw = n.x, cos yaw = n.z
  viewer.yaw = Math.atan2(door.n.x, door.n.z);
  viewer.pitch = 0;
  viewer.vx = 0;
  viewer.vz = 0;
  return canStand(viewer.x, viewer.z);
}

// La porta murata non chiude il giro: lo riapre. Chi la usa si ritrova al
// negozio, di faccia al banco, con la testa alta e senza passo addosso: da li'
// puo' scegliere un altro braccio, o rifare lo stesso.
export function backToStart(viewer) {
  viewer.x = SPAWN.x;
  viewer.z = SPAWN.z;
  viewer.yaw = SPAWN.yaw || 0;
  viewer.pitch = 0;
  viewer.vx = 0;
  viewer.vz = 0;
  viewer.speed = 0;
  viewer.bob = 0;
  viewer.sink = 0;
  return canStand(viewer.x, viewer.z);
}
