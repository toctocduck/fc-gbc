// Costruisce e disegna la scena vera con un three.js finto, per accorgersi di un
// errore di codice (non di resa) senza aprire un browser.
import { installFakeThree } from './fake-three.mjs';

const THREE = installFakeThree();
const { createScene } = await import('../js/station/scene.js');
const world = await import('../js/station/world.js');
const { RELEASE_COUNT } = await import('../js/station/wings.js');

const canvas = globalThis.document.createElement('canvas');
const bySlot = Array.from({ length: RELEASE_COUNT }, (_, index) => ({
  title: `Release ${index + 1}`,
  year: 2026,
  tracks: [{ title: 'uno', duration: 100 }, { title: 'due', duration: 120 }],
  stream: 'https://example.invalid/x.opus',
  permalink: `/r${index + 1}/`,
}));

const scene = createScene(canvas, { bySlot, three: THREE });
const problems = [];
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

const stats = world.STATS;
if (problems.length) {
  console.error(`harness: ${problems.length} errori`);
  problems.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.log(`harness: scena costruita e disegnata su ${stats.rooms} stanze (${stats.outdoor} all aperto, ${info.parapets} parapetti, ${info.ceilings} soffitti), ${stats.props} arredi, ${stats.lights} luci, nebbia ${inside.toFixed(3)} dentro, ${outside.toFixed(3)} fuori, ${back.toFixed(3)} rientrando`);
