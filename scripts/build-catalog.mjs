#!/usr/bin/env node
// Genera data/catalog.json dai sorgenti Faircamp, non dall'HTML generato.
//
// Uso:
//   node scripts/build-catalog.mjs --root ../tommasocroce.it
//   FAIRCAMP_ROOT=../tommasocroce.it npm run catalog
//
// Il layout atteso e' quello di un progetto Faircamp: una cartella per release,
// con dentro i file audio e, se serve, un release.toml (o catalog.toml) con
// `title`, `permalink`, `year`, `artist`. Se il toml manca si usa il nome della
// cartella. Le durate richiedono ffprobe: senza ffprobe restano null e il gioco
// mostra il brano senza orario.
//
// Cosa NON fa: indovinare gli URL degli stream. Faircamp non espone una API e i
// nomi dei file audio nel sito pubblicato non sono prevedibili dai sorgenti:
// vanno letti da una build reale. Finche' `stream` e' null il gioco funziona ma
// non riproduce nulla, e lo dice.

import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, basename, extname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const AUDIO_EXT = new Set(['.flac', '.wav', '.mp3', '.ogg', '.opus', '.m4a', '.aac', '.aiff', '.aif']);
const SKIP_DIRS = new Set(['static', 'fonts', 'artwork', 'images', 'cache', 'build', 'node_modules', '.git', 'assets']);

function parseArgs(argv) {
  const args = { root: process.env.FAIRCAMP_ROOT || '.', out: 'data/catalog.json', probe: true };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root') args.root = argv[++i];
    else if (arg === '--out') args.out = argv[++i];
    else if (arg === '--no-probe') args.probe = false;
    else if (arg === '--help' || arg === '-h') {
      console.log('node scripts/build-catalog.mjs [--root <dir>] [--out <file>] [--no-probe]');
      process.exit(0);
    }
  }
  return args;
}

function hasFfprobe() {
  const result = spawnSync('ffprobe', ['-version'], { encoding: 'utf8' });
  return result.status === 0;
}

function probeDuration(file) {
  const result = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) return null;
  const value = Number.parseFloat(result.stdout.trim());
  return Number.isFinite(value) ? Math.round(value) : null;
}

function slugify(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Parser TOML volutamente minimo: bastano stringhe, numeri e sezioni piatte.
function parseToml(text) {
  const data = {};
  let section = '';
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const header = /^\[(.+)\]$/.exec(line);
    if (header) {
      section = header[1].trim();
      data[section] = data[section] || {};
      continue;
    }
    const pair = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(line);
    if (!pair) continue;
    const key = pair[1];
    let value = pair[2].trim();
    let parsed;
    if (/^".*"$/.test(value) || /^'.*'$/.test(value)) parsed = value.slice(1, -1);
    else if (/^\d+$/.test(value)) parsed = Number.parseInt(value, 10);
    else if (/^(true|false)$/.test(value)) parsed = value === 'true';
    else parsed = value;
    if (section) {
      data[section][key] = parsed;
    } else {
      data[key] = parsed;
    }
  }
  return data;
}

async function readToml(dir, names) {
  for (const name of names) {
    const path = join(dir, name);
    if (existsSync(path)) return parseToml(await readFile(path, 'utf8'));
  }
  return null;
}

async function walk(dir, depth = 0) {
  const entries = await readdir(dir, { withFileTypes: true });
  const audio = [];
  const subdirs = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name.toLowerCase())) continue;
      subdirs.push(path);
    } else if (AUDIO_EXT.has(extname(entry.name).toLowerCase())) {
      audio.push(path);
    }
  }
  audio.sort();
  const nested = [];
  if (audio.length === 0) {
    for (const subdir of subdirs) {
      nested.push(...(await walk(subdir, depth + 1)));
    }
  }
  return audio.length ? [dir, audio] : nested;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = resolve(args.root);
  if (!existsSync(root)) {
    console.error(`cartella non trovata: ${root}`);
    console.error('passa --root <progetto faircamp> oppure imposta FAIRCAMP_ROOT');
    process.exit(2);
  }

  const rootInfo = await readToml(root, ['catalog.toml', 'site.toml']);
  const releases = [];
  const entries = await readdir(root, { withFileTypes: true });
  const dirs = entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((e) => e.name);

  for (const name of dirs.sort()) {
    if (SKIP_DIRS.has(name.toLowerCase())) continue;
    const dir = join(root, name);
    const info = (await readToml(join(dir), ['release.toml', 'catalog.toml'])) || {};
    const audio = (await readdir(dir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && AUDIO_EXT.has(extname(entry.name).toLowerCase()))
      .map((entry) => join(dir, entry.name))
      .sort();

    const nested = audio.length === 0 ? await walk(dir) : null;
    const files = audio.length ? audio : nested ? nested[1] : [];
    if (!files.length) continue;

    const title = typeof info.title === 'string' && info.title.trim() ? info.title.trim() : name.replace(/[_-]+/g, ' ');
    const permalink = typeof info.permalink === 'string' && info.permalink.trim()
      ? (info.permalink.startsWith('/') ? info.permalink : `/${info.permalink}`)
      : `/${slugify(title)}/`;

    releases.push({
      title,
      artist: typeof info.artist === 'string' ? info.artist : '',
      year: Number.isFinite(info.year) ? info.year : null,
      permalink,
      cover: null,
      stream: null,
      description: '',
      tracks: files.map((file) => ({
        title: basename(file, extname(file)).replace(/^[0-9]+[\s._-]*/, '').replace(/_/g, ' '),
        duration: args.probe ? probeDuration(file) : null,
        stream: null,
      })),
    });
  }

  const catalog = {
    schema: 1,
    site: typeof rootInfo?.site?.domain === 'string' ? rootInfo.site.domain : '',
    generated: new Date().toISOString().slice(0, 10),
    note: 'generato da scripts/build-catalog.mjs; stream e slug vanno verificati sulla build pubblicata',
    releases,
  };

  const missing = releases.flatMap((release) => (release.stream ? [] : [release.title]));
  await writeFile(resolve(args.out), `${JSON.stringify(catalog, null, 2)}\n`);

  const tracks = releases.reduce((sum, release) => sum + release.tracks.length, 0);
  console.log(`scritte ${releases.length} release, ${tracks} tracce in ${args.out}`);
  if (missing.length) {
    console.warn(`nessuno stream per ${missing.length} release: il gioco mostra i brani ma non li riproduce`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
