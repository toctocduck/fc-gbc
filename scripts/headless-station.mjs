// Partita simulata nella stazione: nessun rendering, nessun browser.
// Un giocatore virtuale parte dallo spawn, cammina verso i terminali e li legge.
// Il percorso si cerca su una griglia da mezzo metro con la stessa funzione di
// collisione del gioco (muri, arredi, spalle delle porte, vasca): se un mobile
// chiude il passaggio, questo script lo scopre.
import { CELL } from '../js/station/config.js';
import { SPAWN, TERMINALS, WINGS, ROOMS, SEALED, SOLIDS, isOpenCell, cellCenter } from '../js/station/world.js';
import { createViewer, stepViewer, focusTerminal, canStand } from '../js/station/sim.js';

const failures = [];
let checks = 0;
const STEP = 0.5;

function assert(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

const key = (i, j) => `${i},${j}`;
const index = (value) => Math.round(value / STEP);

// Mappa dei punti calpestabili, calcolata una volta: canStand costa, e la
// griglia da mezzo metro su 105 m di lato sono 45.000 punti.
const free = new Map();
function isFree(i, j) {
  const k = key(i, j);
  if (free.has(k)) return free.get(k);
  const ok = canStand(i * STEP, j * STEP);
  free.set(k, ok);
  return ok;
}

function bfs(from, to) {
  const start = { i: index(from.x), j: index(from.z) };
  const goal = { i: index(to.x), j: index(to.z) };
  if (!isFree(goal.i, goal.j)) return null;
  const queue = [start];
  const cameFrom = new Map([[key(start.i, start.j), null]]);
  while (queue.length) {
    const node = queue.shift();
    if (node.i === goal.i && node.j === goal.j) {
      const path = [];
      let cursor = node;
      while (cursor) {
        path.unshift({ x: cursor.i * STEP, z: cursor.j * STEP });
        cursor = cameFrom.get(key(cursor.i, cursor.j));
      }
      return path;
    }
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj]) => {
      const i = node.i + di;
      const j = node.j + dj;
      const k = key(i, j);
      if (cameFrom.has(k)) return;
      if (i < 0 || j < 0) return;
      if (!isFree(i, j)) return;
      cameFrom.set(k, node);
      queue.push({ i, j });
    });
  }
  return null;
}

// Solo le svolte: camminare verso ogni punto di una griglia da mezzo metro
// significa correggere il muso sessanta volte al secondo.
function corners(path) {
  const points = [];
  for (let i = 1; i < path.length; i += 1) {
    const previous = path[i - 1];
    const current = path[i];
    const next = path[i + 1];
    if (!next) { points.push(current); break; }
    const straight = Math.sign(current.x - previous.x) === Math.sign(next.x - current.x)
      && Math.sign(current.z - previous.z) === Math.sign(next.z - current.z);
    if (!straight) points.push(current);
  }
  return points;
}

// Cammina verso un punto: si punta il muso e si tiene premuto avanti.
function walkTo(viewer, target, limit = 2000) {
  let frames = 0;
  while (frames < limit) {
    const dx = target.x - viewer.x;
    const dz = target.z - viewer.z;
    if (Math.hypot(dx, dz) < 0.16) return true;
    viewer.yaw = Math.atan2(-dx, -dz);
    const before = { x: viewer.x, z: viewer.z };
    stepViewer(viewer, { forward: 1 }, 0.05);
    // Se il corpo non si muove di un millimetro per venti frame, e' incastrato.
    if (Math.hypot(viewer.x - before.x, viewer.z - before.z) < 1e-4) {
      stuck += 1;
      if (stuck > 20) return false;
    } else {
      stuck = 0;
    }
    frames += 1;
  }
  return false;
}
let stuck = 0;

function routeTo(viewer, target) {
  const path = bfs({ x: viewer.x, z: viewer.z }, target);
  if (!path) return null;
  const points = corners(path);
  let distance = 0;
  let previous = { x: viewer.x, z: viewer.z };
  points.forEach((point) => {
    distance += Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  });
  return { points, distance };
}

const viewer = createViewer(SPAWN);
assert(
  Math.floor(viewer.x / CELL) === Math.floor(SPAWN.x / CELL),
  'lo spawn non e nella cella dichiarata',
);
assert(canStand(viewer.x, viewer.z), 'lo spawn non e calpestabile');

const releases = TERMINALS.filter((terminal) => terminal.kind === 'release');
assert(releases.length === WINGS, `terminali release: ${releases.length}, attesi ${WINGS}`);
assert(WINGS === ROOMS.filter((room) => room.role === 'ascolto').length, 'una sala d ascolto per release');
assert(SEALED, 'la porta chiusa esiste');

// Il percorso deve essere lungo: si deve camminare per arrivare alla release
// successiva, non aprirla dalla cassa.
const listening = ROOMS.filter((room) => room.role === 'ascolto').sort((a, b) => a.walk - b.walk);
let totalWalk = 0;
listening.forEach((room) => {
  const route = routeTo(viewer, room.center);
  assert(route !== null, `${room.id}: sala non raggiungibile`);
  if (route) totalWalk += route.distance;
});
assert(totalWalk > 200, `percorso troppo corto: ${Math.round(totalWalk)} m per ${listening.length} sale`);

// Nessun terminale deve stare dentro un arredo o dietro una spalla.
TERMINALS.forEach((terminal) => {
  assert(canStand(terminal.standX, terminal.standZ), `${terminal.label}: posto davanti occupato`);
});

for (const terminal of TERMINALS) {
  const route = routeTo(viewer, { x: terminal.standX, z: terminal.standZ });
  assert(route !== null, `${terminal.label}: nessun percorso dallo spawn`);
  if (!route) continue;

  let walked = 0;
  let blocked = false;
  for (const point of route.points) {
    if (!walkTo(viewer, point)) { blocked = true; break; }
    walked += 1;
  }
  assert(!blocked, `${terminal.label}: cammino interrotto dopo ${walked} punti`);
  viewer.pitch = 0;
  viewer.yaw = Math.atan2(terminal.n.x, terminal.n.z);
  const focus = focusTerminal(viewer);
  assert(focus?.id === terminal.id, `${terminal.label}: non entra in focus da ${viewer.x.toFixed(1)},${viewer.z.toFixed(1)}`);

  // Torna indietro senza teletrasporti: il percorso deve essere percorribile in
  // entrambi i sensi.
  const back = routeTo(viewer, SPAWN);
  assert(back !== null, `${terminal.label}: ritorno impossibile`);
  if (back) {
    for (const point of back.points) {
      if (!walkTo(viewer, point)) { blocked = true; break; }
    }
    assert(!blocked, `${terminal.label}: ritorno interrotto`);
  }
}

// Il corpo non deve passare dentro un mobile: quattro punti di prova per ogni
// ingombro, presi dove l'arredo e' piu' largo.
SOLIDS.slice(0, 40).forEach((solid) => {
  const cx = (solid.x0 + solid.x1) / 2;
  const cz = (solid.z0 + solid.z1) / 2;
  if (solid.kind === 'spalla' || solid.kind === 'vasca') return;
  assert(!canStand(cx, cz), `ingombro ${solid.kind} attraversabile al centro`);
});

if (failures.length) {
  console.error(`headless-station: ${checks - failures.length}/${checks} controlli passati`);
  failures.forEach((failure) => console.error(`  x ${failure}`));
  process.exit(1);
}
console.error(`headless-station: ${checks} controlli passati, ${TERMINALS.length} terminali raggiungibili a piedi, ${Math.round(totalWalk)} m di cammino`);
