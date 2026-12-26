// Livello HTML del negozio. Il canvas mostra il posto e l'iPod, il DOM mostra i
// testi: cosa sta suonando, cosa si e' salvato, il catalogo intero per chi non ha
// WebGL. Chi usa uno screen reader deve poter leggere le stesse cose, quindi qui
// c'e' tutto e non un riassunto.
// Le funzioni prendono il document come parametro: i test usano un DOM finto.
import { formatTime, formatTotal, releaseTotal, releasePageUrl } from '../catalog.js';
import { SHOP } from './config.js';
import { COMMANDS, TOUCH_NOTES, commandRows, stripRows } from './commands.js';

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
  'station-keys', 'station-transport',
  'panel', 'panel-kicker', 'panel-title', 'panel-meta', 'panel-body', 'panel-actions',
  'station-room', 'toast', 'station-fallback', 'station-fallback-body',
];

export function createHud(options = {}) {
  const doc = options.document || globalThis.document;
  const el = makeEl(doc);
  const onClose = options.onClose || (() => {});
  const onDownload = options.onDownload || (() => {});
  const onRemove = options.onRemove || (() => {});
  const onPrompt = options.onPrompt || (() => {});
  const onTorch = options.onTorch || (() => {});
  const onHelp = options.onHelp || (() => {});
  const onPrev = options.onPrev || (() => {});
  const onPause = options.onPause || (() => {});
  const onNext = options.onNext || (() => {});

  const nodes = {};
  IDS.forEach((id) => {
    nodes[id] = doc.getElementById(id);
  });

  const state = { open: null, prompt: '' };
  let transport = null;
  let transportPaused = null;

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

  // Il contatore non e' piu' "letti": e' quanti brani sono finiti nella scaletta.
  function setSaved(count, total) {
    if (!nodes['station-progress']) return;
    nodes['station-progress'].textContent = count ? `SCALETTA ${count}/${total}` : '';
  }

  function setPrompt(text) {
    state.prompt = text || '';
    if (!nodes['station-prompt']) return;
    nodes['station-prompt'].textContent = state.prompt;
    show(nodes['station-prompt'], Boolean(state.prompt));
  }

  // Dove siamo: il nome del locale, non un numero di stanza. Cambia da solo
  // quando si attraversa una porta.
  function setRoom(label) {
    if (!nodes['station-room']) return;
    nodes['station-room'].textContent = label || '';
  }

  // La torcia: la percentuale e una barra, non un numero da leggere. Lo stato
  // (accesa, spenta, scarsa, scarica) cambia il colore, cosi' si vede con la
  // coda dell'occhio mentre si cammina.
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
    if (value) value.textContent = state.dead ? 'SCARICA' : `${Math.round(level)}%`;
  }

  // La barra dei comandi: le sette righe essenziali, sempre in basso mentre si
  // cammina. Un tasto e una parola, niente frasi: chi non la vuole leggere non
  // la legge, e chi la tocca apre l'aiuto.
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

  // I tre tasti del trasporto, sotto la barra dei comandi: brano prima, pausa,
  // brano dopo. Sono pulsanti veri e non scorciatoie nascoste, perche' su un
  // telefono la tastiera non c'e' e chi usa uno screen reader li trova con il
  // loro nome e con il tasto che li fa da tastiera.
  function setTransport(info = {}) {
    const node = nodes['station-transport'];
    if (!node) return null;
    const paused = Boolean(info.paused);
    // I pulsanti si costruiscono una volta sola: ricrearli a ogni brano
    // porterebbe via il fuoco a chi ci e' arrivato con Tab.
    if (!transport) {
      transport = {
        prev: button('PRIMA', 'transport-button', () => onPrev()),
        toggle: button('PAUSA', 'transport-button', () => onPause()),
        next: button('DOPO', 'transport-button', () => onNext()),
      };
      transport.prev.title = 'brano prima (P)';
      transport.prev.setAttribute?.('aria-label', 'Brano prima (tasto P)');
      transport.next.title = 'brano dopo (N)';
      transport.next.setAttribute?.('aria-label', 'Brano dopo (tasto N)');
      node.replaceChildren(transport.prev, transport.toggle, transport.next);
    }
    if (transportPaused === paused) return transport;
    transportPaused = paused;
    transport.toggle.textContent = paused ? 'PLAY' : 'PAUSA';
    transport.toggle.title = paused ? 'riprendi (spazio)' : 'pausa (spazio)';
    transport.toggle.setAttribute?.('aria-label', paused ? 'Riprendi il brano (spazio)' : 'Metti in pausa il brano (spazio)');
    transport.toggle.setAttribute?.('aria-pressed', paused ? 'true' : 'false');
    return transport;
  }

  // L'aiuto con H: la stessa tabella, con la riga che spiega. Il pannello e'
  // quello della scaletta, quindi si chiude con Esc, con H o con il pulsante, e
  // mentre e' aperto il tempo della torcia si ferma e il corpo non cammina.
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
    body.append(el('p', 'key-touch', `Con le dita: ${TOUCH_NOTES.join('; ')}.`));
    body.append(el('p', 'key-touch', 'Il pannello si chiude con H, con Esc o con il pulsante. Mentre e aperto il tempo si ferma.'));
    return open({
      kind: 'help',
      kicker: 'COMANDI',
      title: 'COME SI CAMMINA',
      meta: `${rows.length} comandi, H per richiuderli`,
      body,
      actions: [button('CHIUDI', 'ghost', close)],
    });
  }

  // Mentre si ascolta: la musica e' quasi muta e la stanza si sente. Un segno
  // solo, in alto, che non spiega niente.
  function setListen(active) {
    const node = nodes['station-listen'];
    if (!node) return;
    node.textContent = active ? 'ASCOLTO' : '';
    show(node, Boolean(active));
  }

  function setNowPlaying(text) {
    if (!nodes['station-now']) return;
    nodes['station-now'].textContent = text || '';
    show(nodes['station-now'], Boolean(text));
  }

  // Un messaggio dura abbastanza da essere letto senza rincorrerlo, poi si
  // spegne con una dissolvenza invece di sparire di colpo.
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

  // La scaletta: quello che si e' salvato camminando, nell'ordine in cui e' stato
  // salvato. Ogni riga si puo' togliere, perche' un preferito sbagliato non deve
  // rovinare il file finale.
  function savedList(tracks) {
    const list = el('ol', 'saved-list');
    if (!tracks.length) {
      list.append(el('li', 'saved-empty', 'Ancora niente. Con E si salva il brano che sta suonando.'));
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
      text.append(
        el('span', 'saved-title', `${String(index + 1).padStart(2, '0')} ${track.title}`),
        el('span', 'saved-meta', [track.artist, track.releaseTitle, formatTime(track.duration)]
          .filter(Boolean).join(' / ')),
      );
      row.append(text);
      const remove = el('button', 'saved-remove', 'TOGLI');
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

  // Il pannello della scaletta: si apre con L, o davanti alla porta in fondo. Da
  // qui si scarica il file .m3u costruito con i brani salvati.
  function playlistPanel(context = {}) {
    const tracks = context.tracks || [];
    const catalog = context.catalog || { releases: [], site: '' };
    const total = tracks.reduce((sum, track) => sum + (track.duration || 0), 0);
    const body = el('div', 'playlist-body');
    body.append(savedList(tracks));
    body.append(el('p', 'playlist-note', tracks.length
      ? `${tracks.length} brani, ${formatTotal(total)}. Il file .m3u contiene gli URL degli stream: si apre in VLC, foobar2000, iTunes, qualunque lettore legge le playlist.`
      : `Nel catalogo ci sono ${catalog.releases.length} release. Cammina, ascolta, e salva quello che ti piace.`));

    const download = button(tracks.length ? 'SCARICA LA M3U' : 'NIENTE DA SCARICARE', 'primary', () => {
      if (!tracks.length) {
        toast('la scaletta e ancora vuota: si salva camminando, con E');
        return;
      }
      onDownload(tracks);
    });
    download.disabled = !tracks.length;

    return open({
      kind: 'playlist',
      kicker: 'IPOD / SCALETTA',
      title: 'LA TUA SCALETTA',
      meta: `${tracks.length} brani salvati su ${catalog.releases.length} release`,
      body,
      actions: [download, link('IL SITO', catalog.site || 'https://tommasocroce.it'), link('CREDITS', 'credits.html'), button('CHIUDI', 'ghost', close)],
    });
  }

  // Fallback senza WebGL: niente negozio, ma il catalogo resta leggibile e
  // linkato, con la durata di ogni release.
  function fallback(catalog, reason) {
    show(nodes['station-fallback'], true);
    const body = nodes['station-fallback-body'];
    if (!body) return;
    const list = el('ul', 'fallback-list');
    catalog.releases.forEach((release) => {
      const row = el('li');
      const anchor = el('a', null, `${release.title} (${release.year || '----'}, ${release.tracks.length} brani, ${formatTotal(releaseTotal(release))})`);
      anchor.href = releasePageUrl(catalog, release.permalink);
      row.append(anchor);
      list.append(row);
    });
    body.replaceChildren(
      el('p', null, reason || 'Questo browser non riesce a disegnare il negozio in 3D.'),
      el('p', null, `${SHOP.name}: il catalogo resta qui sotto, e la scaletta si costruisce ascoltando dal sito.`),
      list,
    );
  }

  // Il prompt e' anche il pulsante per chi sta su touch: un tocco equivale a E.
  nodes['station-prompt']?.addEventListener('click', () => onPrompt());
  // Senza tastiera, la torcia si accende toccando la batteria.
  nodes['station-torch']?.addEventListener('click', () => onTorch());
  // La barra dei comandi si tocca per aprire l'aiuto, o per chiudere quello che
  // c'e' gia' aperto: su un telefono non esistono ne H ne Esc.
  nodes['station-keys']?.addEventListener('click', () => {
    if (state.open && state.open.kind === 'help') close();
    else onHelp();
  });

  setCommands();
  setTransport({ paused: false });

  return {
    setStatus,
    setSaved,
    setRoom,
    setPrompt,
    setTorch,
    setListen,
    setCommands,
    setTransport,
    helpPanel,
    setNowPlaying,
    toast,
    playlistPanel,
    fallback,
    close,
    isOpen: () => Boolean(state.open),
    current: () => state.open,
  };
}
