// Builds and draws the real scene with a fake three.js, to catch a code error
// (not a rendering one) without opening a browser.
import { installFakeThree } from './fake-three.mjs';

const problems0 = [];

const THREE = installFakeThree();
const { createScene } = await import('../js/station/scene.js');
const world = await import('../js/station/world.js');
const { CELL, TORCH } = await import('../js/station/config.js');
const { renderSize, BASE } = await import('../js/station/viewport.js');

const canvas = globalThis.document.createElement('canvas');
const scene = createScene(canvas, { three: THREE });

// The iPod in hand: it has to exist, be attached to the camera and survive a
// track change with no error.
const info0 = scene.info();
if (info0.ipod !== true) problems0.push('iPod not attached to the camera');

// Le due mani: l'iPod a destra, la torcia a sinistra. E la luce parte dalla
// lente della torcia, non da dietro il lettore: era quello il difetto che a
// schermo si vedeva come un fascio che usciva dall'iPod.
const hands = info0.hands || {};
if (!hands.torch) problems0.push('la torcia non sta in mano');
else {
  if (!(hands.torch.x < -0.15)) problems0.push('la torcia non sta a sinistra');
  if (!(hands.ipod && hands.ipod.x > 0.15)) problems0.push('l iPod non sta piu a destra');
  if (!(hands.torch.z < -0.2 && hands.torch.z > -0.6)) problems0.push('la torcia non e davanti alla camera');
  const light = info0.torchLight || {};
  if (!(light.x < -0.1)) problems0.push('la luce della torcia parte ancora da destra, cioe da dietro l iPod');
  const reach = Math.hypot(light.x - hands.torch.x, light.y - hands.torch.y, light.z - hands.torch.z);
  if (!(reach > 0.10 && reach < 0.25)) problems0.push(`la luce non parte dalla lente (${reach.toFixed(3)} m dal pugno)`);
}

// Lo schermo e' il gioco: la scena deve saper cambiare forma, e le due cose in
// mano devono restare ai bordi invece di scivolare verso il centro. Si prova
// sulle due macchine vere di chi gioca, non su un numero inventato.
{
  const handFraction = (x, z, fov, aspect) => (x / -z) / (Math.tan((fov * Math.PI / 180) / 2) * aspect);
  const ipodFraction = handFraction(hands.ipod.x, hands.ipod.z, 70, 4 / 3);
  const machines = [[1440, 900], [3440, 1440], [3840, 2160], [1366, 768]];
  machines.forEach(([vw, vh]) => {
    const size = renderSize(vw, vh, BASE.h);
    if (!size) { problems0.push(`nessuna misura per ${vw}x${vh}`); return; }
    const got = scene.resize(size.w, size.h);
    if (got.w !== size.w || got.h !== size.h) problems0.push(`resize non applica la misura a ${vw}x${vh}`);
    const now = scene.info().hands;
    const light = scene.info().torchLight;
    const fraction = handFraction(now.ipod.x, now.ipod.z, got.fov, got.aspect);
    if (Math.abs(fraction - ipodFraction) > 0.001) {
      problems0.push(`l iPod scivola al centro a ${vw}x${vh}: ${fraction.toFixed(3)} invece di ${ipodFraction.toFixed(3)}`);
    }
    if (!(got.fov > 40 && got.fov <= 70.001)) problems0.push(`campo visivo fuori misura a ${vw}x${vh}: ${got.fov}`);
    if (!(now.torch.x < -0.15)) problems0.push(`la torcia va al centro a ${vw}x${vh}`);
    // La canna e il fascio si spostano insieme: la distanza fra pugno a riposo
    // e luce non deve cambiare, altrimenti la torcia illumina da un altro
    // punto. Si misura sulla posa di riposo allargata, non su quella animata.
    const restX = now.torch.x * got.handScale;
    const reach = Math.hypot(light.x - restX, light.y - now.torch.y, light.z - now.torch.z);
    if (!(reach > 0.10 && reach < 0.25)) problems0.push(`la luce si stacca dalla canna a ${vw}x${vh} (${reach.toFixed(3)} m)`);
  });
  // Si torna alla forma di partenza per i controlli che seguono.
  scene.resize(640, 480);
}
if (info0.consoles) problems0.push('the scene still draws gadgets it should not');
if (info0.torch !== true) problems0.push('the scene has no torch');
if (info0.presence !== true) problems0.push('the scene has no silhouette');
try {
  scene.nowPlaying({ title: 'Prova', artist: 'Tommaso Croce', release: 'Novo Dia', cover: '/covers/x.jpg' });
  scene.elapsed(42);
  scene.saved(true);
  scene.saved(false);
} catch (error) {
  problems0.push(`iPod: ${error.message}`);
}
const problems = problems0;

// La torcia e la sagoma: la luce del cono dipende dalla batteria, e la sagoma
// compare solo quando il cono e' spento. Sono le due cose che a occhio non si
// possono misurare da uno script, ed e' esattamente quello che si rompe.
try {
  scene.torch({ on: true, brightness: 1 });
  const full = scene.info().torchGlow;
  scene.torch({ on: true, brightness: 0.4 });
  const low = scene.info().torchGlow;
  scene.torch({ on: false, brightness: 0 });
  const off = scene.info().torchGlow;
  if (!(full > low && low > 0)) problems.push('l alone sulla lente non segue la batteria');
  if (off !== 0) problems.push('a torcia spenta la lente resta accesa');
  scene.markVisited(world.ROOMS[0].id);
} catch (error) {
  problems.push(`torcia: ${error.message}`);
}
// La mano della torcia: e' un gesto, non un soprammobile. Spenta non c'e', accesa
// sale dal bordo inferiore in mezzo secondo, e il fascio cresce con lei. Sono
// numeri che nessuno guarda a occhio: si vedono solo se il fascio parte prima
// della mano o se la mano resta appesa dopo lo spegnimento.
try {
  const frame = (count, ms = 33) => {
    for (let i = 0; i < count; i += 1) {
      scene.render({ x: world.SPAWN.x, z: world.SPAWN.z, yaw: 0, pitch: 0, speed: 0, bob: 0, eyeY: 1.62 }, ms);
    }
  };
  const rest = scene.info().hands.torch.y;
  const drop = 0.32;
  const stowed = scene.info();
  if (stowed.hands.shown !== false) problems.push('la mano e gia in pugno a torcia spenta');
  if (stowed.hands.presence !== 0) problems.push(`presenza ${stowed.hands.presence} a torcia spenta`);
  if (!(stowed.hands.torchNow.y <= rest - drop * 0.95)) problems.push('la mano riposta non e uscita dall inquadratura');
  const hand = stowed.hand || {};
  if (hand.boxes) problems.push(`la mano ha ancora ${hand.boxes} scatole`);
  if (!(hand.meshes >= 25)) problems.push(`la mano ha ${hand.meshes} pezzi: e ancora povera`);
  if (!(hand.cylinders >= 10)) problems.push(`la mano ha ${hand.cylinders} cilindri: mancano le falangi`);
  if (!(hand.spheres >= 3)) problems.push(`la mano ha ${hand.spheres} ellissoidi: mancano palmo e nocche`);
  if (!(hand.minSegments >= 8)) problems.push(`un pezzo tondo ha ${hand.minSegments} spicchi: si contano`);

  // Accesa: dopo un frame la mano e' appena partita e il fascio e' quasi niente.
  scene.torch({ on: true, brightness: 1 });
  frame(1);
  const early = scene.info();
  if (!(early.hands.presence > 0 && early.hands.presence < 0.45)) problems.push(`la mano salta su invece di salire (${early.hands.presence})`);
  if (!(early.torchLight.intensity < TORCH.intensity * 0.5)) problems.push('il fascio e gia a piena potenza con la mano ancora in tasca');
  if (early.hands.shown !== true) problems.push('la mano non compare accendendo');
  // Dopo mezzo secondo e' in pugno, alla quota di riposo, e il fascio e' pieno.
  frame(20);
  const up = scene.info();
  if (up.hands.presence !== 1) problems.push(`dopo venti frame la presenza e ${up.hands.presence}`);
  if (Math.abs(up.hands.torchNow.y - rest) > 0.012) problems.push(`la mano si ferma a ${up.hands.torchNow.y.toFixed(3)} invece che a ${rest.toFixed(3)}`);
  if (!(up.torchLight.intensity > TORCH.intensity * 0.95)) problems.push('a mano alzata il fascio non e pieno');
  if (up.torchLight.on !== true) problems.push('la luce resta spenta con la torcia in pugno');

  // Spenta: scende e sparisce, e il fascio si chiude con lei.
  scene.torch({ on: false, brightness: 0 });
  frame(1);
  const going = scene.info();
  if (!(going.hands.presence < 0.9)) problems.push('spegnendo, la mano resta dov e');
  if (going.hands.shown !== true) problems.push('la mano sparisce di colpo invece di scendere');
  frame(20);
  const down = scene.info();
  if (down.hands.presence !== 0) problems.push(`dopo lo spegnimento la presenza e ${down.hands.presence}`);
  if (down.hands.shown !== false) problems.push('la mano resta in scena a torcia spenta');
  if (!(down.hands.torchNow.y <= rest - drop * 0.95)) problems.push('la mano non e scesa fuori dall inquadratura');
  if (down.torchLight.intensity > 0.001) problems.push('il fascio resta acceso a torcia spenta');
} catch (error) {
  problems.push(`mano: ${error.message}`);
}

for (let frame = 0; frame < 12; frame += 1) {
  try {
    scene.render({
      x: world.SPAWN.x, z: world.SPAWN.z, yaw: frame / 10, pitch: 0, speed: frame === 3 ? 3 : 0, bob: frame, eyeY: 1.62,
    }, 16);
  } catch (error) {
    problems.push(`frame ${frame}: ${error.message}`);
  }
}

// Il cielo e la nebbia: fuori i soffitti spariscono, i parapetti esistono, e la
// nebbia si apre davvero quando si e' in un cortile invece di restare quella
// della stanza chiusa. Sono le tre cose che a occhio nudo non si possono
// controllare da uno script, ed erano esattamente quelle sbagliate prima.
// Al buio, nella stanza di partenza, la sagoma sale; accendendo la luce scende.
const here = world.roomAt(world.SPAWN.x, world.SPAWN.z);
// Verso il lato lungo della prima stanza: guardando il lato corto la sagoma non
// ci starebbe, perche' il locale finisce prima dei quattro metri e mezzo.
const standing = { x: world.SPAWN.x, z: world.SPAWN.z, yaw: Math.PI / 2, pitch: 0, speed: 0, bob: 0, eyeY: 1.62 };
scene.torch({ on: false, brightness: 0 });
for (let frame = 0; frame < 90; frame += 1) scene.render(standing, 33);
const dark = scene.presence();
if (here && dark.alpha <= 0.05) problems.push('al buio la sagoma non compare');
// Girarsi non deve spostarla: era il difetto segnalato (una silhouette sempre
// davanti a dove si guarda, come un'ombra proiettata). Qui si guarda dall'altra
// parte per novanta frame e la sagoma deve essere ancora nello stesso punto.
const turned = { ...standing, yaw: standing.yaw + Math.PI };
for (let frame = 0; frame < 90; frame += 1) scene.render(turned, 33);
const afterTurn = scene.presence();
if (Math.abs(afterTurn.x - dark.x) > 0.01 || Math.abs(afterTurn.z - dark.z) > 0.01) {
  problems.push(`la sagoma si sposta girandosi: da ${dark.x.toFixed(1)},${dark.z.toFixed(1)} a ${afterTurn.x.toFixed(1)},${afterTurn.z.toFixed(1)}`);
}
scene.torch({ on: true, brightness: 1 });
for (let frame = 0; frame < 60; frame += 1) scene.render(standing, 33);
if (scene.presence().alpha > 0.05) problems.push('con la torcia accesa la sagoma resta visibile');

// ------------------------------------------------------- la camera del tutorial
// Un'inquadratura mette la camera dove dice lei, e le due cose in mano spariscono.
// E' l'unico pezzo del tutorial che vive nella scena, quindi si prova qui: se
// `cinema` non vincesse sugli occhi del corpo, il primo passo del gioco sarebbe
// la stanza di partenza con una didascalia che parla di un'altra.
{
  const shot = {
    eye: { x: world.SPAWN.x + 6, y: 1.62, z: world.SPAWN.z + 2 },
    look: { x: world.SPAWN.x + 6, y: 1.2, z: world.SPAWN.z - 6 },
    fov: 52,
  };
  scene.cinema(shot);
  for (let frame = 0; frame < 4; frame += 1) scene.render(standing, 33);
  const cam = scene.info().camera || {};
  if (Math.abs(cam.x - shot.eye.x) > 0.001 || Math.abs(cam.z - shot.eye.z) > 0.001) {
    problems.push(`il tutorial non sposta la camera (${cam.x},${cam.z} invece di ${shot.eye.x},${shot.eye.z})`);
  }
  const inShot = scene.info();
  if (inShot.hands && inShot.hands.shown) problems.push("in un'inquadratura la torcia resta in mano");
  if (inShot.camera && inShot.camera.cinema !== true) problems.push("l'inquadratura non risulta attiva");
  scene.cinema(null);
  for (let frame = 0; frame < 4; frame += 1) scene.render(standing, 33);
  const back = scene.info().camera || {};
  if (Math.abs(back.x - standing.x) > 0.2) problems.push(`la camera non torna negli occhi (${back.x})`);
  if (back.cinema) problems.push("l'inquadratura non si chiude");
  // La fov dell'obiettivo non deve restare addosso alla camera.
  if (Math.abs(back.fov - 52) < 0.5) problems.push("la fov dell'inquadratura resta addosso alla camera");
}

const info = scene.info();
const outdoors = world.ROOMS.filter((room) => room.outdoor);
if (info.ceilings !== world.ROOMS.filter((room) => room.ceiling).length) {
  problems.push(`soffitti: ${info.ceilings} su ${world.ROOMS.filter((room) => room.ceiling).length} stanze chiuse`);
}
if (info.parapets !== world.LOW_WALLS.length) problems.push(`parapetti: ${info.parapets} su ${world.LOW_WALLS.length}`);
if (!outdoors.length) problems.push('nessuna stanza all aperto');

// La nebbia si misura sulla stanza: all'aperto resta quella del tema, dentro
// non puo' cancellare il muro di fondo del locale in cui si sta. Era questo il
// difetto dei muri che comparivano dal nulla: a 0,032 un corridoio da cinquanta
// metri perdeva il fondo nel fumo, e il muro c'era solo da venti metri in giu'.
outdoors.forEach((room) => {
  for (let frame = 0; frame < 90; frame += 1) {
    scene.render({
      x: room.center.x, z: room.center.z, yaw: frame / 20, pitch: 0.1, speed: 0, bob: 0, eyeY: 1.62,
    }, 33);
  }
  const open = scene.fog().density;
  const wanted = world.fogDensityFor(room);
  if (Math.abs(open - wanted) > 0.002) problems.push(`${room.id}: nebbia all aperto ${open.toFixed(4)} invece di ${wanted.toFixed(4)}`);
});
// Solo i locali chiusi: fuori la foschia che mangia il cortile e' il punto.
const blindRooms = world.ROOMS.filter((room) => !room.outdoor).filter((room) => {
  const diagonal = Math.hypot(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0);
  return world.fogAt(world.fogDensityFor(room), diagonal) > 0.46;
});
if (blindRooms.length) problems.push(`stanze col muro di fondo invisibile: ${blindRooms.slice(0, 4).map((room) => room.id).join(', ')}`);
for (let frame = 0; frame < 90; frame += 1) {
  scene.render({ x: world.SPAWN.x, z: world.SPAWN.z, yaw: 0, pitch: 0, speed: 0, bob: 0, eyeY: 1.62 }, 33);
}
const back = scene.fog().density;
const shopFog = world.fogDensityFor(world.ROOMS[0]);
if (Math.abs(back - shopFog) > 0.002) problems.push(`tornando dentro la nebbia e ${back.toFixed(4)} invece di ${shopFog.toFixed(4)}`);

// La riva. Non e' un mondo a parte, quindi si controlla che il gruppo stia
// davvero sul filo della facciata sud e non a cinquemila di distanza, che gli
// oggetti esistano, e che camminandoci la nebbia sia quella degli esterni.
const shoreInfo = scene.info().shore || {};
if (!(shoreInfo.props >= 13)) problems.push(`la riva ha ${shoreInfo.props} oggetti`);
if (shoreInfo.gulls !== 3) problems.push(`gabbiani: ${shoreInfo.gulls}`);
if (!(shoreInfo.horizon >= 20)) problems.push(`orizzonte: ${shoreInfo.horizon} barre`);
if (shoreInfo.waves !== 5) problems.push(`onde: ${shoreInfo.waves}`);
if (!(shoreInfo.waveHeight > 0.3 && shoreInfo.waveHeight < 1)) problems.push(`onde alte ${shoreInfo.waveHeight} m`);
if (Math.abs(shoreInfo.group.x - world.SHORE.origin.x) > 0.001 || Math.abs(shoreInfo.group.z - world.SHORE.origin.z) > 0.001) {
  problems.push(`la riva e disegnata a ${shoreInfo.group.x},${shoreInfo.group.z} invece che sull origine`);
}
if (Math.abs(shoreInfo.sand.z0 - world.GRID_H * CELL) > 0.001) problems.push('la sabbia non comincia dalla facciata');
if (!(shoreInfo.sand.x1 - shoreInfo.sand.x0 > 100)) problems.push(`sabbia larga ${shoreInfo.sand.x1 - shoreInfo.sand.x0} m`);

const plates = scene.info().plates || {};
if (plates.exits !== world.EXITS.length) problems.push(`targhe: ${plates.exits} per ${world.EXITS.length} porte`);
const plateTexts = () => (scene.info().plates || {}).text || [];
const farTexts = plateTexts();
if (farTexts.some((text) => text !== 'EXIT?')) problems.push(`da lontano una targa dice ${farTexts.find((text) => text !== 'EXIT?')}`);
let honest = 0;
world.EXITS.forEach((exit) => {
  const at = {
    x: exit.standX, z: exit.standZ, yaw: Math.atan2(exit.n.x, exit.n.z), pitch: 0, speed: 0, bob: 0, eyeY: 1.62,
  };
  for (let frame = 0; frame < 3; frame += 1) scene.render(at, 33);
  const near = plateTexts();
  const wanted = exit.plate.near;
  if (!near.includes(wanted)) problems.push(`${exit.id}: da vicino nessuna targa dice ${wanted}`);
  if (wanted === 'EXIT') honest += 1;
  // E allontanandosi torna a chiedere. L'ordine dei testi e' quello delle
  // porte, quindi si guarda la propria, non l'elenco intero.
  const index = world.EXITS.findIndex((item) => item.id === exit.id);
  const away = { ...at, x: at.x + exit.n.x * 30, z: at.z + exit.n.z * 30 };
  for (let frame = 0; frame < 3; frame += 1) scene.render(away, 33);
  if (index >= 0 && plateTexts()[index] !== 'EXIT?') {
    problems.push(`${exit.id}: allontanandosi la targa resta ${plateTexts()[index]}`);
  }
});
if (honest !== 1) problems.push(`${honest} porte dicono EXIT invece di una`);

// Lo sfarfallio della lettera. La targa che mente non tiene le sue lettere:
// avvicinandosi, in dieci secondi almeno una lettera deve cadere, piu' di una
// volta e in punti diversi, ma non deve mancare quasi mai (altrimenti e' un
// cartello rotto, non un tic). La
// targa che dice la verita' non sfarfalla mai.
{
  const liar = world.EXITS.find((exit) => exit.plate.near !== 'EXIT');
  const truths = world.EXITS.filter((exit) => exit.plate.near === 'EXIT');
  const watch = (exit, frames) => {
    const at = {
      x: exit.standX, z: exit.standZ, yaw: Math.atan2(exit.n.x, exit.n.z), pitch: 0, speed: 0, bob: 0, eyeY: 1.62,
    };
    let faulty = 0;
    const seen = new Set();
    for (let frame = 0; frame < frames; frame += 1) {
      scene.render(at, 33);
      const faults = (scene.info().plates || {}).faults || [];
      if (faults.length) faulty += 1;
      faults.forEach((entry) => seen.add(entry));
    }
    return { faulty, seen: seen.size, frames };
  };
  if (liar) {
    const lying = watch(liar, 300);
    if (lying.faulty === 0) problems.push(`${liar.id}: la targa che mente non perde mai una lettera`);
    if (lying.faulty > lying.frames * 0.3) problems.push(`${liar.id}: la targa sfarfalla troppo (${lying.faulty}/${lying.frames})`);
    if (lying.seen < 2) problems.push(`${liar.id}: la lettera che cade e sempre la stessa`);
  }
  truths.forEach((exit) => {
    const steady = watch(exit, 300);
    if (steady.faulty > 0) problems.push(`${exit.id}: la targa che dice la verita sfarfalla`);
  });
}

// Sulla sabbia: nessun cambio di livello, nessuna chiamata, si mette il corpo
// sul posto e la nebbia deve essere quella degli esterni, come nei cortili.
const onShore = {
  x: world.SHORE.doorway.out.x, z: world.SHORE.doorway.out.z + 12, yaw: Math.PI, pitch: 0, speed: 0, bob: 0, eyeY: 1.62,
};
for (let frame = 0; frame < 120; frame += 1) {
  try {
    scene.render(onShore, 33);
  } catch (error) {
    problems.push(`riva, frame ${frame}: ${error.message}`);
    break;
  }
}
const seaFog = scene.fog().density;
if (!(Math.abs(seaFog - world.SHORE.fog.density) < 0.004)) {
  problems.push(`nebbia della riva ${seaFog.toFixed(4)} invece di ${world.SHORE.fog.density}`);
}
// Sulla sabbia non c'e' nessuno da incontrare, e le targhe restano quelle che
// erano: il mare non ha porte.
const shorePresence = scene.presence();
if (shorePresence.alpha > 0.05) problems.push('sulla riva c e ancora la sagoma');
for (let frame = 0; frame < 120; frame += 1) {
  scene.render({ x: world.SPAWN.x, z: world.SPAWN.z, yaw: 0, pitch: 0, speed: 0, bob: 0, eyeY: 1.62 }, 33);
}
if (Math.abs(scene.fog().density - shopFog) > 0.002) problems.push(`tornando dal mare la nebbia resta ${scene.fog().density.toFixed(4)} invece di ${shopFog.toFixed(4)}`);
if ('setLevel' in scene) problems.push('la scena ha ancora setLevel: il mondo e uno solo');

// Con meno movimento richiesto la scena si costruisce e disegna lo stesso: il
// dondolio sparisce, la camminata no.
const still = createScene(canvas, { three: THREE, motion: false });
for (let frame = 0; frame < 30; frame += 1) {
  still.render({ x: world.SPAWN.x, z: world.SPAWN.z, yaw: 0, pitch: 0, speed: 3.4, bob: frame / 4, eyeY: 1.62 }, 33);
}

// Niente arredi appesi al cielo. Le misure si prendono dagli ingombri veri dei
// pezzi, non dalle taglie dichiarate: un arredo da terra deve toccarla, nessuno
// deve sporgere sopra il soffitto della sua stanza, e fra una parte e l'altra
// non deve restare aria. I tre difetti che questo test tiene chiusi erano tre
// sedute sospese a 39 cm, il cestello del carrello appeso sopra le ruote e la
// chioma sette centimetri sopra il bordo del vaso.
function verticalHalf(mesh) {
  const geometry = mesh.geometry;
  if (!geometry) return 0;
  const args = geometry.args || [];
  const rot = mesh.rotation || { x: 0, z: 0 };
  const squash = Math.abs((mesh.scale && mesh.scale.y) || 1);
  const flatX = Math.abs(Math.abs(rot.x) - Math.PI / 2) < 0.01;
  const flatZ = Math.abs(Math.abs(rot.z) - Math.PI / 2) < 0.01;
  if (geometry.shape === 'PlaneGeometry') return 0.001;
  if (geometry.shape === 'SphereGeometry') return (args[0] || 0) * squash;
  // Il toro non e' una scatola: i suoi argomenti sono raggio e spessore, non
  // larghezza, altezza e profondita'. Letto come scatola, la gomma di una bici
  // diventava alta quanto i suoi segmenti (sei metri), e il test piantava
  // "esce dal soffitto" su un arredo che sta a novanta centimetri da terra.
  if (geometry.shape === 'TorusGeometry') return ((args[0] || 0) + (args[1] || 0)) * squash;
  if (geometry.shape === 'CylinderGeometry') return flatX || flatZ ? (args[0] || 0) : (args[2] || 0) / 2;
  if (args[1] === undefined) return 0;
  // Una scatola inclinata attorno a X o a Z mostra anche un'altra faccia: la
  // mezza altezza diventa la proiezione del solido sull'asse verticale. Con
  // questa formula un pannello inclinato di 0,12 rad non passa per un foglio.
  const hx = (args[0] || 0) / 2;
  const hy = (args[1] || 0) / 2;
  const hz = (args[2] || 0) / 2;
  return hy * Math.abs(Math.cos(rot.x || 0) * Math.cos(rot.z || 0))
    + hz * Math.abs(Math.sin(rot.x || 0))
    + hx * Math.abs(Math.sin(rot.z || 0));
}

const floaters = [];
scene.scene.children.forEach((node) => {
  const prop = node.userData && node.userData.prop;
  if (!prop) return;
  const room = world.ROOMS.find((entry) => entry.id === prop.room);
  const size = world.PROP_SIZES[prop.kind] || {};
  const spans = node.children
    .map((child) => {
      const centre = (node.position.y || 0) + (child.position.y || 0);
      const half = verticalHalf(child);
      return [centre - half, centre + half];
    })
    .sort((a, b) => a[0] - b[0]);
  if (!spans.length) return;
  const bottom = spans[0][0];
  let top = spans[0][1];
  let hole = 0;
  spans.forEach(([low, high]) => {
    if (low > top) hole = Math.max(hole, low - top);
    top = Math.max(top, high);
  });
  if (size.place === 'floor' && bottom > 0.03) {
    floaters.push(`${prop.kind} in ${prop.room}: appeso a ${bottom.toFixed(2)} m`);
  }
  if (size.place !== 'ceiling' && hole > 0.06) {
    floaters.push(`${prop.kind} in ${prop.room}: ${hole.toFixed(2)} m di vuoto fra le parti`);
  }
  if (room && !room.outdoor && top > room.height + 0.01) {
    floaters.push(`${prop.kind} in ${prop.room}: esce dal soffitto (${top.toFixed(2)} su ${room.height})`);
  }
});
if (floaters.length) {
  problems.push(...floaters.map((line) => `arredo per aria: ${line}`));
}

// Il canale: sotto l'acqua non c'e' muro, sopra si'. Se resta il muro pieno
// l'acqua e' una vasca; se non c'e' l'architrave e' un buco nel muro.
if ((info.canals || 0) !== world.CANALS.length) problems.push(`canali: ${info.canals} su ${world.CANALS.length}`);
world.CANALS.forEach((canal) => {
  canal.cells.forEach((cell) => {
    const x = (cell.x + 0.5) * CELL;
    const z = (cell.y + 0.5) * CELL;
    const blocks = scene.scene.children.filter((node) => {
      if (!node.geometry || node.geometry.shape !== 'BoxGeometry') return false;
      const args = node.geometry.args;
      if (!args) return false;
      return Math.abs(args[0] - CELL) < 0.001 && Math.abs(args[2] - CELL) < 0.001
        && Math.abs(node.position.x - x) < 0.01 && Math.abs(node.position.z - z) < 0.01;
    });
    if (blocks.length !== 1) {
      problems.push(`canale in ${cell.x},${cell.y}: ${blocks.length} blocchi al posto dell architrave`);
      return;
    }
    const lintel = blocks[0];
    const bottom = lintel.position.y - lintel.geometry.args[1] / 2;
    if (Math.abs(bottom - 2.6) > 0.02) problems.push(`canale in ${cell.x},${cell.y}: architrave a ${bottom.toFixed(2)} invece di 2.6`);
  });
});

// Le palline: una mesh sola, e abbastanza da riempire la stanza.
// La geometria della sfera unitaria con sei spicchi: quella delle palline.
const ballMesh = scene.scene.children.find((node) => node.geometry
  && node.geometry.shape === 'SphereGeometry'
  && node.geometry.args && node.geometry.args[0] === 1
  && (node.count || 0) > 100);
if (world.ZONES.length && !ballMesh) problems.push('la piscina di palline non ha palline');
if (ballMesh && ballMesh.count < 800) problems.push(`palline troppo poche: ${ballMesh.count}`);

// Gli oggetti assurdi: uno per ambiente, ognuno con la sua targa. La targa e'
// l'unico piano dentro il gruppo: se manca, l'oggetto e' soltanto un mobile
// messo storto, e a quel punto non vale la pena di averlo messo.
// La targa adesso e' un gruppo di due pezzi (stampa davanti, fondo dietro): si
// cerca quello, e si pretende anche il fondo, perche' una targa che si vede da
// un lato solo e' tornata a essere una lastra invisibile.
const plaqueIn = (root) => {
  let found = null;
  const walk = (node) => {
    if (!node || found) return;
    if (node.userData && node.userData.plaque) { found = node.userData.plaque; return; }
    (node.children || []).forEach(walk);
  };
  walk(root);
  return found;
};
const gagKinds = new Set(Object.values(world.ABSURD_PROPS).map((def) => def.kind));
let gagCount = 0;
let statueNode = null;
const unlabelled = [];
scene.scene.children.forEach((node) => {
  const prop = node.userData && node.userData.prop;
  if (!prop) return;
  if (prop.kind === 'statue') statueNode = node;
  if (!gagKinds.has(prop.kind)) return;
  gagCount += 1;
  const plate = plaqueIn(node);
  if (!plate) unlabelled.push(`${prop.kind} in ${prop.room}`);
  else if (!plate.back) problems.push(`targa senza fondo: ${prop.kind} in ${prop.room}`);
});
if (gagCount < 8) problems.push(`oggetti assurdi in scena: ${gagCount}`);
if (unlabelled.length) problems.push(...unlabelled.map((line) => `oggetto senza targa: ${line}`));
if (!statueNode) {
  problems.push('manca la statua di Grisbino');
} else {
  // La scala sta sul gruppo del gatto dentro il piedistallo: e' il numero che
  // dice se la statua e' davvero il doppio del gatto o solo grande.
  const cat = statueNode.children.find((child) => child.scale
    && Math.abs(child.scale.x - world.STATUE_SCALE) < 0.001);
  if (!cat) problems.push('la statua non e grande il doppio del gatto');
  const plate = plaqueIn(statueNode);
  if (!plate) problems.push('la statua non ha la targa');
  else if (!plate.back) problems.push('la targa della statua non ha il fondo');
}

// I pannelli dipinti: la stampa davanti, il fondo dietro, nello stesso gruppo.
// Una lastra con la texture e una faccia sola si vede da un lato e sparisce
// dall'altro; con due facce della stessa texture il testo si leggerebbe allo
// specchio; e una stampa messa dentro la propria cornice non si vede affatto.
// Sono i tre modi di sbagliare un cartello, e si misurano qui, sulla scena
// costruita davvero.
let panelPairs = 0;
let paintedPanes = 0;
const panelFaults = [];
scene.scene.children.forEach((node) => {
  const prop = node.userData && node.userData.prop;
  if (!prop) return;
  const where = `${prop.kind} in ${prop.room}`;
  const walk = (parent) => {
    (parent.children || []).forEach((child) => {
      if (child.userData && child.userData.panel) {
        const { front, back } = child.userData.panel;
        panelPairs += 1;
        if (!front || !back) {
          panelFaults.push(`${where}: pannello con una faccia sola`);
        } else if (!child.children.includes(front) || !child.children.includes(back)) {
          panelFaults.push(`${where}: una faccia del pannello non e appesa al pannello`);
        } else {
          if (!front.material || !front.material.map) panelFaults.push(`${where}: il pannello davanti non ha la stampa`);
          if (back.material && back.material.map) panelFaults.push(`${where}: il dorso porta la stampa, si leggerebbe allo specchio`);
          if (Math.abs(back.rotation.y - Math.PI) > 0.001) panelFaults.push(`${where}: il dorso non e voltato dall altra parte`);
        }
      }
      walk(child);
    });
  };
  walk(node);
  const panes = [];
  const boxes = [];
  const collect = (parent) => (parent.children || []).forEach((child) => {
    if (child.geometry && child.geometry.shape === 'PlaneGeometry' && child.material && child.material.map) panes.push(child);
    if (child.geometry && child.geometry.shape === 'BoxGeometry') boxes.push(child);
    collect(child);
  });
  collect(node);
  panes.forEach((pane) => {
    paintedPanes += 1;
    boxes.forEach((box) => {
      const args = box.geometry.args || [];
      if (Math.abs(box.position.x) >= (args[0] || 0) / 2) return;
      if (Math.abs(box.position.y) >= (args[1] || 0) / 2) return;
      const coat = box.position.z + (args[2] || 0) / 2;
      if (coat >= pane.position.z) panelFaults.push(`${where}: la stampa e dentro la cornice che la copre`);
    });
  });
});
if (panelPairs < 100) panelFaults.push(`pannelli a due facce: ${panelPairs}`);
if (paintedPanes < 100) panelFaults.push(`stampe in scena: ${paintedPanes}`);
if (panelFaults.length) problems.push(...panelFaults.slice(0, 8));

// Le porte: sopra il passaggio il muro deve essere pieno. Prima l'architrave
// copriva solo il vano e sopra le spalle restavano due fessure; sopra le porte
// che danno sul cortile c'era una lastra appesa a mezz'aria. Adesso ogni porta
// ha un blocco alto quanto il locale piu' alto, largo quanto la cella.
const thinDoors = [];
world.DOORS.forEach((door) => {
  const around = [
    world.roomAt(door.x - CELL, door.z), world.roomAt(door.x + CELL, door.z),
    world.roomAt(door.x, door.z - CELL), world.roomAt(door.x, door.z + CELL),
  ].filter(Boolean);
  const wanted = around.length ? Math.max(...around.map((room) => room.height)) : world.WALL_HEIGHT - 0.4;
  const block = scene.scene.children.find((node) => {
    const prop = node.userData && node.userData.prop;
    if (prop) return false;
    if (!node.geometry || node.geometry.shape !== 'BoxGeometry') return false;
    const args = node.geometry.args;
    return args[0] === CELL && args[2] === CELL && Math.abs(node.position.x - door.x) < 0.01 && Math.abs(node.position.z - door.z) < 0.01;
  });
  if (!block) {
    thinDoors.push(`porta a ${door.x},${door.z}: nessun muro sopra il passaggio`);
    return;
  }
  const top = block.position.y + block.geometry.args[1] / 2;
  if (Math.abs(top - wanted) > 0.02) thinDoors.push(`porta a ${door.x},${door.z}: architrave a ${top.toFixed(2)} invece di ${wanted}`);
});
if (thinDoors.length) problems.push(...thinDoors);


// ------------------------------------------------------------- la navata
// Una cattedrale e' una navata costruita, non due colonne pescate a caso: due
// file di pilastri, un arco per campata, la fascia che arriva al soffitto, il
// rosone sul fondo. Qui si controlla la geometria vera, cioe' le mesh.
{
  const info = scene.info();
  const naves = world.NAVES;
  if (info.naves !== naves.length) problems.push(`navate: disegnate ${info.naves} su ${naves.length}`);
  if (!(naves.length >= 5)) problems.push(`${naves.length} navate`);
  const withRose = naves.filter((nave) => nave.rose).length;
  if (info.roseWindows !== withRose) problems.push(`rosoni: ${info.roseWindows} su ${withRose}`);
  let archesSeen = 0;
  naves.forEach((nave) => {
    const room = world.ROOMS.find((entry) => entry.id === nave.room);
    const pieces = scene.scene.children.filter((node) => node.userData && node.userData.nave
      && node.userData.nave.room === nave.room);
    const arches = pieces.filter((node) => node.userData.nave.arch);
    // Le aperture sono i numeri distinti: un arco sono sei listelli piu' la
    // fascia sopra il colmo, e contarli come archi vorrebbe dire contare i
    // mattoni.
    const openings = new Set(arches.map((node) => node.userData.nave.opening));
    archesSeen += openings.size;
    // Un arco per campata interna su ogni fila, piu' l'arco traverso del
    // presbiterio: se ne manca uno la parete ha un buco sopra la navata.
    const wanted = (nave.baysD.length - 1) * 2 + 1;
    if (openings.size !== wanted) problems.push(`${nave.room}: ${openings.size} archi invece di ${wanted}`);
    if (arches.some((node) => node.userData.nave.opening === undefined)) {
      problems.push(`${nave.room}: listelli senza il numero dell'arco`);
    }
    const rect = room.rect;
    pieces.forEach((node) => {
      const data = node.userData.nave;
      const args = node.geometry.args || [];
      // La lunghezza sta nell'asse della trave: la scatola cambia ordine a
      // seconda di `along`, quindi la si legge dal verso giusto.
      const length = data.along === 'x' ? args[0] : args[2];
      if (!(length > 0)) {
        problems.push(`${nave.room}: pezzo di navata senza geometria`);
        return;
      }
      const along0 = data.centre - length / 2;
      const along1 = data.centre + length / 2;
      const low = data.along === 'x' ? rect.x0 : rect.z0;
      const high = data.along === 'x' ? rect.x1 : rect.z1;
      if (along0 < low - 0.7 || along1 > high + 0.7) {
        problems.push(`${nave.room}: un pezzo di navata esce dalla stanza (${along0.toFixed(2)}..${along1.toFixed(2)})`);
      }
      if (data.y0 < -0.01 || data.y1 > room.height + 0.05) {
        problems.push(`${nave.room}: un pezzo di navata va da ${data.y0.toFixed(2)} a ${data.y1.toFixed(2)}, soffitto a ${room.height}`);
      }
    });
    // Gli archi partono dalla quota d'imposta, cioe' dalla testa dei pilastri:
    // un arco che parte a meta' pilastro lo taglia in due.
    arches.forEach((node) => {
      const data = node.userData.nave;
      if (data.y0 < nave.spring - 0.03) {
        problems.push(`${nave.room}: un arco parte a ${data.y0.toFixed(2)} invece che a ${nave.spring}`);
      }
    });
    // La fascia sopra il colmo arriva al soffitto, altrimenti sopra l'arco si
    // vede il cielo attraverso la parete.
    const reaches = arches.filter((node) => node.userData.nave.y1 >= room.height - 0.06);
    if (!reaches.length) problems.push(`${nave.room}: nessuna fascia arriva al soffitto`);
    // La luce fra i pilastri: sotto i due metri l'arco e' uno stipite.
    const clear = nave.baysD[1] - nave.baysD[0] - world.NAVE_PIER;
    if (!(clear >= 2)) problems.push(`${nave.room}: campata libera di ${clear.toFixed(2)} m`);
    // Il rosone: uno, e dentro il muro.
    const roses = scene.scene.children.filter((node) => node.userData && node.userData.rose
      && node.userData.rose.room === nave.room);
    if (nave.rose && roses.length !== 1) problems.push(`${nave.room}: ${roses.length} rosoni`);
    roses.forEach((node) => {
      const data = node.userData.rose;
      if (data.y + data.radius > room.height - 0.04) problems.push(`${nave.room}: il rosone esce dal soffitto`);
      if (data.y - data.radius < 2.6) problems.push(`${nave.room}: il rosone scende sopra l'altare`);
    });
  });
  if (info.naveArches !== archesSeen) problems.push(`archi: ${info.naveArches} contati, ${archesSeen} disegnati`);
}

// I due salotti. Si passa dal nero al bianco, e il passaggio deve vedersi: la
// nebbia della stanza in cui si sta cambia colore, ogni cella di muro delle due
// sale e' coperta da un pannello di pieghe (non quattro teli appesi in mezzo
// alla parete), e la vasca sta nella stanza luminosa.
const blackParlours = world.ROOMS.filter((room) => room.theme.id === 'salottonero');
const whiteParlours = world.ROOMS.filter((room) => room.theme.id === 'salottobianco');
if (blackParlours.length !== world.ARMS) problems.push(`salotti neri: ${blackParlours.length} per ${world.ARMS} bracci`);
if (whiteParlours.length !== world.ARMS) problems.push(`salotti bianchi: ${whiteParlours.length} per ${world.ARMS} bracci`);

// I muri: una faccia per lato esposto, e ognuna col materiale della stanza che
// la guarda. Prima era un cubo per cella con una texture sola, e una delle due
// stanze vedeva sempre il muro dell'altra: il negozio mostrava le piastrelle del
// corridoio. Qui si ricostruisce, faccia per faccia, la stanza che sta di la' e
// si controlla che il tema del materiale sia il suo. Si controlla anche che
// nessuna faccia sia disegnata due volte: sarebbe uno z-fighting, e si vedrebbe
// come un tremolio sul muro.
{
  const faces = [];
  const seen = new Set();
  const wallFaults = [];
  scene.scene.children.forEach((node) => {
    const list = node.userData && node.userData.wallFaces;
    if (!list) return;
    list.forEach((face) => {
      faces.push(face);
      const key = `${face.x},${face.y},${face.dx},${face.dz}`;
      if (seen.has(key)) wallFaults.push(`faccia di muro disegnata due volte in ${key}`);
      seen.add(key);
      const room = world.roomAt((face.x + face.dx + 0.5) * CELL, (face.y + face.dz + 0.5) * CELL);
      const theme = room ? room.theme.id : 'none';
      if (theme !== node.userData.wallTheme) {
        wallFaults.push(`faccia ${key}: materiale ${node.userData.wallTheme}, ma di la' c'e' ${theme}`);
      }
    });
  });
  if (faces.length < 1000) wallFaults.push(`solo ${faces.length} facce di muro: i muri non sono stati costruiti`);
  wallFaults.slice(0, 3).forEach((line) => problems.push(`muri: ${line}`));
  if (wallFaults.length > 3) problems.push(`muri: ${wallFaults.length} difetti in tutto`);
  info.wallFaces = faces.length;
}

// Un pannello per ogni cella di muro, tranne quelle dove e' appesa una busta del
// disco: li' il velluto si apre e la copertina resta in vista. E' la differenza
// fra una stanza rossa e una stanza con quattro tende, e si conta.
const sleevesOfRoom = (roomId) => world.PROPS.filter((prop) => prop.kind === 'sleeve' && prop.room === roomId);
const panelsFor = (id) => world.SKIRTS.filter((skirt) => {
  const room = world.ROOMS.find((entry) => entry.id === skirt.room);
  if (!room || room.theme.id !== id) return false;
  return !sleevesOfRoom(skirt.room).some((sleeve) => Math.hypot(sleeve.x - skirt.x, sleeve.z - skirt.z)
    < sleeve.width / 2 + 0.35);
}).length;
const curtains = [];
const collectCurtains = (node) => {
  if (node.userData && node.userData.curtain) curtains.push(node);
  (node.children || []).forEach(collectCurtains);
};
scene.scene.children.forEach(collectCurtains);
if (curtains.length !== 2) problems.push(`tende: ${curtains.length} gruppi, attesi due (nero e bianco)`);
curtains.forEach((mesh) => {
  const expected = panelsFor(mesh.userData.curtain);
  if (mesh.count !== expected) {
    problems.push(`tende ${mesh.userData.curtain}: ${mesh.count} pannelli su ${expected} celle di muro`);
  }
});
// E il buco nella tenda deve stare esattamente dove c'e' la busta: un pannello
// tolto a caso sarebbe un salotto con una finestra sul muro.
curtains.forEach((mesh) => {
  if (mesh.count >= panelsFor(mesh.userData.curtain) + 1) problems.push('tende: nessun varco per la copertina');
});

// I caratteri della luce: le stanze non sono piu' illuminate tutte allo stesso
// modo, e le tre cose che li disegnano devono esserci con il conto giusto. Se
// domani una modifica rimette la lampadina in tutte, i numeri lo dicono.
const moods = info.moods || {};
if (!(moods.bulb > 100)) problems.push(`lampadine: ${moods.bulb}`);
if (!(moods.sky >= 8)) problems.push(`lucernari: ${moods.sky}`);
if (!(moods.crack >= 6)) problems.push(`spiragli: ${moods.crack}`);
const moodMeshes = [];
const collectMood = (node) => {
  if (node.userData && node.userData.mood) moodMeshes.push(node);
  (node.children || []).forEach(collectMood);
};
scene.scene.children.forEach(collectMood);
const skylights = moodMeshes.filter((mesh) => mesh.userData.mood === 'sky');
const cracks = moodMeshes.filter((mesh) => mesh.userData.mood === 'crack');
if (skylights.length !== 1) problems.push(`lucernari: ${skylights.length} gruppi, atteso uno`);
else if (skylights[0].count !== moods.sky * 2) {
  problems.push(`lucernari: ${skylights[0].count} macchie per ${moods.sky} stanze, attese due a testa`);
}
if (cracks.length !== 1) problems.push(`spiragli: ${cracks.length} gruppi, atteso uno`);
else if (cracks[0].count !== moods.crack) {
  problems.push(`spiragli: ${cracks[0].count} righe per ${moods.crack} stanze`);
}

const draped = [];
const collectProps = (node) => {
  if (node.userData && node.userData.prop) draped.push(node);
  (node.children || []).forEach(collectProps);
};
scene.scene.children.forEach(collectProps);
const chairs = draped.filter((node) => node.userData.prop.kind === 'armchair');
if (chairs.length < blackParlours.length * 2) problems.push(`poltrone disegnate: ${chairs.length} in ${blackParlours.length} salotti neri`);
chairs.forEach((node) => {
  if (!(node.children.length >= 5)) problems.push(`poltrona in ${node.userData.prop.room}: ${node.children.length} pezzi, e un blocco`);
});
const bowls = draped.filter((node) => node.userData.prop.kind === 'stoneBowl');
if (bowls.length !== whiteParlours.length) problems.push(`vasche disegnate: ${bowls.length} in ${whiteParlours.length} salotti bianchi`);

const fogOf = (room) => {
  // La nebbia si avvicina al colore della stanza un poco per frame: serve il
  // tempo che serve a un giocatore che entra, cioe' un secondo e mezzo.
  for (let frame = 0; frame < 90; frame += 1) {
    scene.render({ x: room.center.x, z: room.center.z, yaw: frame / 6, pitch: 0.05, speed: 0, bob: 0, eyeY: 1.62 }, 33);
  }
  return scene.fog();
};
let darkColour = null;
let lightColour = null;
if (blackParlours.length) darkColour = fogOf(blackParlours[0]).color;
if (whiteParlours.length) lightColour = fogOf(whiteParlours[0]).color;
['dark', 'light'].forEach((which) => {
  const colour = which === 'dark' ? darkColour : lightColour;
  if (!colour) return;
  const value = parseInt(colour, 16);
  const sum = (value >> 16) + ((value >> 8) & 0xff) + (value & 0xff);
  if (which === 'dark' && sum > 120) problems.push(`la nebbia del salotto nero e chiara (${colour})`);
  if (which === 'light' && sum < 620) problems.push(`la nebbia del salotto bianco e scura (${colour})`);
});
if (darkColour && lightColour) {
  const d = parseInt(darkColour, 16);
  const l = parseInt(lightColour, 16);
  if (l <= d) problems.push('i due salotti hanno la stessa aria');
}

// ---------------------------------------------------------------- il bilancio
// La scena non aveva nessun test di performance, e senza un numero un difetto
// cosi' cresce in silenzio: sono migliaia di mesh con la loro geometria, una per
// arredo e una per ogni pezzo di arredo, quasi nessuna condivisa. Qui si contano
// davvero, camminando il grafo, e si mette un tetto.
//
// Il tetto non e' il numero giusto: e' il numero di oggi piu' un margine. Serve
// a fare in modo che un arredo nuovo, o un tema nuovo, non possa passare senza
// che qualcuno guardi il conto. Il giorno in cui la geometria si fonde davvero i
// numeri scendono, e la riga si abbassa con loro: e' una cricca, non una stima.
const budget = (() => {
  let meshes = 0;
  let instanced = 0;
  const geometries = new Set();
  const materials = new Set();
  const walk = (node) => {
    if (node.geometry) {
      meshes += 1;
      geometries.add(node.geometry);
      if (node.instanceMatrix) instanced += 1;
    }
    if (node.material) materials.add(node.material);
    (node.children || []).forEach(walk);
  };
  walk(scene.scene);
  return { meshes, instanced, geometries: geometries.size, materials: materials.size };
})();

// ------------------------------------------------------------------- fisica
// Il motore vero, la scena vera, gli arredi veri: la fisica si accende sulla
// scena costruita e deve muovere gli arredi che il mondo ha dichiarato
// spostabili. Senza questo il cablaggio (gruppi catturati, ids che combaciano,
// porte passate al guscio) resterebbe provato solo a pezzi, e sono proprio i
// pezzi che si possono sbagliare in silenzio.
{
  const CANNON = await import('../js/vendor/cannon-es.js');
  const layer = scene.physics(CANNON);
  if (!layer) problems.push('il motore fisico non si aggancia alla scena');
  else {
    const shop = world.ROOMS[0];
    const spawn = world.SPAWN;
    const idle = layer.info();
    if (idle.bodies !== 0) problems.push(`la fisica costruisce corpi prima di entrare in una stanza: ${idle.bodies}`);
    for (let i = 0; i < 120; i += 1) layer.step(1 / 60, { x: spawn.x, z: spawn.z, yaw: spawn.yaw || 0 }, shop, false);
    const inside = layer.info();
    if (inside.active !== 2) problems.push(`nel negozio la fisica non ha due corpi attivi: ${inside.active}`);
    if (inside.statics < 5) problems.push(`il guscio del negozio non ha pavimento e quattro lati: ${inside.statics} corpi fermi`);
    if (inside.awake !== 0) problems.push(`gli arredi del negozio non si sono addormentati: ${inside.awake} svegli`);
    // La spinta: si guarda la cassa e si preme K. Deve muoversi.
    const crate = world.LOOSE.find((prop) => prop.room === shop.id && prop.kind === 'boxes');
    const toward = { x: crate.x, z: crate.z + 1.4, yaw: 0 };
    if (!world.pointFree(toward.x, toward.z, 0.34)) problems.push('il punto di prova della spinta finisce dentro un muro');
    layer.step(1 / 60, toward, shop, false);
    const shoved = layer.shove(toward);
    if (!shoved) problems.push('a un metro e mezzo dalla cassa la spinta non la trova');
    for (let i = 0; i < 90; i += 1) layer.step(1 / 60, toward, shop, false);
    // shove() restituisce l'arredo con il suo gruppo: la posizione viva sta li',
    // non nel descrittore di LOOSE, che e' quella di nascita e non si muove.
    const live = (shoved && shoved.group && shoved.group.position) || crate;
    const moved = Math.abs(live.x - crate.x) + Math.abs(live.z - crate.z);
    if (!(moved > 0.15)) problems.push(`la cassa non si e' spostata: ${moved.toFixed(2)} m`);
    info.physics = { ...layer.info(), shoved: shoved ? shoved.kind : null, moved: Number(moved.toFixed(2)) };
  }
}

// Le geometrie sono scese da 8.512 a 583 quando si e' smesso di costruirne una
// per arredo: il tetto scende con loro, altrimenti il guadagno non e' protetto.
// I giardini zen sono cinque stanze all'aperto e costano quello che costano:
// erba, muschio, bambu', sassi, pietre d'inciampo, steccato. Il tetto sale con
// loro, ma di poco: le densita' sono state misurate, e un ciuffo ogni tre metri
// portava la scena a diciannovemila mesh -- bella e ingiocabile.
// Il tetto sale di duecento mesh per gli arredi dei corridoi: centootto stanze
// che prima avevano solo cartelli, adesso hanno un mobile a terra ciascuna. E'
// la prima volta che il numero sale per del contenuto e non per una riparazione.
const CEILING = { meshes: 13200, geometries: 760, materials: 5000 };
// Le mesh istanziate che ci sono non devono sparire: i muri, i parapetti, i
// battiscopa, i dorsi dei libri e le palline sono l'unica cosa che oggi non
// costa una chiamata a testa, e tornare indietro sarebbe un peggioramento.
const INSTANCED_FLOOR = 27;

if (budget.meshes > CEILING.meshes) problems.push(`mesh con geometria: ${budget.meshes}, sopra il tetto di ${CEILING.meshes}`);
if (budget.geometries > CEILING.geometries) problems.push(`geometrie distinte: ${budget.geometries}, sopra il tetto di ${CEILING.geometries}`);
// La condivisione deve mordere: sotto le mille geometrie per 8.726 mesh vuol dire
// che la cache sta lavorando davvero.
if (!(budget.geometries * 8 < budget.meshes)) problems.push(`geometrie non condivise: ${budget.geometries} per ${budget.meshes} mesh`);
if (budget.materials > CEILING.materials) problems.push(`materiali distinti: ${budget.materials}, sopra il tetto di ${CEILING.materials}`);
if (budget.instanced < INSTANCED_FLOOR) problems.push(`mesh istanziate: ${budget.instanced}, sotto il minimo di ${INSTANCED_FLOOR}`);

const stats = world.STATS;
if (problems.length) {
  console.error(`harness: ${problems.length} errors`);
  problems.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.log(`harness: scene built and drawn over ${stats.rooms} rooms (${stats.outdoor} outdoors, ${info.parapets} parapets, ${info.ceilings} ceilings, ${info.wallFaces} wall faces), ${stats.props} props, ${stats.lights} lights, ${panelPairs} two-sided panels, ${paintedPanes} painted panes, ${shoreInfo.props} shore props with ${shoreInfo.waves} waves starting at ${shoreInfo.group.z} m, ${plates.exits} door plates with only one honest, fog ${shopFog.toFixed(4)} inside, ${world.fogDensityFor(outdoors[0]).toFixed(3)} outside, ${back.toFixed(3)} walking back in, ${seaFog.toFixed(4)} on the shore, less motion ok, ${info.bridges} skyways (${info.bridgeRails} rail pieces over ${info.bridgePits} shafts, ${info.bridgeTrees} trees), ${info.naves} naves with ${info.naveArches} arches and ${info.roseWindows} rose windows, ${moods.bulb} bulbs, ${moods.sky} skylights, ${moods.crack} cracks of light, ${curtains.length} curtain bands over ${world.SKIRTS.length} wall cells (${curtains.reduce((sum, mesh) => sum + mesh.count, 0)} panels) for ${blackParlours.length} black parlours, ${chairs.length} armchairs and ${bowls.length} basins in ${whiteParlours.length} white ones, ${budget.meshes} meshes with geometry (${budget.geometries} distinct, ${budget.materials} materials, ${budget.instanced} instanced), ${info.physics.active} shoveable bodies in the shop and the crate moved ${info.physics.moved} m when shoved`);