// Scrive js/station/wings.js dal catalogo: quante ali ha il percorso.
//
// La pianta del negozio non e' un dato scritto a mano: e' una funzione del
// numero di release. Tenere questo file allineato a data/catalog.json e' il
// solo passo che serve quando esce una release nuova, e lo fanno gia' gli
// script che riscrivono il catalogo.
import { writeFile } from 'node:fs/promises';

export const WINGS_FILE = 'js/station/wings.js';

export function wingsSource(count) {
  const safe = Math.max(0, Math.floor(Number(count) || 0));
  return `// File generato da scripts/build-catalog.mjs e scripts/m3u-streams.mjs leggendo
// data/catalog.json. Non modificarlo a mano: \`npm run catalog\` lo riscrive.
//
// Quante release ha la discografia: da qui dipendono le ali del percorso.
export const RELEASE_COUNT = ${safe};
`;
}

export async function writeWings(releases, file = WINGS_FILE) {
  const count = Array.isArray(releases) ? releases.length : Number(releases) || 0;
  await writeFile(file, wingsSource(count));
  return count;
}
