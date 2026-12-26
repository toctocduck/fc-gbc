// Livello HTML del negozio. Il canvas mostra il posto e l'iPod, il DOM mostra i
// testi: cosa sta suonando, cosa si e' salvato, il catalogo intero per chi non ha
// WebGL. Chi usa uno screen reader deve poter leggere le stesse cose, quindi qui
// c'e' tutto e non un riassunto.
// Le funzioni prendono il document come parametro: i test usano un DOM finto.
import { formatTime, formatTotal, releaseTotal, releasePageUrl } from '../catalog.js';
import { SHOP } from './config.js';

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

  const nodes = {};
  IDS.forEach((id) => {
    nodes[id] = doc.getElementById(id);
  });

  const state = { open: null, prompt: '' };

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

  function toast(text) {
    const node = nodes.toast;
    if (!node) return;
    node.textContent = text;
    show(node, true);
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => show(node, false), 2600);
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
        toast('SALVA ALMENO UN BRANO');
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

  return {
    setStatus,
    setSaved,
    setRoom,
    setPrompt,
    setTorch,
    setListen,
    setNowPlaying,
    toast,
    playlistPanel,
    fallback,
    close,
    isOpen: () => Boolean(state.open),
    current: () => state.open,
  };
}
