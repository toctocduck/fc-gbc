// La scaletta: l'unica parte del gioco che non si vede ma decide tutto.
//
// Il catalogo intero (59 release, 289 brani) diventa una lista sola, mescolata
// una volta. Si va avanti brano per brano senza mai ripetere lo stesso due volte
// di fila: quando il mazzo finisce si rimescola, e il primo brano del mazzo nuovo
// non e' quello appena suonato.
//
// Chi cammina puo' salvare il brano che sta ascoltando: i preferiti sono una
// lista ordinata di URL, e alla fine diventano un file .m3u scaricabile. Niente
// server, niente account: il file si costruisce nel browser.
//
// Nessun DOM e nessun audio qui dentro: cosi' la logica si prova senza browser,
// con un generatore di numeri casuali iniettato.

export function playableTracks(catalog) {
  const rows = [];
  (catalog?.releases || []).forEach((release) => {
    (release.tracks || []).forEach((track) => {
      if (!track?.stream) return;
      rows.push({
        id: track.stream,
        title: track.title || 'SENZA TITOLO',
        // Se la playlist non nomina nessuno, il brano resta senza autore: chi lo
        // mostra usa il titolo del disco invece di attribuirlo a una persona.
        artist: track.artist || release.artist || '',
        duration: Number.isFinite(track.duration) ? track.duration : null,
        stream: track.stream,
        release: release.permalink || '',
        releaseTitle: release.title || '',
        cover: release.cover || null,
      });
    });
  });
  return rows;
}

// Fisher-Yates con il generatore passato: stessa radice, stessa scaletta.
export function shuffle(list, rng = Math.random) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const pick = Math.floor(rng() * (index + 1));
    [copy[index], copy[pick]] = [copy[pick], copy[index]];
  }
  return copy;
}

export function createPlaylist(catalog, options = {}) {
  const rng = options.rng || Math.random;
  const tracks = playableTracks(catalog);
  const byId = new Map(tracks.map((track) => [track.id, track]));
  const favourites = [];
  let deck = [];
  let cursor = -1;
  let lastPlayed = null;

  function reshuffle(exclude = null) {
    deck = shuffle(tracks.map((track) => track.id), rng);
    // Il brano appena suonato non deve tornare subito: si scambia di posto.
    if (exclude && deck.length > 1 && deck[0] === exclude) {
      const swap = 1 + Math.floor(rng() * (deck.length - 1));
      [deck[0], deck[swap]] = [deck[swap], deck[0]];
    }
    cursor = -1;
  }

  function current() {
    if (cursor < 0 || cursor >= deck.length) return null;
    return byId.get(deck[cursor]) || null;
  }

  function next() {
    if (!tracks.length) return null;
    if (cursor + 1 >= deck.length) reshuffle(lastPlayed);
    cursor += 1;
    lastPlayed = deck[cursor];
    return current();
  }

  function prev() {
    if (!tracks.length || cursor <= 0) return current();
    cursor -= 1;
    const track = current();
    if (track) lastPlayed = track.id;
    return track;
  }

  function pick(id) {
    const index = deck.indexOf(id);
    if (index < 0) return null;
    cursor = index;
    lastPlayed = id;
    return current();
  }

  function has(track) {
    const id = typeof track === 'string' ? track : track?.id;
    return favourites.some((entry) => entry.id === id);
  }

  // Aggiunge o toglie. Torna true se il brano adesso e' fra i preferiti.
  function toggle(track) {
    const id = typeof track === 'string' ? track : track?.id;
    const row = byId.get(id);
    if (!row) return false;
    const at = favourites.findIndex((entry) => entry.id === id);
    if (at >= 0) {
      favourites.splice(at, 1);
      return false;
    }
    favourites.push(row);
    return true;
  }

  function remove(id) {
    const at = favourites.findIndex((entry) => entry.id === id);
    if (at < 0) return false;
    favourites.splice(at, 1);
    return true;
  }

  reshuffle(null);

  return {
    tracks,
    get size() {
      return tracks.length;
    },
    get index() {
      return cursor;
    },
    current,
    next,
    prev,
    pick,
    has,
    toggle,
    remove,
    favourites: () => [...favourites],
    clearFavourites: () => favourites.splice(0, favourites.length),
  };
}

// An .m3u file any player can read: a header, one #EXTINF line per track with
// duration and artist, then the stream URL.
//
// Che cosa e' questo file, detto una volta. Non e' la musica: sono gli indirizzi
// da cui la musica arriva, sul sito dell'autore. Un lettore lo apre e suona; chi
// lo apre col blocco note trova un elenco di indirizzi e basta. La riga che lo
// dice sta nell'intestazione perche' e' li' che uno guarda, e le righe `# record:`
// prima di ogni brano portano alla pagina del disco — quella da cui si scarica.
// I lettori le ignorano: cominciano con `#`, come i commenti dello standard.
export function toM3U(tracks, options = {}) {
  const site = String(options.site || '').replace(/\/$/, '');
  const rows = ['#EXTM3U', '#PLAYLIST:Night Walk - Tommaso Croce'];
  rows.push('# the streams are on the site: this file is the list, not the music');
  tracks.forEach((track) => {
    const seconds = Number.isFinite(track.duration) ? Math.round(track.duration) : -1;
    const who = track.artist ? `${track.artist} - ` : '';
    if (site && track.release) rows.push(`# record: ${site}${track.release}`);
    rows.push(`#EXTINF:${seconds},${who}${track.title}`);
    rows.push(track.stream);
  });
  return `${rows.join('\n')}\n`;
}

export function m3uFileName(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `tommaso-croce-night-walk-${year}-${month}-${day}.m3u`;
}
