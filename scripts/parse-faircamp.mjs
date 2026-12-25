// Parser tollerante di una pagina release di Faircamp.
// Serve a riempire data/catalog.json leggendo l'output di build del sito, non
// a indovinare gli URL. E' tollerante perche' il markup di Faircamp cambia tra
// versioni: cerca testo e durate, non selettori CSS.
// Vedi docs/INTEGRAZIONE.md per il flusso completo.

const AUDIO_EXT = /\.(mp3|flac|opus|wav|m4a|ogg)$/i;

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstMatch(html, regex) {
  const match = html.match(regex);
  return match ? stripTags(match[1]) : '';
}

export function parseDuration(text) {
  const match = text.match(/(?:^|\s)(\d{1,2}):(\d{2})(?:\s|$)/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

// Una pagina release: titolo, anno, descrizione, tracce con durata e stream.
export function parseReleasePage(html, permalink = '/') {
  const title = firstMatch(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i);
  // "Release date: November 13, 2026": i numeri di giorno non devono confondere
  // la lettura dell'anno, quindi si guarda la coda della riga.
  const dateMatch = html.match(/Release date:?([^<]{0,80})/i);
  const yearMatch = dateMatch && dateMatch[1].match(/(\d{4})/);
  const description = firstMatch(html, /<meta[^>]+name="description"[^>]+content="([^"]*)"/i);

  const tracks = [];
  // Ogni traccia di Faircamp sta in una voce di lista con titolo, durata e
  // link al file audio. Il blocco viene isolato per non mescolare i campi.
  const items = html.split(/<li\b/i).slice(1);
  for (const item of items) {
    const block = item.split(/<\/li>/i)[0];
    const duration = parseDuration(stripTags(block));
    if (duration === null) continue;

    const linkMatch = block.match(/href="([^"]+\.(?:mp3|flac|opus|wav|m4a|ogg))"/i);
    const anchor = block.match(/<a[^>]*>([\s\S]*?)<\/a>/i);
    const name = anchor ? stripTags(anchor[1]) : '';
    const title2 = name.replace(/^\d+\.\s*/, '').replace(/\s+\d{1,2}:\d{2}$/, '').trim();
    if (!title2) continue;

    tracks.push({
      title: title2,
      duration,
      stream: linkMatch ? linkMatch[1] : null,
    });
  }

  const coverMatch = html.match(/<img[^>]+src="([^"]+\.(?:jpe?g|png|webp|avif))"/i);
  const stream = tracks.find((track) => track.stream)?.stream || null;

  return {
    title,
    artist: 'Tommaso Croce',
    year: yearMatch ? Number(yearMatch[1]) : null,
    permalink,
    cover: coverMatch ? coverMatch[1] : null,
    stream,
    description,
    tracks: tracks.map((track) => ({ ...track, stream: track.stream || null })),
  };
}

// Percorso di build -> permalink. Ogni index.html sotto la radice e' una pagina;
// la radice del sito e' "/", una sottocartella e' "/nome/".
export function permalinkFor(rootPrefix, filePath) {
  const relative = filePath.slice(rootPrefix.length).replace(/\\/g, '/').replace(/index\.html?$/i, '');
  if (!relative || relative === '/') return '/';
  return `/${relative.replace(/^\/+|\/+$/g, '')}/`;
}

export function looksLikeAudio(url) {
  return typeof url === 'string' && AUDIO_EXT.test(url);
}
