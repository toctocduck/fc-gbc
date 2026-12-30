// Gli asset remoti (js/station/remote.js), provati senza browser: ogni tema
// ha le sue texture, ogni arredo con `model` in SIZES ha un GLB, gli URL sono
// HTTPS su raw.githubusercontent.com e i pacchetti Kenney sono dichiarati
// nel manifest con licenza CC0.
import { readFile } from 'node:fs/promises';
import { THEMES } from '../js/station/themes.js';
import { PROP_SIZES } from '../js/station/world.js';
import { THEME_TEXTURES, MODEL_URLS, textureFor, textureRepeat, modelUrlFor } from '../js/station/remote.js';
import { validateManifest } from '../js/licenses.js';

const failures = [];
let checks = 0;

function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

const RAW_PREFIX = 'https://raw.githubusercontent.com/';

// Ogni tema ha la parete, e sono URL raw validi.
//
// Il pavimento puo' mancare, ma solo dove il disegno e' in due colori
// (`patternAccent`, cioe' lo zigzag dei due salotti): li' una texture remota
// coprirebbe il pavimento disegnato, che e' tutto il punto della stanza. Ogni
// altro tema senza pavimento remoto resta un errore.
THEMES.forEach((theme) => {
  const entry = THEME_TEXTURES[theme.id];
  ok(entry, `il tema ${theme.id} non ha texture remote`);
  if (!entry) return;
  const drawn = theme.patternAccent !== undefined;
  ok(typeof entry.wall === 'string' && entry.wall.startsWith(RAW_PREFIX) && entry.wall.endsWith('.png'),
    `${theme.id}.wall non e' un PNG su raw.githubusercontent.com: ${entry.wall}`);
  if (drawn) {
    ok(entry.floor === undefined,
      `${theme.id}: il pavimento e' disegnato in due colori, una texture remota lo coprirebbe`);
  } else {
    ok(typeof entry.floor === 'string' && entry.floor.startsWith(RAW_PREFIX) && entry.floor.endsWith('.png'),
      `${theme.id}.floor non e' un PNG su raw.githubusercontent.com: ${entry.floor}`);
    ok(textureFor(theme.id, 'floor') === entry.floor, `textureFor(${theme.id}, floor) deve tornare la stessa URL`);
    ok(textureRepeat(theme.id, 'floor') > 0 && Number.isFinite(textureRepeat(theme.id, 'floor')),
      `${theme.id}: floorRepeat deve essere un numero positivo`);
  }
  ok(textureFor(theme.id, 'wall') === entry.wall, `textureFor(${theme.id}, wall) deve tornare la stessa URL`);
  ok(textureRepeat(theme.id, 'wall') > 0 && Number.isFinite(textureRepeat(theme.id, 'wall')),
    `${theme.id}: wallRepeat deve essere un numero positivo`);
  ok(!THEME_TEXTURES[theme.id].floor || textureFor(theme.id, 'floor') === THEME_TEXTURES[theme.id].floor,
    `textureFor(${theme.id}, floor) deve tornare undefined quando il pavimento e' disegnato`);
});

// Niente tema senza entry e niente entry per un tema che non esiste.
Object.keys(THEME_TEXTURES).forEach((id) => {
  ok(THEMES.some((theme) => theme.id === id), `THEME_TEXTURES ha il tema ${id} che non esiste in themes.js`);
});

// Le texture 09-12 hanno il nome del pezzo disegnato dentro l'immagine
// (STAIRS, DOOR, WINDOW, WALL): in nessun tema devono apparire.
const AMMESSE = new Set(['01', '02', '03', '04', '05', '06', '07', '08', '13']);
Object.entries(THEME_TEXTURES).forEach(([id, entry]) => {
  ['wall', 'floor'].forEach((part) => {
    // Un pavimento assente non e' una texture mancante: e' un pavimento
    // disegnato (vedi sopra).
    if (part === 'floor' && entry[part] === undefined) return;
    const m = /texture_(\d+)\.png$/.exec(entry[part] || '');
    ok(m && AMMESSE.has(m[1]), `${id}.${part}: texture ${m ? m[1] : 'mancante'} non ammessa (09-12 hanno testo disegnato)`);
  });
});

// La decisione sul reparto d'ospedale, fissata qui perche' ogni cambio resti
// visibile nel diff: parete con le croci mediche (05) e pavimento a griglia
// piccola (01), con ripetizioni alte abbastanza da non sembrare cemento.
{
  const h = THEME_TEXTURES.hospital;
  ok(/texture_05\.png$/.test(h.wall), `hospital.wall deve essere la texture con le croci (05), non ${h.wall}`);
  ok(/texture_01\.png$/.test(h.floor), `hospital.floor deve essere la griglia 4x4 (01), non ${h.floor}`);
  ok(h.wallRepeat >= 2, `hospital.wallRepeat ${h.wallRepeat}: con 1 la parete sembra cemento grezzo`);
  ok(h.floorRepeat >= 2, `hospital.floorRepeat ${h.floorRepeat}: con 1 il pavimento sembra cemento grezzo`);
}

// Ogni arredo con `model` in SIZES ha un GLB remoto, e viceversa.
Object.entries(PROP_SIZES).forEach(([kind, size]) => {
  if (!size.model) return;
  const url = modelUrlFor(size.model);
  ok(typeof url === 'string' && url.startsWith(RAW_PREFIX) && url.endsWith('.glb'),
    `l'arredo ${kind} ha model '${size.model}' senza un GLB su raw.githubusercontent.com`);
});
Object.keys(MODEL_URLS).forEach((key) => {
  const url = MODEL_URLS[key];
  ok(url.startsWith(RAW_PREFIX) && url.endsWith('.glb'), `MODEL_URLS.${key} non e' un GLB su raw.githubusercontent.com: ${url}`);
  ok(Object.values(PROP_SIZES).some((size) => size.model === key), `MODEL_URLS.${key} non e' usato da nessun arredo in SIZES`);
});

// Le ricerche a vuoto tornano null, non un URL inventato.
ok(textureFor('non-esiste', 'wall') === null, 'textureFor con un tema ignoto deve tornare null');
ok(textureFor('hospital', 'soffitto') === null, 'textureFor con una parte ignota deve tornare null');
ok(modelUrlFor('non-esiste') === null, 'modelUrlFor con una chiave ignota deve tornare null');

// Il reparto d'ospedale usa il modello del letto: e' il controllo che il
// corridoio non resti un muro di cemento grezzo con una panca.
const hospitalModels = ['bed', 'wheelchair'];
hospitalModels.forEach((key) => {
  ok(Boolean(MODEL_URLS[key]), `il modello ${key} serve al reparto d'ospedale`);
});

// I pacchetti Kenney sono dichiarati nel manifest con licenza CC0.
const manifest = JSON.parse(await readFile('assets/manifest.json', 'utf8'));
const manifestProblems = validateManifest(manifest);
ok(manifestProblems.length === 0, `il manifest non valida: ${manifestProblems.join('; ')}`);
['kenney-prototype-textures', 'kenney-furniture-kit', 'kenney-prototype-kit'].forEach((id) => {
  const asset = manifest.assets.find((entry) => entry.id === id);
  ok(asset, `il manifest non dichiara ${id}`);
  if (!asset) return;
  ok(asset.license === 'CC0-1.0', `${id}: licenza ${asset.license} invece di CC0-1.0`);
  ok(asset.source.startsWith('https://kenney.nl/'), `${id}: source ${asset.source} non punta a kenney.nl`);
  ok(asset.file === null || asset.file === undefined, `${id}: gli asset remoti non hanno file in assets/`);
});

if (failures.length) {
  console.error(`smoke-remote: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-remote: ${checks} checks passed`);
