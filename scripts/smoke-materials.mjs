// I materiali dei muri (js/station/materials.js), provati senza browser e
// senza canvas: un finto contesto 2D registra le chiamate, e da quelle si
// controlla che ogni pattern disegni davvero, che sia deterministico e che non
// scriva testo. Il testo e' il motivo per cui questo file esiste: le "Prototype
// Textures" di Kenney avevano "WALL / 1x1 meter / 1024x1024" stampato dentro, e
// su una parete buia era la cosa piu' leggibile della stanza.
import { readFile } from 'node:fs/promises';
import { THEMES } from '../js/station/themes.js';
import {
  WALL_PATTERNS, WALL_MATERIALS, wallMaterialFor, paintWall, mulberry32,
} from '../js/station/materials.js';

const failures = [];
let checks = 0;

function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

// Un contesto 2D finto: i metodi che i pattern usano davvero, nient'altro. Se
// un pattern chiama un metodo che non esiste il test lo scopre invece di
// lasciare un muro nero in produzione. Ogni chiamata finisce in un registro con
// il colore in vigore, cosi' due disegni si possono confrontare per intero e
// non solo per numero di operazioni.
function fakeCtx() {
  const state = { fill: '', stroke: '', alpha: 1 };
  const log = { calls: 0, fills: new Set(), strokes: new Set(), ops: [] };
  const record = (name, args) => {
    log.calls += 1;
    log.ops.push(`${name}|${state.fill}|${state.stroke}|${state.alpha}|${args.map((a) => (typeof a === 'number' ? a.toFixed(2) : a)).join(',')}`);
  };
  const track = (name) => function tracked(...args) { record(name, args); };
  return {
    log,
    state,
    ops: () => log.ops.join('\n'),
    get fillStyle() { return state.fill; },
    set fillStyle(value) { state.fill = String(value); log.fills.add(String(value)); },
    get strokeStyle() { return state.stroke; },
    set strokeStyle(value) { state.stroke = String(value); log.strokes.add(String(value)); },
    get globalAlpha() { return state.alpha; },
    set globalAlpha(value) { state.alpha = value; },
    lineWidth: 1,
    fillRect: track('fillRect'),
    strokeRect: track('strokeRect'),
    beginPath: track('beginPath'),
    closePath: track('closePath'),
    moveTo: track('moveTo'),
    lineTo: track('lineTo'),
    arc: track('arc'),
    ellipse: track('ellipse'),
    quadraticCurveTo: track('quadraticCurveTo'),
    bezierCurveTo: track('bezierCurveTo'),
    fill: track('fill'),
    stroke: track('stroke'),
    save: track('save'),
    restore: track('restore'),
  };
}

const SIZE = 256;

// Ogni tema ha un materiale, e ogni materiale e' un pattern che esiste.
THEMES.forEach((theme) => {
  const entry = WALL_MATERIALS[theme.id];
  ok(entry, `il tema ${theme.id} non ha un materiale per le pareti`);
  if (!entry) return;
  ok(WALL_PATTERNS[entry.pattern], `${theme.id}: il pattern '${entry.pattern}' non esiste in WALL_PATTERNS`);
  ok(Number.isFinite(entry.repeat) && entry.repeat >= 1 && entry.repeat <= 4,
    `${theme.id}: repeat ${entry.repeat} fuori scala (1 = un disegno ogni cella di 3,2 m, 4 = quattro)`);
});

// E niente materiale per un tema che non esiste.
Object.keys(WALL_MATERIALS).forEach((id) => {
  ok(THEMES.some((theme) => theme.id === id), `WALL_MATERIALS ha il tema ${id} che non esiste in themes.js`);
});

// Ogni pattern dichiarato ha la sua nota: il catalogo e' anche documentazione.
Object.entries(WALL_PATTERNS).forEach(([name, pattern]) => {
  ok(typeof pattern.paint === 'function', `${name}: paint non e' una funzione`);
  ok(typeof pattern.note === 'string' && pattern.note.length > 8, `${name}: manca la nota che spiega a cosa serve`);
});

// Ogni pattern disegna, e disegna in modo vario. Una parete piatta e' il difetto
// che questo file deve rendere impossibile.
Object.keys(WALL_PATTERNS).forEach((name) => {
  const ctx = fakeCtx();
  paintWall(ctx, SIZE, name, 7);
  ok(ctx.log.calls > 200, `${name}: solo ${ctx.log.calls} operazioni di disegno, una parete piatta`);
  // Riempimenti e pennellate insieme: la lamiera spazzolata e' quasi tutta
  // linea, l'intonaco quasi tutto macchia, e vanno contati entrambi.
  ok(ctx.log.fills.size + ctx.log.strokes.size >= 4,
    `${name}: ${ctx.log.fills.size + ctx.log.strokes.size} soli toni, sembra tinta unita`);
  ok(ctx.log.ops.some((op) => op.startsWith('fillRect') || op.startsWith('fill|')), `${name}: non riempie niente`);
});

// Lo stesso seme disegna lo stesso muro, semi diversi ne disegnano uno diverso:
// la stanza non cambia aspetto a ogni ricarica, ma due stanze non sono gemelle.
Object.keys(WALL_PATTERNS).forEach((name) => {
  const first = fakeCtx();
  const again = fakeCtx();
  const other = fakeCtx();
  paintWall(first, SIZE, name, 11);
  paintWall(again, SIZE, name, 11);
  paintWall(other, SIZE, name, 12);
  ok(first.ops() === again.ops(), `${name}: lo stesso seme disegna due muri diversi`);
  ok(first.ops() !== other.ops(), `${name}: semi diversi disegnano lo stesso muro, il seme non conta`);
});

// Duecento volte: il generatore resta dentro [0,1) e non si incastra.
{
  const rng = mulberry32(12345);
  let min = 1;
  let max = 0;
  for (let index = 0; index < 2000; index += 1) {
    const value = rng();
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  ok(min >= 0 && max < 1, `mulberry32 esce da [0,1): min ${min}, max ${max}`);
  ok(max - min > 0.9, `mulberry32 non copre l'intervallo: ${min}..${max}`);
  ok(mulberry32(1)() !== mulberry32(2)(), 'mulberry32(1) e mulberry32(2) partono dallo stesso numero');
  ok(mulberry32(0)() === mulberry32(0)(), 'mulberry32 non e\' deterministico');
}

// Un nome sbagliato ricade sull'intonaco invece di lasciare la parete nuda.
ok(paintWall(fakeCtx(), SIZE, 'non-esiste', 1) === 'plaster', 'un pattern sconosciuto deve ricadere su plaster');
ok(paintWall(fakeCtx(), SIZE, 'tile', 1) === 'tile', 'paintWall deve tornare il pattern usato');
ok(wallMaterialFor('hospital').pattern === 'tilefine', 'l\'ospedale deve avere le piastrelle piccole');
ok(wallMaterialFor('non-esiste').pattern === 'plaster', 'un tema ignoto deve ricadere sull\'intonaco');
ok(wallMaterialFor('non-esiste', 'concrete').pattern === 'concrete', 'il ricadere deve accettare un pattern chiesto');
ok(wallMaterialFor('shop').repeat > 0, 'wallMaterialFor deve tornare un repeat positivo');

// Nessun testo, mai: e' il difetto da cui siamo partiti. Il controllo e' sul
// sorgente perche' il canvas qui non esiste, ed e' comunque il punto esatto.
const source = await readFile(new URL('../js/station/materials.js', import.meta.url), 'utf8');
['fillText', 'strokeText', 'measureText', 'ctx.font'].forEach((forbidden) => {
  ok(!source.includes(forbidden), `materials.js usa ${forbidden}: nessuna texture deve avere testo dentro`);
});

// E nessun numero o lettera disegnato a mano sotto forma di rettangoli: il
// vecchio "1024 x 1024" era testo, ma un pattern che disegna una griglia di
// prova con le tacche millimetriche avrebbe lo stesso problema. Le sole forme
// ammesse sono macchie, giunti, venature, aggregati.
ok(!/drawString|glyph|stencil/i.test(source), 'materials.js sembra disegnare glifi');

// La vecchia strada remota non deve tornare: scene.js non deve piu' chiedere
// texture a remote.js.
const scene = await readFile(new URL('../js/station/scene.js', import.meta.url), 'utf8');
ok(!scene.includes('textureFor'), 'scene.js chiede ancora texture a remote.js');
ok(scene.includes('wallMapFor'), 'scene.js deve costruire i muri con wallMapFor');
ok(scene.includes('paintWall'), 'scene.js deve disegnare i muri con paintWall');

// E le chiamate devono avere la firma giusta. Un errore di un argomento qui non
// fa cadere niente: `paintWall` ricade sull'intonaco e ogni parete della casa
// prende la stessa faccia, che e' esattamente quello che e' successo (la
// chiamata passava anche l'altezza, quindi il pattern arrivava come 256).
ok(!/paintWall\(\s*ctx,\s*w,\s*h/.test(scene), 'scene.js chiama paintWall con un argomento in piu\': il pattern finisce nel posto del seme');
ok(/paintWall\(ctx, w, pattern, seed\)/.test(scene), 'wallTexture deve chiamare paintWall(ctx, w, pattern, seed)');
ok(/paintWall\(ctx, w, entry\.pattern, seed\)/.test(scene), 'wallMapFor deve chiamare paintWall(ctx, w, entry.pattern, seed)');

// remote.js dichiara solo modelli, non texture.
const remote = await readFile(new URL('../js/station/remote.js', import.meta.url), 'utf8');
ok(!remote.includes('textureFor'), 'remote.js offre ancora textureFor');
ok(!/texture_\d+\.png/.test(remote), 'remote.js cita ancora i PNG delle texture di prova');

if (failures.length) {
  console.error(`smoke-materials: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-materials: ${checks} checks passed`);
