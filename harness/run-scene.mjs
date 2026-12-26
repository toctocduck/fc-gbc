// Costruisce e disegna la scena vera con un three.js finto, per accorgersi di un
// errore di codice (non di resa) senza aprire un browser.
import { installFakeThree } from './fake-three.mjs';

const problems0 = [];

const THREE = installFakeThree();
const { createScene } = await import('../js/station/scene.js');
const world = await import('../js/station/world.js');

const canvas = globalThis.document.createElement('canvas');
const scene = createScene(canvas, { three: THREE });

// L'iPod in mano: deve esistere, essere agganciato alla camera e reggere un
// cambio di brano senza errori. Non ci sono piu' console ne' jukebox.
const info0 = scene.info();
if (info0.ipod !== true) problems0.push('iPod non agganciato alla camera');
if (info0.consoles) problems0.push('la scena disegna ancora console o jukebox');
if (info0.torch !== true) problems0.push('la scena non ha la torcia');
if (info0.presence !== true) problems0.push('la scena non ha la sagoma');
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
  scene.torch({ on: true, brightness: 0.4 });
  scene.torch({ on: false, brightness: 0 });
  scene.markVisited(world.ROOMS[0].id);
} catch (error) {
  problems.push(`torcia: ${error.message}`);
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
scene.torch({ on: true, brightness: 1 });
for (let frame = 0; frame < 60; frame += 1) scene.render(standing, 33);
if (scene.presence().alpha > 0.05) problems.push('con la torcia accesa la sagoma resta visibile');

const info = scene.info();
const outdoors = world.ROOMS.filter((room) => room.outdoor);
if (info.ceilings !== world.ROOMS.filter((room) => room.ceiling).length) {
  problems.push(`soffitti: ${info.ceilings} su ${world.ROOMS.filter((room) => room.ceiling).length} stanze chiuse`);
}
if (info.parapets !== world.LOW_WALLS.length) problems.push(`parapetti: ${info.parapets} su ${world.LOW_WALLS.length}`);
if (!outdoors.length) problems.push('nessuna stanza all aperto');

const inside = scene.fog().density;
let outside = inside;
outdoors.forEach((room) => {
  for (let frame = 0; frame < 90; frame += 1) {
    scene.render({
      x: room.center.x, z: room.center.z, yaw: frame / 20, pitch: 0.1, speed: 0, bob: 0, eyeY: 1.62,
    }, 33);
  }
  const open = scene.fog().density;
  outside = Math.min(outside, open);
  if (!(open < 0.02 && open < inside)) problems.push(`${room.id}: nebbia all aperto ${open.toFixed(3)} (dentro ${inside.toFixed(3)})`);
});
for (let frame = 0; frame < 90; frame += 1) {
  scene.render({ x: world.SPAWN.x, z: world.SPAWN.z, yaw: 0, pitch: 0, speed: 0, bob: 0, eyeY: 1.62 }, 33);
}
const back = scene.fog().density;
if (!(back > 0.025)) problems.push(`tornando dentro la nebbia resta rada: ${back.toFixed(3)}`);

// Con meno movimento richiesto la scena si costruisce e disegna lo stesso: il
// dondolio sparisce, la camminata no.
const still = createScene(canvas, { three: THREE, motion: false });
for (let frame = 0; frame < 30; frame += 1) {
  still.render({ x: world.SPAWN.x, z: world.SPAWN.z, yaw: 0, pitch: 0, speed: 3.4, bob: frame / 4, eyeY: 1.62 }, 33);
}

const stats = world.STATS;
if (problems.length) {
  console.error(`harness: ${problems.length} errori`);
  problems.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.log(`harness: scena costruita e disegnata su ${stats.rooms} stanze (${stats.outdoor} all aperto, ${info.parapets} parapetti, ${info.ceilings} soffitti), ${stats.props} arredi, ${stats.lights} luci, nebbia ${inside.toFixed(3)} dentro, ${outside.toFixed(3)} fuori, ${back.toFixed(3)} rientrando, meno movimento ok`);
