// Livello HTML del negozio. Il canvas mostra il posto, il DOM mostra i testi:
// tracklist, durate, link, credits. Chi non ha WebGL o usa uno screen reader
// deve poter leggere lo stesso catalogo, quindi qui c'e' tutto e non un riassunto.
// Le funzioni prendono il document come parametro: i test usano un DOM finto.
import { formatTime, formatTotal, releaseTotal, releasePageUrl, jukeboxQueue } from '../catalog.js';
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
  'panel', 'panel-kicker', 'panel-title', 'panel-meta', 'panel-body', 'panel-actions',
  'station-room', 'toast', 'station-fallback', 'station-fallback-body',
];

export function createHud(options = {}) {
  const doc = options.document || globalThis.document;
  const el = makeEl(doc);
  const onClose = options.onClose || (() => {});
  const onPlay = options.onPlay || (() => {});
  const onInteract = options.onInteract || (() => {});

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

  function setProgress(seen, total) {
    if (!nodes['station-progress']) return;
    nodes['station-progress'].textContent = total ? `LETTI ${seen}/${total}` : '';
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

  function trackList(release) {
    const list = el('ol', 'tracklist');
    release.tracks.forEach((track, index) => {
      const row = el('li', 'track');
      row.append(
        el('span', 'track-index', String(index + 1).padStart(2, '0')),
        el('span', 'track-title', track.title),
        el('span', 'track-time', formatTime(track.duration)),
      );
      list.append(row);
    });
    if (!release.tracks.length) {
      const row = el('li', 'track empty');
      row.append(el('span', 'track-title', 'nessun brano pubblicato'));
      list.append(row);
    }
    return list;
  }

  function radioList(catalog) {
    const queue = jukeboxQueue(catalog);
    const list = el('ul', 'radio-list');
    if (!queue.length) {
      const row = el('li', 'radio-row disabled');
      row.append(el('span', 'radio-title', 'niente da mettere sul piatto'));
      list.append(row);
      return list;
    }
    queue.forEach((item) => {
      const row = el('li', 'radio-row');
      const play = el('button', 'radio-play', item.stream ? 'ASCOLTA' : 'MUTO');
      play.type = 'button';
      play.disabled = !item.stream;
      play.addEventListener('click', () => {
        if (!item.stream) {
          toast('STREAM NON ANCORA MAPPATO');
          return;
        }
        onPlay(item.stream, `${item.releaseTitle} / ${item.title}`);
      });
      row.append(
        el('span', 'radio-release', item.releaseTitle),
        el('span', 'radio-title', item.title),
        el('span', 'radio-time', formatTime(item.duration)),
        play,
      );
      list.append(row);
    });
    return list;
  }

  // La porta chiusa in fondo al percorso: non si apre, si legge. Dice a che
  // punto sta la discografia e cosa succede quando cresce.
  function sealedPanel(terminal, context = {}) {
    const catalog = context.catalog || { releases: [] };
    const wings = context.wings || 0;
    const planned = catalog.releases.slice(0, wings);
    const pending = catalog.releases.slice(wings);
    const body = el('div', 'sealed-body');

    body.append(el('p', null, `Il percorso finisce qui perche' qui finisce la discografia: ${planned.length} ${planned.length === 1 ? 'release' : 'release'}, ${planned.length} ${planned.length === 1 ? 'sala d ascolto' : 'sale d ascolto'}, e una porta che non si apre.`));
    body.append(el('p', null, 'Quando esce una release nuova il negozio si allunga da solo: la pianta si rigenera dal catalogo, questa parete diventa un passaggio e dietro c e la stanza successiva, con il suo leggio e la sua tracklist. Le stanze non si disegnano a mano, si contano.'));
    if (pending.length) {
      const list = el('ul', 'sealed-list');
      pending.forEach((release) => {
        const row = el('li');
        const anchor = el('a', null, `${release.title} (${release.year || '----'})`);
        anchor.href = releasePageUrl(catalog, release.permalink);
        anchor.target = '_blank';
        anchor.rel = 'noopener';
        row.append(anchor);
        list.append(row);
      });
      body.append(el('p', null, 'Gia nel catalogo, non ancora nella pianta: basta rifare la build del catalogo e il percorso si allunga.'));
      body.append(list);
    }
    if (planned.length) {
      body.append(el('p', 'sealed-tail', `Ultima sala: ${planned[planned.length - 1].title}.`));
    }

    return open({
      kind: 'sealed',
      terminal,
      kicker: terminal.label,
      title: 'PROSSIMA USCITA',
      meta: `${catalog.releases.length} release nel catalogo / ${wings} ali nel percorso`,
      body,
      actions: [link('IL SITO', catalog.site || 'https://tommasocroce.it'), button('CHIUDI', 'ghost', close)],
    });
  }

  function plaqueBody() {
    const body = el('div', 'plaque');
    body.append(
      el('p', null, `${SHOP.name}. ${SHOP.tagline}: un negozio di dischi che esiste solo qui dentro, con gli scaffali pieni del catalogo di Tommaso Croce.`),
      el('p', null, 'Il negozio e l ingresso di un percorso: una sala d ascolto per ogni release, e in mezzo stanze generate da una radice fissa, una piscina coperta, un corridoio d albergo, un parcheggio vuoto, una sala partenze. Si arriva alla release successiva camminando. In fondo c e una porta chiusa: e il posto della prossima uscita.'),
      el('p', null, 'Geometria, copertine, insegne e suono sono generati nel browser: nessuna immagine di terzi, nessun motore preconfezionato, nessun file da scaricare oltre al gioco stesso.'),
      el('p', null, 'Motore: three.js (MIT). Codice e disegni procedurali: MIT. I brani restano di chi li ha scritti, pubblicati con Faircamp (GPL-3.0) usato solo in fase di build, mai ridistribuito qui.'),
      el('p', null, 'Nessun tracciamento, nessun cookie, nessuna telemetria. Il negozio legge un catalogo JSON statico.'),
    );
    return body;
  }

  function releaseBody(release) {
    const body = el('div', 'release-body');
    body.append(trackList(release));
    if (release.description) body.append(el('p', 'release-note', release.description));
    return body;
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

  // Un terminale release: titolo, meta, tracklist, e tre vie d'uscita.
  function releasePanel(terminal, release, catalog) {
    const actions = [];
    const stream = release?.stream || release?.tracks?.find((track) => track.stream)?.stream || null;
    const play = button(stream ? 'ASCOLTA' : 'STREAM NON MAPPATO', 'primary', () => {
      if (!stream) {
        toast('STREAM NON ANCORA MAPPATO');
        return;
      }
      onPlay(stream, release.title);
    });
    play.disabled = !stream;
    actions.push(play);
    if (release) {
      actions.push(link('APRI SUL SITO', releasePageUrl(catalog, release.permalink)));
      actions.push(link('TRACKLIST', releasePageUrl(catalog, release.permalink)));
    }
    actions.push(button('CHIUDI', 'ghost', close));

    return open({
      kind: 'release',
      terminal,
      release,
      kicker: terminal.label,
      title: release ? release.title : 'SCAFFALE VUOTO',
      meta: release
        ? `${release.year || '----'} / ${release.tracks.length} brani / ${formatTotal(releaseTotal(release))}`
        : 'questo scaffale non ha una release assegnata',
      body: release ? releaseBody(release) : el('p', 'release-note', 'Il catalogo non e ancora arrivato. Il resto del negozio funziona.'),
      actions,
    });
  }

  function radioPanel(terminal, catalog) {
    return open({
      kind: 'radio',
      terminal,
      kicker: terminal.label,
      title: 'GIRADISCHI',
      meta: 'un brano per release, in ordine di catalogo. Il piatto gira anche quando non suona niente.',
      body: radioList(catalog),
      actions: [button('CHIUDI', 'ghost', close)],
    });
  }

  function plaquePanel(terminal) {
    return open({
      kind: 'plaque',
      terminal,
      kicker: terminal.label,
      title: 'LA BOTTEGA',
      meta: 'chi ha fatto cosa, licenze, contatti',
      body: plaqueBody(),
      actions: [link('CREDITS COMPLETI', 'credits.html'), button('CHIUDI', 'ghost', close)],
    });
  }

  function openTerminal(terminal, context = {}) {
    if (!terminal) return null;
    if (terminal.kind === 'radio') return radioPanel(terminal, context.catalog);
    if (terminal.kind === 'sealed') return sealedPanel(terminal, context);
    if (terminal.kind === 'credits' || terminal.kind === 'plaque') return plaquePanel(terminal);
    return releasePanel(terminal, context.release, context.catalog);
  }

  // Fallback senza WebGL: niente negozio, ma il catalogo resta leggibile e linkato.
  function fallback(catalog, reason) {
    show(nodes['station-fallback'], true);
    const body = nodes['station-fallback-body'];
    if (!body) return;
    const list = el('ul', 'fallback-list');
    catalog.releases.forEach((release) => {
      const row = el('li');
      const anchor = el('a', null, `${release.title} (${release.year || '----'}, ${release.tracks.length} brani)`);
      anchor.href = releasePageUrl(catalog, release.permalink);
      row.append(anchor);
      list.append(row);
    });
    body.replaceChildren(
      el('p', null, reason || 'Questo browser non riesce a disegnare il negozio in 3D.'),
      list,
    );
  }

  // Il prompt e' anche il pulsante per chi sta su touch: un tocco equivale a E.
  nodes['station-prompt']?.addEventListener('click', () => onInteract());

  return {
    setStatus,
    setProgress,
    setRoom,
    setPrompt,
    setNowPlaying,
    toast,
    openTerminal,
    releasePanel,
    radioPanel,
    plaquePanel,
    sealedPanel,
    fallback,
    close,
    isOpen: () => Boolean(state.open),
    current: () => state.open,
  };
}
