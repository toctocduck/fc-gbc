// Genera data/catalog.json leggendo l'output di build di Faircamp.
//
// Uso: node scripts/build-catalog.mjs <cartella-build> [--merge file.json]
//
// Faircamp non espone API ne' sitemap: l'unico dato affidabile sono le pagine
// che produce. Il parser e' in scripts/parse-faircamp.mjs ed e' testato su un
// fixture in scripts/smoke.mjs.
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { parseReleasePage, permalinkFor } from './parse-faircamp.mjs';
import { parseM3U, playlistUrl } from './parse-m3u.mjs';
import { writeWings } from './write-wings.mjs';

const AUDIO_EXT = /\.(mp3|flac|opus|wav|m4a|ogg)$/i;

async function walk(dir, files = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, files);
    else files.push(full);
  }
  return files;
}

function normaliseStream(url, site) {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  const base = site.replace(/\/$/, '');
  return `${base}${url.startsWith('/') ? url : `/${url}`}`;
}

async function main() {
  const args = process.argv.slice(2);
  const root = args.find((arg) => !arg.startsWith('--'));
  const mergeIndex = args.indexOf('--merge');
  const mergeFile = mergeIndex === -1 ? null : args[mergeIndex + 1];

  if (!root) {
    console.error('uso: node scripts/build-catalog.mjs <cartella-build-faircamp> [--merge data/catalog.json]');
    console.error('La cartella deve contenere l\'output di `faircamp build`: index.html per ogni release.');
    process.exit(2);
  }

  const info = await stat(root).catch(() => null);
  if (!info || !info.isDirectory()) {
    console.error(`${root}: non e' una cartella`);
    process.exit(2);
  }

  let site = '';
  let previous = { releases: [] };
  if (mergeFile) {
    previous = JSON.parse(await readFile(mergeFile, 'utf8'));
    site = previous.site || '';
  }

  const files = await walk(root);
  const pages = files.filter((file) => /index\.html?$/i.test(file));
  const releases = [];

  for (const page of pages) {
    const html = await readFile(page, 'utf8');
    const permalink = permalinkFor(root, page);
    const release = parseReleasePage(html, permalink);
    if (!release.title || release.tracks.length === 0) continue;

    // La playlist che Faircamp scrive accanto alla pagina elenca i file audio
    // nell'ordine della tracklist: e' l'unica fonte che non va indovinata.
    const playlistText = await readFile(path.join(path.dirname(page), 'playlist.m3u'), 'utf8').catch(() => null);
    if (playlistText) {
      const urls = parseM3U(playlistText, playlistUrl(site || 'https://tommasocroce.it', permalink));
      if (urls.length && urls.length === release.tracks.length) {
        release.stream = release.stream || urls[0];
        release.tracks = release.tracks.map((track, index) => ({
          ...track,
          stream: track.stream || urls[index],
        }));
      } else if (urls.length) {
        console.warn(`${release.title}: ${urls.length} file in playlist per ${release.tracks.length} brani, stream non applicati`);
      }
    }

    // Se il parser non trova i link audio, ricicla quelli gia' noti: meglio un
    // catalogo incompleto che URL inventati.
    const known = previous.releases.find((item) => item.permalink === permalink);
    if (!release.stream && known?.stream) release.stream = known.stream;
    release.tracks = release.tracks.map((track, index) => ({
      ...track,
      stream: track.stream || known?.tracks[index]?.stream || null,
    }));
    release.stream = normaliseStream(release.stream, site || 'https://tommasocroce.it');
    release.tracks = release.tracks.map((track) => ({ ...track, stream: normaliseStream(track.stream, site || 'https://tommasocroce.it') }));

    releases.push(release);
  }

  if (releases.length === 0) {
    console.error('nessuna release riconosciuta: il markup di Faircamp e cambiato o la cartella non e un build.');
    process.exit(1);
  }

  const audioFiles = files.filter((file) => AUDIO_EXT.test(file));
  const missing = releases.filter((release) => !release.tracks.some((track) => track.stream)).map((release) => release.title);

  const catalog = {
    schema: 1,
    site: site || 'https://tommasocroce.it',
    generated: new Date().toISOString().slice(0, 10),
    note: 'Generato da scripts/build-catalog.mjs leggendo l\'output di build di Faircamp.',
    releases,
  };

  await writeFile('data/catalog.json', `${JSON.stringify(catalog, null, 2)}\n`);
  const wings = await writeWings(releases);
  const tracks = releases.reduce((sum, release) => sum + release.tracks.length, 0);
  console.log(`catalogo scritto: ${releases.length} release, ${tracks} tracce, percorso di ${wings} ali`);
  console.log(`file audio visti nella build: ${audioFiles.length}`);
  if (missing.length) console.warn(`release senza URL di stream: ${missing.join(', ')}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
