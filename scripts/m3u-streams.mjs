// Riempe gli stream di data/catalog.json leggendo le playlist M3U che Faircamp
// pubblica accanto a ogni release.
//
// Uso:
//   node scripts/m3u-streams.mjs                  legge le playlist dal sito
//   node scripts/m3u-streams.mjs --dry            mostra cosa cambierebbe
//   node scripts/m3u-streams.mjs --base https://tommasocroce.it
//   node scripts/m3u-streams.mjs --dir /build     legge le playlist da un build locale
//
// Regola: se il numero di file non combacia con il numero di brani, quella
// release resta senza stream. Meglio un pulsante spento che un disco sbagliato.
import { writeWings } from './write-wings.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { applyStreams, parseM3U, playlistUrl } from './parse-m3u.mjs';

const FILE = 'data/catalog.json';
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const valueOf = (flag) => {
  const index = args.indexOf(flag);
  return index === -1 ? null : args[index + 1] || null;
};

async function readPlaylist(site, permalink) {
  const url = playlistUrl(site, permalink);
  const dir = valueOf('--dir');
  if (dir) {
    const local = path.join(dir, permalink.replace(/^\//, ''), 'playlist.m3u');
    const text = await readFile(local, 'utf8').catch(() => null);
    if (text === null) return { error: `playlist assente: ${local}` };
    return { text, base: url };
  }
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) return { error: `HTTP ${response.status} su ${url}` };
  return { text: await response.text(), base: url };
}

const catalog = JSON.parse(await readFile(FILE, 'utf8'));
const site = valueOf('--base') || catalog.site || 'https://tommasocroce.it';
const playlists = {};
const problems = [];

for (const release of catalog.releases || []) {
  const got = await readPlaylist(site, release.permalink).catch((error) => ({ error: error.message }));
  if (got.error) {
    problems.push(`${release.title}: ${got.error}`);
    continue;
  }
  const urls = parseM3U(got.text, got.base);
  if (urls.length === 0) {
    problems.push(`${release.title}: playlist senza URL http`);
    continue;
  }
  playlists[release.permalink] = urls;
}

const { catalog: next, report } = applyStreams(catalog, playlists);
for (const row of report) {
  const mark = row.status === 'ok' ? 'ok  ' : 'no  ';
  console.log(`${mark}${row.permalink} ${row.message}`);
}
problems.forEach((line) => console.warn(`no  ${line}`));

const updated = report.filter((row) => row.status === 'ok');
if (updated.length === 0) {
  console.error('nessuno stream applicato: controlla le playlist e il campo site del catalogo.');
  process.exit(1);
}

const filled = next.releases.reduce(
  (sum, release) => sum + release.tracks.filter((track) => track.stream).length,
  0,
);

if (dry) {
  console.log(`prova: ${updated.length} release, ${filled} brani con stream (niente scritto)`);
} else {
  next.generated = new Date().toISOString().slice(0, 10);
  next.note = 'Stream letti dalle playlist M3U pubblicate dal sito con scripts/m3u-streams.mjs.';
  await writeFile(FILE, `${JSON.stringify(next, null, 2)}
`);
  const wings = await writeWings(next.releases);
  console.log(`catalogo aggiornato: ${updated.length} release, ${filled} brani con stream, percorso di ${wings} ali`);
}
