// La fisica degli oggetti, provata col motore vero e senza browser.
//
// Qui non c'e' un finto cannon: il motore e' quello che gira nel gioco, 346 KB
// di JavaScript puro che in node si importa come in una pagina. E' l'unico modo
// per provare davvero quello che conta, cioe' che una cassa cada, si posi, si
// lasci spingere e non attraversi un muro. Un finto motore proverebbe solo che
// ho scritto le righe che volevo leggere.
//
// Quello che si prova qui e' la *separazione*: la griglia del giocatore resta
// quella di pointFree() e questi test non la toccano; il motore fisico prende in
// carico solo gli arredi dichiarati `loose`, e chi e' `loose` non sta nei SOLIDS.
import { readFile } from 'node:fs/promises';
import * as CANNON from '../js/vendor/cannon-es.js';
import { createPhysics } from '../js/station/physics.js';
import { PHYSICS, KEYS } from '../js/station/config.js';
import {
  ROOMS, LOOSE, DOORS, SOLIDS, PROP_SIZES, SPAWN, pointFree,
} from '../js/station/world.js';

const failures = [];
let checks = 0;

function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

function equal(actual, expected, message) {
  checks += 1;
  if (actual !== expected) failures.push(`${message}: ${JSON.stringify(actual)} invece di ${JSON.stringify(expected)}`);
}

function near(actual, expected, tolerance, message) {
  checks += 1;
  if (!(Math.abs(actual - expected) <= tolerance)) failures.push(`${message}: ${actual} invece di ${expected} (+-${tolerance})`);
}

// Il gruppo di un arredo, finto al punto giusto: la fisica gli parla solo con
// position.set e quaternion.set, e questi due registrano dove finisce.
function fakeGroup() {
  return {
    position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    quaternion: { x: 0, y: 0, z: 0, w: 1, set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; } },
  };
}

// Una stanza finta ma regolare: 10 x 8 m, soffitto 3, una porta a sud.
const TEST_ROOM = {
  index: 0,
  id: 'prova',
  height: 3,
  rect: { x0: 0, x1: 10, z0: 0, z1: 8 },
};
const TEST_DOORS = [{ x: 5, z: 8, axis: 'z', between: [0, 1] }];

function roomWith(specs, { doors = [] } = {}) {
  const loose = specs.map((spec, i) => ({
    id: `t${i}`,
    kind: 'boxes',
    room: TEST_ROOM.id,
    yaw: 0,
    group: fakeGroup(),
    ...spec,
  }));
  const physics = createPhysics({ CANNON, loose, doors });
  return { physics, loose };
}

const box = { x: 5, y: 0, z: 4, width: 1, depth: 1, height: 1, mass: 10 };
const viewer = { x: 5, z: 6.6, yaw: 0, pitch: 0 };

// ------------------------------------------------------------ il motore c'e'
ok(typeof CANNON.World === 'function', 'cannon-es si importa e ha un World');
ok(typeof CANNON.Body === 'function' && typeof CANNON.Box === 'function', 'ci sono Body e Box');
const manifest = JSON.parse(await readFile('assets/manifest.json', 'utf8'));
const engine = manifest.assets.find((asset) => asset.name && asset.name.includes('cannon'));
ok(engine, 'il motore fisico e dichiarato nel manifest');
equal(engine && engine.license, 'MIT', 'cannon-es e MIT, e la licenza e ammessa');
equal(engine && engine.modified, false, 'il file del motore non e modificato: si usa com e');
ok(engine && engine.source.includes('cannon-es'), 'il manifest dice da dove viene');

// ------------------------------------------------- il motore resta iniettato
// Il vincolo del progetto: nessun modulo si importa il motore da solo, glielo si
// passa. Se un giorno qualcuno scrive `import ... from 'cannon-es'` dentro
// physics.js, questo test cade e la ragione e' scritta qui sopra.
const physicsSource = await readFile('js/station/physics.js', 'utf8');
ok(!/from\s+['"].*cannon/.test(physicsSource), 'physics.js non si importa cannon da solo: lo riceve');
ok(!/from\s+['"]three['"]/.test(physicsSource), 'physics.js non conosce three: parla solo di posizioni');

// ------------------------------------------------------ chi si puo' spostare
ok(LOOSE.length >= 10, 'ci sono abbastanza oggetti spostabili da incontrare');
const solidKeys = new Set(SOLIDS.map((solid) => solid.kind));
LOOSE.forEach((prop) => {
  ok(PROP_SIZES[prop.kind] && PROP_SIZES[prop.kind].loose > 0, `${prop.kind} dichiara una massa`);
  ok(prop.mass > 0, `${prop.id} ha una massa positiva`);
  // L'invariante che tiene in piedi tutto: se un oggetto spostabile restasse nei
  // SOLIDS, la collisione a piedi continuerebbe a fermare il giocatore dove
  // l'oggetto non e' piu'.
  ok(!solidKeys.has(prop.kind), `${prop.kind} spostabile non deve stare nei SOLIDS`);
});
// Il negozio e' la prima stanza: se li' non c'e' niente da spostare, la fisica
// esiste ma nessuno la incontra.
const shopLoose = LOOSE.filter((prop) => prop.room === ROOMS[0].id);
ok(shopLoose.length >= 2, 'nel negozio iniziale c e piu di un oggetto da spostare');

// ------------------------------------------------ cade, si posa e si addormenta
{
  const { physics, loose } = roomWith([{ ...box, y: 2, x: 3, z: 3 }]);
  for (let i = 0; i < 180; i += 1) physics.step(1 / 60, { ...viewer, x: 3, z: 6 }, TEST_ROOM, false);
  const info = physics.info();
  equal(info.active, 1, 'un corpo attivo nella stanza di prova');
  // Il gruppo e' sceso dal centro del corpo alla sua base: a terra vale 0.
  const y = loose[0].group.position.y;
  near(y, 0, 0.08, 'la cassa e finita a terra, con la base sul pavimento');
  equal(info.awake, 0, 'dopo tre secondi la cassa dorme, e non costa piu niente');
}

// ------------------------------------------------- non attraversa un muro
{
  const { physics, loose } = roomWith([{ ...box, x: 9.2, z: 4 }]);
  for (let i = 0; i < 300; i += 1) {
    physics.step(1 / 60, { ...viewer, x: 6, z: 4, yaw: Math.PI / 2 }, TEST_ROOM, false);
    if (loose[0].group.position.x > 10.4) break;
    physics.shove({ x: 6, z: 4, yaw: Math.PI / 2 });
  }
  ok(loose[0].group.position.x < TEST_ROOM.rect.x1 + 0.4, 'la cassa spinta contro il muro non lo attraversa');
}

// ----------------------------------------------------- il giocatore la spinge
// Come in main.js: prima si cammina (fermandosi dove la fisica dice che c'e' un
// oggetto), poi si fa un passo di fisica. Se le due cose fossero invertite, il
// giocatore entrerebbe dentro la cassa e il conto non vorrebbe dire niente.
{
  const { physics, loose } = roomWith([{ ...box, x: 5, z: 4 }]);
  const viewer2 = { x: 5, z: 6.4, yaw: 0 };
  let fastest = 0;
  let inside = false;
  for (let i = 0; i < 240; i += 1) {
    const nextZ = viewer2.z - 1.7 * (1 / 60);
    if (!physics.blocked(viewer2.x, nextZ, 0.34)) viewer2.z = nextZ;
    else inside = true;
    physics.step(1 / 60, viewer2, TEST_ROOM, true);
    const body = physics.world.bodies.find((b) => b.mass > 0);
    fastest = Math.max(fastest, Math.hypot(body.velocity.x, body.velocity.z));
  }
  ok(loose[0].group.position.z < 4 - 0.3, `camminando addosso alla cassa, la cassa si sposta in avanti (spostata di ${(4 - loose[0].group.position.z).toFixed(2)} m)`);
  ok(fastest < PHYSICS.walkPush + 0.3, `la cassa non viene sparata: ${fastest.toFixed(2)} m/s al massimo`);
  ok(inside, 'il giocatore si ferma contro la cassa invece di attraversarla');
}

// -------------------------------------------------------- la spinta volontaria
{
  const { physics, loose } = roomWith([{ ...box, x: 5, z: 4 }]);
  physics.step(1 / 60, { x: 5, z: 5.2, yaw: 0 }, TEST_ROOM, false);
  const before = { ...loose[0].group.position };
  const shoved = physics.shove({ x: 5, z: 5.2, yaw: 0 });
  ok(shoved && shoved.kind === 'boxes', 'la spinta trova la cassa che si guarda');
  // Un secondo e mezzo, non mezzo: un oggetto spinto scivola, rallenta e si
  // ferma, e misurarlo dopo mezzo secondo misura l'attrito, non la spinta.
  for (let i = 0; i < 90; i += 1) physics.step(1 / 60, { x: 5, z: 5.2, yaw: 0 }, TEST_ROOM, false);
  ok(loose[0].group.position.z < before.z - 0.3, `la spinta sposta la cassa in avanti (di ${(before.z - loose[0].group.position.z).toFixed(2)} m)`);
  // Guardare altrove non basta a spingere, e nemmeno essere troppo lontani.
  equal(physics.shove({ x: 5, z: 5.2, yaw: Math.PI }), null, 'guardando dall altra parte non si spinge niente');
  equal(physics.shove({ x: 5, z: 7.4, yaw: 0 }), null, 'a tre metri dalla cassa non si spinge piu niente');
}

// -------------------------------- una stanza senza niente da spostare e gratis
{
  const { physics } = roomWith([{ ...box, room: 'altra' }]);
  const empty = { ...TEST_ROOM, id: 'vuota' };
  equal(physics.step(1 / 60, viewer, empty, true), false, 'in una stanza senza oggetti la fisica non fa un passo');
  equal(physics.info().bodies, 0, 'e non costruisce nemmeno un corpo');
  equal(physics.blocked(5, 4, 0.34), false, 'e non ferma il giocatore da nessuna parte');
}

// ------------------------------------------------------------- la stessa fine
// Due partite identiche finiscono nello stesso punto: senza questo, un test che
// misura una posizione sarebbe una scommessa.
{
  const run = () => {
    const { physics, loose } = roomWith([{ ...box, x: 5, z: 4 }]);
    for (let i = 0; i < 240; i += 1) physics.step(1 / 60, { x: 5, z: 6.6, yaw: 0 }, TEST_ROOM, false);
    physics.shove({ x: 5, z: 6.6, yaw: 0 });
    for (let i = 0; i < 120; i += 1) physics.step(1 / 60, { x: 5, z: 6.6, yaw: 0 }, TEST_ROOM, false);
    return loose[0].group.position;
  };
  const a = run();
  const b = run();
  near(a.x, b.x, 1e-9, 'due partite identiche portano la cassa nello stesso punto');
  near(a.z, b.z, 1e-9, 'e sullo stesso asse');
}

// ------------------------------------------------------ il negozio vero, quello del gioco
{
  const shop = ROOMS[0];
  const loose = LOOSE.filter((prop) => prop.room === shop.id).map((prop) => ({ ...prop, group: fakeGroup() }));
  const physics = createPhysics({ CANNON, loose, doors: DOORS });
  // Il giocatore entra e resta fermo due secondi: niente deve muoversi.
  const start = loose.map((prop) => ({ x: prop.x, z: prop.z }));
  for (let i = 0; i < 120; i += 1) physics.step(1 / 60, { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw || 0 }, shop, false);
  const info = physics.info();
  equal(info.active, 2, 'nel negozio ci sono due oggetti spostabili');
  ok(info.statics >= 5, 'il guscio della stanza ha pavimento e quattro lati');
  loose.forEach((prop, i) => near(prop.group.position.y, 0, 0.08, `l oggetto ${i} del negozio si posa sul pavimento`));
  loose.forEach((prop, i) => {
    near(prop.group.position.x, start[i].x, 0.08, `l oggetto ${i} del negozio resta dove e`);
    near(prop.group.position.z, start[i].z, 0.08, `l oggetto ${i} del negozio non si sposta da solo`);
  });
  ok(!physics.blocked(SPAWN.x, SPAWN.z, 0.34), 'lo spawn non e occupato da un oggetto spostabile');
  // Lo spawn resta libero per la griglia: la fisica non ha toccato quella.
  ok(pointFree(SPAWN.x, SPAWN.z, 0.34), 'lo spawn resta libero per la collisione a piedi');
}

// -------------------------------------------- il percorso che il browser percorre
// main.js carica il motore con un import relativo. Se il percorso cambia e il
// file resta dov'era, in browser la fisica non arriva e nessuno se ne accorge
// (degrada in silenzio, che e' voluto): questo test lo dice invece.
{
  const main = await readFile('js/station/main.js', 'utf8');
  const hit = main.match(/import\('([^']*cannon[^']*)'\)/);
  ok(hit, 'main.js carica il motore fisico con un import esplicito');
  if (hit) {
    const target = new URL(hit[1], 'file:///home/tommaso/Applications/fc-gbc/js/station/main.js');
    let exists = true;
    try {
      await readFile(new URL(target).pathname, 'utf8');
    } catch { exists = false; }
    ok(exists, `il motore che main.js importa esiste davvero: ${hit[1]}`);
  }
}

// ------------------------------------------- non si resta chiusi dentro niente
// Se un oggetto finisce sotto il giocatore, il blocco e' vero in ogni direzione.
// Deve valere il contrario: chi e' dentro puo' uscire.
{
  const { createViewer, stepViewer } = await import('../js/station/sim.js');
  const trapped = createViewer({ x: SPAWN.x, z: SPAWN.z, yaw: 0 });
  const startZ = trapped.z;
  for (let i = 0; i < 30; i += 1) stepViewer(trapped, { forward: 1 }, 1 / 60, () => true);
  ok(Math.abs(trapped.z - startZ) > 0.2, 'dentro un oggetto il giocatore riesce comunque a uscirne');
}

// ---------------------------------------------------------------- il comando
equal(KEYS.shove.join(','), 'k,K', 'K spinge');
ok(PHYSICS.shoveSpeed > 0 && PHYSICS.shoveMomentum > 0, 'la spinta ha una velocita e un tetto di quantita di moto');

if (failures.length) {
  console.error(`smoke-physics: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-physics: ${checks} checks passed`);
