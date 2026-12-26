// Movimento e puntamento, senza rendering e senza DOM.
// Il passo e' separato sugli assi: contro un muro si scivola invece di
// incastrarsi, che e' il difetto classico di questi movimenti a griglia.
import { WALK, ACCEL, FRICTION, RADIUS, EYE, EXIT_REACH, EXIT_DOT } from './config.js';
import { pointFree, zoneAt, SPAWN, EXITS } from './world.js';
import { beachFree, beachSpawn, beachDoor } from './beach.js';

const clamp = (value) => Math.max(-1, Math.min(1, value));

// Due mondi, una camminata sola. `station` e' la stazione con i suoi tre bracci,
// `beach` e' la spiaggia dietro l'unica porta vera. Il mondo attivo decide dove
// si puo' mettere i piedi, quale pavimento si sente sotto (le palline) e quali
// porte si possono usare. Senza questo, le collisioni della stazione
// bloccherebbero la sabbia e viceversa.
const WORLDS = {
  station: { canStand: pointFree, zoneAt, doors: EXITS, spawn: SPAWN },
  beach: { canStand: beachFree, zoneAt: () => null, doors: [beachDoor], spawn: beachSpawn },
};

let world = 'station';

export function currentWorld() {
  return world;
}

// Il cambio di mondo non muove nessuno: chi chiama decide dove mettere i piedi.
export function setWorld(name) {
  world = WORLDS[name] ? name : 'station';
  return world;
}

// Le porte del mondo attivo: dentro la stazione sono le tre uscite, sulla
// spiaggia e' la porta del bagno che riporta al negozio.
export function activeDoors() {
  return WORLDS[world].doors;
}

export function createViewer(spawn = SPAWN) {
  return {
    x: spawn.x, z: spawn.z, yaw: spawn.yaw || 0, pitch: 0, vx: 0, vz: 0, speed: 0, bob: 0, eyeY: EYE,
    // Di quanto la testa e' sotto il livello normale: nelle palline si affonda.
    sink: 0,
  };
}

// Il corpo e' un cerchio. Muri e ingombri stanno in world.pointFree, una
// funzione sola: se un arredo e' solido per il disegno lo e' anche qui.
export function canStand(x, z, radius = RADIUS) {
  return WORLDS[world].canStand(x, z, radius);
}

// intent: { forward: -1..1, strafe: -1..1, speedMul }
export function stepViewer(viewer, intent = {}, dt = 0.016) {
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
  const zone = WORLDS[world].zoneAt(viewer.x, viewer.z);
  const speed = WALK * multiplier * (zone ? zone.speed : 1);
  viewer.sink += ((zone ? zone.sink : 0) - (viewer.sink || 0)) * Math.min(1, step * 6);
  // Chi corre accelera anche piu' in fretta, altrimenti i primi passi sembrano frenati.
  const rate = length > 0 ? ACCEL * (0.6 + 0.4 * multiplier) : FRICTION;
  const blend = Math.min(1, rate * step);
  viewer.vx += (wishX * speed - viewer.vx) * blend;
  viewer.vz += (wishZ * speed - viewer.vz) * blend;

  const nextX = viewer.x + viewer.vx * step;
  if (canStand(nextX, viewer.z)) viewer.x = nextX;
  else viewer.vx = 0;

  const nextZ = viewer.z + viewer.vz * step;
  if (canStand(viewer.x, nextZ)) viewer.z = nextZ;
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

// Le porte di fondo si usano da vicino e guardandole: distanza e cono, non un
// raggio che attraversa i muri. Sono l'unico oggetto con cui si interagisce,
// perche' l'iPod sta in mano e non si punta. Con tre bracci la porta da usare e'
// quella davanti, non la prima dell'elenco.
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

// Solo per i test e per il rientro dal pannello: riporta il giocatore davanti a
// una porta di fondo senza attraversare muri. Senza argomenti vale la porta del
// mondo in cui si sta.
export function standBeforeExit(viewer, exit = null, distance = 0) {
  if (typeof exit === 'number') {
    // La vecchia firma (viewer, distance): la distanza come secondo argomento.
    return standBeforeExit(viewer, null, exit);
  }
  if (!exit) exit = activeDoors()[0];
  viewer.x = exit.standX + exit.n.x * distance;
  viewer.z = exit.standZ + exit.n.z * distance;
  // forward = (-sin yaw, -cos yaw) deve puntare al muro: sin yaw = n.x, cos yaw = n.z
  viewer.yaw = Math.atan2(exit.n.x, exit.n.z);
  viewer.pitch = 0;
  viewer.vx = 0;
  viewer.vz = 0;
  return canStand(viewer.x, viewer.z);
}

// La porta di fondo non chiude il giro: lo riapre. Chi la usa si ritrova al
// negozio, di faccia al banco, con la testa alta e senza passo addosso: da li'
// puo' scegliere un altro braccio, o rifare lo stesso.
export function backToStart(viewer) {
  world = 'station';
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

// La porta che non mente apre sul mare. Si arriva con i piedi sulla sabbia
// bagnata e il mare davanti, senza passo addosso: chi entra da una porta non
// entra di corsa.
export function goToBeach(viewer) {
  world = 'beach';
  viewer.x = beachSpawn.x;
  viewer.z = beachSpawn.z;
  viewer.yaw = beachSpawn.yaw || 0;
  viewer.pitch = 0;
  viewer.vx = 0;
  viewer.vz = 0;
  viewer.speed = 0;
  viewer.bob = 0;
  viewer.sink = 0;
  return canStand(viewer.x, viewer.z);
}
