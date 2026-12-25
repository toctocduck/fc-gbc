// Le playlist M3U che Faircamp pubblica accanto a ogni release sono la fonte
// autorevole dei file audio: elencano gli URL nell'ordine della tracklist.
// Qui si legge la lista e si applica al catalogo. Nessun URL viene dedotto dal
// titolo: se il conteggio non torna, lo stream resta null.

// https://tommasocroce.it + /voyages/ = https://tommasocroce.it/voyages/playlist.m3u
export function playlistUrl(site, permalink) {
  const base = String(site || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('sito mancante');
  const raw = String(permalink || '/').trim();
  const path = raw === '' || raw === '/' ? '/' : (raw.endsWith('/') ? raw : `${raw}/`);
  return `${base}${path.startsWith('/') ? path : `/${path}`}playlist.m3u`;
}

// Solo http/https: una playlist con file:/// non deve entrare nel catalogo.
export function parseM3U(text, baseUrl = '') {
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  const urls = [];
  const seen = new Set();
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    let absolute = /^https?:\/\//i.test(line) ? line : null;
    if (!absolute && baseUrl) {
      try {
        absolute = new URL(line, baseUrl).toString();
      } catch (error) {
        absolute = null;
      }
    }
    if (!absolute || !/^https?:\/\//i.test(absolute)) continue;
    if (seen.has(absolute)) continue;
    seen.add(absolute);
    urls.push(absolute);
  }
  return urls;
}

// playlists: { '/voyages/': ['https://.../1.mp3', ...] }
// Restituisce un catalogo nuovo (quello in ingresso non viene toccato) e un
// resoconto per release, cosi' il chiamante puo' dire cosa non e' tornato.
export function applyStreams(catalog, playlists) {
  const releases = Array.isArray(catalog?.releases) ? catalog.releases : [];
  const report = [];
  const next = releases.map((release) => {
    const urls = playlists?.[release.permalink];
    if (!Array.isArray(urls) || urls.length === 0) {
      report.push({ permalink: release.permalink, status: 'manca', message: 'nessuna playlist' });
      return release;
    }
    const tracks = Array.isArray(release.tracks) ? release.tracks : [];
    if (urls.length !== tracks.length) {
      report.push({
        permalink: release.permalink,
        status: 'conteggio',
        message: `${urls.length} file per ${tracks.length} brani`,
      });
      return release;
    }
    report.push({ permalink: release.permalink, status: 'ok', message: `${urls.length} stream` });
    return {
      ...release,
      stream: urls[0],
      tracks: tracks.map((track, index) => ({ ...track, stream: urls[index] })),
    };
  });
  return { catalog: { ...catalog, releases: next }, report };
}
