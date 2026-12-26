// The HTML layer of the shop. The canvas shows the place and the iPod, the DOM
// shows the words: what is playing, what has been saved, the whole catalogue for
// whoever has no WebGL. Someone on a screen reader has to be able to read the
// same things, so everything is here and not a summary.
// The functions take the document as a parameter: the tests use a fake DOM.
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
  // not read it, and whoever taps it opens the help.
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

  // The three transport buttons, under the command bar: previous track, pause,
  // next track. They are real buttons and not hidden shortcuts, because on a
  // phone there is no keyboard and someone on a screen reader finds them by
  // their name and by the key that does the same thing.
  function setTransport(info = {}) {
    const node = nodes['station-transport'];
    if (!node) return null;
    const paused = Boolean(info.paused);
    // The buttons are built once: rebuilding them at every track would take the
    // focus away from whoever got there with Tab.
    if (!transport) {
      transport = {
        prev: button('PREV', 'transport-button', () => onPrev()),
        toggle: button('PAUSE', 'transport-button', () => onPause()),
        next: button('NEXT', 'transport-button', () => onNext()),
      };
      transport.prev.title = 'previous track (P)';
      transport.prev.setAttribute?.('aria-label', 'Previous track (P key)');
      transport.next.title = 'next track (N)';
      transport.next.setAttribute?.('aria-label', 'Next track (N key)');
      node.replaceChildren(transport.prev, transport.toggle, transport.next);
    }
    if (transportPaused === paused) return transport;
    transportPaused = paused;
    transport.toggle.textContent = paused ? 'PLAY' : 'PAUSE';
    transport.toggle.title = paused ? 'resume (space)' : 'pause (space)';
    transport.toggle.setAttribute?.('aria-label', paused ? 'Resume the track (space)' : 'Pause the track (space)');
    transport.toggle.setAttribute?.('aria-pressed', paused ? 'true' : 'false');
    return transport;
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
    body.append(el('p', 'key-touch', `With your fingers: ${TOUCH_NOTES.join('; ')}.`));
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

  // The playlist: what was saved while walking, in the order it was saved. Every
  // row can be removed, because one wrong favourite must not ruin the final
  // file.
  function savedList(tracks) {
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
      text.append(
        el('span', 'saved-title', `${String(index + 1).padStart(2, '0')} ${track.title}`),
        el('span', 'saved-meta', [track.artist, track.releaseTitle, formatTime(track.duration)]
          .filter(Boolean).join(' / ')),
      );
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

  // The playlist panel: it opens with L, or in front of the far door. From here
  // you download the .m3u file built from the saved tracks.
  function playlistPanel(context = {}) {
    const tracks = context.tracks || [];
    const catalog = context.catalog || { releases: [], site: '' };
    const total = tracks.reduce((sum, track) => sum + (track.duration || 0), 0);
    const body = el('div', 'playlist-body');
    body.append(savedList(tracks));
    body.append(el('p', 'playlist-note', tracks.length
      ? `${tracks.length} tracks, ${formatTotal(total)}. The .m3u file carries the stream URLs: it opens in VLC, foobar2000, iTunes, any player that reads playlists.`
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
      meta: `${tracks.length} saved tracks from ${catalog.releases.length} releases`,
      body,
      actions: [download, link('THE SITE', catalog.site || 'https://tommasocroce.it'), link('CREDITS', 'credits.html'), button('CLOSE', 'ghost', close)],
    });
  }

  // Fallback without WebGL: no shop, but the catalogue stays readable and
  // linked, with the length of every release.
  function fallback(catalog, reason) {
    show(nodes['station-fallback'], true);
    const body = nodes['station-fallback-body'];
    if (!body) return;
    const list = el('ul', 'fallback-list');
    catalog.releases.forEach((release) => {
      const row = el('li');
      const anchor = el('a', null, `${release.title} (${release.year || '----'}, ${release.tracks.length} tracks, ${formatTotal(releaseTotal(release))})`);
      anchor.href = releasePageUrl(catalog, release.permalink);
      row.append(anchor);
      list.append(row);
    });
    body.replaceChildren(
      el('p', null, reason || 'This browser cannot draw the shop in 3D.'),
      el('p', null, `${SHOP.name}: the catalogue stays down here, and the playlist is built by listening on the site.`),
      list,
    );
  }

  // The prompt is also the button for touch users: one tap equals E.
  nodes['station-prompt']?.addEventListener('click', () => onPrompt());
  // Without a keyboard, the torch is turned on by tapping the battery.
  nodes['station-torch']?.addEventListener('click', () => onTorch());
  // The command bar is tapped to open the help, or to close what is already
  // open: on a phone neither H nor Esc exist.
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
