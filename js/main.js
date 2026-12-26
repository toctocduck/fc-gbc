import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createGame, updateGame, refreshStats } from './game.js';
import { loadCatalog, emptyCatalog } from './catalog.js';
import { createUI } from './ui.js';
import { createRenderer as createFallbackRenderer } from './render2d.js';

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

// three.js arriva da un CDN: se il CDN o WebGL non rispondono, il gioco resta
// giocabile con il renderer 2D invece di lasciare una pagina vuota.
async function pickRenderer(canvas) {
  try {
    const module = await import('./render3d.js');
    const renderer = module.createRenderer(canvas);
    return { renderer, note: '' };
  } catch (error) {
    console.warn('[fc-gbc] three.js not available, falling back to the 2D canvas:', error.message);
    const renderer = createFallbackRenderer(canvas);
    return { renderer, note: 'fallback 2D renderer: three.js did not load' };
  }
}

async function mount() {
  const canvas = document.getElementById('screen');
  const input = createInput();
  const audio = createAudio();
  const game = createGame({ catalog: emptyCatalog(), audio, storage: safeStorage() });

  let renderer = null;
  try {
    const picked = await pickRenderer(canvas);
    renderer = picked.renderer;
    if (picked.note) {
      const status = document.getElementById('status');
      if (status) status.textContent = picked.note;
    }
  } catch (error) {
    const status = document.getElementById('status');
    if (status) {
      status.textContent = 'no renderer available: the catalogue stays on tommasocroce.it';
    }
    console.error('[fc-gbc]', error);
    return;
  }

  // I pulsanti dell'interfaccia sono tasti: nessuna azione duplicata.
  const dispatch = (name) => {
    input.press(name);
    window.setTimeout(() => input.release(name), 90);
  };

  const ui = createUI({
    onAction: dispatch,
    onStop: () => audio.stop(),
  });

  input.attach(window);
  input.attachPad(document.getElementById('pad'));

  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  window.addEventListener('resize', () => renderer.resize());

  ui.setMode(game.mode);
  ui.syncHud(game);

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(32, Math.max(0, now - last));
    last = now;
    const events = updateGame(game, input, dt);
    if (events.length) ui.apply(game, events);
    renderer.render(game);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  loadCatalog()
    .then((catalog) => {
      game.catalog = catalog;
      refreshStats(game);
      ui.syncHud(game);
      ui.setStatus(`${game.stats.releases} releases, ${game.stats.tracks} tracks in the catalogue`);
    })
    .catch((error) => {
      ui.setStatus('catalogue not loaded: the game stays playable, the doors are empty');
      console.warn('[fc-gbc]', error.message);
    });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    mount();
  });
} else {
  mount();
}
