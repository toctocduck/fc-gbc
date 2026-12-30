// Le copertine, copiate in casa.
//
// Il gioco ha sempre avuto l'indirizzo della copertina di ogni disco: sta
// nell'm3u, riga `#EXTIMG`, e arriva fino a `records.js`. Il problema non era
// l'indirizzo ma il fatto che tommascroce.it serve i JPEG senza
// `Access-Control-Allow-Origin`, e un'immagine senza quel permesso non si puo'
// dare a WebGL come texture: sul muro sarebbe un quadrato vuoto (nella HUD si
// vede lo stesso, perche' li' e' un `<img>`).
//
// Due strade: una regola sul server, oppure copiare i file qui. Questa e' la
// seconda, scelta dall'autore: 2,03 MB in tutto, stessa origine di GitHub Pages,
// nessuna intestazione da configurare e nessun CDN di mezzo. Lo script scarica i
// 59 JPEG dalla stessa URL che il catalogo dichiara, li scrive in
// `assets/covers/<slug>.jpg` e rigenera `js/station/covers.js`, che e' il ponte
// fra l'URL del catalogo e il file locale.
//
// Non riscarica quello che c'e': rilanciarlo dopo un catalogo nuovo prende solo
// le copertine nuove. `--force` rifa' tutto.
//
// Non scrive `records.js`: il catalogo resta la sorgente, e `smoke.mjs`
// confronta le due cose, cosi' una copertina che manca si scopre con `npm run
// check` invece che guardando un muro nero in gioco.
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { RECORDS } from '../js/station/records.js';

const DIR = 'assets/covers';
const MAP = 'js/station/covers.js';
const FORCE = process.argv.includes('--force');

// Il nome del file e' lo slug della release, non il suo indice: `voyages.jpg` si
// legge, `0.jpg` no, e un catalogo rigenerato che sposta le release non deve
// rinominare tutte le copertine.
function slugOf(record) {
  return String(record.permalink || record.title)
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `release-${record.index}`;
}

const exists = async (path) => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

// Un JPEG comincia con FF D8 FF. Non e' una validazione completa: serve a non
// committare una pagina d'errore HTML salvata come .jpg, che e' esattamente
// quello che succede quando un 404 non viene controllato.
function looksLikeJpeg(bytes) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

const covers = {};
const slugs = new Set();
let downloaded = 0;
let skipped = 0;
const failures = [];

await mkdir(DIR, { recursive: true });

for (const record of RECORDS) {
  if (!record.cover) continue;
  let slug = slugOf(record);
  // Due release con lo stesso slug (permessi diversi, stesso titolo) non devono
  // sovrascriversi: la seconda prende il suo indice.
  if (slugs.has(slug)) slug = `${slug}-${record.index}`;
  slugs.add(slug);
  const path = `${DIR}/${slug}.jpg`;
  covers[record.cover] = path;
  const already = await exists(path);
  if (already && !FORCE) {
    skipped += 1;
    continue;
  }
  try {
    const response = await fetch(record.cover);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!looksLikeJpeg(bytes)) throw new Error('non e un JPEG');
    await writeFile(path, bytes);
    downloaded += 1;
    process.stdout.write(`  ${slug}.jpg ${(bytes.length / 1024).toFixed(0)} KB\n`);
  } catch (error) {
    failures.push(`${slug}: ${error.message}`);
    delete covers[record.cover];
  }
}

const lines = Object.entries(covers)
  .map(([url, path]) => `  '${url}': '${path}',`)
  .join('\n');

const source = `// GENERATO da scripts/fetch-covers.mjs: non si scrive a mano.
// Sorgente: data/catalog.json (${Object.keys(covers).length} copertine), scaricate da
// tommascroce.it e servite da qui perche' quel server non manda il permesso CORS
// che WebGL pretende per usare un'immagine come texture.
//
// L'URL a sinistra e' quello che il catalogo dichiara (la riga \`#EXTIMG\`
// dell'm3u); a destra il file, nella stessa origine della pagina. Se un file
// manca, \`localCover\` restituisce null e la scena resta la busta dipinta: una
// copertina non e' mai una dipendenza.

export const COVERS = {
${lines}
};

export function localCover(url) {
  return COVERS[url] || null;
}
`;

await writeFile(MAP, source);

console.log(`covers: ${downloaded} scaricate, ${skipped} gia' li, ${Object.keys(covers).length} in mappa, ${MAP} riscritto`);
if (failures.length) {
  console.error(`covers: ${failures.length} non scaricate`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
