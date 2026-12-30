// Il catalogo e' l'unico ponte tra questo gioco e il sito.
// Lo genera scripts/catalog-from-m3u.mjs leggendo la playlist M3U pubblicata da
// Faircamp: titoli, durate, stream e copertine in un file solo.

export const SCHEMA_VERSION = 1;
export const CATALOG_URL = 'data/catalog.json';

// Il dominio del sito, scritto una volta: `releasePageUrl` e i link di download
// lo leggono da qui, e se domani il catalogo vive altrove cambia un posto solo.
export const DEFAULT_SITE = 'https://tommasocroce.it';

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

// Quanto pesa uno zip, detto come lo direbbe un essere umano: 71 MB, non
// 74554531 byte. Sta qui e non nello script che scrive data/downloads.json
// perche' lo leggono tutti e due, e due arrotondamenti diversi sono un bug.
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const mb = bytes / 1e6;
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1e3))} kB`;
  if (mb < 1000) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  return `${(mb / 1000).toFixed(1)} GB`;
}

export function formatTotal(seconds) {
  const minutes = Math.round((seconds || 0) / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${String(minutes % 60).padStart(2, '0')}`;
}

// Validazione severa: meglio un errore in build che un gioco mezzo vuoto.
export function parseCatalog(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('catalogue is not an object');
  if (!Array.isArray(raw.releases)) throw new Error('catalogue without releases');
  const releases = raw.releases.map((release, index) => {
    if (!release || typeof release !== 'object') throw new Error(`release ${index} is not valid`);
    if (typeof release.title !== 'string' || !release.title.trim()) {
      throw new Error(`release ${index} senza title`);
    }
    if (typeof release.permalink !== 'string' || !release.permalink.startsWith('/')) {
      throw new Error(`release "${release.title}" senza permalink assoluto`);
    }
    const tracks = Array.isArray(release.tracks) ? release.tracks : [];
    return {
      title: release.title.trim(),
      artist: typeof release.artist === 'string' ? release.artist.trim() : '',
      year: Number.isFinite(release.year) ? release.year : null,
      permalink: release.permalink,
      cover: typeof release.cover === 'string' ? release.cover : null,
      stream: typeof release.stream === 'string' ? release.stream : null,
      description: typeof release.description === 'string' ? release.description : '',
      tracks: tracks.map((track) => ({
        title: typeof track?.title === 'string' ? track.title.trim() : 'UNTITLED',
        // L'artista del brano non sempre coincide con quello della release: in
        // playlist ci sono dischi a nome Jangwa, PCxTC, Dilating Times. Se manca
        // vale l'artista della release, che a sua volta ha un valore di riserva.
        artist: typeof track?.artist === 'string' ? track.artist.trim() : '',
        duration: Number.isFinite(track?.duration) ? track.duration : null,
        stream: typeof track?.stream === 'string' ? track.stream : null,
      })),
    };
  });
  return {
    schema: SCHEMA_VERSION,
    site: typeof raw.site === 'string' ? raw.site : '',
    generated: typeof raw.generated === 'string' ? raw.generated : '',
    releases,
  };
}

export async function loadCatalog(url = CATALOG_URL, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch not available');
  const response = await fetchImpl(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`catalogue ${url}: HTTP ${response.status}`);
  return parseCatalog(await response.json());
}

// ------------------------------------------------------------------ download
// data/downloads.json nasce da una passata sul sito (`npm run downloads`): quei
// percorsi portano un token che Faircamp genera alla build, quindi non si
// compongono dal permalink. Il file e' un extra, non una dipendenza: se manca,
// il gioco cammina lo stesso e i dischi restano raggiungibili dalla loro pagina.
export const DOWNLOADS_URL = 'data/downloads.json';

// L'ordine in cui il sito propone i formati, e come si chiamano: Faircamp
// consiglia l'Opus 128, che e' anche il piu' leggero. Si prova in quest'ordine e
// si prende il primo che il disco offre davvero.
const FORMATS = ['opus', 'mp3', 'ogg'];
export const FORMAT_LABELS = { opus: 'Opus 128', mp3: 'MP3', ogg: 'Ogg Vorbis' };

export function indexDownloads(raw) {
  const site = String(raw?.site || DEFAULT_SITE).replace(/\/$/, '');
  const byPermalink = new Map();
  for (const row of Array.isArray(raw?.releases) ? raw.releases : []) {
    if (!row || typeof row.permalink !== 'string') continue;
    const zips = (Array.isArray(row.zips) ? row.zips : [])
      .filter((zip) => zip && typeof zip.path === 'string' && FORMATS.includes(zip.format))
      .map((zip) => ({
        format: zip.format,
        path: zip.path.startsWith('/') ? zip.path : `/${zip.path}`,
        bytes: Number.isFinite(zip.bytes) ? zip.bytes : null,
      }));
    byPermalink.set(row.permalink, {
      page: typeof row.page === 'string' ? row.page : '',
      zips,
    });
  }
  return { site, byPermalink };
}

export async function loadDownloads(url = DOWNLOADS_URL, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch not available');
  const response = await fetchImpl(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`downloads ${url}: HTTP ${response.status}`);
  return indexDownloads(await response.json());
}

// Lo zip da mettere in mano a chi guarda un disco: il formato consigliato dal
// sito, o il primo che c'e'. `null` quando il sito per quel disco non offre
// audio — che succede, e non e' un errore da nascondere con un link finto.
export function downloadFor(downloads, permalink, site = DEFAULT_SITE) {
  const row = downloads?.byPermalink?.get(permalink);
  if (!row || !row.zips.length) return null;
  const base = (downloads?.site || site || DEFAULT_SITE).replace(/\/$/, '');
  const ordered = [...row.zips].sort((a, b) => FORMATS.indexOf(a.format) - FORMATS.indexOf(b.format));
  const zip = ordered[0];
  return {
    url: `${base}${zip.path}`,
    format: zip.format,
    label: FORMAT_LABELS[zip.format] || zip.format,
    bytes: zip.bytes,
    // La pagina con tutti i formati e gli extra: dove si va quando non si vuole
    // l'Opus, o quando si vuole anche la copertina.
    page: row.page ? `${base}${row.page}` : '',
    formats: ordered.map((entry) => entry.format),
  };
}

export function releaseTotal(release) {
  return release.tracks.reduce((sum, track) => sum + (track.duration || 0), 0);
}

export function totalTracks(catalog) {
  return catalog.releases.reduce((sum, release) => sum + release.tracks.length, 0);
}

// The URL of the Faircamp page of a release: the way out towards the HTML.
export function releasePageUrl(catalog, permalink) {
  const base = catalog?.site || DEFAULT_SITE;
  return `${base.replace(/\/$/, '')}${permalink}`;
}
