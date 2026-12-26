// Dalla playlist M3U del sito a data/catalog.json, in un passaggio solo.
//
// La playlist pubblicata da Faircamp (https://tommasocroce.it/tommasocroce/playlist.m3u)
// e' l'unico elenco completo della discografia: titoli, durate, URL degli
// stream e copertine, gia' raggruppati per release. Invece di leggere l'HTML
// del sito (fragile, e senza stream) si legge questo file: la copia usata per
// la build sta in data/playlist.m3u.
//
// Formato in ingresso, una release dopo l'altra:
//   #EXTIMG:https://tommasocroce.it/voyages/release_xxx_480.jpg
//   #EXTALB:Voyages
//   #EXTINF:318, Tommaso Croce - 1. Nature Design
//   https://tommasocroce.it/voyages-nature-design/opus-96/.../01%20....opus
//
// Alcune release non hanno l'artista nel tag #EXTINF (compare solo " - 1. Titolo").
// Non si inventa un nome: prima si guarda se altri brani dello stesso album lo
// nominano (Time Cracks e Novo Dia sono Jangwa perche' la playlist lo dice nei
// loro stessi tag), poi si consulta data/artists.json, che riporta la pagina
// artista del sito da cui il nome e' stato letto. Se non resta niente, il brano
// resta senza autore e la build lo segnala: meglio un campo vuoto che un nome
// sbagliato.
//
// Uso: node scripts/catalog-from-m3u.mjs [ingresso] [uscita]
import { readFile, writeFile } from 'node:fs/promises';

const DEFAULT_IN = 'data/playlist.m3u';
const DEFAULT_OUT = 'data/catalog.json';
const ARTISTS_FILE = 'data/artists.json';
const SITE = 'https://tommasocroce.it';

const SEP = ' \u2013 '; // separatore artista/titolo usato da Faircamp

function slugOf(cover) {
  if (!cover) return null;
  try {
    const path = new URL(cover, SITE).pathname;
    const first = path.split('/').filter(Boolean)[0];
    return first || null;
  } catch (error) {
    return null;
  }
}

// "  - 1. River View" -> { artist: '', number: 1, title: 'River View' }
export function parseInfo(meta) {
  let rest = meta.trim();
  let artist = '';
  const sep = rest.indexOf(SEP);
  if (sep > 0) {
    artist = rest.slice(0, sep).trim();
    rest = rest.slice(sep + SEP.length).trim();
  } else if (rest.startsWith('\u2013')) {
    rest = rest.replace(/^\u2013\s*/, '');
  }
  const numbered = /^(\d{1,3})\.\s+(.*)$/.exec(rest);
  const number = numbered ? Number(numbered[1]) : null;
  const title = (numbered ? numbered[2] : rest).trim();
  return { artist, number, title };
}

export function parsePlaylist(text) {
  const lines = text.split(/\r?\n/);
  const problems = [];
  const releases = [];
  let cover = null;
  let current = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;

    if (line.startsWith('#EXTIMG:')) {
      cover = line.slice('#EXTIMG:'.length).trim();
      continue;
    }

    if (line.startsWith('#EXTALB:')) {
      const title = line.slice('#EXTALB:'.length).trim();
      current = { title, cover: cover && /^https?:\/\//.test(cover) ? cover : null, tracks: [] };
      releases.push(current);
      cover = null;
      continue;
    }

    if (line.startsWith('#EXTINF:')) {
      const info = line.slice('#EXTINF:'.length);
      const comma = info.indexOf(',');
      if (comma < 0) {
        problems.push(`riga ${index + 1}: #EXTINF senza virgola`);
        continue;
      }
      const duration = Number.parseInt(info.slice(0, comma).trim(), 10);
      const parsed = parseInfo(info.slice(comma + 1));
      const stream = (lines[index + 1] || '').trim();
      index += 1;
      if (!current) {
        problems.push(`riga ${index}: brano senza #EXTALB (${parsed.title})`);
        continue;
      }
      if (!/^https?:\/\//.test(stream)) {
        problems.push(`${parsed.title}: URL dello stream non valido`);
        continue;
      }
      if (!parsed.title) problems.push(`riga ${index}: brano senza titolo`);
      if (!parsed.artist) problems.push(`${current.title} / ${parsed.title}: artista assente nel tag`);
      current.tracks.push({
        artist: parsed.artist || '',
        number: parsed.number,
        title: parsed.title,
        duration: Number.isFinite(duration) ? duration : null,
        stream,
      });
      continue;
    }

    if (line.startsWith('#')) continue;
    problems.push(`riga ${index + 1}: riga inattesa (${line.slice(0, 40)})`);
  }

  return { releases, problems };
}

function mostCommon(list) {
  const counts = new Map();
  list.filter(Boolean).forEach((item) => counts.set(item, (counts.get(item) || 0) + 1));
  let best = null;
  let bestCount = 0;
  counts.forEach((count, item) => {
    if (count > bestCount) {
      best = item;
      bestCount = count;
    }
  });
  return best;
}

// Dalla playlist al catalogo nello schema di js/catalog.js. `previous` e' il
// catalogo gia' pubblicato: anno e descrizione non stanno nella playlist, quindi
// si tengono quelli che c'erano invece di azzerarli.
export function buildCatalog({ releases, problems }, previous = { releases: [] }, overrides = {}) {
  const byTitle = new Map((previous.releases || []).map((release) => [release.title, release]));
  const seen = new Set();
  const tracks = [];

  const out = releases.map((release) => {
    const slug = slugOf(release.cover);
    let permalink = slug ? `/${slug}/` : null;
    if (!permalink) {
      problems.push(`${release.title}: copertina senza slug, permalink non deducibile`);
      permalink = '/';
    }
    if (seen.has(permalink)) problems.push(`${release.title}: permalink doppio (${permalink})`);
    seen.add(permalink);

    // Ordine: il tag del brano, poi gli altri brani dello stesso album, poi il
    // nome verificato a mano in data/artists.json. Vuoto se nessuno dei tre.
    const artist = mostCommon(release.tracks.map((track) => track.artist)) || overrides[release.title] || '';
    const old = byTitle.get(release.title) || null;
    const numbered = release.tracks.every((track) => track.number !== null);
    const ordered = numbered
      ? [...release.tracks].sort((a, b) => a.number - b.number)
      : release.tracks;

    const rows = ordered.map((track) => {
      const row = {
        title: track.title,
        artist: track.artist || artist,
        duration: track.duration,
        stream: track.stream,
      };
      tracks.push(row);
      return row;
    });

    return {
      title: release.title,
      artist,
      year: old && Number.isFinite(old.year) ? old.year : null,
      permalink,
      cover: release.cover,
      stream: rows[0] ? rows[0].stream : null,
      description: old && typeof old.description === 'string' ? old.description : '',
      tracks: rows,
    };
  });

  const generated = new Date().toISOString().slice(0, 10);
  const uniqueStreams = new Set(tracks.map((track) => track.stream));
  if (uniqueStreams.size !== tracks.length) problems.push('due brani puntano allo stesso stream');

  return {
    schema: 1,
    site: SITE,
    generated,
    note: 'Generato da scripts/catalog-from-m3u.mjs leggendo data/playlist.m3u (la playlist pubblicata dal sito).',
    counts: {
      releases: out.length,
      tracks: tracks.length,
      seconds: tracks.reduce((sum, track) => sum + (track.duration || 0), 0),
      withCover: out.filter((release) => release.cover).length,
    },
    releases: out,
  };
}

async function main() {
  const [input = DEFAULT_IN, output = DEFAULT_OUT] = process.argv.slice(2);
  const text = await readFile(input, 'utf8');

  let previous = { releases: [] };
  try {
    previous = JSON.parse(await readFile(output, 'utf8'));
  } catch (error) {
    previous = { releases: [] };
  }

  let overrides = {};
  try {
    const data = JSON.parse(await readFile(ARTISTS_FILE, 'utf8'));
    overrides = data && typeof data.releases === 'object' && data.releases ? data.releases : {};
  } catch (error) {
    overrides = {};
  }

  const parsed = parsePlaylist(text);
  const catalog = buildCatalog(parsed, previous, overrides);
  await writeFile(output, `${JSON.stringify(catalog, null, 2)}\n`);

  const hours = (catalog.counts.seconds / 3600).toFixed(2);
  console.log(`release ${catalog.counts.releases} / brani ${catalog.counts.tracks} / ${hours} h / copertine ${catalog.counts.withCover}`);
  const missingArtist = parsed.problems.filter((line) => line.includes('artista assente')).length;
  if (missingArtist) {
    const stillEmpty = catalog.releases.reduce(
      (sum, release) => sum + release.tracks.filter((track) => !track.artist).length,
      0,
    );
    console.log(`brani senza artista nel tag: ${missingArtist} (risolti ${missingArtist - stillEmpty}, senza autore ${stillEmpty})`);
  }
  const real = parsed.problems.filter((line) => !line.includes('artista assente'));
  if (real.length) {
    console.log(`problemi: ${real.length}`);
    real.slice(0, 10).forEach((line) => console.log(`  ${line}`));
    process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
