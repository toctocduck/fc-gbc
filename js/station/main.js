// Avvio del negozio. Il gioco non e' un contenuto dentro una pagina: la pagina
// e' il gioco, e tutto il testo leggibile passa dal DOM (hud.js).
//
// Il suono e' la parte nuova: un iPod in mano, il catalogo intero in shuffle, e
// un tasto per salvare il brano che piace. Alla fine della camminata, davanti
// alla porta in fondo, si scarica la scaletta come .m3u. Il file si costruisce
// qui nel browser: nessun server, nessun account.
import { KEYS, RUN, TURN } from './config.js';
import { SPAWN, validateStation, roomAt } from './world.js';
import { createViewer, stepViewer, focusExit } from './sim.js';
import { createHud } from './hud.js';
import { createStationAudio } from './audio.js';
import { createPlaylist, toM3U, m3uFileName } from './playlist.js';
import { createKeyState, keyName } from './keys.js';
import { createTorch } from './torch.js';
import { createListener } from './listen.js';
import { loadCatalog, totalTracks } from '../catalog.js';

const SAVED_KEY = 'fc-station-saved';

// Da dove arriva three.js. Due CDN perche' il primo puo' essere bloccato da una
// estensione, da un firewall o da un disservizio, e il negozio non deve cadere
// per quello.
const THREE_SOURCES = [
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
];

const canvas = document.getElementById('screen');

function readSaved() {
  try {
    const raw = globalThis.localStorage?.getItem(SAVED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch (error) {
    return [];
  }
}

function writeSaved(ids) {
  try {
    globalThis.localStorage?.setItem(SAVED_KEY, JSON.stringify(ids));
  } catch (error) {
    // modalita' privata: la scaletta vale per questa visita e basta
  }
}

const audio = createStationAudio();
const viewer = createViewer(SPAWN);
const input = createKeyState(KEYS);
// La torcia e l'ascolto: due regole piccole, tenute fuori dalla scena e fuori
// dal DOM. Qui si decide solo quando passano il turno.
const torch = createTorch();
const listener = createListener();
const visited = new Set();
let torchShown = '';
let listenShown = false;
let catalog = { site: '', releases: [] };
let playlist = null;
let scene = null;
let started = false;
let lastRoomLabel = null;
let lastRoomId = null;
let lastExitPrompt = '';
let saidExitHint = false;
let last = 0;
let touchMove = null;
let touchLook = null;
let look = { x: 0, y: 0 };

const hud = createHud({
  onClose: () => {
    requestLock();
  },
  onDownload: (tracks) => downloadPlaylist(tracks),
  onRemove: (id) => {
    playlist.remove(id);
    persistSaved();
    hud.toast('tolto dalla scaletta');
  },
  onPrompt: () => useExit(),
  onTorch: () => toggleTorch(),
  onHelp: () => openHelp(),
  onPrev: () => prevTrack(),
  onNext: () => nextTrack(),
  onPause: () => togglePause(),
});

function describe(error) {
  if (!error) return 'motivo sconosciuto';
  const text = error.message || String(error);
  return text.length > 140 ? `${text.slice(0, 137)}...` : text;
}

// Chi ha chiesto al sistema meno movimento non deve avere la testa che balla a
// ogni passo: si legge il desiderio una volta, e lo si passa a scena e iPod.
function prefersStill() {
  try {
    return Boolean(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (error) {
    return false;
  }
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
  let lastError = null;
  for (const url of THREE_SOURCES) {
    try {
      const module = await import(url);
      return module;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('nessuna copia di three.js raggiungibile');
}

// ------------------------------------------------------------------- scaletta
function persistSaved() {
  writeSaved(playlist.favourites().map((track) => track.id));
  hud.setSaved(playlist.favourites().length, playlist.size);
}

function playTrack(track) {
  if (!track) return;
  if (scene) scene.nowPlaying(track);
  const accepted = audio.play(track.stream, {
    volume: 0.85,
    onEnded: () => nextTrack(true),
  });
  if (!accepted) {
    hud.setNowPlaying('AUDIO NON DISPONIBILE');
    return;
  }
  hud.setNowPlaying(`IN ASCOLTO / ${track.artist} - ${track.title}`);
  if (scene) scene.saved(playlist.has(track));
  setPaused(false);
}

// Pausa e ripresa. Non si ferma il gioco: si ferma il brano, dove e', e il
// tasto sotto i comandi passa da PAUSA a PLAY. Lo schermo dell'iPod lo scrive
// in alto, perche' un brano fermo e uno che suona non devono sembrare uguali.
function setPaused(paused) {
  hud.setTransport({ paused });
  if (scene) scene.paused(paused);
  const track = playlist.current();
  if (track) hud.setNowPlaying(`${paused ? 'IN PAUSA' : 'IN ASCOLTO'} / ${track.artist} - ${track.title}`);
}

function togglePause() {
  const result = audio.togglePause();
  if (!result) {
    hud.toast(audio.muted ? 'audio muto: M lo riaccende' : 'nessun brano in ascolto');
    return null;
  }
  const paused = result === 'paused';
  setPaused(paused);
  hud.toast(paused ? 'in pausa, con calma' : 'riprende');
  audio.blip(paused ? 470 : 900, 0.05);
  return result;
}

function nextTrack(auto = false) {
  const track = playlist.next();
  if (!track) return;
  playTrack(track);
  if (!auto) hud.toast('brano dopo');
  audio.blip(880, 0.05);
}

function prevTrack() {
  const track = playlist.prev();
  if (!track) return;
  playTrack(track);
  hud.toast('brano prima');
  audio.blip(520, 0.05);
}

function toggleSaved() {
  const track = playlist.current();
  if (!track) {
    hud.toast('aspetta il primo brano: clicca sulla scena');
    return;
  }
  const saved = playlist.toggle(track);
  if (scene) scene.saved(saved);
  persistSaved();
  hud.toast(saved ? `salvato: ${track.title}` : `tolto: ${track.title}`);
  audio.blip(saved ? 980 : 440, 0.06);
}

function downloadPlaylist(tracks) {
  const text = toM3U(tracks);
  try {
    const blob = new Blob([text], { type: 'audio/x-mpegurl' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = m3uFileName();
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    hud.toast(`scaletta pronta: ${tracks.length} brani`);
  } catch (error) {
    hud.toast('questo browser non lascia scaricare il file: la scaletta resta salvata qui, si riprova dopo');
  }
}

function openPlaylist() {
  hud.playlistPanel({ tracks: playlist.favourites(), catalog });
  try {
    document.exitPointerLock?.();
  } catch (error) {
    // nessun lock attivo
  }
}

// ------------------------------------------------------------------- ingresso
function armAudio() {
  audio.unlock();
  if (audio.paused) audio.startAmbient();
}

function startListening() {
  if (started) return;
  started = true;
  armAudio();
  nextTrack(true);
  hud.toast('buona camminata: E salva il brano, spazio lo mette in pausa');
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
  if (input.down('forward')) forward += 1;
  if (input.down('back')) forward -= 1;
  if (input.down('right')) strafe += 1;
  if (input.down('left')) strafe -= 1;

  let speedMul = input.down('run') ? RUN : 1;
  if (touchMove) {
    forward = Math.max(-1, Math.min(1, forward - touchMove.y));
    strafe = Math.max(-1, Math.min(1, strafe + touchMove.x));
    // Su touch non c'e' Shift: si corre spingendo il pollice oltre il bordo del pad.
    if (Math.hypot(touchMove.x, touchMove.y) > 0.86) speedMul = RUN;
  }
  return { forward, strafe, speedMul };
}

// La porta in fondo: si usa solo da vicino e guardandola. Non si apre, si sceglie
// cosa portarsi via.
function useExit() {
  if (hud.isOpen()) return false;
  const focus = focusExit(viewer);
  if (!focus) {
    // Un avviso solo, e gentile: chi preme INVIO a meta' camminata non ha
    // sbagliato niente, deve solo sapere dove si trova la porta.
    if (!saidExitHint) {
      saidExitHint = true;
      hud.toast('la scaletta si apre davanti alla porta in fondo, quando ci arrivi');
    }
    return false;
  }
  audio.blip(760);
  openPlaylist();
  return true;
}

// --------------------------------------------------------------- torcia
function applyTorch(state, force = false) {
  const shown = `${Math.round(state.level)}|${state.on ? 1 : 0}|${state.dead ? 1 : 0}`;
  if (!force && shown === torchShown) return;
  torchShown = shown;
  hud.setTorch(state);
}

function toggleTorch() {
  // Col pannello aperto il tempo e' fermo: accendere la torcia li' sarebbe solo
  // un modo per consumarla mentre si legge.
  if (hud.isOpen()) return;
  const wasOn = torch.isOn();
  const on = torch.toggle();
  if (!on && !wasOn) {
    // Non e' un tasto che non risponde: e' la batteria che non c'e'.
    audio.blip(300, 0.06);
    hud.toast('la torcia si e scaricata: si ricarica da spenta, camminando');
  } else {
    audio.blip(on ? 740 : 420, 0.05);
    hud.toast(on ? 'torcia accesa' : 'torcia spenta');
  }
  applyTorch(torch.state(), true);
  if (scene) scene.torch(torch.state());
}

// --------------------------------------------------------------- comandi
// H apre la tabella dei comandi nello stesso pannello della scaletta, e con H si
// richiude. Serve anche a chi arriva senza sapere che F accende la torcia.
function openHelp() {
  if (hud.isOpen()) hud.close();
  audio.blip(640, 0.04);
  hud.helpPanel();
  try {
    document.exitPointerLock?.();
  } catch (error) {
    // nessun lock attivo
  }
}

function toggleHelp() {
  const panel = hud.current();
  if (panel && panel.kind === 'help') {
    hud.close();
    return;
  }
  openHelp();
}

function updateRoom() {
  const room = roomAt(viewer.x, viewer.z);
  const label = room ? room.label : '';
  const id = room ? room.id : null;
  if (id !== lastRoomId) {
    // La stanza che si lascia resta un po' piu' scura: e' il segno che ci si e'
    // gia' passati, e serve a non perdere il senso della direzione.
    if (lastRoomId) {
      visited.add(lastRoomId);
      if (scene) scene.markVisited(lastRoomId);
    }
    lastRoomId = id;
  }
  if (label === lastRoomLabel) return;
  const previous = lastRoomLabel;
  lastRoomLabel = label;
  hud.setRoom(label);
  // Uscire si sente: un cortile non e' una stanza piu' grande, e' l'unico posto
  // dove sopra la testa c'e' il cielo. Si dice una volta, senza spiegare.
  if (room && room.role === 'esterno' && previous !== null) {
    hud.toast(`fuori: ${room.theme.label}`);
  }
}

// Due prompt soli: la porta in fondo, e nient'altro. L'iPod non si punta.
function updatePrompt() {
  if (hud.isOpen()) {
    lastExitPrompt = '';
    return;
  }
  const focus = focusExit(viewer);
  const hint = focus ? 'USCITA / INVIO PER LA SCALETTA' : '';
  if (hint === lastExitPrompt) return;
  lastExitPrompt = hint;
  hud.setPrompt(hint);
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

  // La torcia si consuma camminando e si ricarica da spenta, piu' in fretta se
  // si cammina: fermarsi ad aspettare non conviene mai. Col pannello aperto il
  // tempo si ferma, altrimenti leggere la scaletta costerebbe mezza batteria.
  if (!hud.isOpen()) {
    const torchState = torch.update(dt, { moving: viewer.speed > 0.25 });
    if (torchState.justDied) hud.toast('la torcia si e scaricata: si ricarica da spenta, camminando');
    applyTorch(torchState);
    if (scene) scene.torch(torchState);
  }

  // Ascoltare: si tiene C, la musica scende, e ogni tanto si sente la stanza.
  const holding = !hud.isOpen() && input.down('listen');
  const listened = listener.update(dt, holding);
  if (listened.ready) audio.event();
  // Un cambio di stato, una chiamata: rifare la dissolvenza del volume sessanta
  // volte al secondo la lascerebbe sempre a meta'.
  if (listened.listening !== listenShown) {
    listenShown = listened.listening;
    hud.setListen(listenShown);
    audio.setDuck(listened.duck);
    audio.listen(listenShown);
  }

  updateRoom();
  updatePrompt();
  // Se il disegno si rompe al primo frame non si resta davanti a un canvas nero:
  // si passa al catalogo in elenco, che e' sempre leggibile.
  if (scene) {
    try {
      scene.elapsed(audio.time);
      scene.render(viewer, dt * 1000);
    } catch (error) {
      scene = null;
      showFallback(`Il disegno si e' fermato (${error && error.message ? error.message : error}). Il catalogo resta qui sotto.`);
    }
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ input
window.addEventListener('keydown', (event) => {
  // Shift cambia la maiuscola del tasto: con Shift premuto il browser manda "W",
  // e quando lo si lascia prima di W il rilascio arriva come "w". Se lo stato
  // tenesse le stringhe come sono, "W" resterebbe dentro per sempre e il corpo
  // continuerebbe a camminare da solo. Si normalizza in entrata e in uscita.
  const key = keyName(event.key);
  input.press(key);
  if (document.body) document.body.dataset.started = '1';
  if (KEYS.forward.concat(KEYS.back, KEYS.left, KEYS.right).includes(key)) {
    event.preventDefault();
  }
  if (KEYS.close.includes(key) && hud.isOpen()) {
    hud.close();
    return;
  }
  if (KEYS.help.includes(key)) {
    event.preventDefault();
    toggleHelp();
    return;
  }
  if (KEYS.torch.includes(key)) {
    event.preventDefault();
    if (!started) startListening();
    toggleTorch();
    return;
  }
  if (KEYS.pause.includes(key)) {
    // Lo spazio fa scorrere la pagina, e se il fuoco e' su un pulsante lo
    // attiverebbe: qui il tasto e' della musica, non del documento.
    event.preventDefault();
    if (!started) startListening();
    else togglePause();
    return;
  }
  if (KEYS.save.includes(key)) {
    event.preventDefault();
    if (!started) startListening();
    else toggleSaved();
    return;
  }
  if (KEYS.next.includes(key)) {
    event.preventDefault();
    if (!started) startListening();
    else nextTrack();
    return;
  }
  if (KEYS.prev.includes(key)) {
    event.preventDefault();
    if (!started) startListening();
    else prevTrack();
    return;
  }
  if (KEYS.list.includes(key)) {
    event.preventDefault();
    if (hud.isOpen()) hud.close();
    else openPlaylist();
    return;
  }
  if (KEYS.export.includes(key)) {
    if (!started) {
      startListening();
      return;
    }
    if (!hud.isOpen()) useExit();
    return;
  }
  if (KEYS.mute.includes(key)) {
    const muted = audio.toggleMuted();
    hud.toast(muted ? 'audio muto' : 'audio di nuovo attivo');
    setPaused(false);
    if (!muted && started) playTrack(playlist.current());
  }
  armAudio();
});

window.addEventListener('keyup', (event) => {
  input.release(event.key);
});

// Perdendo il fuoco, o passando a un'altra scheda, non arriva nessun keyup: si
// azzera, altrimenti si riparte camminando da soli al ritorno sulla pagina.
window.addEventListener('blur', () => input.clear());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) input.clear();
});

canvas?.addEventListener('click', () => {
  if (document.body) document.body.dataset.started = '1';
  startListening();
  requestLock();
});

// Bloccare il puntatore non deve nascondere il prompt: quello lo decide il focus.
document.addEventListener('pointerlockchange', () => {
  lastExitPrompt = '';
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
  startListening();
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
    hud.toast('il negozio non si apre, ma il catalogo c e');
    showFallback(`Un pezzo della pianta non torna (${problems[0]}). Il catalogo resta qui sotto, e si legge lo stesso.`);
    return;
  }

  let catalogError = null;
  try {
    catalog = await loadCatalog();
  } catch (error) {
    catalogError = error;
    catalog = { site: '', releases: [] };
  }

  playlist = createPlaylist(catalog);
  const saved = readSaved();
  saved.forEach((id) => {
    const track = playlist.tracks.find((item) => item.id === id);
    if (track) playlist.toggle(track);
  });

  hud.setStatus(`${catalog.releases.length} release / ${totalTracks(catalog)} brani`);
  persistSaved();

  if (!catalog.releases.length) {
    // Un catalogo vuoto non e' un dettaglio: senza brani non c e' niente da
    // ascoltare. Se il file c e' ma non si legge (JSON tagliato, 404), lo dice
    // invece di far partire una camminata muta.
    hud.setStatus('catalogo non caricato');
    hud.toast('il catalogo non e arrivato: si cammina lo stesso, e si riprova ricaricando');
    console.warn(`catalogo vuoto: la camminata parte ma non c e niente da ascoltare (${describe(catalogError)})`);
  }

  if (!canvas) {
    showFallback('In questa pagina non c e il riquadro su cui disegnare: sotto resta il catalogo, ordinato per release.');
    return;
  }

  if (!hasWebgl()) {
    showFallback('Questo browser non riesce a disegnare in 3D adesso (succede con l accelerazione hardware spenta, in risparmio energetico o senza GPU). Il catalogo resta qui sotto, e si legge lo stesso.');
    return;
  }

  let three = null;
  try {
    three = await loadThree();
  } catch (error) {
    console.error('three.js non caricato', error);
    showFallback(`Il motore 3D non e arrivato (${describe(error)}): rete, firewall o un estensione stanno bloccando unpkg e jsdelivr. Il catalogo resta qui sotto.`);
    return;
  }

  let module = null;
  try {
    module = await import('./scene.js');
  } catch (error) {
    console.error('scena non caricata', error);
    showFallback(`La scena non si e caricata (${describe(error)}). Se il sito era appena stato aggiornato, ricaricare risolve: il browser teneva in cache una versione vecchia dei moduli.`);
    return;
  }

  try {
    scene = module.createScene(canvas, { three, motion: !prefersStill() });
  } catch (error) {
    console.error('scena non costruita', error);
    showFallback(`Il negozio non si e costruito (${describe(error)}). Il catalogo resta qui sotto, e si legge lo stesso.`);
    return;
  }

  // Le stanze gia' viste prima che la scena esistesse restano segnate.
  visited.forEach((id) => scene.markVisited(id));
  scene.torch(torch.state());
  applyTorch(torch.state(), true);

  if (document.body) document.body.dataset.mode = 'station';
  requestAnimationFrame(frame);
}

boot();
