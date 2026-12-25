// Livello HTML. Il canvas e' opaco ai motori di ricerca e agli screen reader:
// tutto quello che e' testo (titolo, dialoghi, elenchi di brani, link) vive qui.
// I pulsanti non duplicano la logica: sintetizzano gli stessi tasti del gioco.
import { formatTime, formatTotal, releaseTotal, releasePageUrl } from './catalog.js';

// `el` non usa il document globale: prende quello passato a createUI, cosi' i
// test possono costruire un DOM finto e verificare la resa senza browser.
function makeEl(doc) {
  return (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
}

export function createUI(options = {}) {
  const onAction = options.onAction || (() => {});
  const onStop = options.onStop || (() => {});
  const doc = options.document || globalThis.document;
  const el = makeEl(doc);

  const ids = [
    'title-screen', 'title-stats', 'dialogue', 'dialogue-speaker', 'dialogue-text',
    'dialogue-page', 'panel', 'panel-title', 'panel-meta', 'panel-body', 'panel-actions',
    'panel-kicker', 'toast', 'hud-label', 'hud-seen', 'status', 'now-playing',
  ];
  const nodes = {};
  ids.forEach((id) => {
    nodes[id] = doc.getElementById(id);
  });

  // I pulsanti con data-key (per esempio "Inizia" sulla schermata titolo) non
  // duplicano la logica: sintetizzano lo stesso tasto del gioco.
  doc.querySelectorAll?.('[data-key]')?.forEach((node) => {
    const key = node.dataset?.key;
    if (!key) return;
    node.addEventListener('click', () => onAction(key));
  });

  function show(node, visible) {
    if (node) node.hidden = !visible;
  }

  function setMode(mode) {
    doc.body.dataset.mode = mode;
    show(nodes['title-screen'], mode === 'title');
    show(nodes.dialogue, mode === 'dialogue');
    show(nodes.panel, mode === 'panel');
  }

  function renderTitle(game) {
    if (!nodes['title-stats']) return;
    nodes['title-stats'].textContent = game.stats.releases
      ? `${game.stats.releases} release, ${game.stats.tracks} brani`
      : 'catalogo in caricamento';
  }

  function renderDialogue(event) {
    const speaker = event.speaker || '';
    if (nodes['dialogue-speaker']) {
      nodes['dialogue-speaker'].textContent = speaker;
      nodes['dialogue-speaker'].hidden = !speaker;
    }
    if (nodes['dialogue-text']) {
      nodes['dialogue-text'].replaceChildren(
        ...(event.page || []).map((line) => el('p', null, line)),
      );
    }
    if (nodes['dialogue-page']) {
      const index = Number.isInteger(event.index) ? event.index : 0;
      nodes['dialogue-page'].textContent = event.pages > 1 ? `${index + 1}/${event.pages}` : '';
    }
  }

  function actionButton(key, label, extraClass) {
    const button = el('button', `key ${extraClass || ''}`.trim(), label);
    button.type = 'button';
    button.dataset.key = key;
    button.addEventListener('click', () => onAction(key));
    return button;
  }

  function renderDoorPanel(game, panel) {
    const release = panel.release;
    const total = releaseTotal(release);

    nodes['panel-kicker'].textContent = `PORTA ${panel.door}`;
    nodes['panel-title'].textContent = release.title;

    const meta = [
      release.artist || '',
      release.year ? String(release.year) : '',
      `${release.tracks.length} brani`,
      total > 0 ? formatTotal(total) : '',
    ].filter(Boolean);
    nodes['panel-meta'].textContent = meta.join(' · ');

    const list = el('ol', 'tracks');
    release.tracks.forEach((track, index) => {
      const item = el('li');
      item.append(el('span', 'n', String(index + 1).padStart(2, '0')));
      item.append(el('span', 't', track.title));
      item.append(el('span', 'd', track.duration != null ? formatTime(track.duration) : ''));
      list.append(item);
    });
    nodes['panel-body'].replaceChildren(list);

    const stream = release.tracks[0]?.stream || release.stream;
    const actions = [actionButton('a', 'Ascolta', 'primary'), actionButton('b', 'Chiudi')];
    if (!stream) {
      actions[0].disabled = true;
      actions[0].title = 'il catalogo non ha ancora gli URL degli stream';
    }
    const link = el('a', 'key link', 'Apri sul sito');
    link.href = panel.pageUrl || releasePageUrl(game.catalog, release.permalink);
    link.target = '_blank';
    link.rel = 'noopener';
    actions.splice(1, 0, link);
    nodes['panel-actions'].replaceChildren(...actions);
  }

  function renderJukeboxPanel(panel) {
    const track = panel.queue[panel.index];
    nodes['panel-kicker'].textContent = 'JUKEBOX';
    nodes['panel-title'].textContent = track ? track.title : 'nessuna traccia';
    nodes['panel-meta'].textContent = track
      ? `${track.releaseTitle} · ${panel.index + 1}/${panel.queue.length}${track.duration != null ? ` · ${formatTime(track.duration)}` : ''}`
      : '';

    const body = el('div', 'jukebox');
    body.append(el('p', 'hint', 'Invio o frecce per cambiare brano. Ogni brano e\' il primo di una release.'));
    nodes['panel-body'].replaceChildren(body);

    const actions = [
      actionButton('left', 'Precedente'),
      actionButton('a', 'Ascolta', 'primary'),
      actionButton('start', 'Prossimo'),
      actionButton('b', 'Chiudi'),
    ];
    if (!track?.stream) {
      actions[1].disabled = true;
      actions[1].title = 'il catalogo non ha ancora gli URL degli stream';
    }
    nodes['panel-actions'].replaceChildren(...actions);
  }

  const api = {
    setMode,
    setStatus(text) {
      if (nodes.status) nodes.status.textContent = text;
    },
    setNowPlaying(text) {
      if (!nodes['now-playing']) return;
      nodes['now-playing'].textContent = text;
      nodes['now-playing'].hidden = !text;
    },
    syncHud(game) {
      if (nodes['hud-label']) nodes['hud-label'].textContent = game.label || '';
      if (nodes['hud-seen']) {
        nodes['hud-seen'].textContent = game.seen.size ? `${game.seen.size}/4` : '';
      }
      renderTitle(game);
    },
    apply(game, events) {
      events.forEach((event) => {
        if (event.type === 'mode') setMode(event.mode);
        else if (event.type === 'dialogue') {
          setMode('dialogue');
          renderDialogue(event);
        } else if (event.type === 'dialogue-close') show(nodes.dialogue, false);
        else if (event.type === 'panel') {
          setMode('panel');
          if (event.panel.kind === 'door') renderDoorPanel(game, event.panel);
          else renderJukeboxPanel(event.panel);
        } else if (event.type === 'panel-close') show(nodes.panel, false);
        else if (event.type === 'toast') {
          if (nodes.toast) {
            nodes.toast.textContent = event.text || '';
            nodes.toast.hidden = !event.text;
          }
        } else if (event.type === 'play') {
          api.setNowPlaying(`In ascolto: ${event.title || ''}`.trim());
        } else if (event.type === 'play-missing') {
          api.setNowPlaying('');
        }
      });
      api.syncHud(game);
      if (game.mode !== 'panel' && game.mode !== 'dialogue') setMode(game.mode);
    },
    stop: onStop,
  };

  return api;
}
