// Genera js/station/records.js dal catalogo pubblicato.
//
// Perche' un file generato e committato invece di leggere `data/catalog.json` a
// runtime: la pianta e' dati statici, si costruisce all'import, e non puo'
// aspettare una fetch. Il catalogo completo (289 brani, stream, descrizioni)
// resta dove sta; qui c'e' la sola proiezione che serve alla mappa: titolo,
// anno, quanti brani, quanto dura, la copertina, il permalink.
//
// Uso: node scripts/records-from-catalog.mjs
import { readFile, writeFile } from 'node:fs/promises';

const catalog = JSON.parse(await readFile('data/catalog.json', 'utf8'));

const records = catalog.releases.map((release, index) => {
  const seconds = release.tracks.reduce((sum, track) => sum + (Number(track.duration) || 0), 0);
  return {
    index,
    title: release.title,
    year: release.year || null,
    tracks: release.tracks.length,
    minutes: Math.round(seconds / 60),
    cover: release.cover || null,
    permalink: release.permalink || null,
  };
});

const totalMinutes = records.reduce((sum, record) => sum + record.minutes, 0);

const body = `// GENERATO da scripts/records-from-catalog.mjs: non si scrive a mano.
// Sorgente: data/catalog.json (${records.length} release, ${totalMinutes} minuti).
//
// La proiezione del catalogo che serve alla mappa: ogni release occupa un certo
// numero di stanze, in proporzione a quanto dura. Il conto esatto e' in
// \`allocateRooms\`: largest remainder, cosi' la somma torna sempre al numero di
// stanze disponibili invece di avvicinarsi.

export const RECORDS = [
${records.map((r) => `  ${JSON.stringify(r)},`).join('\n')}
];

export const TOTAL_MINUTES = ${totalMinutes};
`;

await writeFile('js/station/records.js', body);
console.log(`records.js: ${records.length} release, ${totalMinutes} minuti`);
