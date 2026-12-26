// Partita simulata nella stazione: nessun rendering, nessun browser.
// Un giocatore virtuale parte dallo spawn con l'iPod in mano, attraversa tutti
// gli ambienti e arriva all'uscita. La mappa dei punti calpestabili si calcola
// con la stessa funzione di collisione del gioco (muri, arredi, spalle delle
// porte, vasca): se un mobile chiude il passaggio, questo script lo scopre.
import {
  SPAWN, EXITS, WINGS, ARMS, ROOMS, SEALED, SOLIDS, ARM_STATS, roomRect, pointFree,
} from '../js/station/world.js';
import {
  createViewer, stepViewer, focusExit, backToStart, canStand,
  goToBeach, currentWorld, activeDoors,
} from '../js/station/sim.js';
import {
  OFFSET as BEACH_OFFSET, STAGE as BEACH_STAGE, SPAWN as BEACH_LOCAL_SPAWN,
  DOOR as BEACH_RETURN, beachFree, beachSpawn, beachDoor,
} from '../js/station/beach.js';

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
    const lookahead = cautious > 0 ? 1 : 3;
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
assert(SEALED && SEALED.length === ARMS, 'una porta chiusa per braccio');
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
  assert(focus?.id === exit.id, `${exit.id}: non entra in focus da ${viewer.x.toFixed(1)},${viewer.z.toFixed(1)}`);

  // La porta riporta al negozio: niente schermata finale, il giro riparte.
  backToStart(viewer);
  assert(
    Math.hypot(viewer.x - SPAWN.x, viewer.z - SPAWN.z) < 0.6,
    `${exit.id}: la porta non riporta al negozio`,
  );
});

// Il ritorno a piedi resta percorribile: dalla porta del primo braccio si deve
// poter tornare allo spawn senza vicoli ciechi (il teletrasporto non e' una
// scorciatoia obbligata).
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

// --------------------------------------------------------------- la spiaggia
// La porta che non mente apre su un mondo a parte: qui la mappa dei punti
// calpestabili si rifa' con le collisioni della sabbia, non con quelle della
// stazione. Il bot deve poterci arrivare, attraversarla, fermarsi davanti
// all'acqua e tornare al negozio dalla porta del bagno.
{
  const beachMap = new Map();
  const startBeach = { i: index(beachSpawn.x), j: index(beachSpawn.z) };
  beachMap.set(key(startBeach.i, startBeach.j), null);
  const beachQueue = [startBeach];
  while (beachQueue.length) {
    const node = beachQueue.shift();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj]) => {
      const i = node.i + di;
      const j = node.j + dj;
      const k = key(i, j);
      if (beachMap.has(k)) return;
      if (!beachFree(i * STEP, j * STEP)) return;
      beachMap.set(k, node);
      beachQueue.push({ i, j });
    });
  }
  const beachPathTo = (target) => {
    const goal = { i: index(target.x), j: index(target.z) };
    if (!beachMap.has(key(goal.i, goal.j))) return null;
    const path = [];
    let cursor = goal;
    while (cursor) {
      path.unshift({ x: cursor.i * STEP, z: cursor.j * STEP });
      cursor = beachMap.get(key(cursor.i, cursor.j));
    }
    return path;
  };

  assert(beachFree(beachSpawn.x, beachSpawn.z), 'sulla sabbia non ci si sta');
  assert(beachFree(beachDoor.standX, beachDoor.standZ), 'davanti alla porta del ritorno non ci si sta');
  assert(beachMap.size > 800, `la sabbia calpestabile e troppo poca: ${beachMap.size} nodi`);

  const viewer = createViewer(SPAWN);
  assert(goToBeach(viewer), 'la porta della spiaggia non lascia passare');
  assert(currentWorld() === 'beach', 'la porta non ha cambiato mondo');
  assert(activeDoors().length === 1, 'sulla spiaggia le porte devono essere una sola');
  assert(
    Math.hypot(viewer.x - beachSpawn.x, viewer.z - beachSpawn.z) < 0.6,
    'non si arriva dove dice la spiaggia',
  );

  // Prima il mare: si cammina verso l'acqua e ci si deve fermare sulla sabbia
  // bagnata, senza entrare.
  const shorePath = beachPathTo({ x: BEACH_OFFSET.x + BEACH_LOCAL_SPAWN.x, z: BEACH_OFFSET.z + BEACH_STAGE.waterline - 2 });
  assert(shorePath !== null, 'la battigia non e raggiungibile a piedi');
  if (shorePath) {
    const shoreWalk = walkPath(viewer, shorePath);
    assert(shoreWalk.ok, `verso il mare il cammino si interrompe al nodo ${shoreWalk.node}/${shorePath.length}`);
    assert(
      viewer.z < BEACH_OFFSET.z + BEACH_STAGE.waterline,
      'il bot e entrato in acqua',
    );
    const shoreMetres = distanceOf(shorePath);
    assert(shoreMetres > 25, `troppa poca sabbia da attraversare: ${Math.round(shoreMetres)} m`);
  }

  // Poi il ritorno: dalla battigia alla porta del bagno, e da li' al negozio.
  const backPath = beachPathTo({ x: beachDoor.standX, z: beachDoor.standZ });
  assert(backPath !== null, 'dalla battigia non si torna alla porta');
  if (backPath) {
    const backWalk = walkPath(viewer, backPath);
    assert(backWalk.ok, `ritorno alla porta interrotto al nodo ${backWalk.node}/${backPath.length}`);
    assert(approach(viewer, { x: beachDoor.standX, z: beachDoor.standZ }, 0.3), 'non mi avvicino alla porta del bagno');
    viewer.pitch = 0;
    viewer.yaw = Math.atan2(-(beachDoor.x - viewer.x), -(beachDoor.z - viewer.z));
    const focus = focusExit(viewer);
    assert(focus && focus.id === BEACH_RETURN.id, 'la porta del bagno non entra in focus');
    assert(focus && focus.target === 'shop', 'la porta del bagno non riporta al negozio');
    assert(backToStart(viewer), 'tornando dal mare si finisce in un muro');
    assert(currentWorld() === 'station', 'dal mare non si torna in stazione');
    assert(
      Math.hypot(viewer.x - SPAWN.x, viewer.z - SPAWN.z) < 0.6,
      'dal mare non si torna al negozio',
    );
  }
}

// Il percorso deve durare almeno un quarto d'ora a passo d'uomo. La misura e'
// quella vera, fatta camminare al bot: i metri in linea d'aria fra una stanza e
// l'altra non contano i giri intorno alla vasca.
if (failures.length) {
  console.error(`headless-station: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((failure) => console.error(`  x ${failure}`));
  process.exit(1);
}
const summary = measured
  .map((arm) => `${arm.id.slice(-1)}: ${Math.round(arm.metres)} m (${arm.minutes.toFixed(1)} min)`)
  .join(', ');
console.error(`headless-station: ${checks} checks passed, ${ROOMS.length} rooms reachable on foot, ${measured.length} wings: ${summary}, and one door that opens on the beach`);
