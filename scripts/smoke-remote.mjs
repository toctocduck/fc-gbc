// I modelli remoti (js/station/remote.js), provati senza browser: ogni arredo
// con `model` in SIZES ha un GLB, gli URL sono HTTPS su
// raw.githubusercontent.com e i pacchetti Kenney sono dichiarati nel manifest
// con licenza CC0.
//
// Le texture non si provano piu' qui: non sono piu' remote. Erano le
// "Prototype Textures" di Kenney, griglie UV da level design con "WALL 1x1
// meter" stampato dentro, e le ha sostituite js/station/materials.js, che le
// disegna. I suoi test sono in smoke-materials.mjs.
import { readFile } from 'node:fs/promises';
import { PROP_SIZES } from '../js/station/world.js';
import { MODEL_URLS, modelUrlFor } from '../js/station/remote.js';
import { validateManifest } from '../js/licenses.js';

const failures = [];
let checks = 0;

function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

const RAW_PREFIX = 'https://raw.githubusercontent.com/';

// Ogni arredo con `model` in SIZES ha un GLB remoto.
Object.entries(PROP_SIZES).forEach(([kind, size]) => {
  if (!size.model) return;
  const url = modelUrlFor(size.model);
  ok(typeof url === 'string' && url.startsWith(RAW_PREFIX) && url.endsWith('.glb'),
    `l'arredo ${kind} ha model '${size.model}' senza un GLB su raw.githubusercontent.com`);
});

// E ogni GLB dichiarato serve a un arredo: niente voci morte nel dizionario.
Object.keys(MODEL_URLS).forEach((key) => {
  const url = MODEL_URLS[key];
  ok(url.startsWith(RAW_PREFIX) && url.endsWith('.glb'), `MODEL_URLS.${key} non e' un GLB su raw.githubusercontent.com: ${url}`);
  ok(Object.values(PROP_SIZES).some((size) => size.model === key), `MODEL_URLS.${key} non e' usato da nessun arredo in SIZES`);
});

// Le ricerche a vuoto tornano null, non un URL inventato.
ok(modelUrlFor('non-esiste') === null, 'modelUrlFor con una chiave ignota deve tornare null');
ok(modelUrlFor(undefined) === null, 'modelUrlFor senza chiave deve tornare null');

// Il reparto d'ospedale usa il modello del letto: e' il controllo che il
// corridoio non resti un muro di cemento grezzo con una panca.
['bed', 'wheelchair'].forEach((key) => {
  ok(Boolean(MODEL_URLS[key]), `il modello ${key} serve al reparto d'ospedale`);
});

// I pacchetti Kenney sono dichiarati nel manifest con licenza CC0. Le texture
// di prova non ci sono piu': il pacchetto e' stato tolto insieme al download.
const manifest = JSON.parse(await readFile('assets/manifest.json', 'utf8'));
const manifestProblems = validateManifest(manifest);
ok(manifestProblems.length === 0, `il manifest non valida: ${manifestProblems.join('; ')}`);
['kenney-furniture-kit', 'kenney-prototype-kit'].forEach((id) => {
  const asset = manifest.assets.find((entry) => entry.id === id);
  ok(asset, `il manifest non dichiara ${id}`);
  if (!asset) return;
  ok(asset.license === 'CC0-1.0', `${id}: licenza ${asset.license} invece di CC0-1.0`);
  ok(asset.source.startsWith('https://kenney.nl/'), `${id}: source ${asset.source} non punta a kenney.nl`);
  ok(asset.file === null || asset.file === undefined, `${id}: gli asset remoti non hanno file in assets/`);
});
ok(!manifest.assets.some((entry) => entry.id === 'kenney-prototype-textures'),
  'il manifest dichiara ancora le texture di prova, che non si scaricano piu\'');

if (failures.length) {
  console.error(`smoke-remote: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-remote: ${checks} checks passed`);
