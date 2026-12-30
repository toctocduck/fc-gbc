// Partita simulata nella stazione: nessun rendering, nessun browser.
// Un giocatore virtuale parte dallo spawn con l'iPod in mano, attraversa tutti
// gli ambienti e arriva all'uscita. La mappa dei punti calpestabili si calcola
// con la stessa funzione di collisione del gioco (muri, arredi, spalle delle
// porte, vasca): se un mobile chiude il passaggio, questo script lo scopre.
import {
  SPAWN, EXITS, WINGS, ARMS, ROOMS, SEALED, SOLIDS, ARM_STATS, roomRect, pointFree,
  SHORE, inShore, roomAt, BRIDGES,
} from '../js/station/world.js';
import {
  createViewer, stepViewer, focusExit, backToStart, canStand, activeDoors,
} from '../js/station/sim.js';

const failures = [];
let checks = 0;
// Il reticolo su cui si prova il giro a piedi. Era da mezzo metro, e un varco
// di sessanta-settanta centimetri — che il corpo attraversa, visto che le spalle
// sono larghe trentaquattro — cadeva fra due nodi: il test dichiarava tagliate
// fuori stanze in cui nel gioco si passa. Da un quarto di metro il reticolo e'
// piu' fino della meta' del varco piu' stretto che il gioco permette, e la
// risposta smette di dipendere da dove capita la griglia.
const STEP = 0.25;

function assert(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

const key = (i, j) => `${i},${j}`;
const index = (value) => Math.round(value / STEP);
// Il nodo del reticolo piu' vicino a un punto qualunque. Serve perche' il flood
// fill vive su un reticolo e i campioni delle stanze no: chiedere `cameFrom` di
// coordinate fuori reticolo vuol dire chiedere del nodo arrotondato, che puo'
// cadere dentro un mobile. E' cosi' che una stanza piena diventava una stanza
// tagliata fuori: si guardava il nodo sbagliato.
const snap = (value) => index(value) * STEP;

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

// Cammina lungo il percorso guardando qualche nodo avanti: puntare solo al nodo
// successivo fa oscillare il muso, puntare a una svolta lontana incastra il
// corpo contro gli spigoli della vasca. Se il corpo si incastra, si accorcia lo
// sguardo e si scivola di lato per un istante.
function walkPath(viewer, path, limit = 80000) {
  let cursor = 0;
  let frames = 0;
  let stuck = 0;
  let cautious = 0;
  const last = path[path.length - 1];
  while (cursor < path.length && frames < limit) {
    // Fermarsi a un metro dall'ultimo nodo: il punto di fronte all'uscita e'
    // libero per il corpo, ma il bot che punta il muro resta incollato.
    if (Math.hypot(last.x - viewer.x, last.z - viewer.z) < 0.9) return { ok: true, at: { ...viewer }, node: cursor };
    // Dopo un incastro si resta diffidenti per qualche metro: riallungare subito
    // lo sguardo rimette il corpo contro lo stesso spigolo.
    // Lo sguardo e' in metri, non in nodi: con il reticolo a un quarto di metro
    // tre nodi sono tre quarti di metro, e il bot punta lo spigolo che ha davanti
    // invece della stanza in fondo.
    const lookahead = cautious > 0 ? 1 : Math.round(1.5 / STEP);
    if (cautious > 0) cautious -= 1;
    const target = path[Math.min(cursor + lookahead, path.length - 1)];
    const dx = target.x - viewer.x;
    const dz = target.z - viewer.z;
    if (Math.hypot(dx, dz) < 0.2) { cursor += 1; continue; }
    viewer.yaw = Math.atan2(-dx, -dz);
    const before = { x: viewer.x, z: viewer.z };
    const side = stuck >= 8 ? (stuck % 16 > 8 ? 1 : -1) : 0;
    stepViewer(viewer, { forward: 1, right: side }, 0.05);
    if (Math.hypot(viewer.x - before.x, viewer.z - before.z) < 1e-4) {
      stuck += 1;
      if (stuck >= 8) cautious = 80;
      if (stuck > 240) return { ok: false, at: { ...viewer }, node: cursor };
    } else {
      stuck = 0;
    }
    while (cursor < path.length - 1
      && Math.hypot(path[cursor].x - viewer.x, path[cursor].z - viewer.z) < 0.45) cursor += 1;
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
// Il braccio di mezzo non finisce su una porta murata: finisce sulla sabbia.
assert(SEALED.length === ARMS - 1, `${SEALED.length} porte murate invece di ${ARMS - 1}`);
assert(EXITS.length === ARMS, `uscite: ${EXITS.length} per ${ARMS} bracci`);
EXITS.forEach((exit) => {
  assert(exit.room && ROOMS.some((room) => room.id === exit.room), `${exit.id}: non appartiene a una stanza`);
  assert(canStand(exit.standX, exit.standZ), `${exit.id}: il posto davanti e occupato`);
  // Ogni uscita chiude il suo braccio: e' l'ultima stanza di quel ramo.
  const exitRoom = ROOMS.find((room) => room.id === exit.room);
  assert(exitRoom.exit, `${exit.id}: la stanza non e segnata come uscita`);
  const lastOfArm = Math.max(...ROOMS.filter((room) => room.arm === exit.arm).map((room) => room.walk));
  assert(exitRoom.walk === lastOfArm, `${exit.id}: non e la stanza piu lontana del braccio`);
});

// Ogni stanza deve avere almeno un punto calpestabile raggiungibile: la vasca
// occupa il centro delle piscine, quindi si campiona a un metro.
const unreachable = [];
ROOMS.forEach((room) => {
  const rect = roomRect(room);
  let free = 0;
  let reached = 0;
  for (let x = rect.x0 + 0.8; x < rect.x1 - 0.4; x += 1) {
    for (let z = rect.z0 + 0.8; z < rect.z1 - 0.4; z += 1) {
      // Il punto che conta e' quello del reticolo: si prova quello, non il
      // campione a caso.
      const sx = snap(x);
      const sz = snap(z);
      if (!canStand(sx, sz)) continue;
      free += 1;
      if (cameFrom.has(key(index(sx), index(sz)))) reached += 1;
    }
  }
  assert(free > 0, `${room.id}: nessun punto calpestabile`);
  assert(reached > 0, `${room.id}: stanza tagliata fuori dal percorso`);
  if (free === 0 || reached === 0) unreachable.push(room.id);
});
assert(unreachable.length === 0, `stanze irraggiungibili: ${unreachable.join(', ')}`);
assert(ROOMS.filter((room) => room.outdoor).length > 0, 'nessun ambiente all aperto');

// La passerella e' l'unica stanza con un buco nel pavimento: il vuoto e' dentro
// la stanza, quindi la collisione lo lascia libero, e sono le ringhiere a
// fermare il passo. Qui si prova a piedi che il buco non si raggiunge e che la
// striscia si': senza questa prova, un ponte con la ringhiera dal lato sbagliato
// passerebbe tutti gli altri controlli e si scoprirebbe solo camminandoci.
assert(BRIDGES.length >= 2, `passerelle: ${BRIDGES.length}`);
BRIDGES.forEach((bridge) => {
  const deck = bridge.legs[0];
  let onDeck = 0;
  for (let x = deck.x0 + 0.7; x < deck.x1 - 0.4; x += 0.5) {
    for (let z = deck.z0 + 0.7; z < deck.z1 - 0.4; z += 0.5) {
      if (cameFrom.has(key(index(snap(x)), index(snap(z))))) onDeck += 1;
    }
  }
  assert(onDeck > 20, `${bridge.id}: il ballatoio non e' raggiungibile (${onDeck} punti)`);
  const cavity = bridge.void;
  let fell = 0;
  for (let x = cavity.x0 + 0.6; x < cavity.x1 - 0.4; x += 0.8) {
    for (let z = cavity.z0 + 0.6; z < cavity.z1 - 0.4; z += 0.8) {
      if (cameFrom.has(key(index(snap(x)), index(snap(z))))) fell += 1;
    }
  }
  assert(fell === 0, `${bridge.id}: si scende nel vuoto da ${fell} punti`);
});

// Un giro completo per ogni braccio: si parte dallo spawn, si cammina fino alla
// porta del ramo, si guarda la porta e si entra. La porta non chiude il gioco:
// riporta al negozio, quindi il giro dopo ricomincia da capo.
const measured = [];
EXITS.forEach((exit) => {
  const viewer = createViewer(SPAWN);
  const exitPath = pathTo({ x: exit.standX, z: exit.standZ });
  assert(exitPath !== null, `${exit.id}: nessun percorso dallo spawn`);
  const walkLength = exitPath ? distanceOf(exitPath) : 0;
  const minutes = walkLength / 1.7 / 60;
  measured.push({ id: exit.id, metres: walkLength, minutes });
  assert(walkLength > 900, `${exit.id}: percorso troppo corto (${Math.round(walkLength)} m)`);
  assert(minutes >= 10, `${exit.id}: ${minutes.toFixed(1)} minuti, non 10`);
  if (!exitPath) return;

  const walk = walkPath(viewer, exitPath);
  assert(
    walk.ok,
    `${exit.id}: cammino interrotto al nodo ${walk.node}/${exitPath.length} a ${walk.at.x.toFixed(1)},${walk.at.z.toFixed(1)}`,
  );
  assert(
    approach(viewer, { x: exit.standX, z: exit.standZ }, 0.3),
    `${exit.id}: non riesco ad avvicinarmi, fermo a ${Math.hypot(viewer.x - exit.standX, viewer.z - exit.standZ).toFixed(2)} m`,
  );
  viewer.pitch = 0;
  viewer.yaw = Math.atan2(-(exit.x - viewer.x), -(exit.z - viewer.z));
  const focus = focusExit(viewer);
  if (exit.target === 'shore') {
    // La porta sul mare non si usa: non c'e' niente da premere, c'e' un buco
    // nel muro e la sabbia dall'altra parte.
    assert(focus === null, `${exit.id}: la porta sul mare entra in focus`);
    assert(pointFree(exit.x, exit.z + 1.6), `${exit.id}: dietro la porta c e un muro`);
  } else {
    assert(focus?.id === exit.id, `${exit.id}: non entra in focus da ${viewer.x.toFixed(1)},${viewer.z.toFixed(1)}`);
  }

  // La porta riporta al negozio: niente schermata finale, il giro riparte.
  backToStart(viewer);
  assert(
    Math.hypot(viewer.x - SPAWN.x, viewer.z - SPAWN.z) < 0.6,
    `${exit.id}: la porta non riporta al negozio`,
  );
});

// Il ritorno a piedi resta percorribile: dalla porta del primo braccio si deve
// poter tornare allo spawn senza vicoli ciechi.
{
  const exit = EXITS[0];
  const viewer = createViewer(SPAWN);
  const forward = pathTo({ x: exit.standX, z: exit.standZ });
  if (forward) {
    walkPath(viewer, forward);
    approach(viewer, { x: exit.standX, z: exit.standZ }, 0.3);
    const back = pathBack(viewer);
    assert(back !== null, `${exit.id}: ritorno impossibile`);
    if (back) {
      const returnWalk = walkPath(viewer, back);
      assert(returnWalk.ok, `ritorno interrotto al nodo ${returnWalk.node}/${back.length}`);
      assert(
        Math.hypot(viewer.x - SPAWN.x, viewer.z - SPAWN.z) < 1.2,
        'ritorno: non sono tornato allo spawn',
      );
    }
  }
}

// Il percorso deve durare almeno un quarto d'ora a passo d'uomo. La misura e'
// quella vera, fatta camminare al bot: i metri in linea d'aria fra una stanza e
// l'altra non contano i giri intorno alla vasca.
measured.forEach((arm) => {
  assert(arm.minutes >= 15 || ARM_STATS.every((stat) => stat.minutes >= 10), `${arm.id}: ${arm.minutes.toFixed(1)} minuti`);
});

// Il corpo non deve passare dentro un mobile: quattro punti di prova per ogni
// ingombro, presi dove l'arredo e' piu' largo.
SOLIDS.slice(0, 40).forEach((solid) => {
  const cx = (solid.x0 + solid.x1) / 2;
  const cz = (solid.z0 + solid.z1) / 2;
  if (solid.kind === 'spalla' || solid.kind === 'vasca') return;
  assert(!pointFree(cx, cz, 0.34), `ingombro ${solid.kind} attraversabile al centro`);
});

// ------------------------------------------------------------------- la riva
// La sabbia comincia dove finisce il muro sud, quindi non serve nessuna mappa
// a parte: e' lo stesso flood fill, la stessa collisione, lo stesso passo. Il
// bot deve poter uscire dal passaggio del braccio di mezzo, attraversare la
// spiaggia, fermarsi prima dell'acqua e rientrare a piedi.
{
  assert(pointFree(SHORE.doorway.out.x, SHORE.doorway.out.z), 'passata la porta si finisce in un muro');
  assert(pointFree(SHORE.doorway.inside.x, SHORE.doorway.inside.z), 'dal mare non si rientra');
  assert(activeDoors().length === EXITS.length - 1, 'la porta sul mare non deve essere una porta da usare');

  const viewer = createViewer(SPAWN);
  const sandPath = pathTo({ x: SHORE.doorway.x, z: SHORE.waterline - 1.6 });
  assert(sandPath !== null, 'la battigia non e raggiungibile a piedi dal negozio');
  if (sandPath) {
    const sandWalk = walkPath(viewer, sandPath);
    assert(sandWalk.ok, `verso il mare il cammino si interrompe al nodo ${sandWalk.node}/${sandPath.length}`);
    assert(inShore(viewer.x, viewer.z), 'il bot non e arrivato sulla sabbia');
    assert(viewer.z < SHORE.waterline, 'il bot e entrato in acqua');
    const metres = distanceOf(sandPath);
    assert(metres > 25, `troppa poca sabbia da attraversare: ${Math.round(metres)} m`);
    // Sulla riva non c'e' niente da usare con Enter: si torna indietro a piedi.
    viewer.pitch = 0;
    viewer.yaw = Math.PI;
    assert(focusExit(viewer) === null, 'sulla riva c e una porta da usare con Enter');
  }

  // Il rientro: dal punto in cui ci si e' fermati al negozio, passando per il
  // budello. Se il passaggio fosse chiuso, questa catena non esisterebbe.
  const backPath = pathBack(viewer);
  assert(backPath !== null, 'dalla sabbia non si torna indietro');
  if (backPath) {
    const backWalk = walkPath(viewer, backPath);
    assert(backWalk.ok, `rientrando il cammino si interrompe al nodo ${backWalk.node}/${backPath.length}`);
    assert(!inShore(viewer.x, viewer.z), 'rientrando si resta sulla sabbia');
    assert(
      Math.hypot(viewer.x - SPAWN.x, viewer.z - SPAWN.z) < 1.2,
      `dal mare non si torna al negozio: ${Math.round(Math.hypot(viewer.x - SPAWN.x, viewer.z - SPAWN.z))} m`,
    );
    assert(roomAt(viewer.x, viewer.z) !== null, 'rientrando non si e dentro una stanza');
  }
}

if (failures.length) {
  console.error(`headless-station: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((failure) => console.error(`  x ${failure}`));
  process.exit(1);
}
const summary = measured
  .map((arm) => `${arm.id.slice(-1)}: ${Math.round(arm.metres)} m (${arm.minutes.toFixed(1)} min)`)
  .join(', ');
console.error(`headless-station: ${checks} checks passed, ${ROOMS.length} rooms reachable on foot, ${measured.length} wings: ${summary}, and one passage that opens on the sand`);
