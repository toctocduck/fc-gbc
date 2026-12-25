// Avvio del negozio. Il gioco non e' un contenuto dentro una pagina: la
// pagina e' il gioco, e tutto il testo leggibile passa dal DOM (hud.js).
import { KEYS, RUN, TURN } from './config.js';
import { SPAWN, TERMINALS, validateStation, roomAt } from './world.js';
import { createViewer, stepViewer, focusTerminal } from './sim.js';
import { createHud } from './hud.js';
import { createStationAudio } from './audio.js';
import { loadCatalog, releaseForDoor, totalTracks } from '../catalog.js';

const SEEN_KEY = 'fc-station-seen';
const canvas = document.getElementById('screen');

function loadSeen() {
  try {
    const raw = globalThis.localStorage?.getItem(SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch (error) {
    return [];
  }
}

function saveSeen(seen) {
  try {
    globalThis.localStorage?.setItem(SEEN_KEY, JSON.stringify([...seen]));
  } catch (error) {
    // modalita' privata: la memoria della visita non e' necessaria
  }
}

const hud = createHud({
  onClose: () => {
    // Il prompt dipende da cosa si sta guardando: dopo un pannello va ricalcolato.
    lastFocusId = null;
    requestLock();
  },
  onPlay: (url, label) => {
    const started = audio.play(url);
    hud.setNowPlaying(started ? `IN ONDA / ${label}` : 'AUDIO NON DISPONIBILE');
  },
  onInteract: () => interact(),
});

const audio = createStationAudio();
const viewer = createViewer(SPAWN);
const keys = new Set();
const seen = new Set(loadSeen());
let catalog = { site: '', releases: [] };
let scene = null;
let lastFocusId = null;
let lastRoomLabel = null;
let last = 0;
let touchMove = null;
let touchLook = null;
let look = { x: 0, y: 0 };

function requestLock() {
  if (!canvas || hud.isOpen()) return;
  try {
    const promise = canvas.requestPointerLock?.();
    if (promise && typeof promise.catch === 'function') promise.catch(() => {});
  } catch (error) {
    // il browser rifiuta: si gioca comunque con la tastiera
  }
}

function intent() {
  if (hud.isOpen()) return {};
  let forward = 0;
  let strafe = 0;
  if (KEYS.forward.some((key) => keys.has(key))) forward += 1;
  if (KEYS.back.some((key) => keys.has(key))) forward -= 1;
  if (KEYS.right.some((key) => keys.has(key))) strafe += 1;
  if (KEYS.left.some((key) => keys.has(key))) strafe -= 1;

  let speedMul = KEYS.run.some((key) => keys.has(key)) ? RUN : 1;
  if (touchMove) {
    forward = Math.max(-1, Math.min(1, forward - touchMove.y));
    strafe = Math.max(-1, Math.min(1, strafe + touchMove.x));
    // Su touch non c'e' Shift: si corre spingendo il pollice oltre il bordo del pad.
    if (Math.hypot(touchMove.x, touchMove.y) > 0.86) speedMul = RUN;
  }
  return { forward, strafe, speedMul };
}

function markSeen(id) {
  if (seen.has(id)) return;
  seen.add(id);
  saveSeen(seen);
  updateProgress();
}

function updateProgress() {
  const total = TERMINALS.filter((terminal) => terminal.kind === 'release').length;
  const read = TERMINALS.filter((terminal) => terminal.kind === 'release' && seen.has(terminal.id)).length;
  hud.setProgress(read, total);
}

function interact() {
  if (hud.isOpen()) return;
  const focus = focusTerminal(viewer);
  if (!focus) {
    hud.toast('NIENTE IN VETRINA QUI');
    return;
  }
  audio.blip(720);
  markSeen(focus.id);
  const release = focus.kind === 'release' ? releaseForDoor(catalog, focus.slot + 1) : null;
  hud.openTerminal(focus, { catalog, release });
  try {
    document.exitPointerLock?.();
  } catch (error) {
    // nessun lock attivo
  }
}

function updateRoom() {
  const room = roomAt(viewer.x, viewer.z);
  const label = room ? room.label : '';
  if (label === lastRoomLabel) return;
  lastRoomLabel = label;
  hud.setRoom(label);
}

function updatePrompt() {
  if (hud.isOpen()) return;
  const focus = focusTerminal(viewer);
  if (!focus) {
    if (lastFocusId !== null) {
      lastFocusId = null;
      hud.setPrompt('');
    }
    return;
  }
  if (focus.id === lastFocusId) return;
  lastFocusId = focus.id;
  const hint = matchMedia('(hover: none)')?.matches ? 'TOCCA PER APRIRE' : 'E PER LEGGERE';
  hud.setPrompt(`${focus.label} / ${hint}`);
}

function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
  last = now;
  if (look.x || look.y) {
    viewer.yaw -= look.x * TURN;
    viewer.pitch = Math.max(-1.1, Math.min(1.1, viewer.pitch - look.y * TURN));
    look = { x: 0, y: 0 };
  }
  if (!hud.isOpen()) stepViewer(viewer, intent(), dt);
  updateRoom();
  updatePrompt();
  // Se il disegno si rompe al primo frame non si resta davanti a un canvas nero:
  // si passa al catalogo in elenco, che e' sempre leggibile.
  if (scene) {
    try {
      scene.render(viewer, dt * 1000);
    } catch (error) {
      scene = null;
      showFallback(`Il disegno si e' fermato: ${error && error.message ? error.message : error}`);
    }
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ input
window.addEventListener('keydown', (event) => {
  keys.add(event.key);
  if (document.body) document.body.dataset.started = '1';
  if (KEYS.forward.concat(KEYS.back, KEYS.left, KEYS.right).includes(event.key)) {
    event.preventDefault();
  }
  if (KEYS.close.includes(event.key) && hud.isOpen()) {
    hud.close();
    return;
  }
  if (KEYS.interact.includes(event.key)) {
    event.preventDefault();
    interact();
    return;
  }
  if (KEYS.mute.includes(event.key)) {
    const muted = audio.toggleMuted();
    hud.toast(muted ? 'AUDIO MUTO' : 'AUDIO ATTIVO');
    if (!muted) audio.startAmbient();
  }
  audio.unlock();
  audio.startAmbient();
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.key);
});

window.addEventListener('blur', () => keys.clear());

canvas?.addEventListener('click', () => {
  if (document.body) document.body.dataset.started = '1';
  audio.unlock();
  audio.startAmbient();
  requestLock();
});

// Bloccare il puntatore non deve nascondere il prompt: quello lo decide il focus.
document.addEventListener('pointerlockchange', () => {
  lastFocusId = null;
});

document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== canvas) return;
  look.x += event.movementX || 0;
  look.y += event.movementY || 0;
});

// Touch: meta' sinistra muove, meta' destra guarda. Due pollici, nessun pad finto.
canvas?.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse') return;
  const left = event.clientX < window.innerWidth / 2;
  if (left && !touchMove) touchMove = { id: event.pointerId, x: 0, y: 0, ox: event.clientX, oy: event.clientY };
  if (!left && !touchLook) touchLook = { id: event.pointerId, x: event.clientX, y: event.clientY };
  audio.unlock();
  audio.startAmbient();
});

window.addEventListener('pointermove', (event) => {
  if (touchMove && event.pointerId === touchMove.id) {
    const dx = (event.clientX - touchMove.ox) / 56;
    const dy = (event.clientY - touchMove.oy) / 56;
    touchMove.x = Math.max(-1, Math.min(1, dx));
    touchMove.y = Math.max(-1, Math.min(1, dy));
  }
  if (touchLook && event.pointerId === touchLook.id) {
    look.x += event.clientX - touchLook.x;
    look.y += event.clientY - touchLook.y;
    touchLook.x = event.clientX;
    touchLook.y = event.clientY;
  }
});

function endPointer(event) {
  if (touchMove && event.pointerId === touchMove.id) touchMove = null;
  if (touchLook && event.pointerId === touchLook.id) touchLook = null;
}

window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

// ------------------------------------------------------------------ avvio
function showFallback(reason) {
  hud.setStatus('MODALITA TESTO');
  hud.fallback(catalog, reason);
  scene = null;
}

async function boot() {
  const problems = validateStation();
  if (problems.length) {
    hud.toast('NEGOZIO NON VALIDO');
    showFallback(`La pianta del negozio non e coerente: ${problems[0]}`);
    return;
  }

  try {
    catalog = await loadCatalog();
  } catch (error) {
    catalog = { site: '', releases: [] };
  }

  hud.setStatus(`${catalog.releases.length} release / ${totalTracks(catalog)} brani`);
  updateProgress();

  const bySlot = [0, 1, 2, 3].map((slot) => catalog.releases[slot] || null);
  try {
    const module = await import('./scene.js');
    scene = module.createScene(canvas, { bySlot });
  } catch (error) {
    showFallback('Il browser non ha potuto caricare three.js o WebGL: il catalogo resta leggibile come elenco.');
    return;
  }

  if (document.body) document.body.dataset.mode = 'station';
  requestAnimationFrame(frame);
}

boot();
