// Il catalogo e' l'unico ponte tra questo gioco e il sito.
// Lo genera scripts/catalog-from-m3u.mjs leggendo la playlist M3U pubblicata da
// Faircamp: titoli, durate, stream e copertine in un file solo.

export const SCHEMA_VERSION = 1;
export const CATALOG_URL = 'data/catalog.json';

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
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

export function emptyCatalog() {
  return { schema: SCHEMA_VERSION, site: '', generated: '', releases: [] };
}

export async function loadCatalog(url = CATALOG_URL, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch not available');
  const response = await fetchImpl(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`catalogo ${url}: HTTP ${response.status}`);
  return parseCatalog(await response.json());
}

// Le porte 1-4 sono le prime quattro release del catalogo, in ordine.
export function releaseForDoor(catalog, door) {
  const slot = Number(door) - 1;
  if (!Number.isInteger(slot) || slot < 0) return null;
  return catalog.releases[slot] || null;
}

export function releaseTotal(release) {
  return release.tracks.reduce((sum, track) => sum + (track.duration || 0), 0);
}

export function totalTracks(catalog) {
  return catalog.releases.reduce((sum, release) => sum + release.tracks.length, 0);
}

export function findRelease(catalog, permalink) {
  return catalog.releases.find((release) => release.permalink === permalink) || null;
}

// Un brano per release: e' il disco del jukebox. Deterministico, quindi testabile.
export function jukeboxQueue(catalog) {
  const queue = [];
  catalog.releases.forEach((release) => {
    const track = release.tracks[0];
    if (!track) return;
    queue.push({
      releaseTitle: release.title,
      permalink: release.permalink,
      title: track.title,
      duration: track.duration,
      stream: track.stream || release.stream,
    });
  });
  return queue;
}

// L'URL della pagina Faircamp di una release: e' la via d'uscita verso l'HTML.
export function releasePageUrl(catalog, permalink) {
  const base = catalog.site || 'https://tommasocroce.it';
  return `${base.replace(/\/$/, '')}${permalink}`;
}
