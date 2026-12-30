// Scrive o controlla `js/station/bounds.js`: l'ingombro vero di ogni arredo,
// misurato con `harness/prop-bounds.mjs`.
//
// Due mestieri in un file solo perché sono lo stesso mestiere: `npm run bounds`
// scrive la tabella, `npm run check` la rifà e la confronta. Se un giorno
// qualcuno allarga un divano in `decor.js` senza rigenerare, il controllo lo
// dice invece di lasciare un collider che non c'entra più niente con quello che
// si vede.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { measurePropBoxes, renderBoundsFile } from '../harness/prop-bounds.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(here, '..', 'js', 'station', 'bounds.js');
const write = process.argv.includes('--write');

const boxes = await measurePropBoxes();
const text = renderBoundsFile(boxes);

const world = await import('../js/station/world.js');
const sizes = world.PROP_SIZES;
// Le righe che contano per chi legge: gli scarti grossi fra la misura
// dichiarata e quella vera. Sono quelli che in partita diventano un muro d'aria
// o un arredo dentro un altro.
const worst = Object.keys(boxes)
  .map((kind) => {
    const size = sizes[kind] || {};
    const b = boxes[kind];
    return {
      kind,
      dw: Math.abs((b.x1 - b.x0) - (size.width || 0)),
      dd: Math.abs((b.z1 - b.z0) - (size.depth || 0)),
    };
  })
  .sort((a, b) => Math.max(b.dw, b.dd) - Math.max(a.dw, a.dd));
const over = worst.filter((row) => Math.max(row.dw, row.dd) > 0.15);
console.log(`ingombri misurati: ${Object.keys(boxes).length} arredi, ${over.length} con piu' di 15 cm di scarto`);
worst.slice(0, 8).forEach((row) => {
  console.log(`  ${row.kind}: larghezza ${row.dw.toFixed(2)}, profondita' ${row.dd.toFixed(2)}`);
});

if (write) {
  await writeFile(target, text);
  console.log(`scritto ${path.relative(process.cwd(), target)}`);
} else {
  let current = '';
  try {
    current = await readFile(target, 'utf8');
  } catch {
    current = '';
  }
  if (current !== text) {
    const before = new Set(current.split('\n'));
    const changed = text.split('\n').filter((line) => !before.has(line) && line.includes(': {'));
    console.error('bounds.js non e\u2019 piu\u2019 d\u2019accordo con decor.js: lancia `npm run bounds`.');
    changed.slice(0, 12).forEach((line) => console.error(`  ${line.trim()}`));
    process.exit(1);
  }
  console.log('bounds.js e\u2019 d\u2019accordo con quello che si costruisce');
}
