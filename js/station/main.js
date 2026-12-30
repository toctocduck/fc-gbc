// Avvio del negozio. Il gioco non e' un contenuto dentro una pagina: la pagina
// e' il gioco, e tutto il testo leggibile passa dal DOM (hud.js).
//
// Il suono e' la parte nuova: un iPod in mano, il catalogo intero in shuffle, e
// un tasto per salvare il brano che piace. Alla fine della camminata, davanti
// alla porta in fondo, si scarica la scaletta come .m3u. Il file si costruisce
// qui nel browser: nessun server, nessun account.
import { KEYS, RES, RUN, TURN } from './config.js';
import { SPAWN, validateStation, roomAt, inShore, ROOMS, COLLECTION } from './world.js';
import { RECORDS } from './records.js';
import {
  createViewer, stepViewer, focusExit, focusSleeve, focusSlot, backToStart, focusSeat, sit, standUp,
} from './sim.js';
import { createHud } from './hud.js';
import { createStationAudio } from './audio.js';
import { createPlaylist, toM3U, m3uFileName } from './playlist.js';
import { createKeyState, keyName } from './keys.js';
import { createTorch } from './torch.js';
import { createListener } from './listen.js';
import { loadCatalog, loadDownloads, totalTracks } from '../catalog.js';
import { renderSize } from './viewport.js';
import { toneFor, stepFor, STEPS, SHORE_TONE } from './roomtone.js';
import { openingLines, OPENING_DELAY } from './opening.js';
import { createTutorial } from './tutorial.js';

const SAVED_KEY = 'fc-station-saved';
const VOLUME_KEY = 'fc-station-volume';

// Da dove arriva three.js. Due CDN perche' il primo puo' essere bloccato da una
// estensione, da un firewall o da un disservizio, e il negozio non deve cadere
// per quello.
const THREE_SOURCES = [
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
];

const canvas = document.getElementById('screen');
// Il bottone della schermata d'avvio. Se manca (pagina vecchia in cache) non e'
// un problema: la camminata comincia lo stesso al primo clic sul canvas.
const startButton = document.getElementById('start-go');
const startScreen = document.getElementById('start');
// Il lock del puntatore non esiste sempre: in un iframe senza il permesso, o
// dietro una policy, requestPointerLock manca del tutto. Quando manca lo si sa
// da qui, e la riga in fondo lo dice invece di chiedere un clic che non porta a
// niente.
const lockable = Boolean(canvas && typeof canvas.requestPointerLock === 'function');

// I dischi trovati, per indice di release. Si salvano come i preferiti, e per la
// stessa ragione: un muro che si riempie e che si svuota alla ricarica non e' una
// collezione, e' una demo.
const FOUND_KEY = 'fc-station-found';

function readFound() {
  try {
    const raw = globalThis.localStorage?.getItem(FOUND_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item) => Number.isInteger(item) && item >= 0 && item < RECORDS.length)
      : [];
  } catch (error) {
    return [];
  }
}

function writeFound(indices) {
  try {
    globalThis.localStorage?.setItem(FOUND_KEY, JSON.stringify(indices));
  } catch (error) {
    // modalita' privata: la collezione vale per questa visita e basta
  }
}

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

// Il volume scelto con + e - sopravvive alla ricarica come i preferiti, e per la
// stessa ragione: e' una scelta di chi ascolta, non una messa a punto del gioco.
function readVolume() {
  try {
    const raw = globalThis.localStorage?.getItem(VOLUME_KEY);
    const value = raw === null || raw === undefined ? NaN : Number(raw);
    if (!Number.isFinite(value)) return 0.85;
    return Math.max(0, Math.min(1, value));
  } catch (error) {
    return 0.85;
  }
}

function writeVolume(value) {
  try {
    globalThis.localStorage?.setItem(VOLUME_KEY, String(value));
  } catch (error) {
    // modalita' privata: il volume vale per questa visita e basta
  }
}

const audio = createStationAudio();
// Il volume salvato vale da subito, prima che esista un brano: cosi' la prima
// traccia parte gia' al livello scelto l'altra sera.
audio.setVolume(readVolume());
// Il primo ronzio e' gia' quello del negozio, prima ancora di alzare il volume.
audio.setRoom(toneFor(roomAt(SPAWN.x, SPAWN.z)));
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
// Gli zip dei dischi, se il file e' arrivato: senza, il gioco funziona e i
// dischi restano raggiungibili dalla loro pagina. Vedi data/downloads.json.
let downloads = null;
let playlist = null;
let scene = null;
// Il motore fisico e il livello che lo usa. Restano null finche' il motore non e'
// arrivato: tutto il resto del gioco funziona identico, con gli arredi fermi.
let physics = null;
let started = false;
// Il tutorial: sei inquadrature dentro il mondo, una riga per volta. Vive qui e
// non in hud.js perche' non e' un pannello: e' il filmato che precede la
// camminata, e chi lo comanda e' la scena.
const tutorial = createTutorial();
let tutorialAt = 0;
let lastRoomLabel = null;
// I dischi trovati in questa partita (e in quelle prima, se il browser se li
// ricorda): un indice di release per casella accesa sul muro del negozio.
const found = new Set(readFound());
// Quante stanze erano state viste l'ultima volta che l'HUD lo ha saputo.
let lastRoomCount = -1;
let lastRoomId = null;
let lastExitPrompt = '';
// Quando il lock e' stato chiesto l'ultima volta: serve a non far comparire la
// riga del mouse nei due frame in cui il browser sta ancora rispondendo.
let lockAskedAt = 0;
let saidExitHint = false;
// La prima volta che si mette il piede sulla sabbia: una riga sola, perche' la
// porta che si attraversa non si e' aperta con un tasto e nessuno l'ha spiegata.
let saidShore = false;
// Due righe che si dicono una volta sola: dov'e' finito il brano che hai salvato,
// e quanti ne hai gia' in tasca la prima volta che torni al banco.
let saidSaveHint = false;
let saidListHint = false;
// La busta appesa: si spiega una volta, la prima volta che se ne vede una che
// non hai ancora preso. Un avviso per ogni stanza sarebbe una tiritera.
let saidSleeveHint = false;
let saidSeatHint = false;
let lastFootfall = 0;
// Quanti giri: ogni porta di fondo riporta al negozio, e il conto dice che il
// giro e' finito senza che il gioco sia finito.
let laps = 0;
let last = 0;
let look = { x: 0, y: 0 };
// Guardare trascinando: l'alternativa al lock. `draggedLook` dice che ci si e'
// riusciti almeno una volta, e serve a smettere di spiegarlo.
let dragging = false;
let draggedLook = false;
let dragAt = { x: 0, y: 0 };
// Il browser ha risposto di no al lock: non e' la stessa cosa che non averlo
// chiesto, e la riga in fondo deve saperlo.
let lockDenied = false;

const hud = createHud({
  onClose: () => {
    requestLock();
  },
  onDownload: (tracks) => downloadPlaylist(tracks),
  onRemove: (id) => {
    playlist.remove(id);
    persistSaved();
    hud.toast('removed from the list');
  },
});

function describe(error) {
  if (!error) return 'unknown reason';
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

// Il gioco e' per un computer: tastiera e mouse. Un puntatore "fine" e' il segno
// piu' onesto che ci sia di un mouse o di un trackpad, e i portatili con il
// touchscreen lo hanno lo stesso. Un telefono risponde di no, e allora la pagina
// resta il catalogo. Se matchMedia non c'e' non si blocca nessuno.
function hasFinePointer() {
  try {
    return Boolean(globalThis.matchMedia && globalThis.matchMedia('(any-pointer: fine)').matches);
  } catch (error) {
    return true;
  }
}
const finePointer = hasFinePointer();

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

// Texture e modelli open source (Kenney, CC0, vedi assets/manifest.json) si
// caricano a runtime da GitHub, che manda CORS '*': niente proxy. Se la rete
// non li porta, la scena resta con le texture procedurali e gli arredi a
// scatole, che sono il fallback di sempre.
function makeRemote(three) {
  const texLoader = new three.TextureLoader();
  texLoader.setCrossOrigin('anonymous');
  const texCache = new Map();
  const modelCache = new Map();
  let gltf = null;
  return {
    texture(url, onLoad) {
      if (texCache.has(url)) { onLoad(texCache.get(url)); return; }
      texLoader.load(url, (tex) => {
        tex.colorSpace = three.SRGBColorSpace;
        texCache.set(url, tex);
        onLoad(tex);
      }, undefined, () => { texCache.set(url, null); onLoad(null); });
    },
    model(url, onLoad) {
      if (modelCache.has(url)) { modelCache.get(url).then(onLoad); return; }
      const promise = import('three/addons/loaders/GLTFLoader.js')
        .then((mod) => {
          gltf = gltf || new mod.GLTFLoader();
          return new Promise((resolve) => {
            gltf.load(url, (g) => resolve(g.scene || (g.scenes && g.scenes[0]) || null), undefined, () => resolve(null));
          });
        })
        .catch(() => null);
      modelCache.set(url, promise);
      promise.then(onLoad);
    },
  };
}

// ------------------------------------------------------------------- scaletta
function persistSaved() {
  // Un catalogo che non e' arrivato non deve cancellare i preferiti salvati:
  // si scrive solo se c'e' qualcosa da scrivere.
  if (playlist.size > 0) writeSaved(playlist.favourites().map((track) => track.id));
  hud.setSaved(playlist.favourites().length, playlist.size);
}

// Quanti brani di fila non sono partiti. Non e' un contatore da mostrare: e' la
// differenza fra un brano rotto e una rete rotta. Il primo si salta, il secondo
// si salta, al terzo si smette di correre e lo si dice.
let audioFailures = 0;

function playTrack(track) {
  if (!track) return;
  if (scene) scene.nowPlaying(track);
  const accepted = audio.play(track.stream, {
    onEnded: () => nextTrack(true),
    // Il brano e' partito: la serie di errori si chiude qui, altrimenti un
    // salto di rete a meta' camminata lascerebbe il contatore carico per
    // tutta la sera e il primo errore vero fermerebbe la musica.
    onStart: () => { audioFailures = 0; },
    // Un brano che non parte non e' un guasto del gioco: con 289 stream
    // remoti capita, e chi cammina non deve premere N per rimediare. Si salta
    // da soli. Dopo due salti di fila il problema non e' il brano: li' si
    // smette, si scrive quello che si sa, e si lascia decidere.
    onError: () => {
      audioFailures += 1;
      if (audioFailures <= 2) {
        if (audioFailures === 1) hud.toast('that track did not start: trying the next one');
        nextTrack(true);
        return;
      }
      hud.setNowPlaying('AUDIO NOT AVAILABLE');
      hud.toast('the music stopped: N for the next track');
    },
  });
  if (!accepted) {
    hud.setNowPlaying('AUDIO NOT AVAILABLE');
    return;
  }
  if (scene) scene.saved(playlist.has(track));
  setPaused(false);
}

// Pausa e ripresa. Non si ferma il gioco: si ferma il brano, dove e', e il
// tasto sotto i comandi passa da PAUSA a PLAY. Lo schermo dell'iPod lo scrive
// in alto, perche' un brano fermo e uno che suona non devono sembrare uguali.
function setPaused(paused) {
  if (scene) scene.paused(paused);
  const track = playlist.current();
  // Tre stati e non due: un brano fermo e un brano zitto non sono la stessa
  // cosa, e chi guarda lo schermo dell'iPod deve poterli distinguere.
  const state = paused ? 'PAUSED' : (audio.muted ? 'MUTED' : 'PLAYING');
  if (track) hud.setNowPlaying(`${state} / ${track.artist} - ${track.title}`);
}

function togglePause() {
  const result = audio.togglePause();
  if (!result) {
    hud.toast('no track playing yet');
    return null;
  }
  const paused = result === 'paused';
  setPaused(paused);
  hud.toast(paused ? 'paused, take your time' : 'playing again');
  audio.blip(paused ? 470 : 900, 0.05);
  return result;
}

function nextTrack(auto = false) {
  const track = playlist.next();
  if (!track) return;
  // Un salto chiesto da chi cammina azzera il conto: se la musica si era
  // fermata per due brani rotti, il terzo tentativo tocca a lui.
  if (!auto) { audioFailures = 0; }
  playTrack(track);
  if (!auto) hud.toast('next track');
  audio.blip(880, 0.05);
}

function prevTrack() {
  const track = playlist.prev();
  if (!track) return;
  audioFailures = 0;
  playTrack(track);
  hud.toast('previous track');
  audio.blip(520, 0.05);
}

function toggleSaved() {
  const track = playlist.current();
  if (!track) {
    hud.toast('wait for the first track: click the scene');
    return;
  }
  const saved = playlist.toggle(track);
  if (scene) scene.saved(saved);
  persistSaved();
  // Il primo brano salvato e' l'unico momento in cui serve sapere dove finisce:
  // dopo, la lista si apre con L e non c'e' altro da spiegare.
  if (saved && !saidSaveHint && playlist.favourites().length === 1) {
    saidSaveHint = true;
    hud.toast(`saved: ${track.title}. L opens your list and downloads it`);
  } else {
    hud.toast(saved ? `saved: ${track.title}` : `removed: ${track.title}`);
  }
  audio.blip(saved ? 980 : 440, 0.06);
}

function downloadPlaylist(tracks) {
  // Il sito del catalogo, non uno scritto qui: se il gioco gira su un altro
  // dominio o accanto a un altro Faircamp, le pagine dei dischi sono le sue.
  const text = toM3U(tracks, { site: catalog?.site });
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
    hud.toast(`playlist ready: ${tracks.length} tracks`);
  } catch (error) {
    hud.toast('this browser will not save the file: the list stays here, try again later');
  }
}

function openPlaylist() {
  hud.playlistPanel({ tracks: playlist.favourites(), catalog, downloads });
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
  // Senza catalogo non c'e' niente da mettere su: partire lo stesso
  // vorrebbe dire nextTrack() su una scaletta che non esiste.
  if (started || !playlist) return;
  started = true;
  // La schermata d'avvio sparisce qui, non al primo tasto qualunque: sparisce
  // quando la camminata comincia davvero, con il bottone o con la tastiera. Se
  // se ne andasse anche con Tab o con H, chi naviga da tastiera resterebbe
  // dentro il gioco senza averlo mai chiesto.
  if (document.body) document.body.dataset.started = '1';
  // Il piè di pagina sparisce e il riquadro prende anche quei 3,2 rem: la
  // misura interna va rifatta adesso, non al prossimo ridimensionamento.
  fitScreen();
  armAudio();
  nextTrack(true);
  // Il tutorial parte adesso, prima delle due righe dei primi novanta secondi:
  // durante un'inquadratura un avviso in fondo allo schermo e' un cartello sopra
  // il quadro. Le righe arrivano quando il quadro e' finito.
  if (tutorial.start()) {
    showTutorialStep();
    return;
  }
  sayOpeningLines();
}

// Due righe e non un manuale: la prima dice che cosa sta suonando, la seconda che
// cosa si ha davanti. La seconda arriva dopo sei secondi, quando la prima e'
// sparita, perche' due avvisi insieme sono un muro di testo.
function sayOpeningLines() {
  if (!playlist) return;
  const [heard, ahead] = openingLines(playlist.current());
  hud.toast(heard);
  setTimeout(() => hud.toast(ahead), OPENING_DELAY);
}

// L'inquadratura del passo, con il dondolio. Il dondolio e' laterale rispetto
// allo sguardo, non lungo gli assi del mondo: un'inquadratura che scivola di
// traverso si legge come una mano che trema, una che avanza si legge come una
// camera.
function tutorialShot(step, now = 0) {
  if (!step || !step.shot) return null;
  const shot = step.shot;
  const seconds = Math.max(0, (now - tutorialAt) / 1000);
  const amplitude = shot.drift || 0;
  if (!amplitude) return shot;
  const swing = Math.sin(seconds * 0.55) * amplitude;
  const dx = shot.look.x - shot.eye.x;
  const dz = shot.look.z - shot.eye.z;
  const length = Math.hypot(dx, dz) || 1;
  return {
    ...shot,
    eye: {
      x: shot.eye.x - (dz / length) * swing,
      y: shot.eye.y + Math.sin(seconds * 0.4) * amplitude * 0.12,
      z: shot.eye.z + (dx / length) * swing,
    },
  };
}

function showTutorialStep(now = 0) {
  const step = tutorial.step();
  if (!step) {
    endTutorial();
    return;
  }
  tutorialAt = now || (globalThis.performance?.now?.() ?? 0);
  hud.tutorial(step, { index: tutorial.index, total: tutorial.count });
  if (scene) scene.cinema(tutorialShot(step, tutorialAt));
}

function advanceTutorial(now = 0) {
  if (!tutorial.active) return false;
  tutorial.next();
  if (!tutorial.active) {
    endTutorial();
    return true;
  }
  showTutorialStep(now);
  return true;
}

// Fine del tutorial: la striscia sparisce, la camera torna negli occhi di chi
// cammina, e il puntatore si blocca. Il lock si chiede qui e non all'inizio
// perche' durante un'inquadratura il mouse non deve girare la testa.
function endTutorial() {
  tutorial.stop();
  hud.tutorialOff();
  if (scene) scene.cinema(null);
  sayOpeningLines();
  requestLock();
}

function requestLock() {
  if (!canvas || hud.isOpen()) return;
  lockAskedAt = globalThis.performance?.now?.() ?? 0;
  try {
    const promise = canvas.requestPointerLock?.();
    // Un lock che il browser rifiuta e' diverso da un lock che non esiste, ma
    // per chi cammina e' lo stesso: si guarda trascinando, e la riga in fondo
    // smette di chiedere un clic che non funzionera'.
    if (promise && typeof promise.catch === 'function') promise.catch(() => { lockDenied = true; });
  } catch (error) {
    lockDenied = true;
  }
}

// Un gesto solo, lo stesso per il bottone, per il clic sul canvas e per i tasti
// di movimento: la camminata comincia e il puntatore si blocca. Il lock va
// chiesto dentro il gesto dell'utente, altrimenti il browser lo nega; se lo nega
// si cammina lo stesso con la tastiera.
function beginWalk() {
  // Senza un mouse non si comincia: niente scena e niente audio, si legge il
  // catalogo.
  if (!finePointer) return;
  // A tutorial aperto lo stesso gesto (bottone, clic sul canvas, tasto di
  // movimento) lo fa andare avanti: un clic non deve cominciare la camminata
  // mentre una didascalia sta ancora parlando.
  if (tutorial.active) {
    advanceTutorial();
    return;
  }
  startListening();
  requestLock();
}

function intent() {
  if (hud.isOpen()) return {};
  let forward = 0;
  let strafe = 0;
  if (input.down('forward')) forward += 1;
  if (input.down('back')) forward -= 1;
  if (input.down('right')) strafe += 1;
  if (input.down('left')) strafe -= 1;

  const speedMul = input.down('run') ? RUN : 1;
  return { forward, strafe, speedMul };
}

// Le porte: si usano da vicino e guardandole. Solo quelle murate si usano, e
// riportano tutte al negozio, da dove si sceglie un altro braccio. La porta del
// braccio di mezzo non compare qui: non si usa, si attraversa, perche' dietro
// non c'e' un altro mondo ma la sabbia.
// Il disco trovato che suona toccandolo dal muro: la collezione non e' un
// trofeo, e' una scaffalatura che si puo' suonare. Si prende il primo brano di
// quel disco — non un brano a caso, perche' un disco si ascolta dall'inizio.
function playRelease(index) {
  if (!playlist) return false;
  const record = RECORDS[index];
  if (!record) return false;
  const track = playlist.tracks.find((row) => row.release === record.permalink);
  if (!track) return false;
  const picked = playlist.pick(track.id);
  if (!picked) return false;
  playTrack(picked);
  audio.blip(720, 0.05);
  hud.toast(`playing: ${record.title}`);
  return true;
}

// INVIO su quello che si ha davanti, quando non e' una porta. Due cose: prendere
// la busta di un disco, e far suonare un disco gia' preso dal muro del negozio.
// Torna true se ha fatto qualcosa, cosi' `useExit` resta l'ultima parola e una
// porta davanti vince sempre su un quadro.
function useWall() {
  const sleeve = focusSleeve(viewer);
  if (sleeve) {
    if (found.has(sleeve.index)) {
      hud.toast(`already yours: ${sleeve.text}`);
      return true;
    }
    found.add(sleeve.index);
    writeFound([...found]);
    if (scene) scene.setFound([...found]);
    audio.blip(660, 0.06);
    hud.toast(`took: ${sleeve.text} (${found.size}/${COLLECTION.slots.length})`);
    return true;
  }
  const slot = focusSlot(viewer);
  if (!slot) return false;
  if (!found.has(slot.index)) {
    // Una casella vuota e' la mappa del gioco: dice che quel disco esiste e che
    // non l'hai ancora trovato.
    hud.toast(`empty: ${slot.title} is still in the station`);
    return true;
  }
  if (!playRelease(slot.index)) hud.toast(`${slot.title}: the catalogue is not here`);
  return true;
}

// Sedersi non e' un tasto in piu': e' INVIO su una seduta, come sulle buste e
// come sulle porte. Sta in mezzo alle due perche' un salotto non ha porte, e chi
// guarda una poltrona non sta guardando un muro.
//
// Da seduti INVIO alza: il gesto e' lo stesso e il significato lo dice il posto
// in cui ti trovi, che e' come funziona una stanza vera.
function useSeat() {
  if (viewer.seat) {
    standUp(viewer);
    audio.blip(360, 0.05);
    hud.toast('up. the room is still here');
    return true;
  }
  const seat = focusSeat(viewer);
  if (!seat) return false;
  sit(viewer, seat);
  audio.blip(480, 0.05);
  // Un avviso solo la prima volta: dopo, la poltrona si spiega da sola.
  if (!saidSeatHint) {
    saidSeatHint = true;
    hud.toast('sitting down. ENTER to get up, or take a step');
  } else {
    hud.toast('sitting down');
  }
  return true;
}

function useExit() {
  if (hud.isOpen()) return false;
  const focus = focusExit(viewer);
  if (!focus) {
    // Un avviso solo, e gentile: chi preme INVIO a meta' camminata non ha
    // sbagliato niente, deve solo sapere dove si trova la porta.
    if (!saidExitHint) {
      saidExitHint = true;
      hud.toast('every wing ends at a door that takes you back to the shop. one of them is not a door: walk through it');
    }
    return false;
  }
  audio.blip(480, 0.09);
  // Ritorno al negozio. Il mondo e' sempre lo stesso: non c'e' niente da
  // ricaricare, si sposta il corpo. Dalla sabbia non si arriva qui, perche' li'
  // non c'e' nessuna porta da usare e si torna indietro a piedi.
  backToStart(viewer);
  lastRoomId = null;
  lastRoomLabel = null;
  laps += 1;
  const line = laps === 1 ? 'back in the shop' : `back in the shop. laps: ${laps}`;
  // Al banco si e' fermi, ed e' li' che serve ricordarsi quello che si e'
  // raccolto: una riga sola, e solo se c'e' qualcosa da ricordare.
  const kept = playlist ? playlist.favourites().length : 0;
  if (kept && !saidListHint) {
    saidListHint = true;
    hud.toast(`${line}. ${kept} saved: L opens the list`);
  } else {
    hud.toast(line);
  }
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
    hud.toast('the torch is flat: it recharges while it is off, as you walk');
  } else {
    audio.blip(on ? 740 : 420, 0.05);
    hud.toast(on ? 'torch on' : 'torch off');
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

const SHORE_LABEL = 'the beach at Rimini, february';

function updateRoom() {
  // La riva non e' una stanza e non ha un nome che cambia: si dice dove si e'
  // una volta, e basta. E' sabbia fuori dalla griglia, non un altro mondo.
  if (inShore(viewer.x, viewer.z)) {
    if (lastRoomLabel === SHORE_LABEL) return;
    if (lastRoomId) {
      visited.add(lastRoomId);
      if (scene) scene.markVisited(lastRoomId);
      lastRoomId = null;
    }
    lastRoomLabel = SHORE_LABEL;
    hud.setRoom(SHORE_LABEL);
    // Sulla sabbia non c'e' nessuna parete che rimandi: la stanza si sente come
    // l'aperto, perche' e' aperto.
    audio.setRoom(SHORE_TONE);
    if (!saidShore) {
      saidShore = true;
      hud.toast('the passage lets out on the sand. the sea is grey and closed');
    }
    return;
  }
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
  // Il ronzio si ritara attraversando la porta: tenere premuto C dice qualcosa
  // di questo posto e non del gioco. Sulla soglia non c'e' stanza (una porta e'
  // una cella aperta senza locale) e il carattere resta quello di prima,
  // altrimenti si sentirebbe un cambio a ogni passaggio.
  if (room) audio.setRoom(toneFor(room));
  // Il disco non si trova passando: si prende guardando la busta e premendo
  // INVIO. Un gesto invece di un passaggio — la differenza fra raccogliere una
  // cosa e attraversare una stanza. Qui si dice solo che la busta c'e', una volta
  // per sessione; il resto lo fa `useWall`.
  if (room && room.release && !found.has(room.release.index) && !saidSleeveHint) {
    saidSleeveHint = true;
    hud.toast('a sleeve on the wall: look at it and press ENTER to take the record');
  }
  // Uscire si sente: un cortile non e' una stanza piu' grande, e' l'unico posto
  // dove sopra la testa c'e' il cielo. Si dice una volta, senza spiegare.
  if (room && room.role === 'esterno' && previous !== null) {
    hud.toast(`outside: ${room.theme.label}`);
  }
}

// Le stanze viste: quelle lasciate piu' quella in cui si sta, perche' una stanza
// si segna quando la si lascia. Il conto arriva all'HUD solo quando cambia.
function roomsSeen() {
  return visited.size + (lastRoomId ? 1 : 0);
}

function syncRooms() {
  const count = roomsSeen();
  if (count === lastRoomCount) return;
  lastRoomCount = count;
  hud.setRooms(count, ROOMS.length);
}

// Due prompt soli, e la porta viene prima: il riquadro in fondo e il modo di
// guardarsi intorno. L'iPod non si punta. Con una porta a fuoco il "clicca per
// guardare" sarebbe un consiglio sopra un'istruzione che serve subito, e non
// compare: la riga del mouse serve quando non c'e' niente davanti.
function updatePrompt(now) {
  if (hud.isOpen()) {
    lastExitPrompt = '';
    return;
  }
  const focus = focusExit(viewer);
  // Senza lock il mouse non gira la testa, e la riga lo dice. Non compare
  // nell'istante in cui il lock e' stato appena chiesto: li' il browser sta
  // ancora rispondendo, e un testo che appare e sparisce e' peggio di niente.
  const asking = now - lockAskedAt < 600;
  const unlocked = started && !asking && document.pointerLockElement !== canvas;
  // Il suggerimento dice il gesto che funziona davvero su questa macchina, e
  // sparisce quando il gesto e' stato capito: chi ha gia' guardato trascinando
  // non ha bisogno di leggere ancora come si guarda.
  let hint = focus ? 'ENTER: BACK TO THE SHOP' : '';
  // Seduti lo dice sempre, perche' e' l'unica uscita da uno stato in cui non si
  // cammina: un gioco che ti chiude in una poltrona senza dire come uscirne e'
  // un gioco che ti ha intrappolato.
  if (!hint && viewer.seat) hint = 'ENTER: STAND UP';
  if (!hint && !viewer.seat && focusSeat(viewer)) hint = 'ENTER: SIT DOWN';
  // Poi la spinta: solo se c'e' davvero qualcosa nel cono, e solo se il motore
  // fisico e' arrivato. Un tasto che non fa niente e' peggio di un tasto che non
  // si sa di avere.
  if (!hint && physics && physics.aimed(viewer)) hint = 'K: SHOVE IT';
  if (!hint && unlocked && !draggedLook) hint = lockable && !lockDenied ? 'CLICK TO LOOK AROUND' : 'DRAG TO LOOK AROUND';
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
  // Il passo del giocatore conosce anche gli ostacoli che si spostano: la
  // griglia dei muri piu' quello che la fisica dice di avere davanti adesso. E
  // la fisica avanza solo se il giocatore sta cercando di camminare, altrimenti
  // resterebbe a spingere un oggetto appoggiato a un muro per l'eternita'.
  let want = hud.isOpen() ? null : intent();
  // Da seduti il primo passo e' il gesto che ti rimette in piedi: non si
  // scivola fuori dalla poltrona camminando, ci si alza e poi si cammina. Il
  // frame che alza non cammina, altrimenti il corpo farebbe due metri in un
  // istante.
  if (want && viewer.seat && (want.forward || want.strafe)) {
    standUp(viewer);
    audio.blip(320, 0.04);
    want = null;
  }
  if (want) stepViewer(viewer, want, dt, physics ? physics.blocked : null);
  if (physics && !hud.isOpen()) {
    const here = roomAt(viewer.x, viewer.z);
    const pressing = Boolean(want && (want.forward || want.strafe));
    try {
      physics.step(dt, viewer, here, pressing);
    } catch (error) {
      // Se il motore inciampa, la fisica si spegne e la camminata resta: e'
      // l'unica cosa che non si puo' permettere di perdere.
      physics = null;
      console.warn('fisica spenta', error);
    }
  }

  // I passi. `bob` e' lo stesso numero che fa dondolare la testa: avanza con la
  // velocita', quindi un passo ogni volta che il dondolio passa per un estremo —
  // ogni pi greco — e correndo i passi si fanno piu' fitti da soli, senza un
  // timer in piu' da tenere allineato. Un contapassi separato finirebbe fuori
  // tempo al primo cambio di velocita', che e' il difetto classico dei passi
  // sintetizzati: si sente il piede che arriva prima del corpo.
  //
  // Su cosa si cammina lo dice il pavimento della stanza (roomtone.js), e sulla
  // sabbia lo dice la riva: li' non c'e' stanza, c'e' una spiaggia.
  const footfall = Math.floor(viewer.bob / Math.PI);
  if (!viewer.seat && viewer.speed > 0.35 && footfall !== lastFootfall) {
    lastFootfall = footfall;
    const under = roomAt(viewer.x, viewer.z);
    audio.step(inShore(viewer.x, viewer.z) || under === null ? STEPS.sand : stepFor(under));
  }
  if (viewer.speed <= 0.35) lastFootfall = footfall;

  // La torcia si consuma camminando e si ricarica da spenta, piu' in fretta se
  // si cammina: fermarsi ad aspettare non conviene mai. Col pannello aperto il
  // tempo si ferma, altrimenti leggere la scaletta costerebbe mezza batteria.
  if (!hud.isOpen()) {
    const torchState = torch.update(dt, { moving: viewer.speed > 0.25 });
    if (torchState.justDied) hud.toast('the torch is flat: it recharges while it is off, as you walk');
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

  // Il dondolio dell'inquadratura si aggiorna qui e non quando cambia il passo:
  // dipende dal tempo, e il tempo scorre anche quando non succede niente.
  if (tutorial.active && scene) scene.cinema(tutorialShot(tutorial.step(), now));
  updateRoom();
  syncRooms();
  updatePrompt(now);
  // Se il disegno si rompe al primo frame non si resta davanti a un canvas nero:
  // si passa al catalogo in elenco, che e' sempre leggibile.
  if (scene) {
    try {
      scene.elapsed(audio.time);
      scene.render(viewer, dt * 1000);
    } catch (error) {
      scene = null;
      showFallback(`The drawing stopped (${error && error.message ? error.message : error}). The catalogue stays down here.`);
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
  // Con un modificatore premuto il tasto non e' del gioco: Ctrl+W chiude la
  // scheda, e il negozio non deve mangiarsela.
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  // Su un telefono la pagina e' il catalogo: i tasti non devono far partire ne'
  // audio ne' camminata. Senza preventDefault resta lo scorrimento del browser,
  // che li' e' l'unica cosa utile.
  if (!finePointer) return;
  const key = keyName(event.key);
  // Il tutorial e' un filmato con una didascalia: qualunque tasto lo fa andare
  // avanti, e Esc lo salta. Nessun altro comando passa, se no si salverebbe un
  // brano mentre la camera guarda un'altra stanza.
  if (tutorial.active) {
    event.preventDefault();
    if (KEYS.close.includes(key)) endTutorial();
    else advanceTutorial();
    return;
  }
  // Con un pannello aperto lo spazio che ha il fuoco su un pulsante deve
  // attivare il pulsante, non mettere in pausa la musica.
  if (hud.isOpen() && KEYS.pause.includes(key) && event.target?.closest?.('button, a')) return;
  input.press(key);
  if (KEYS.forward.concat(KEYS.back, KEYS.left, KEYS.right).includes(key)) {
    event.preventDefault();
    // Camminare e' il secondo modo di dire "si comincia", accanto al bottone:
    // la schermata d'avvio se ne va e la musica parte con lo stesso tasto.
    if (!started) beginWalk();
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
  if (KEYS.shove.includes(key)) {
    event.preventDefault();
    // Spingere non fa partire niente: e' un gesto dentro la camminata, e senza
    // motore fisico non esiste. Il prompt lo dice solo quando c'e' qualcosa a
    // portata, quindi qui non serve nessun messaggio d'errore.
    if (physics && started && !hud.isOpen()) physics.shove(viewer);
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
    if (!playlist) return;
    if (!started) startListening();
    else togglePause();
    return;
  }
  if (KEYS.save.includes(key)) {
    event.preventDefault();
    if (!playlist) return;
    if (!started) startListening();
    else toggleSaved();
    return;
  }
  if (KEYS.next.includes(key)) {
    event.preventDefault();
    if (!playlist) return;
    if (!started) startListening();
    else nextTrack();
    return;
  }
  if (KEYS.prev.includes(key)) {
    event.preventDefault();
    if (!playlist) return;
    if (!started) startListening();
    else prevTrack();
    return;
  }
  if (KEYS.list.includes(key)) {
    event.preventDefault();
    if (!playlist) return;
    if (hud.isOpen()) hud.close();
    else openPlaylist();
    return;
  }
  if (KEYS.export.includes(key)) {
    if (!started) {
      startListening();
      return;
    }
    // Prima quello che si ha davanti, poi la porta: se il mirino e' su una busta,
    // su una casella o su una poltrona, INVIO fa quello. L'ordine e' seduta,
    // muro, porta: una poltrona non sta davanti a una porta, e una busta non sta
    // davanti a una poltrona, quindi in pratica l'ordine non si vede. La porta
    // resta l'ultima perche' e' l'unica che sposta il giocatore in un'altra
    // stanza.
    if (!hud.isOpen() && !useSeat() && !useWall()) useExit();
    return;
  }
  if (KEYS.volumeUp.includes(key) || KEYS.volumeDown.includes(key)) {
    event.preventDefault();
    const level = audio.setVolume(audio.volume() + (KEYS.volumeUp.includes(key) ? 0.1 : -0.1));
    writeVolume(level);
    hud.toast(level === 0 ? 'music silent: + brings it back' : `music volume ${Math.round(level * 100)}%`);
    audio.blip(level > 0 ? 760 : 300, 0.035);
    return;
  }
  if (KEYS.mute.includes(key)) {
    if (!playlist) return;
    const muted = audio.toggleMuted();
    hud.toast(muted ? 'audio muted' : 'audio back on');
    // Il muto non ricrea il brano: va avanti zitto, e l'etichetta passa a
    // MUTED. Togliendolo si riprende da dove si era.
    if (started) setPaused(audio.paused);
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

canvas?.addEventListener('click', () => beginWalk());

// Il bottone della schermata d'avvio fa esattamente quello che fa il clic sul
// canvas: se ne occupasse solo il canvas, il bottone coprirebbe il gioco e il
// puntatore non si bloccherebbe mai.
startButton?.addEventListener('click', (event) => {
  event.preventDefault();
  beginWalk();
});

// Bloccare il puntatore non deve nascondere il prompt: quello lo decide il focus.
document.addEventListener('pointerlockchange', () => {
  lastExitPrompt = '';
  // Ottenuto il lock, il trascinamento non serve piu' e non deve contare due
  // volte lo stesso movimento.
  dragging = false;
});

// Il lock del puntatore e' il modo giusto di girare la testa, ma non e' l'unico
// che esista. Dove viene negato — un iframe senza allow="pointer-lock", una
// macchina con una policy, un browser che lo rifiuta — senza questa riga il
// gioco resterebbe dritto: si cammina in avanti e non si puo' guardare da
// nessuna parte. Qui si guarda tenendo premuto e trascinando.
canvas?.addEventListener('mousedown', (event) => {
  if (document.pointerLockElement === canvas) return;
  if (hud.isOpen()) return;
  if (event.button !== 0) return;
  // Trascinare non deve selezionare il testo della pagina sotto il gioco.
  event.preventDefault();
  dragging = true;
  dragAt = { x: event.clientX || 0, y: event.clientY || 0 };
});

window.addEventListener('mouseup', () => { dragging = false; });

document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement === canvas) {
    look.x += event.movementX || 0;
    look.y += event.movementY || 0;
    return;
  }
  if (!dragging) return;
  const x = event.clientX || 0;
  const y = event.clientY || 0;
  const dx = x - dragAt.x;
  const dy = y - dragAt.y;
  if (!dx && !dy) return;
  draggedLook = true;
  look.x += dx;
  look.y += dy;
  dragAt = { x, y };
});

// ------------------------------------------------------------------ avvio
function showFallback(reason, title) {
  hud.setStatus('TEXT MODE');
  hud.fallback(catalog, reason, title, downloads);
  scene = null;
  // Senza 3D il bottone "start walking" non porterebbe da nessuna parte: si
  // toglie la schermata d'avvio e resta il catalogo, che si legge lo stesso.
  if (startScreen) startScreen.hidden = true;
}

// Lo schermo e' il gioco: non c'e' un riquadro da centrare, c'e' una misura
// interna da scegliere. Si guarda quanto e' grande il riquadro (che ora e'
// tutto) e si passa a scene.js la dimensione del framebuffer: la regola sta in
// viewport.js e si prova senza browser.
function fitScreen() {
  if (!canvas || !canvas.parentElement) return;
  const frame = canvas.parentElement;
  const box = frame.getBoundingClientRect ? frame.getBoundingClientRect() : null;
  const width = Math.round(box && box.width ? box.width : (globalThis.innerWidth || 0));
  const height = Math.round(box && box.height ? box.height : (globalThis.innerHeight || 0));
  const size = renderSize(width, height, RES.h);
  if (!size || !scene) return;
  scene.resize(size.w, size.h);
}

window.addEventListener('resize', fitScreen);

async function boot() {
  const problems = validateStation();
  if (problems.length) {
    hud.toast('the shop will not open, but the catalogue is here');
    showFallback(`A piece of the floor plan does not add up (${problems[0]}). The catalogue stays below, and reads just the same.`);
    return;
  }

  let catalogError = null;
  try {
    catalog = await loadCatalog();
  } catch (error) {
    catalogError = error;
    catalog = { site: '', releases: [] };
  }

  // Il file dei download e' un extra: se non c'e' (404, rete che blocca, sito
  // ricostruito e token cambiati) il gioco deve partire lo stesso, senza i link
  // diretti e senza dire niente: la pagina del disco c'e' comunque.
  try {
    downloads = await loadDownloads();
  } catch (error) {
    downloads = null;
    console.warn(`downloads non caricati: nessun link diretto agli zip (${describe(error)})`);
  }

  playlist = createPlaylist(catalog);
  const saved = readSaved();
  saved.forEach((id) => {
    const track = playlist.tracks.find((item) => item.id === id);
    if (track) playlist.toggle(track);
  });

  hud.setStatus(`${catalog.releases.length} releases / ${totalTracks(catalog)} tracks`);
  persistSaved();

  if (!catalog.releases.length) {
    // Un catalogo vuoto non e' un dettaglio: senza brani non c e' niente da
    // ascoltare. Se il file c e' ma non si legge (JSON tagliato, 404), lo dice
    // invece di far partire una camminata muta.
    hud.setStatus('catalogue not loaded');
    hud.toast('the catalogue did not arrive: the walk works anyway, reload to try again');
    console.warn(`catalogo vuoto: la camminata parte ma non c e niente da ascoltare (${describe(catalogError)})`);
  }

  if (!canvas) {
    showFallback('This page has no canvas to draw on: the catalogue is below, sorted by release.');
    return;
  }

  if (!hasWebgl()) {
    showFallback('This browser cannot draw in 3D right now (it happens with hardware acceleration off, in power saving, or without a GPU). The catalogue stays below, and reads just the same.');
    return;
  }

  // Solo desktop: prima di chiedere three.js si guarda che ci sia un mouse. Un
  // telefono qui non deve nemmeno provare a disegnare, e non deve suonare.
  if (!finePointer) {
    showFallback('Night Records is made for desktop: open it on a computer with a keyboard and mouse.', 'made for a desktop');
    return;
  }

  let three = null;
  try {
    three = await loadThree();
  } catch (error) {
    console.error('three.js non caricato', error);
    showFallback(`The 3D engine did not arrive (${describe(error)}): network, firewall or an extension is blocking unpkg and jsdelivr. The catalogue stays below.`);
    return;
  }

  let module = null;
  try {
    module = await import('./scene.js');
  } catch (error) {
    console.error('scena non caricata', error);
    showFallback(`The scene did not load (${describe(error)}). If the site was just updated, a reload fixes it: the browser was holding an old cached copy of the modules.`);
    return;
  }

  try {
    scene = module.createScene(canvas, {
      three, motion: !prefersStill(), remote: makeRemote(three), found: [...found],
    });
  } catch (error) {
    console.error('scena non costruita', error);
    showFallback(`The shop could not be built (${describe(error)}). The catalogue stays below, and reads just the same.`);
    return;
  }

  // Le stanze gia' viste prima che la scena esistesse restano segnate.
  visited.forEach((id) => scene.markVisited(id));
  // Se la camminata e' cominciata prima che la scena esistesse, l'iPod deve
  // mostrare il brano che sta suonando, non una riga vuota.
  const current = playlist?.current();
  if (started && current) {
    scene.nowPlaying(current);
    scene.saved(playlist.has(current));
    scene.paused(audio.paused);
  }
  scene.torch(torch.state());
  applyTorch(torch.state(), true);

  // Il motore fisico arriva dopo la prima immagine, non prima: sono 346 KB di
  // JavaScript, e la camminata non deve aspettarli. Se non arrivano (rete,
  // firewall, estensione) il gioco e' quello di prima, con gli arredi fermi.
  import('../vendor/cannon-es.js')
    .then((engine) => {
      if (scene && scene.physics) physics = scene.physics(engine);
    })
    .catch((error) => {
      console.warn('motore fisico non caricato', error);
    });

  if (document.body) document.body.dataset.mode = 'station';
  // La misura si prende solo quando c'e' qualcosa dentro da guardare.
  fitScreen();
  requestAnimationFrame(frame);
}

boot();
