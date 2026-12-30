// The HTML layer of the shop. The canvas shows the place and the iPod, the DOM
// shows the words: what is playing, what has been saved, the whole catalogue for
// whoever has no WebGL. Someone on a screen reader has to be able to read the
// same things, so everything is here and not a summary.
// The functions take the document as a parameter: the tests use a fake DOM.
import { formatTime, formatTotal, formatBytes, releaseTotal, releasePageUrl, downloadFor } from '../catalog.js';
import { SHOP } from './config.js';
import { COMMANDS, commandRows, stripRows } from './commands.js';

function makeEl(doc) {
  return (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
}

const IDS = [
  'station-status', 'station-progress', 'station-prompt', 'station-now',
  'station-torch', 'station-torch-bar', 'station-torch-value', 'station-listen',
  'station-keys',
  'panel', 'panel-kicker', 'panel-title', 'panel-meta', 'panel-body', 'panel-actions',
  'station-room', 'station-rooms', 'toast', 'station-fallback', 'station-fallback-kicker', 'station-fallback-body',
  'tutorial', 'tutorial-count', 'tutorial-kicker', 'tutorial-title', 'tutorial-body',
];

export function createHud(options = {}) {
  const doc = options.document || globalThis.document;
  const el = makeEl(doc);
  const onClose = options.onClose || (() => {});
  const onDownload = options.onDownload || (() => {});
  const onRemove = options.onRemove || (() => {});

  const nodes = {};
  IDS.forEach((id) => {
    nodes[id] = doc.getElementById(id);
  });

  const state = { open: null, prompt: '', tutorial: false };

  function show(node, visible) {
    if (node) node.hidden = !visible;
  }

  function button(label, variant, handler) {
    const node = el('button', `panel-button ${variant || ''}`.trim(), label);
    node.type = 'button';
    node.addEventListener('click', handler);
    return node;
  }

  function link(label, href) {
    const node = el('a', 'panel-button ghost', label);
    node.href = href;
    node.target = '_blank';
    node.rel = 'noopener';
    return node;
  }

  function setStatus(text) {
    if (nodes['station-status']) nodes['station-status'].textContent = text;
  }

  // The counter is no longer "read": it is how many tracks went into the list.
  function setSaved(count, total) {
    if (!nodes['station-progress']) return;
    nodes['station-progress'].textContent = count ? `LIST ${count}/${total}` : '';
  }

  function setPrompt(text) {
    state.prompt = text || '';
    if (!nodes['station-prompt']) return;
    nodes['station-prompt'].textContent = state.prompt;
    show(nodes['station-prompt'], Boolean(state.prompt));
  }

  // Where we are: the name of the place, not a room number. It changes by itself
  // when you walk through a door.
  function setRoom(label) {
    if (!nodes['station-room']) return;
    nodes['station-room'].textContent = label || '';
  }

  // Quante stanze si sono viste sul totale della pianta: non e' un punteggio, e'
  // il modo di sapere che il giro sta girando. Vuoto finche' non si e' entrati
  // da nessuna parte, cosi' la riga in alto non nasce con uno zero.
  function setRooms(count, total) {
    const node = nodes['station-rooms'];
    if (!node) return;
    const seen = Number(count) || 0;
    node.textContent = seen && total ? `ROOMS ${seen}/${total}` : '';
  }

  // The torch: a percentage and a bar, not a number to read. The state (on, off,
  // low, flat) changes the colour, so it can be read out of the corner of an eye
  // while walking.
  function setTorch(state = {}) {
    const level = Math.max(0, Math.min(100, Number(state.level) || 0));
    const node = nodes['station-torch'];
    if (!node) return;
    show(node, true);
    const mode = state.dead ? 'dead' : !state.on ? 'off' : level < 22 ? 'low' : 'on';
    if (node.dataset) node.dataset.torch = mode;
    const bar = nodes['station-torch-bar'];
    if (bar && bar.style) bar.style.width = `${level}%`;
    const value = nodes['station-torch-value'];
    if (value) value.textContent = state.dead ? 'FLAT' : `${Math.round(level)}%`;
  }

  // The command bar: the seven essential rows, always at the bottom while you
  // walk. A key and a word, no sentences: whoever does not want to read it does
  // not read it, and nothing here is a button. The full table is H.
  function setCommands(rows = COMMANDS) {
    const strip = nodes['station-keys'];
    if (!strip) return [];
    const chips = stripRows(rows).map((row) => {
      const chip = el('span', 'key');
      chip.append(el('kbd', null, row.keys), el('span', 'key-label', row.label));
      return chip;
    });
    strip.replaceChildren(...chips);
    return chips;
  }

  // The help on H: the same table, with the row that explains it. The panel is
  // the playlist one, so it closes with Esc, with H or with the button, and
  // while it is open the torch clock stops and the body does not walk.
  function helpPanel(context = {}) {
    const rows = commandRows(context.rows || COMMANDS);
    const body = el('div', 'help-body');
    const list = el('dl', 'key-list');
    rows.forEach((row) => {
      const term = el('dt', null, row.keys);
      const detail = el('dd');
      detail.append(el('span', 'key-name', row.label));
      if (row.note) detail.append(el('span', 'key-note', row.note));
      list.append(term, detail);
    });
    body.append(list);
    body.append(el('p', 'key-touch', 'The panel closes with H, with Esc or with the button. While it is open, time stops.'));
    return open({
      kind: 'help',
      kicker: 'COMMANDS',
      title: 'HOW TO WALK',
      meta: `${rows.length} commands, H to close them`,
      body,
      actions: [button('CLOSE', 'ghost', close)],
    });
  }

  // While listening: the music is almost silent and the room can be heard. One
  // sign only, at the top, that explains nothing.
  function setListen(active) {
    const node = nodes['station-listen'];
    if (!node) return;
    node.textContent = active ? 'LISTENING' : '';
    show(node, Boolean(active));
  }

  function setNowPlaying(text) {
    if (!nodes['station-now']) return;
    nodes['station-now'].textContent = text || '';
    show(nodes['station-now'], Boolean(text));
  }

  // A message lasts long enough to be read without chasing it, then goes out
  // with a fade instead of vanishing.
  function toast(text) {
    const node = nodes.toast;
    if (!node) return;
    node.textContent = text;
    node.classList.remove('is-out');
    show(node, true);
    clearTimeout(toast.timer);
    clearTimeout(toast.fade);
    toast.timer = setTimeout(() => {
      node.classList.add('is-out');
      toast.fade = setTimeout(() => show(node, false), 320);
    }, 3400);
  }

  // Il tutorial: una striscia in fondo, non un pannello. Il pannello ferma il
  // mondo e copre il quadro, e un'inquadratura con un dialogo sopra non e'
  // un'inquadratura. Qui si legge una riga alla volta mentre la scena va avanti,
  // e per andare avanti c'e' Invio (o un clic): nessun bottone, anche perche' il
  // gioco in mano non ne ha nessuno.
  function tutorial(step, meta = {}) {
    if (!step) return tutorialOff();
    state.tutorial = true;
    if (doc.body) doc.body.dataset.mode = 'tutorial';
    const strip = nodes.tutorial;
    if (!strip) return false;
    show(strip, true);
    if (nodes['tutorial-count']) {
      const index = Math.min(meta.index ?? 0, meta.total ?? 0) + 1;
      const total = meta.total ?? 0;
      nodes['tutorial-count'].textContent = total ? `${index}/${total}` : '';
    }
    if (nodes['tutorial-kicker']) nodes['tutorial-kicker'].textContent = step.kicker || '';
    if (nodes['tutorial-title']) nodes['tutorial-title'].textContent = step.title || '';
    if (nodes['tutorial-body']) nodes['tutorial-body'].textContent = step.body || '';
    setPrompt('');
    return true;
  }

  function tutorialOff() {
    state.tutorial = false;
    show(nodes.tutorial, false);
    if (doc.body && doc.body.dataset.mode === 'tutorial') doc.body.dataset.mode = 'station';
    return true;
  }

  // The playlist: what was saved while walking, in the order it was saved. Every
  // row can be removed, because one wrong favourite must not ruin the final
  // file.
  //
  // Il disco di ogni riga non e' un'etichetta: e' la porta d'uscita. La scaletta
  // non contiene musica — contiene indirizzi di flussi — e chi ha appena salvato
  // un brano vuole poterlo avere, o almeno sapere di che disco e'. Il titolo del
  // disco diventa quindi il link della sua pagina su tommasocroce.it, dove il
  // disco si ascolta, si scarica e si legge. Senza, il pannello era un elenco di
  // titoli con un bottone che scaricava un file di testo: corretto e inutile.
  function savedList(tracks, catalog, downloads) {
    const list = el('ol', 'saved-list');
    if (!tracks.length) {
      list.append(el('li', 'saved-empty', 'Nothing yet. E saves the track that is playing.'));
      return list;
    }
    tracks.forEach((track, index) => {
      const row = el('li', 'saved-row');
      if (track.cover) {
        const image = el('img', 'saved-cover');
        image.src = track.cover;
        image.loading = 'lazy';
        image.alt = '';
        row.append(image);
      } else {
        row.append(el('span', 'saved-cover empty', ''));
      }
      const text = el('span', 'saved-text');
      text.append(el('span', 'saved-title', `${String(index + 1).padStart(2, '0')} ${track.title}`));
      const meta = el('span', 'saved-meta');
      const parts = [];
      if (track.artist) parts.push(track.artist);
      if (track.release && catalog && catalog.releases && catalog.releases.length) {
        const record = el('a', 'saved-record', track.releaseTitle || 'the record');
        record.href = releasePageUrl(catalog, track.release);
        record.target = '_blank';
        record.rel = 'noopener';
        // Il verso dice cosa succede: apre la pagina del disco, non il brano.
        record.title = 'open the record on tommasocroce.it: listen, read, download';
        parts.push(record);
      } else if (track.releaseTitle) {
        parts.push(track.releaseTitle);
      }
      if (Number.isFinite(track.duration)) parts.push(formatTime(track.duration));
      // Il disco intero, non il brano: e' quello che il sito offre, ed e' anche
      // quello che uno vuole dopo aver camminato. Solo se lo zip esiste davvero:
      // un link "download" che porta a un 404 e' peggio di nessun link.
      if (downloads && track.release) {
        const zip = downloadFor(downloads, track.release);
        if (zip) {
          const size = formatBytes(zip.bytes);
          const get = el('a', 'saved-download', size ? `download ${size}` : 'download');
          get.href = zip.url;
          get.target = '_blank';
          get.rel = 'noopener';
          get.title = `the whole record as ${zip.label}${size ? `, ${size}` : ''}: ${zip.url}`;
          parts.push(get);
        }
      }
      // I separatori sono testo fra i pezzi, non dentro i pezzi: un link con
      // " / " in mezzo non si clicca bene.
      parts.forEach((part, position) => {
        if (position) meta.append(el('span', 'saved-sep', ' / '));
        meta.append(typeof part === 'string' ? el('span', null, part) : part);
      });
      text.append(meta);
      row.append(text);
      const remove = el('button', 'saved-remove', 'REMOVE');
      remove.type = 'button';
      remove.addEventListener('click', () => onRemove(track.id));
      row.append(remove);
      list.append(row);
    });
    return list;
  }

  function open(panel) {
    state.open = panel;
    show(nodes.panel, true);
    if (doc.body) doc.body.dataset.mode = 'panel';
    if (nodes['panel-kicker']) nodes['panel-kicker'].textContent = panel.kicker;
    if (nodes['panel-title']) nodes['panel-title'].textContent = panel.title;
    if (nodes['panel-meta']) nodes['panel-meta'].textContent = panel.meta || '';
    if (nodes['panel-body']) nodes['panel-body'].replaceChildren(panel.body);
    if (nodes['panel-actions']) nodes['panel-actions'].replaceChildren(...panel.actions);
    setPrompt('');
    // Il pannello e' un dialogo: il fuoco ci va sopra, altrimenti chi naviga da
    // tastiera resta dov'era e il pannello si apre senza che nessuno lo dica.
    // La guardia serve al DOM finto dei test, che non ha focus().
    if (nodes.panel && typeof nodes.panel.focus === 'function') {
      try {
        nodes.panel.focus({ preventScroll: true });
      } catch (error) {
        nodes.panel.focus();
      }
    }
    return panel;
  }

  function close() {
    if (!state.open) return false;
    state.open = null;
    show(nodes.panel, false);
    if (doc.body) doc.body.dataset.mode = 'station';
    onClose();
    return true;
  }

  // The playlist panel: it opens with L, from anywhere, and now it is also the
  // only way to the .m3u file, because the door at the bottom of a wing takes you
  // back to the shop instead of ending the walk.
  function playlistPanel(context = {}) {
    const tracks = context.tracks || [];
    const catalog = context.catalog || { releases: [], site: '' };
    const downloads = context.downloads || null;
    const total = tracks.reduce((sum, track) => sum + (track.duration || 0), 0);
    // I dischi della lista, non quelli del catalogo: la riga in alto diceva "12
    // brani da 59 dischi", che e' il catalogo travestito da riassunto.
    const records = new Set(tracks.map((track) => track.release).filter(Boolean));
    const body = el('div', 'playlist-body');
    body.append(savedList(tracks, catalog, downloads));
    // Quanti dischi della lista hanno davvero uno zip: la frase finale si adatta,
    // perche' il sito non offre l'audio di tutti e il pannello non deve promettere
    // un download che poi non c'e'.
    const downloadable = downloads
      ? records.size - [...records].filter((permalink) => !downloadFor(downloads, permalink)).length
      : 0;
    const downloadNote = tracks.length && downloads
      ? (downloadable
        ? ` ${downloadable === 1 ? 'The record' : 'The records'} that can be downloaded ${downloadable === 1 ? 'says' : 'say'} so on the row: that is the whole album as a file, in the format the site recommends.`
        : ' None of these records offers a file on the site yet: the page is the way in.')
      : '';
    body.append(el('p', 'playlist-note', tracks.length
      ? `${tracks.length} tracks, ${formatTotal(total)}. Every record title above is the link to its page on the site: that is where the music is.${downloadNote} The .m3u is not the music: it is the list of stream URLs, and it opens in VLC, foobar2000, iTunes — the same files, from the site, while the page stays open there.`
      : `The catalogue holds ${catalog.releases.length} releases. Walk, listen, and save what you like.`));

    const download = button(tracks.length ? 'DOWNLOAD THE M3U' : 'NOTHING TO DOWNLOAD', 'primary', () => {
      if (!tracks.length) {
        toast('the list is still empty: tracks are saved while you walk, with E');
        return;
      }
      onDownload(tracks);
    });
    download.disabled = !tracks.length;

    return open({
      kind: 'playlist',
      kicker: 'IPOD / PLAYLIST',
      title: 'YOUR PLAYLIST',
      meta: tracks.length
        ? `${tracks.length} saved tracks from ${records.size} ${records.size === 1 ? 'record' : 'records'}`
        : `The catalogue holds ${catalog.releases.length} releases`,
      body,
      actions: [download, link('THE SITE', catalog.site || 'https://tommasocroce.it'), link('CREDITS', 'credits.html'), button('CLOSE', 'ghost', close)],
    });
  }

  // Fallback without WebGL: no shop, but the catalogue stays readable and
  // linked, with the length of every release.
  function fallback(catalog, reason, title, downloads = null) {
    show(nodes['station-fallback'], true);
    // Il titolo cambia con il motivo: "the 3D did not start" e' falso quando il
    // disegno funziona e il problema e' che non c'e' un computer.
    const kicker = nodes['station-fallback-kicker'];
    if (kicker && title) kicker.textContent = title;
    const body = nodes['station-fallback-body'];
    if (!body) return;
    const list = el('ul', 'fallback-list');
    catalog.releases.forEach((release) => {
      const row = el('li');
      const anchor = el('a', null, `${release.title} (${release.year || '----'}, ${release.tracks.length} tracks, ${formatTotal(releaseTotal(release))})`);
      anchor.href = releasePageUrl(catalog, release.permalink);
      row.append(anchor);
      // Qui non c'e' un quadro, quindi il disco non si puo' nemmeno ascoltare:
      // se il sito lo offre, almeno si puo' portare a casa.
      const zip = downloads ? downloadFor(downloads, release.permalink) : null;
      if (zip) {
        const size = formatBytes(zip.bytes);
        const get = el('a', 'fallback-download', size ? `download ${size}` : 'download');
        get.href = zip.url;
        get.target = '_blank';
        get.rel = 'noopener';
        get.title = `the whole record as ${zip.label}${size ? `, ${size}` : ''}`;
        row.append(el('span', 'fallback-sep', ' · '), get);
      }
      list.append(row);
    });
    body.replaceChildren(
      el('p', null, reason || 'This browser cannot draw the shop in 3D.'),
      el('p', null, `${SHOP.name}: the catalogue stays down here, and the playlist is built by listening on the site.`),
      list,
    );
  }

  // L'HUD non ha niente da premere: e' una lettura, e i comandi sono i tasti.
  // Prima c'erano tre bottoni del trasporto, la batteria da toccare, la barra
  // da toccare e il prompt da toccare, tutti per il telefono; su un desktop
  // erano quattro bersagli in piu' che ripetevano scorciatoie gia' scritte.
  setCommands();

  return {
    setStatus,
    setSaved,
    setRoom,
    setRooms,
    setPrompt,
    setTorch,
    setListen,
    setCommands,
    helpPanel,
    tutorial,
    tutorialOff,
    setNowPlaying,
    toast,
    playlistPanel,
    fallback,
    close,
    // Con il tutorial aperto il tempo si ferma come con un pannello: la torcia
    // non si consuma mentre qualcuno ti mostra il posto.
    isOpen: () => Boolean(state.open) || state.tutorial,
    current: () => state.open,
  };
}
