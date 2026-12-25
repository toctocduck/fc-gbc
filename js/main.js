import { Screen, fitCanvas } from './screen.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createGame, updateGame, drawGame } from './game.js';
import { loadCatalog, emptyCatalog } from './catalog.js';

function setStatus(text) {
  const node = document.getElementById('status');
  if (node) node.textContent = text;
}

function boot() {
  const canvas = document.getElementById('screen');
  if (!canvas) return;

  const screen = new Screen(canvas);
  const input = createInput();
  const audio = createAudio();
  const game = createGame({ catalog: emptyCatalog(), audio, storage: safeStorage() });

  const resize = () => fitCanvas(canvas);
  window.addEventListener('resize', resize);
  resize();

  input.attach(window);
  input.attachPad(document.getElementById('pad'));

  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(32, Math.max(0, now - last));
    last = now;
    updateGame(game, input, dt);
    drawGame(screen, game);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  loadCatalog()
    .then((catalog) => {
      game.catalog = catalog;
      setStatus(`${catalog.releases.length} release, ${catalog.releases.reduce((sum, r) => sum + r.tracks.length, 0)} brani`);
    })
    .catch((error) => {
      setStatus('catalogo non caricato: il gioco resta giocabile, le porte sono vuote');
      console.warn('[fc-gbc]', error.message);
    });
}

function safeStorage() {
  try {
    const probe = '__fc_gbc__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch (error) {
    return null;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
