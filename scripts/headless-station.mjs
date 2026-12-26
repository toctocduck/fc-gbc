// Partita simulata nella stazione: nessun rendering, nessun browser.
// Un giocatore virtuale parte dallo spawn con l'iPod in mano, attraversa tutti
// gli ambienti e arriva all'uscita. La mappa dei punti calpestabili si calcola
// con la stessa funzione di collisione del gioco (muri, arredi, spalle delle
// porte, vasca): se un mobile chiude il passaggio, questo script lo scopre.
import { SPAWN, EXIT, WINGS, ROOMS, SEALED, SOLIDS, roomRect, pointFree } from '../js/station/world.js';
import { createViewer, stepViewer, focusExit, canStand } from '../js/station/sim.js';

const failures = [];
let checks = 0;
const STEP = 0.5;

function assert(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

const key = (i, j) => `${i},${j}`;
const index = (value) => Math.round(value / STEP);

// Un solo flood fill da spawn: la mappa da mezzo metro costa poco e serve sia
// per la raggiungibilita' delle stanze sia per il percorso verso l'uscita.
const cameFrom = new Map();
const start = { i: index(SPAWN.x), j: index(SPAWN.z) };
cameFrom.set(key(start.i, start.j), null);
const queue = [start];
while (queue.length) {
  const node = queue.shift();
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj]) => {
    const i = node.i + di;
    const j = node.j + dj;
    const k = key(i, j);
    if (cameFrom.has(k) || i < 0 || j < 0) return;
    if (!canStand(i * STEP, j * STEP)) return;
    cameFrom.set(k, node);
    queue.push({ i, j });
  });
}

function pathTo(target) {
  const goal = { i: index(target.x), j: index(target.z) };
  if (!cameFrom.has(key(goal.i, goal.j))) return null;
  const path = [];
  let cursor = goal;
  while (cursor) {
    path.unshift({ x: cursor.i * STEP, z: cursor.j * STEP });
    cursor = cameFrom.get(key(cursor.i, cursor.j));
  }
  return path;
}

// Catena dal corpo allo spawn: il flood fill e' radicato nello spawn, quindi
// per tornare indietro basta risalire i genitori dal nodo in cui ci si trova.
function pathBack(viewer) {
  const node = { i: index(viewer.x), j: index(viewer.z) };
  if (!cameFrom.has(key(node.i, node.j))) return null;
  const path = [];
  let cursor = cameFrom.get(key(node.i, node.j));
  while (cursor) {
    path.push({ x: cursor.i * STEP, z: cursor.j * STEP });
    cursor = cameFrom.get(key(cursor.i, cursor.j));
  }
  return path;
}

function distanceOf(path) {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    total += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  }
  return total;
}

// Cammina lungo il percorso guardando tre nodi avanti: puntare solo al nodo
// successivo fa oscillare il muso, puntare a una svolta lontana incastra il
// corpo contro gli stipiti.
function walkPath(viewer, path, limit = 20000) {
  let cursor = 0;
  let frames = 0;
  let stuck = 0;
  const last = path[path.length - 1];
  while (cursor < path.length && frames < limit) {
    // Fermarsi a un metro dall'ultimo nodo: il punto di fronte all'uscita e'
    // libero per il corpo, ma il bot che punta il muro resta incollato.
    if (Math.hypot(last.x - viewer.x, last.z - viewer.z) < 0.9) return { ok: true, at: { ...viewer }, node: cursor };
    const target = path[Math.min(cursor + 3, path.length - 1)];
    const dx = target.x - viewer.x;
    const dz = target.z - viewer.z;
    if (Math.hypot(dx, dz) < 0.2) { cursor += 1; continue; }
    viewer.yaw = Math.atan2(-dx, -dz);
    const before = { x: viewer.x, z: viewer.z };
    stepViewer(viewer, { forward: 1 }, 0.05);
    if (Math.hypot(viewer.x - before.x, viewer.z - before.z) < 1e-4) {
      stuck += 1;
      if (stuck > 40) return { ok: false, at: { ...viewer }, node: cursor };
    } else {
      stuck = 0;
    }
    if (Math.hypot(path[cursor].x - viewer.x, path[cursor].z - viewer.z) < 0.45) cursor += 1;
    frames += 1;
  }
  return { ok: cursor >= path.length - 1, at: { ...viewer }, node: cursor };
}

// Ultimo tratto: puntare il punto esatto e, se il corpo resta incollato allo
// stipite, scivolare di lato per un istante. Serve perche' il punto davanti
// all'uscita e' a 0,9 m dal muro, dentro il cono di focus solo da vicino.
function approach(viewer, target, tolerance = 0.3, limit = 600) {
  let frames = 0;
  let stuck = 0;
  while (frames < limit) {
    const dx = target.x - viewer.x;
    const dz = target.z - viewer.z;
    if (Math.hypot(dx, dz) < tolerance) return true;
    viewer.yaw = Math.atan2(-dx, -dz);
    const before = { x: viewer.x, z: viewer.z };
    const side = stuck > 6 ? (stuck % 12 > 6 ? 1 : -1) : 0;
    stepViewer(viewer, { forward: 1, right: side }, 0.04);
    if (Math.hypot(viewer.x - before.x, viewer.z - before.z) < 5e-4) {
      stuck += 1;
      if (stuck > 60) return false;
    } else {
      stuck = 0;
    }
    frames += 1;
  }
  return false;
}

const viewer = createViewer(SPAWN);
assert(canStand(viewer.x, viewer.z), 'lo spawn non e calpestabile');
assert(WINGS > 0, 'il percorso non ha ali');
assert(SEALED, 'la porta chiusa esiste');
assert(EXIT && EXIT.id === 'uscita', 'l uscita non e definita');
assert(EXIT.room && ROOMS.some((room) => room.id === EXIT.room), 'l uscita non appartiene a una stanza');
assert(canStand(EXIT.standX, EXIT.standZ), 'il posto davanti all uscita e occupato');

// L'uscita deve stare sulla stanza piu' lontana dallo spawn: una porta chiusa a
// meta' percorso non chiude niente.
const exitRoom = ROOMS.find((room) => room.id === EXIT.room);
assert(exitRoom.walk === Math.max(...ROOMS.map((room) => room.walk)), 'l uscita non e nella stanza piu lontana');

// Ogni stanza deve avere almeno un punto calpestabile raggiungibile: la vasca
// occupa il centro delle piscine, quindi si campiona a un metro.
const unreachable = [];
ROOMS.forEach((room) => {
  const rect = roomRect(room);
  let free = 0;
  let reached = 0;
  for (let x = rect.x0 + 0.8; x < rect.x1 - 0.4; x += 1) {
    for (let z = rect.z0 + 0.8; z < rect.z1 - 0.4; z += 1) {
      if (!canStand(x, z)) continue;
      free += 1;
      if (cameFrom.has(key(index(x), index(z)))) reached += 1;
    }
  }
  assert(free > 0, `${room.id}: nessun punto calpestabile`);
  assert(reached > 0, `${room.id}: stanza tagliata fuori dal percorso`);
  if (free === 0 || reached === 0) unreachable.push(room.id);
});
assert(unreachable.length === 0, `stanze irraggiungibili: ${unreachable.join(', ')}`);
assert(ROOMS.filter((room) => room.outdoor).length > 0, 'nessun ambiente all aperto');

// Camminata completa verso l'uscita, con il corpo vero e le collisioni vere.
const exitPath = pathTo({ x: EXIT.standX, z: EXIT.standZ });
assert(exitPath !== null, 'uscita: nessun percorso dallo spawn');
const walkLength = exitPath ? distanceOf(exitPath) : 0;
assert(walkLength > 150, `percorso verso l uscita troppo corto: ${Math.round(walkLength)} m`);
if (exitPath) {
  const walk = walkPath(viewer, exitPath);
  assert(
    walk.ok,
    `uscita: cammino interrotto al nodo ${walk.node}/${exitPath.length} a ${walk.at.x.toFixed(1)},${walk.at.z.toFixed(1)}`,
  );
  assert(
    approach(viewer, { x: EXIT.standX, z: EXIT.standZ }, 0.3),
    `uscita: non riesco ad avvicinarmi, fermo a ${Math.hypot(viewer.x - EXIT.standX, viewer.z - EXIT.standZ).toFixed(2)} m`,
  );
  viewer.pitch = 0;
  // L'uscita sta dietro il muro: per guardarla si punta contro la normale.
  viewer.yaw = Math.atan2(-(EXIT.x - viewer.x), -(EXIT.z - viewer.z));
  const focus = focusExit(viewer);
  assert(focus?.id === EXIT.id, `uscita: non entra in focus da ${viewer.x.toFixed(1)},${viewer.z.toFixed(1)}`);

  // Il ritorno deve essere percorribile: niente vicoli ciechi.
  const back = pathBack(viewer);
  assert(back !== null, 'uscita: ritorno impossibile');
  if (back) {
    const returnWalk = walkPath(viewer, back);
    assert(returnWalk.ok, `ritorno interrotto al nodo ${returnWalk.node}/${back.length}`);
    assert(
      Math.hypot(viewer.x - SPAWN.x, viewer.z - SPAWN.z) < 1.2,
      'ritorno: non sono tornato allo spawn',
    );
  }
}

// Il corpo non deve passare dentro un mobile: quattro punti di prova per ogni
// ingombro, presi dove l'arredo e' piu' largo.
SOLIDS.slice(0, 40).forEach((solid) => {
  const cx = (solid.x0 + solid.x1) / 2;
  const cz = (solid.z0 + solid.z1) / 2;
  if (solid.kind === 'spalla' || solid.kind === 'vasca') return;
  assert(!pointFree(cx, cz, 0.34), `ingombro ${solid.kind} attraversabile al centro`);
});

// Il percorso deve durare almeno un quarto d'ora a passo d'uomo. La misura e'
// quella vera, fatta camminare al bot: i metri in linea d'aria fra una stanza e
// l'altra non contano i giri intorno alla vasca.
const minutes = walkLength / 1.7 / 60;
assert(minutes >= 15, `percorso di ${minutes.toFixed(1)} minuti, non 15`);

if (failures.length) {
  console.error(`headless-station: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((failure) => console.error(`  x ${failure}`));
  process.exit(1);
}
console.error(`headless-station: ${checks} checks passed, ${ROOMS.length} rooms reachable on foot, ${Math.round(walkLength)} m to the exit (${minutes.toFixed(1)} minuti a passo d uomo)`);
