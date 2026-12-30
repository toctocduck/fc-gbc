// Gli oggetti che si spostano.
//
// Perche' due sistemi di collisione invece di uno solo. Il corpo del giocatore
// si muove sulla griglia di `pointFree()`: una funzione esatta, un controllo per
// cella, e il bot che prova il giro a piedi la attraversa tutta quante volte
// vuole (`scripts/headless-station.mjs`). Se il giocatore passasse a un motore
// fisico, quella certezza la perdiamo: i numeri del giro diventerebbero una
// simulazione che dipende dal passo di integrazione, e le centosettantotto
// stanze raggiungibili a piedi non sarebbero piu' dimostrabili.
//
// Quindi i due sistemi restano separati, e il punto in cui si toccano e' uno
// solo: la spinta. La griglia decide dove si passa; la fisica decide dove
// finiscono le cose quando le spingi.
//
// Il giocatore NON entra nella fisica come corpo rigido, e ci ho provato prima
// di rinunciarci: con un corpo cinematico che segue la camminata, il motore vede
// una compenetrazione -- il giocatore avanza dentro la cassa, perche' la griglia
// lo lascia passare -- e la risolve espellendo la cassa a nove metri al secondo.
// Non e' un parametro da tarare, e' il motore che fa il suo mestiere su un dato
// che per lui e' sbagliato. La spinta del corpo si calcola quindi qui, con un
// cerchio ai piedi e un impulso limitato alla velocita' di camminata. La fisica
// fa la parte sua, che e' quella difficile: cadere, ribaltarsi, rotolare,
// sbattere contro un muro e fermarsi.
//
// Il costo si paga solo dove serve: i corpi di una stanza nascono la prima volta
// che ci si entra, e il mondo smette di essere calcolato appena si esce. Una
// stanza senza niente da spostare non costa un solo passo di integrazione.
import { DOOR_WIDTH, PHYSICS } from './config.js';

// Gli oggetti si urtano fra loro e con i muri; il guscio della stanza tocca solo
// gli oggetti. Due gruppi bastano perche' il giocatore non e' nel mondo.
const OBJECT = 2;
const STATIC = 4;

// Una porta e' una cella aperta larga 3.2 m con uno stipite: il varco vero e'
// DOOR_WIDTH. Il guscio di una stanza si interrompe li', altrimenti si vedrebbe
// una cassa rimbalzare contro un muro invisibile in mezzo alla porta.
function gapsOf(room, axis, at, doors) {
  return doors
    .filter((door) => door.between.includes(room.index) && door.axis === axis
      && Math.abs((axis === 'z' ? door.z : door.x) - at) < 0.6)
    .map((door) => {
      const c = axis === 'z' ? door.x : door.z;
      return [c - DOOR_WIDTH / 2, c + DOOR_WIDTH / 2];
    });
}

// Un muro con dei buchi: dal bordo al primo varco, fra un varco e l'altro, e dal
// ultimo varco al bordo. Restituisce i pezzi, non i buchi, perche' i corpi da
// creare sono i pezzi.
function segments(from, to, gaps) {
  const out = [];
  let at = from;
  [...gaps].sort((a, b) => a[0] - b[0]).forEach(([gapFrom, gapTo]) => {
    if (gapFrom > at) out.push([at, Math.min(gapFrom, to)]);
    at = Math.max(at, gapTo);
  });
  if (at < to) out.push([at, to]);
  return out.filter(([a, b]) => b - a > 0.05);
}

const half = (v) => Math.max(0.02, v / 2);

export function createPhysics({ CANNON, loose = [], doors = [], options = {} }) {
  const cfg = { ...PHYSICS, ...options };

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, cfg.gravity, 0) });
  // SAP invece di Naive: con una stanza di muri piu' gli oggetti, il controllo a
  // coppie di Naive e' quadratico e si sente. SAP ordina su un asse solo, che in
  // una stanza rettangolare basta.
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;
  world.solver.iterations = 10;
  // Attrito del motore a ZERO, e non e' una svista: con qualunque coefficiente
  // realistico (da 0,1 a 0,8) una cassa spinta a 2,8 m/s si fermava entro un
  // centimetro. Misurato, non supposto: la sua equazione d'attrito, con il
  // solver a dieci iterazioni, non si comporta come un limite di forza. Invece di
  // lottare con i suoi parametri l'attrito lo applico io sotto, dove e' una riga
  // di conto e si puo' misurare: frenata = mu * g sulla componente orizzontale.
  world.defaultContactMaterial.friction = 0;
  world.defaultContactMaterial.restitution = cfg.restitution;

  const homes = new Map();
  loose.forEach((prop) => {
    if (!homes.has(prop.room)) homes.set(prop.room, []);
    homes.get(prop.room).push(prop);
  });

  const shells = new Set();
  const statics = [];
  const built = new Map(); // room id -> [{ prop, body, group, home }]
  let active = null;       // stanza in corso
  let entries = [];        // i suoi oggetti, sincronizzati a schermo
  const tmp = new CANNON.Vec3();
  const local = new CANNON.Vec3();
  const dir = new CANNON.Vec3();
  const flip = new CANNON.Quaternion();
  const offset = new CANNON.Vec3();

  function addStatic(shape, x, y, z) {
    const body = new CANNON.Body({
      mass: 0,
      shape,
      collisionFilterGroup: STATIC,
      collisionFilterMask: OBJECT,
    });
    body.position.set(x, y, z);
    world.addBody(body);
    statics.push(body);
    return body;
  }

  // Il guscio: un pavimento e quattro muri, con i varchi delle porte. Il
  // pavimento sborda di una cella oltre la stanza, e non e' pigrizia: un oggetto
  // spinto fuori da una porta deve atterrare da qualche parte invece di cadere
  // nel vuoto per sempre.
  function buildShell(room) {
    if (shells.has(room.id)) return;
    shells.add(room.id);
    const { x0, x1, z0, z1 } = room.rect;
    const margin = 3.2;
    addStatic(
      new CANNON.Box(new CANNON.Vec3((x1 - x0) / 2 + margin, 0.5, (z1 - z0) / 2 + margin)),
      (x0 + x1) / 2, -0.5, (z0 + z1) / 2,
    );
    const t = 0.6;
    const h = room.height;
    // nord e sud: il muro corre lungo x, il varco e' un intervallo di x.
    const long = (len) => new CANNON.Box(new CANNON.Vec3(half(len), h / 2, t / 2));
    segments(x0, x1, gapsOf(room, 'z', z0, doors)).forEach(([a, b]) => {
      addStatic(long(b - a), (a + b) / 2, h / 2, z0 - t / 2);
    });
    segments(x0, x1, gapsOf(room, 'z', z1, doors)).forEach(([a, b]) => {
      addStatic(long(b - a), (a + b) / 2, h / 2, z1 + t / 2);
    });
    // ovest ed est: corre lungo z, quindi si scambiano solo le mezze misure.
    const side = (len) => new CANNON.Box(new CANNON.Vec3(t / 2, h / 2, half(len)));
    segments(z0, z1, gapsOf(room, 'x', x0, doors)).forEach(([a, b]) => {
      addStatic(side(b - a), x0 - t / 2, h / 2, (a + b) / 2);
    });
    segments(z0, z1, gapsOf(room, 'x', x1, doors)).forEach(([a, b]) => {
      addStatic(side(b - a), x1 + t / 2, h / 2, (a + b) / 2);
    });
  }

  function makeBody(prop) {
    const body = new CANNON.Body({
      mass: prop.mass,
      shape: new CANNON.Box(new CANNON.Vec3(half(prop.width), half(prop.height), half(prop.depth))),
      // Smorzamento alto sull'angolo di proposito: una cassa che scivola sul
      // pavimento, per attrito, si impenna e si ribalta -- fisicamente giusto e
      // qui molesto, perche' una cassa ribaltata ai piedi di chi la spinge
      // diventa un ingombro che non si sposta piu' in nessuna direzione. Con lo
      // smorzamento alto scivola restando in piedi, e a ribaltarla ci pensa la
      // spinta volontaria o lo spigolo del muro.
      // Smorzamento lineare quasi nullo: ci pensa l'attrito qui sopra, che e'
      // costante e non esponenziale. Lo smorzamento resta solo per non lasciare
      // una cassa a girare per sempre.
      linearDamping: cfg.linearDamping,
      angularDamping: cfg.angularDamping,
      collisionFilterGroup: OBJECT,
      collisionFilterMask: STATIC | OBJECT,
      allowSleep: true,
      sleepSpeedLimit: cfg.sleepSpeed,
      sleepTimeLimit: cfg.sleepTime,
    });
    // Il gruppo dell'arredo ha l'origine in basso al centro (tutti gli arredi si
    // costruiscono da terra in su), il corpo ha l'origine nel centro: la cassa
    // nasce quindi mezza altezza piu' in su, e quando si sincronizza si torna
    // giu' della stessa quantita', ruotata.
    body.position.set(prop.x, prop.y + prop.height / 2, prop.z);
    body.quaternion.setFromEuler(0, prop.yaw, 0);
    return body;
  }

  function enter(room) {
    if (active === room.id) return;
    leave();
    active = room.id;
    buildShell(room);
    if (!built.has(room.id)) {
      built.set(room.id, (homes.get(room.id) || []).map((prop) => ({
        prop,
        group: prop.group,
        body: makeBody(prop),
        home: { x: prop.x, y: prop.y + prop.height / 2, z: prop.z, yaw: prop.yaw },
      })));
    }
    entries = built.get(room.id);
    entries.forEach((entry) => {
      if (entry.body.world !== world) world.addBody(entry.body);
    });
  }

  function leave() {
    if (!active) return;
    // Si esce: i corpi si addormentano dove sono. Non si tolgono dal mondo (al
    // ritorno sarebbero da ricostruire) ma dormire significa costo zero.
    entries.forEach((entry) => entry.body.sleep());
    active = null;
    entries = [];
  }

  // Due contatti diversi, e non e' un dettaglio: sono due domande diverse.
  //
  // SPINGERE. Cerchio contro cerchio, con il raggio dell'oggetto preso per
  // eccesso (meta' del lato piu' lungo). La direzione e' quella fra i due
  // centri, che non puo' cambiare verso mentre le cose si muovono. Con
  // l'ingombro esatto la direzione usciva dal lato piu' vicino del rettangolo, e
  // siccome l'oggetto si spostava di un centimetro la scelta si invertiva di
  // frame in frame: la cassa riceveva +2,20 e -2,20 m/s alternati e vibrava sul
  // posto invece di andarsene. Misurato, non ipotizzato.
  function pushOf(entry, x, z, radius) {
    const dx = entry.body.position.x - x;
    const dz = entry.body.position.z - z;
    const d = Math.hypot(dx, dz);
    const reach = Math.max(entry.prop.width, entry.prop.depth) / 2 + radius;
    if (d >= reach || d < 1e-4) return null;
    return { dx: dx / d, dz: dz / d, deep: reach - d };
  }

  // FERMARE IL GIOCATORE. Cerchio contro rettangolo, esatto, nel sistema
  // dell'oggetto (una cassa ribaltata mostra un ingombro diverso da quello che
  // aveva in negozio). Qui l'approssimazione si vedrebbe: col raggio per eccesso
  // si finirebbe fermi a un metro dal fianco di un cancello lungo due metri, e
  // sembrerebbe un muro invisibile.
  function blocked(x, z, radius) {
    return entries.some((entry) => {
      const { body, prop } = entry;
      const hw = half(prop.width);
      const hd = half(prop.depth);
      tmp.set(x - body.position.x, 0, z - body.position.z);
      body.quaternion.conjugate(flip);
      flip.vmult(tmp, local);
      const cx = Math.max(-hw, Math.min(hw, local.x));
      const cz = Math.max(-hd, Math.min(hd, local.z));
      return Math.hypot(local.x - cx, local.z - cz) < radius;
    });
  }

  function pushByBody(viewer) {
    entries.forEach((entry) => {
      const push = pushOf(entry, viewer.x, viewer.z, cfg.touch);
      if (!push) return;
      const { body } = entry;
      const along = body.velocity.x * push.dx + body.velocity.z * push.dz;
      // La velocita' voluta cresce con la compenetrazione e si ferma al passo:
      // un oggetto spinto dal corpo va via alla velocita' di chi lo spinge, non a
      // quella che servirebbe al motore per liberarsi.
      const want = Math.min(cfg.walkPush, Math.max(0.35, push.deep * cfg.pushGain));
      if (along >= want - 0.02) return;
      body.wakeUp();
      const dv = want - along;
      // Applicato al baricentro: nessun momento aggiunto, quindi la spinta non
      // fa impennare niente. A ribaltare un oggetto ci pensa la spinta
      // volontaria, che e' un colpo solo e puo' permettersi di agire in alto.
      body.velocity.x += dv * push.dx;
      body.velocity.z += dv * push.dz;
      // E niente dondolio: l'attrito del pavimento, mentre scivola, la fa
      // impennare, e un oggetto che si impenna dondola invece di andarsene.
      body.angularVelocity.scale(0.5, body.angularVelocity);
    });
  }

  // L'attrito, quello vero: una decelerazione costante contraria al moto
  // orizzontale, applicata solo agli oggetti che stanno strisciando su un
  // pavimento (cioe' quelli che non stanno cadendo ne' volando).
  function applyFriction(dt) {
    const brake = cfg.friction * Math.abs(cfg.gravity) * dt;
    entries.forEach(({ body }) => {
      if (body.sleepState === CANNON.Body.SLEEPING) return;
      if (Math.abs(body.velocity.y) > 0.5) return;
      const speed = Math.hypot(body.velocity.x, body.velocity.z);
      if (speed < 1e-4) return;
      const keep = Math.max(0, speed - brake) / speed;
      body.velocity.x *= keep;
      body.velocity.z *= keep;
      // La rotazione attorno all'asse verticale segue l'attrito: una cassa non
      // continua a girare su se stessa quando si ferma.
      body.angularVelocity.y *= keep;
    });
  }

  function sync() {
    entries.forEach(({ body, group, prop }) => {
      if (!group) return;
      // L'origine del gruppo e' in basso, quella del corpo nel centro: si torna
      // giu' di mezza altezza, ruotata come il corpo, altrimenti l'arredo
      // galleggia di venti centimetri appena si inclina.
      offset.set(0, -prop.height / 2, 0);
      body.quaternion.vmult(offset, tmp);
      group.position.set(body.position.x + tmp.x, body.position.y + tmp.y, body.position.z + tmp.z);
      group.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    });
  }

  // Quello che si guarda e si puo' raggiungere: il piu' vicino dentro il cono.
  function aimed(viewer) {
    if (!entries.length) return null;
    const fx = -Math.sin(viewer.yaw);
    const fz = -Math.cos(viewer.yaw);
    let best = null;
    let bestD = Infinity;
    entries.forEach((entry) => {
      const dx = entry.body.position.x - viewer.x;
      const dz = entry.body.position.z - viewer.z;
      const d = Math.hypot(dx, dz);
      const reach = cfg.reach + Math.max(entry.prop.width, entry.prop.depth) / 2;
      if (d > reach || d < 0.01) return;
      if ((dx * fx + dz * fz) / d < cfg.aim) return;
      if (d < bestD) { bestD = d; best = entry; }
    });
    return best;
  }

  // La spinta volontaria: un impulso, non una velocita' scritta. Impulso = massa
  // x velocita', con la velocita' che scende al crescere della massa: il cartello
  // da due chili parte a 2,8 m/s e vola, il carrello da venti si ferma a 1,4. Un
  // impulso fisso avrebbe dato al cartello la stessa spinta di un divano; un
  // impulso proporzionale alla massa avrebbe dato a tutti la stessa velocita'.
  // Sono due modi diversi di sbagliare, e si sentono tutti e due.
  function shove(viewer) {
    const target = aimed(viewer);
    if (!target) return null;
    const fx = -Math.sin(viewer.yaw);
    const fz = -Math.cos(viewer.yaw);
    const speed = Math.min(cfg.shoveSpeed, cfg.shoveMomentum / Math.max(1, target.prop.mass));
    const kick = target.prop.mass * speed;
    target.body.wakeUp();
    // Al baricentro, quindi senza momento: l'oggetto scivola. Applicata in alto
    // (ci ho provato, sembrava piu' bello) la cassa riceveva 4,7 rad/s di rotazione
    // e si ribaltava *sul posto*: lo spigolo batteva sul pavimento, il motore la
    // respingeva indietro e dopo un secondo e mezzo era tornata dov'era, spostata
    // di un centimetro. Un oggetto che si ribalta quando sbatte contro il muro e'
    // una conseguenza; un oggetto che si ribalta quando lo spingi e' un difetto.
    target.body.applyImpulse(new CANNON.Vec3(fx * kick, kick * 0.16, fz * kick));
    return target.prop;
  }

  function step(dt, viewer, room, pressing = true) {
    if (!room || !(homes.get(room.id) || []).length) {
      leave();
      return false;
    }
    enter(room);
    // Si spinge quando si sta *cercando* di camminare, non quando ci si muove:
    // contro una cassa che non cede la velocita' e' zero, e fermare la spinta li'
    // vorrebbe dire restare incastrati contro l'oggetto per sempre.
    if (pressing) pushByBody(viewer);
    world.step(cfg.step, Math.min(dt, 0.1), cfg.substeps);
    applyFriction(Math.min(dt, 0.1));
    // Fuori dal mondo (caduto da un varco, o sotto il pavimento per un numero
    // andato storto): torna a casa invece di sparire. Un oggetto che sparisce e'
    // un bug, un oggetto che ricompare dove l'hai trovato e' una regola.
    entries.forEach((entry) => {
      if (entry.body.position.y > -1.2) return;
      entry.body.position.set(entry.home.x, entry.home.y, entry.home.z);
      entry.body.quaternion.setFromEuler(0, entry.home.yaw, 0);
      entry.body.velocity.setZero();
      entry.body.angularVelocity.setZero();
      entry.body.sleep();
    });
    sync();
    return true;
  }

  function info() {
    return {
      engine: 'cannon-es',
      rooms: homes.size,
      bodies: [...built.values()].reduce((n, list) => n + list.length, 0),
      active: active ? entries.length : 0,
      room: active,
      statics: statics.length,
      awake: entries.filter((entry) => entry.body.sleepState !== CANNON.Body.SLEEPING).length,
    };
  }

  return { step, shove, aimed, blocked, info, world };
}
