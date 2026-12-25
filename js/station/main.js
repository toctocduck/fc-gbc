// Avvio del negozio. Il gioco non e' un contenuto dentro una pagina: la
// pagina e' il gioco, e tutto il testo leggibile passa dal DOM (hud.js).
import { KEYS, RUN, TURN, OPENING_TRACK } from './config.js';
import { SPAWN, TERMINALS, WINGS, validateStation, roomAt } from './world.js';
import { createViewer, stepViewer, focusTerminal } from './sim.js';
import { createHud } from './hud.js';
import { createStationAudio } from './audio.js';
import { loadCatalog, releaseForDoor, totalTracks } from '../catalog.js';

const SEEN_KEY = 'fc-station-seen';

// Da dove arriva three.js. Due CDN perche' il primo puo' essere bloccato da una
// estensione, da un firewall o da un disservizio, e il negozio non deve cadere
// per quello.
const THREE_SOURCES = [
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
];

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
    // Se parte un brano scelto a mano, il brano di apertura non deve piu' tornare.
    if (started) opening.state = 'playing';
    hud.setNowPlaying(started ? `IN ONDA / ${label}` : 'AUDIO NON DISPONIBILE');
  },
  onInteract: () => interact(),
});

const audio = createStationAudio();
const opening = { state: 'idle', lastTry: 0 };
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

function describe(error) {
  if (!error) return 'motivo sconosciuto';
  const text = error.message || String(error);
  return text.length > 140 ? `${text.slice(0, 137)}...` : text;
}

function hasWebgl() {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch (error) {
    return false;
  }
}

async function loadThree() {
  let last = null;
  for (const url of THREE_SOURCES) {
    try {
      const module = await import(url);
      return module;
    } catch (error) {
      last = error;
    }
  }
  throw last || new Error('nessuna copia di three.js raggiungibile');
}

// Il brano di apertura. I browser bloccano l'audio prima di un gesto: si prova
// subito, e se il tentativo non parte si riprova al primo clic o tasto.
function startOpeningTrack() {
  if (audio.muted) return;
  if (opening.state === 'playing') return;
  const now = Date.now();
  if (now - opening.lastTry < 1200) return;
  opening.lastTry = now;
  const accepted = audio.play(OPENING_TRACK.url, { loop: OPENING_TRACK.loop, volume: OPENING_TRACK.volume });
  if (!accepted) return;
  setTimeout(() => {
    if (audio.muted) {
      audio.stop();
      opening.state = 'idle';
      return;
    }
    if (!audio.paused) {
      opening.state = 'playing';
      hud.setNowPlaying(`IN ONDA / ${OPENING_TRACK.label}`);
    }
  }, 500);
}

// Un solo posto per sbloccare l'audio su gesto: prima la traccia, il ronzio solo
// se in quel momento non suona niente.
function armAudio() {
  audio.unlock();
  startOpeningTrack();
  if (audio.paused) audio.startAmbient();
}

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
  hud.openTerminal(focus, { catalog, release, wings: WINGS });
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
  const previous = lastRoomLabel;
  lastRoomLabel = label;
  hud.setRoom(label);
  // Arrivare in una sala d'ascolto e' il momento per cui si cammina: si dice
  // quale release c'e' sul leggio, senza aprire niente.
  if (room && room.role === 'ascolto' && previous !== null) {
    const release = releaseForDoor(catalog, room.releaseSlot + 1);
    hud.toast(release ? `SALA / ${release.title.toUpperCase()}` : 'SALA D ASCOLTO');
  }
  // Uscire si sente: un cortile non e' una stanza piu' grande, e' l'unico posto
  // dove sopra la testa c'e' il cielo. Si dice una volta, senza spiegare.
  if (room && room.role === 'esterno' && previous !== null) {
    hud.toast(`FUORI / ${room.theme.label}`);
  }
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
    // Riaccendendo l'audio si riprova subito con il brano, senza aspettare.
    if (!muted) opening.lastTry = 0;
  }
  armAudio();
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.key);
});

window.addEventListener('blur', () => keys.clear());

canvas?.addEventListener('click', () => {
  if (document.body) document.body.dataset.started = '1';
  armAudio();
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
  armAudio();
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

  startOpeningTrack();

  // Una release per sala d'ascolto: il percorso e' la discografia in ordine.
  const bySlot = catalog.releases.map((release) => release);
  if (catalog.releases.length !== WINGS) {
    console.warn(`catalogo con ${catalog.releases.length} release, percorso con ${WINGS} ali: rifai la build del catalogo`);
    hud.toast(`CATALOGO ${catalog.releases.length} / PERCORSO ${WINGS}`);
  }

  if (!canvas) {
    showFallback('Manca il canvas nella pagina: la scena non ha dove disegnare.');
    return;
  }

  if (!hasWebgl()) {
    showFallback('Questo browser non espone WebGL, quindi il negozio non si puo disegnare. Succede con l accelerazione hardware disattivata, in modalita risparmio, o dentro un browser che gira senza GPU.');
    return;
  }

  let three = null;
  try {
    three = await loadThree();
  } catch (error) {
    console.error('three.js non caricato', error);
    showFallback(`three.js non e arrivato da nessuno dei due CDN (${describe(error)}). Rete, firewall o estensione stanno bloccando unpkg e jsdelivr.`);
    return;
  }

  let module = null;
  try {
    module = await import('./scene.js');
  } catch (error) {
    console.error('scena non caricata', error);
    showFallback(`La scena non si e caricata (${describe(error)}). Se hai aperto il sito mentre lo aggiornavo, ricarica: il browser teneva in cache una versione vecchia dei moduli.`);
    return;
  }

  try {
    scene = module.createScene(canvas, { bySlot, three });
  } catch (error) {
    console.error('scena non costruita', error);
    showFallback(`Il negozio non si e costruito (${describe(error)}). Il catalogo resta leggibile qui sotto.`);
    return;
  }

  if (document.body) document.body.dataset.mode = 'station';
  requestAnimationFrame(frame);
}

boot();
