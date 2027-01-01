// Movimento e puntamento, senza rendering e senza DOM.
// Il passo e' separato sugli assi: contro un muro si scivola invece di
// incastrarsi, che e' il difetto classico di questi movimenti a griglia.
//
// C'e' un mondo solo. La stazione e' la griglia di celle, la riva e' la sabbia
// che comincia dove la griglia finisce: `pointFree` in world.js conosce tutte e
// due, quindi qui non serve nessun cambio di mondo, nessuna porta che sposta, e
// il passo e' lo stesso dal negozio all'acqua.
import { WALK, ACCEL, FRICTION, RADIUS, EYE, EXIT_REACH, EXIT_DOT, SIT } from './config.js';
import {
  pointFree, zoneAt, SPAWN, EXITS, SLEEVE_PROPS as SLEEVES, COLLECTION, SEATS,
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
  // Da seduti il corpo non cammina: il passo che riporta in piedi lo gestisce
  // chi legge la tastiera, prima di arrivare qui. Questa riga esiste perche'
  // nessun altro percorso (il bot del test a piedi, un futuro scivolo) possa
  // far scivolare una sedia attraverso la stanza con sopra qualcuno.
  if (viewer.seat) {
    viewer.vx = 0;
    viewer.vz = 0;
    viewer.speed = 0;
    return { moved: 0, speed: 0 };
  }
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
  // Da seduti non c'e' ne' passo ne' dondolio: l'altezza e' quella della seduta.
  // E' il momento in cui il gioco chiede di stare fermo, e la testa deve stare
  // ferma davvero, se no il "contemplativo" e' solo una parola.
  if (viewer.seat) return { x: viewer.seat.x, y: viewer.seat.eye, z: viewer.seat.z };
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
// La seduta piu' vicina e piu' centrata nel mirino, con lo stesso cono delle
// buste ma piu' larga: qui non si sceglie fra due dischi sullo stesso muro, si
// dice "quella poltrona".
// Si puo' guardare una poltrona attraverso un muro, ma non ci si puo' sedere.
// Senza questa prova il suggerimento "ENTER: SIT DOWN" compariva nei corridoi
// vuoti per una sedia nella stanza accanto: il raggio e' 3,2 m, e un corridoio
// largo 3,2 m ha il muro a un metro e mezzo. Il controllo cammina dal giocatore
// verso la seduta e si ferma al 75% della distanza, cosi' la seduta stessa, che
// e' solida, non blocca il proprio posto.
function reachable(viewer, seat) {
  const dx = seat.x - viewer.x;
  const dz = seat.z - viewer.z;
  const length = Math.hypot(dx, dz);
  // Ci si ferma settanta centimetri prima del centro della seduta: la poltrona
  // e' solida, e un campione preso sulla sua sagoma direbbe "muro". Sessanta
  // sarebbero pochi per una panca profonda, ottanta taglierebbero fuori il caso
  // di chi le sta gia' addosso.
  const stop = length - 0.7;
  if (stop <= 0.2) return true;
  const steps = Math.max(3, Math.ceil(stop / 0.25));
  for (let step = 1; step <= steps; step += 1) {
    const t = (step / steps) * stop;
    if (!pointFree(viewer.x + (dx * t) / length, viewer.z + (dz * t) / length, 0.12)) return false;
  }
  return true;
}

export function focusSeat(viewer) {
  let best = null;
  SEATS.forEach((seat) => {
    const dot = lookAt(viewer, seat.x, seat.aimY, seat.z, SIT.reach);
    if (dot === null || dot < SIT.dot) return;
    if (!reachable(viewer, seat)) return;
    if (!best || dot > best.dot) best = { ...seat, dot };
  });
  return best;
}

// Sedersi: il corpo va sulla seduta e la testa si gira verso l'uscita della
// sedia, cioe' dove si guarda stando seduti — la poltrona ha lo schienale
// dietro, quindi si guarda nel verso opposto allo schienale.
//
// La posizione viene presa, non solo l'altezza: senza, ci si siede "in
// direzione di" una poltrona restando in piedi accanto, e la differenza si vede
// subito.
export function sit(viewer, seat) {
  if (!seat) return false;
  viewer.seat = {
    x: seat.x,
    z: seat.z,
    eye: seat.eye,
    kind: seat.kind,
    room: seat.room,
    yaw: seat.yaw,
  };
  viewer.x = seat.x;
  viewer.z = seat.z;
  viewer.vx = 0;
  viewer.vz = 0;
  viewer.speed = 0;
  viewer.sink = 0;
  // Il davanti della sedia: lo schienale e' a -z locale (decor.js), quindi il
  // verso in cui guarda chi si siede e' +z locale, cioe' (sin, cos) dello yaw.
  // Lo yaw del giocatore conta al contrario (guarda verso -z a zero), da cui il
  // mezzo giro.
  viewer.yaw = seat.yaw + Math.PI;
  return true;
}

// Alzarsi: si cerca un posto libero davanti alla seduta, dal piu' vicino al piu'
// lontano. Il primo tentativo e' a 80 cm, che e' dove finiscono i piedi di chi si
// alza; se li' c'e' un muro si prova piu' avanti, e solo se non c'e' proprio
// niente si resta sul posto — dove la regola "da dentro un oggetto si esce"
// lascia comunque camminare.
export function standUp(viewer) {
  const seat = viewer.seat;
  if (!seat) return false;
  viewer.seat = null;
  const fx = Math.sin(seat.yaw);
  const fz = Math.cos(seat.yaw);
  for (let distance = 0.8; distance <= 1.7; distance += 0.15) {
    const x = seat.x + fx * distance;
    const z = seat.z + fz * distance;
    if (!canStand(x, z)) continue;
    viewer.x = x;
    viewer.z = z;
    return true;
  }
  viewer.x = seat.x;
  viewer.z = seat.z;
  return true;
}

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
