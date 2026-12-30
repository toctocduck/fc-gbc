// Da dove si scarica un disco: la pagina "downloads" che Faircamp genera per
// ogni release, e gli zip che quella pagina offre (Opus, MP3, Ogg).
//
// Perche' serve una passata di rete e un file a parte: quei percorsi portano un
// token che Faircamp genera alla build del sito (…/downloads/8ZyqrpXcgWA/,
// …/opus-128/kdHbadnsUwk/…). Non si possono comporre dal permalink, non stanno
// nella playlist m3u da cui nasce data/catalog.json, e indovinarli vorrebbe dire
// mettere nel gioco dei link che rispondono 404. Quindi si leggono dal sito, una
// volta, e si verificano: status 200, content-type di uno zip, dimensione vera.
//
// Il file che ne esce, data/downloads.json, invecchia insieme al sito: se il
// sito viene ricostruito i token cambiano, e va rilanciato `npm run downloads`.
// Per questo ogni zip memorizza il proprio percorso relativo al sito (non
// l'origine): il dominio resta uno solo, catalog.site.
//
// Uso: node scripts/downloads-from-site.mjs --write [--only /voyages/]
import { readFile, writeFile } from 'node:fs/promises';
import { formatBytes } from '../js/catalog.js';

const CATALOG_FILE = 'data/catalog.json';
const OUT_FILE = 'data/downloads.json';
const SCHEMA_VERSION = 1;

// L'ordine in cui Faircamp le propone, ridotto al nome del formato. La cartella
// dice anche la qualita' (opus-128, mp3-v0): la si tiene, ma non si usa per
// etichettare, perche' chi legge vuole sapere che e' un Opus, non a quanto sta.
const FORMATS = ['opus', 'mp3', 'ogg'];

function formatOf(segment) {
  const head = segment.split('-')[0].toLowerCase();
  return FORMATS.includes(head) ? head : segment.toLowerCase();
}

// Il percorso di un URL assoluto, senza l'origine: quello che si salva.
function pathOf(url, site) {
  if (url.startsWith(site)) return url.slice(site.length) || '/';
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch (error) {
    return url;
  }
}

async function get(url, options = {}) {
  const response = await fetch(url, { redirect: 'follow', ...options });
  return response;
}

// Una pagina release -> la pagina downloads che contiene. Faircamp la linka
// relativamente ("downloads/<token>/index.html"); si risolve contro l'URL della
// pagina, non contro la radice del sito.
export function findDownloadsPage(html, pageUrl) {
  const match = html.match(/href="([^"]*downloads\/[^"]*)"/i);
  if (!match) return null;
  return new URL(match[1], pageUrl).href;
}

// La pagina downloads -> gli zip. Si tiene l'ordine dei formati che conosciamo,
// e si scarta quello che non riconosciamo invece di indovinarne il nome.
export function findZips(html, pageUrl) {
  const found = [];
  for (const match of html.matchAll(/href="([^"]+\.zip)"/gi)) {
    const url = new URL(match[1], pageUrl).href;
    // Il formato e' la cartella *prima* del token, non il token: lo zip sta in
    // <release>/<formato>/<token>/<nome>.zip.
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    const segment = parts.at(-3) || '';
    const format = formatOf(segment);
    if (!FORMATS.includes(format)) continue;
    if (found.some((zip) => zip.format === format)) continue;
    found.push({ format, quality: segment, url });
  }
  return found.sort((a, b) => FORMATS.indexOf(a.format) - FORMATS.indexOf(b.format));
}

async function measure(url) {
  const head = await get(url, { method: 'HEAD' });
  if (!head.ok) return { status: head.status, bytes: null, type: head.headers.get('content-type') || '' };
  const bytes = Number(head.headers.get('content-length'));
  return {
    status: head.status,
    bytes: Number.isFinite(bytes) && bytes > 0 ? bytes : null,
    type: head.headers.get('content-type') || '',
  };
}

async function crawlRelease(site, release) {
  const pageUrl = `${site}${release.permalink}`;
  const page = await get(pageUrl);
  if (!page.ok) throw new Error(`${release.permalink}: HTTP ${page.status}`);
  const downloadsPage = findDownloadsPage(await page.text(), pageUrl);
  if (!downloadsPage) return { permalink: release.permalink, page: null, zips: [] };

  const listing = await get(downloadsPage);
  if (!listing.ok) throw new Error(`${release.permalink}: downloads HTTP ${listing.status}`);
  const zips = findZips(await listing.text(), downloadsPage);

  const checked = [];
  for (const zip of zips) {
    const head = await measure(zip.url);
    // Uno zip che non risponde o che non e' uno zip non entra nel file: meglio
    // una riga senza link di un link che delude.
    if (head.status !== 200 || !/zip/i.test(head.type)) continue;
    checked.push({ format: zip.format, quality: zip.quality, bytes: head.bytes, path: pathOf(zip.url, site) });
  }

  return { permalink: release.permalink, page: pathOf(downloadsPage, site), zips: checked };
}

async function pool(items, size, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const onlyAt = args.indexOf('--only');
  const only = onlyAt >= 0 ? args[onlyAt + 1] : null;

  const catalog = JSON.parse(await readFile(CATALOG_FILE, 'utf8'));
  const site = (catalog.site || 'https://tommasocroce.it').replace(/\/$/, '');
  const releases = only ? catalog.releases.filter((release) => release.permalink === only) : catalog.releases;
  if (!releases.length) throw new Error(`nessuna release da leggere (${only || 'catalogo vuoto'})`);

  const failures = [];
  const rows = await pool(releases, 5, async (release) => {
    try {
      const row = await crawlRelease(site, release);
      const missing = FORMATS.filter((format) => !row.zips.some((zip) => zip.format === format));
      if (!row.page) failures.push(`${release.permalink}: nessuna pagina downloads`);
      else if (missing.length) failures.push(`${release.permalink}: manca ${missing.join(', ')}`);
      console.log(`${release.permalink} ${row.page ? 'ok' : '--'} ${row.zips.map((zip) => `${zip.format} ${formatBytes(zip.bytes)}`).join(', ')}`);
      return row;
    } catch (error) {
      failures.push(`${release.permalink}: ${error.message}`);
      console.log(`${release.permalink} ERRORE ${error.message}`);
      return { permalink: release.permalink, page: null, zips: [] };
    }
  });

  const withZips = rows.filter((row) => row.zips.length);
  // Il totale si conta sul formato consigliato (il primo), non su tutti e tre:
  // sommare Opus + MP3 + Ogg dello stesso disco direbbe "4,7 GB di musica" dove
  // la musica e' un terzo di quel numero.
  const totalBytes = withZips.reduce((sum, row) => sum + (row.zips[0].bytes || 0), 0);
  console.log(`\n${withZips.length}/${releases.length} dischi scaricabili, ${rows.reduce((sum, row) => sum + row.zips.length, 0)} zip, ${formatBytes(totalBytes)} nel formato consigliato`);
  if (failures.length) {
    console.log(`${failures.length} da guardare:`);
    failures.forEach((line) => console.log(`  - ${line}`));
  }

  if (!write) {
    console.log('\n(nessun file scritto: aggiungi --write)');
    return;
  }
  // Con --only si aggiornano solo quelle righe: il resto del file resta com'e',
  // cosi' rilanciare su una release non costa 59 pagine.
  let previous = [];
  if (only) {
    try {
      previous = JSON.parse(await readFile(OUT_FILE, 'utf8')).releases || [];
    } catch (error) {
      previous = [];
    }
  }
  const merged = new Map(previous.map((row) => [row.permalink, row]));
  rows.forEach((row) => merged.set(row.permalink, row));
  const ordered = catalog.releases
    .map((release) => merged.get(release.permalink))
    .filter(Boolean);

  const payload = {
    schema: SCHEMA_VERSION,
    generated: new Date().toISOString(),
    site,
    releases: ordered,
  };
  await writeFile(OUT_FILE, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(`scritto ${OUT_FILE}: ${ordered.length} dischi`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
