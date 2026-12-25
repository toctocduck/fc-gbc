// Partita simulata nella stazione: nessun rendering, nessun browser.
// Un giocatore virtuale parte dallo spawn, cammina cella per cella lungo un
// percorso trovato con BFS e legge i terminali. Se un terminale non e'
// raggiungibile a piedi, questo script fallisce.
import { CELL } from '../js/station/config.js';
import { SPAWN, TERMINALS, WINGS, ROOMS, SEALED, isOpenCell, cellCenter } from '../js/station/world.js';
import { createViewer, stepViewer, focusTerminal, canStand } from '../js/station/sim.js';

const failures = [];
let checks = 0;

function assert(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

function cellOf(point) {
  return { x: Math.floor(point.x / CELL), y: Math.floor(point.z / CELL) };
}

function bfs(from, to) {
  const key = (cell) => `${cell.x},${cell.y}`;
  const queue = [from];
  const cameFrom = new Map([[key(from), null]]);
  while (queue.length) {
    const cell = queue.shift();
    if (cell.x === to.x && cell.y === to.y) {
      const path = [];
      let cursor = cell;
      while (cursor) {
        path.unshift(cursor);
        cursor = cameFrom.get(key(cursor));
      }
      return path;
    }
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const next = { x: cell.x + dx, y: cell.y + dy };
      if (!isOpenCell(next.x, next.y)) return;
      if (cameFrom.has(key(next))) return;
      cameFrom.set(key(next), cell);
      queue.push(next);
    });
  }
  return null;
}

// Cammina verso un punto: si punta il muso e si tiene premuto avanti.
function walkTo(viewer, target, limit = 900) {
  let frames = 0;
  while (frames < limit) {
    const dx = target.x - viewer.x;
    const dz = target.z - viewer.z;
    if (Math.hypot(dx, dz) < 0.18) return true;
    viewer.yaw = Math.atan2(-dx, -dz);
    stepViewer(viewer, { forward: 1 }, 0.05);
    frames += 1;
  }
  return false;
}

const viewer = createViewer(SPAWN);
assert(
  Math.floor(viewer.x / CELL) === Math.floor(SPAWN.x / CELL),
  'lo spawn non e nella cella dichiarata',
);

const spawnCell = cellOf(viewer);
assert(isOpenCell(spawnCell.x, spawnCell.y), 'lo spawn cade dentro un muro');

const releases = TERMINALS.filter((terminal) => terminal.kind === 'release');
assert(releases.length === WINGS, `terminali release: ${releases.length}, attesi ${WINGS}`);
assert(WINGS === ROOMS.filter((room) => room.role === 'ascolto').length, 'una sala d ascolto per release');
assert(SEALED, 'la porta chiusa esiste');

// Il percorso deve essere lungo: si deve camminare per arrivare alla release
// successiva, non aprirla dalla cassa. Soglia bassa di proposito, quello che
// conta e' l'ordine di grandezza.
let walked = 0;
const listening = ROOMS.filter((room) => room.role === 'ascolto').sort((a, b) => a.walk - b.walk);
listening.forEach((room) => {
  walked += bfs(spawnCell, { x: Math.floor(room.center.x / CELL), y: Math.floor(room.center.z / CELL) }).length;
});
assert(walked > listening.length * 12, `percorso troppo corto: ${walked} celle per ${listening.length} sale`);

for (const terminal of TERMINALS) {
  const path = bfs(spawnCell, { x: terminal.stand.cx, y: terminal.stand.cy });
  assert(path !== null, `${terminal.label}: nessun percorso dallo spawn`);
  if (!path) continue;

  // Ogni cella del percorso deve essere aperta e il suo centro calpestabile.
  path.forEach((cell) => {
    const center = cellCenter(cell.x, cell.y);
    assert(isOpenCell(cell.x, cell.y), `${terminal.label}: cella chiusa nel percorso`);
    assert(canStand(center.x, center.z), `${terminal.label}: centro non calpestabile in ${cell.x},${cell.y}`);
  });

  const walked = [];
  for (const cell of path.slice(1)) {
    const center = cellCenter(cell.x, cell.y);
    walked.push(walkTo(viewer, center));
  }
  assert(walked.every(Boolean), `${terminal.label}: cammino interrotto a ${walked.indexOf(false)}`);
  viewer.pitch = 0;
  viewer.yaw = Math.atan2(terminal.n.x, terminal.n.z);
  const focus = focusTerminal(viewer);
  assert(focus?.id === terminal.id, `${terminal.label}: non entra in focus da ${viewer.x.toFixed(1)},${viewer.z.toFixed(1)}`);
  // Torna indietro senza teletrasporti: il percorso deve essere percorribile in entrambi i sensi.
  for (const cell of path.slice(1).reverse()) {
    const center = cellCenter(cell.x, cell.y);
    walkTo(viewer, center);
  }
  walkTo(viewer, cellCenter(spawnCell.x, spawnCell.y));
}

if (failures.length) {
  console.error(`headless-station: ${checks - failures.length}/${checks} controlli passati`);
  failures.forEach((failure) => console.error(`  x ${failure}`));
  process.exit(1);
}

console.log(`headless-station: ${checks} controlli passati, ${TERMINALS.length} terminali raggiungibili a piedi`);
