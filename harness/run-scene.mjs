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

const stats = world.STATS;
if (problems.length) {
  console.error(`harness: ${problems.length} errori`);
  problems.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.log(`harness: scena costruita e disegnata su ${stats.rooms} stanze, ${stats.props} arredi, ${stats.lights} luci, ${world.TERMINALS.length} terminali`);
