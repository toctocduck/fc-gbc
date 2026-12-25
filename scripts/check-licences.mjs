// Controllo delle licenze. Fa tre cose e fallisce con codice 1 se qualcosa non
// torna, cosi' puo' stare in CI e in `npm run check`:
//   1. valida assets/manifest.json con la stessa funzione che usa la pagina credits;
//   2. verifica che ogni file binario in assets/ sia dichiarato nel manifest;
//   3. stampa il riepilogo che finisce nella pagina credits.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { validateManifest, describeLicense, attributionLines, creditsByKind, creditLine } from '../js/licenses.js';

const ASSET_DIR = 'assets';
const BINARY_EXT = /\.(png|jpe?g|gif|webp|avif|svg|mp3|ogg|wav|flac|opus|m4a|ttf|otf|woff2?)$/i;

async function walk(dir, files = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, files);
    else files.push(full.replace(/\\/g, '/'));
  }
  return files;
}

async function main() {
  const manifest = JSON.parse(await readFile(`${ASSET_DIR}/manifest.json`, 'utf8'));
  const problems = validateManifest(manifest);

  const files = (await walk(ASSET_DIR)).filter((file) => BINARY_EXT.test(file));
  const declared = new Set(manifest.assets.map((asset) => asset.file).filter(Boolean));
  const undeclared = files.filter((file) => !declared.has(file));
  undeclared.forEach((file) => problems.push(`${file}: file presente in assets/ ma non dichiarato nel manifest`));

  const groups = creditsByKind(manifest);
  console.log(`manifest: ${manifest.assets.length} componenti`);
  Object.entries(groups).forEach(([kind, assets]) => {
    console.log(`  ${kind}: ${assets.length}`);
    assets.forEach((asset) => console.log(`    - ${creditLine(asset)}`));
  });

  const attributions = attributionLines(manifest);
  console.log(`attribuzioni obbligatorie: ${attributions.length}`);
  attributions.forEach((entry) => console.log(`  - ${entry.text} (${entry.license})`));

  const banned = manifest.assets
    .map((asset) => ({ asset, license: describeLicense(asset.license) }))
    .filter((entry) => !entry.license.allowed);
  banned.forEach((entry) => console.log(`  rifiutata: ${entry.asset.name} - ${entry.asset.license}`));

  if (problems.length) {
    console.error(`\nlicenze: ${problems.length} problemi`);
    problems.forEach((problem) => console.error(`  - ${problem}`));
    process.exit(1);
  }

  console.log('\nlicenze: ok, tutti i componenti dichiarati e ammessi');
}

main().catch((error) => {
  console.error(`licenze: ${error.message}`);
  process.exit(1);
});
