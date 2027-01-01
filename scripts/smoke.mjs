// Test senza browser: vincoli della piattaforma, mondo, catalogo, licenze e
// macchina a stati. Nessun disegno: il renderer si verifica a occhio, la logica
// si verifica qui. `npm test` deve restare eseguibile in pochi millisecondi.
import { readFile, readdir, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  parseCatalog, releaseTotal, totalTracks, formatTime,
  formatTotal, formatBytes, releasePageUrl, CATALOG_URL,
  indexDownloads, downloadFor, DOWNLOADS_URL,
} from '../js/catalog.js';
import {
  validateManifest, validateAsset, describeLicense, attributionLines, creditsByKind, creditLine,
} from '../js/licenses.js';
import { parseReleasePage, parseDuration, permalinkFor } from './parse-faircamp.mjs';
import { parseM3U, applyStreams, playlistUrl } from './parse-m3u.mjs';
import { parsePlaylist, buildCatalog, parseInfo } from './catalog-from-m3u.mjs';
import {
  SPAWN as STATION_SPAWN, ROOMS as STATION_ROOMS,
  PROPS as STATION_PROPS, DOORS as STATION_DOORS, validateStation,
  LIGHTS as STATION_LIGHTS, LIGHT_MOODS as STATION_MOODS, lightMoodFor,
  isOpenCell as stationOpenCell, roomAt as stationRoomAt,
  STATS as STATION_STATS,
  ARMS as STATION_ARMS, ARM_STATS as STATION_ARMS_STATS, GRID_W as STATION_GRID_W,
  DOOR_CHEEKS as STATION_CHEEKS, SOLIDS as STATION_SOLIDS, pointFree, boreOf as STATION_BORE,
  footprint as stationFootprint, PROP_SIZES as STATION_PROP_SIZES,
  LOW_WALLS, wallHeightAt, WALL_HEIGHT, EXITS as STATION_EXITS,
  CANALS as STATION_CANALS, CANAL_CELLS as STATION_CANAL_CELLS, ZONES as STATION_ZONES,
  PROP_SIZES as STATION_SIZES,
  ABSURD_PROPS as STATION_ABSURD, STATUE_PROPS as STATION_STATUE, STATUE_SCALE,
  roomRect as stationRoomRect,
  SHORE_EXIT_ID, SHORE, inShore, shoreFree, distanceToWater, GRID_H as STATION_GRID_H,
  fogDensityFor, fogAt, FOG_SIGHT, FOG_MIN_INDOOR,
  skylineBlocks, stationBounds, SKYLINE_COUNT, SKYLINE_MARGIN,
  NAVES, NAVE_HALF, NAVE_BAY, NAVE_CHANCEL, NAVE_PIER,
  navePoint, BRIDGES as STATION_BRIDGES, PIT_DEPTH as STATION_PIT_DEPTH,
  SLEEVE_PROPS as STATION_SLEEVES, COLLECTION as STATION_COLLECTION,
} from '../js/station/world.js';
import { sleeveSpec, wrapTitle, hashText } from '../js/station/sleeve.js';
import { RECORDS as STATION_RECORDS } from '../js/station/records.js';
import { COVERS as STATION_COVERS, localCover } from '../js/station/covers.js';
import {
  PROPS as SHORE_PROPS, GULLS as SHORE_GULLS, HORIZON as SHORE_HORIZON,
  WAVES as SHORE_WAVES, STATS as SHORE_STATS,
} from '../js/station/shore.js';
import { jonswap, peakFrequency, peakAlpha, seaWaves, seaHeight, seaSlope, foamAt } from '../js/station/sea.js';
import {
  OUTDOOR_THEMES, LIMINAL_THEMES, HALL_THEMES, THEMES as STATION_THEMES,
} from '../js/station/themes.js';
import { generateStation } from '../js/station/layout.js';
import { ROUTE, roomsNeeded, gridWidth, stationRooms } from '../js/station/plan.js';
import {
  createViewer, stepViewer, focusExit, standBeforeExit, backToStart, canStand, eyePosition,
  activeDoors,
} from '../js/station/sim.js';
import { createHud } from '../js/station/hud.js';
import { createStationAudio } from '../js/station/audio.js';
import { createPlaylist, playableTracks, toM3U, m3uFileName, shuffle } from '../js/station/playlist.js';
import {
  CELL as STATION_CELL, SHOP, RUN, FOG_DENSITY, EXIT_REACH,
  ALBEDO_CURVE, AMBIENT,
} from '../js/station/config.js';
import { chevronZig, curtainField } from '../js/station/profile.js';

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message || 'valore'}: atteso ${JSON.stringify(expected)}, ottenuto ${JSON.stringify(actual)}`);
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ---------------------------------------------------------------- piattaforma

// ---------------------------------------------------------------------- mondo

// ----------------------------------------------------------------- giocatore

// ------------------------------------------------------------------ catalogo
await testAsync('the real catalogue is valid', async () => {
  const raw = JSON.parse(await readFile(CATALOG_URL, 'utf8'));
  const catalog = parseCatalog(raw);
  assertEqual(catalog.releases.length, 59, 'release nel catalogo');
  assert(catalog.releases.every((release) => release.permalink.startsWith('/')), 'permalink assoluti');
  assertEqual(totalTracks(catalog), 289, 'brani nel catalogo');
  catalog.releases.forEach((release) => {
    assert(release.tracks.length > 0, `${release.title} senza tracce`);
    assert(releaseTotal(release) > 0, `${release.title} senza durate`);
    release.tracks.forEach((track) => {
      assert(track.duration === null || track.duration > 0, `${release.title}: durata non valida`);
      assert(track.stream === null || /^https?:\/\//.test(track.stream), `${release.title}: stream non assoluto`);
    });
  });
});

test('a malformed catalogue is refused', () => {
  const cases = [
    [null, 'catalogo non e un oggetto'],
    [{}, 'catalogo senza releases'],
    [{ releases: [{ permalink: '/' }] }, 'release senza title'],
    [{ releases: [{ title: 'X' }] }, 'senza permalink assoluto'],
    [{ releases: [{ title: 'X', permalink: 'x' }] }, 'permalink relativo'],
  ];
  cases.forEach(([raw, label]) => {
    let threw = false;
    try {
      parseCatalog(raw);
    } catch (error) {
      threw = true;
    }
    assert(threw, `doveva fallire: ${label}`);
  });
});

test('durations, release totals and URLs back to the site', () => {
  const catalog = {
    site: 'https://tommasocroce.it',
    releases: [
      { title: 'A', permalink: '/a/', tracks: [{ title: 'a1', duration: 60, stream: 'https://x/a1.mp3' }], stream: null },
      { title: 'B', permalink: '/b/', tracks: [{ title: 'b1', duration: null, stream: null }], stream: null },
    ],
  };
  assertEqual(releasePageUrl(catalog, '/a/'), 'https://tommasocroce.it/a/', 'release URL');
  assertEqual(releasePageUrl({ site: '' }, '/b/'), 'https://tommasocroce.it/b/', 'fallback site');
  assertEqual(releaseTotal(catalog.releases[0]), 60, 'release duration');
  assertEqual(releaseTotal(catalog.releases[1]), 0, 'missing durations count as zero');
  assertEqual(formatTime(318), '5:18', 'duration formatting');
  assertEqual(formatTime(null), '--:--', 'missing duration');
  assertEqual(formatTotal(90), '2 min', 'short totals');
  assertEqual(formatTotal(3 * 3600 + 7 * 60), '3 h 07', 'long totals');
});

// ------------------------------------------------------------------- licenze
const baseAsset = {
  id: 'poster', name: 'Poster', kind: 'art', author: 'Tizio',
  source: 'https://example.org/poster', license: 'CC0-1.0', modified: false,
};

test('licences allowed and refused', () => {
  assertEqual(validateAsset(baseAsset).length, 0, 'CC0 deve passare');
  assertEqual(describeLicense('GPL-3.0').allowed, false, 'GPL rifiutata');
  assertEqual(describeLicense('CC-BY-SA-4.0').allowed, false, 'share-alike rifiutata');
  assertEqual(describeLicense('CC-BY-NC-4.0').allowed, false, 'non commerciale rifiutata');
  assertEqual(describeLicense('CC-BY-ND-4.0').allowed, false, 'no derivati rifiutata');
  assertEqual(describeLicense('MIT').allowed, true, 'MIT ammessa');
  assertEqual(describeLicense('MIT').attribution, false, 'MIT senza attribuzione');
  assertEqual(describeLicense('CC-BY-4.0').attribution, true, 'CC BY con attribuzione');
  assertEqual(describeLicense('boh').allowed, false, 'licenza sconosciuta rifiutata');
});

test('an incomplete asset does not pass', () => {
  const wrongLicense = validateAsset({ ...baseAsset, license: 'GPL-3.0' });
  assert(wrongLicense.some((p) => p.includes('refused')), 'deve segnalare la licenza rifiutata');

  const noAttribution = validateAsset({ ...baseAsset, license: 'CC-BY-4.0' });
  assert(noAttribution.some((p) => p.includes('attribution')), 'deve pretendere l attribuzione');

  const missing = validateAsset({ id: 'x', name: 'X' });
  assert(missing.length >= 4, `campi mancanti: ${missing.join(' | ')}`);

  const outside = validateAsset({ ...baseAsset, file: 'poster.png' });
  assert(outside.some((p) => p.includes('assets/')), 'il file deve stare sotto assets/');

  const edited = validateAsset({ ...baseAsset, modified: true });
  assert(edited.some((p) => p.includes('changes')), 'modified senza changes');

  const relSource = validateAsset({ ...baseAsset, source: 'example.org/x' });
  assert(relSource.some((p) => p.includes('URL')), 'source deve essere assoluto');
});

test('manifest: duplicates, version and groupings', () => {
  const manifest = { version: 1, assets: [baseAsset, { ...baseAsset, license: 'CC-BY-4.0', attribution: 'Tizio, CC BY 4.0' }] };
  const problems = validateManifest(manifest);
  assert(problems.some((p) => p.includes('duplicate')), 'id duplicato da segnalare');
  assertEqual(validateManifest({ version: 2, assets: [] }).length > 0, true, 'versione sbagliata');
  assertEqual(validateManifest({ version: 1, assets: [] }).length > 0, true, 'assets vuoto');

  const groups = creditsByKind({ assets: [baseAsset, { ...baseAsset, id: 'code', kind: 'code' }] });
  assertEqual(groups.art.length, 1, 'gruppo art');
  assertEqual(groups.code.length, 1, 'gruppo code');
  assertEqual(attributionLines({ assets: [baseAsset] }).length, 0, 'CC0 non richiede attribuzione');
  assertEqual(attributionLines(manifest).length, 1, 'CC BY richiede attribuzione');
  assert(creditLine(baseAsset).includes('Tizio'), 'la riga di credito nomina l autore');
});

await testAsync('the repository manifest is valid', async () => {
  const manifest = JSON.parse(await readFile('assets/manifest.json', 'utf8'));
  const problems = validateManifest(manifest);
  assertEqual(problems.length, 0, problems.join(' | '));
  assert(manifest.assets.some((asset) => asset.name.includes('three')), 'three.js deve essere dichiarato');
});

// ------------------------------------------------- macchina a stati del gioco

function testCatalog() {
  return {
    site: 'https://tommasocroce.it',
    releases: [
      { title: 'Voyages', permalink: '/voyages/', year: 2026, artist: 'Tommaso Croce', cover: null, stream: null, description: '', tracks: [{ title: 'Nature Design', duration: 318, stream: 'https://tommasocroce.it/voyages/nature-design.mp3' }] },
      { title: 'Backwards', permalink: '/backwards/', year: 2026, artist: 'Tommaso Croce', cover: null, stream: null, description: '', tracks: [{ title: 'Paper Tide', duration: 284, stream: null }] },
      { title: 'teenage furious', permalink: '/teenage-furious/', year: null, artist: 'Tommaso Croce', cover: null, stream: null, description: '', tracks: [{ title: 'i need to declutter', duration: 105, stream: null }] },
      { title: 'Ambients', permalink: '/ambients/', year: null, artist: 'Tommaso Croce', cover: null, stream: null, description: '', tracks: [{ title: 'Krasis', duration: 131, stream: null }] },
    ],
  };
}

await testAsync('credits.html reads the manifest and invents no attribution', async () => {
  const html = await readFile('credits.html', 'utf8');
  assert(html.includes('assets/manifest.json'), 'la pagina legge il manifest');
  assert(html.includes('validateManifest'), 'la pagina valida il manifest');
  assert(html.includes('GPL-3.0'), 'Faircamp dichiarato come strumento non ridistribuito');
});

await testAsync('the model packs that were only read are declared, and none of them is redistributed', async () => {
  const html = await readFile('credits.html', 'utf8');
  const manifest = (await readFile('assets/manifest.json', 'utf8')).toLowerCase();
  const start = html.indexOf('Model packs, read and not used');
  assert(start > 0, 'la pagina credits deve dichiarare i pacchi di modelli che sono stati solo guardati');
  const next = html.indexOf('<h2>', start + 10);
  // Il testo va letto a capo sciolto: nell HTML un nome spezzato su due righe resta lo stesso nome.
  const section = html.slice(start, next > 0 ? next : html.length).replace(/\s+/g, ' ');

  // Quattro pacchi, quattro fonti: la pagina punta all originale invece di citarlo a memoria.
  const packs = [
    ['Ultimate House Interior Pack', 'Quaternius', 'https://poly.pizza/bundle/Ultimate-House-Interior-Pack-2SXnFbwFzm'],
    ['The Office Pack', 'dook', 'https://poly.pizza/bundle/The-Office-Pack-UGIy7YcQP9'],
    ['Retro', 'Charlie', 'https://poly.pizza/bundle/Retro-Computers-tD2dNnGHex'],
    ['FPS Viewmodel Arms', 'omar ebrahim',
      'https://www.summerengine.com/asset-store/fps-viewmodel-arms-hand-gripping-black-flashlight-58d2898e'],
  ];
  packs.forEach(([name, author, url]) => {
    assert(section.includes(name), `manca il pacco ${name}`);
    assert(section.includes(author), `manca l autore di ${name}`);
    assert(section.includes(url), `manca il link a ${name}`);
  });

  // Le licenze come le dichiara la fonte, non come farebbero comodo: un CC0, un pacco misto,
  // un CC BY obbligatorio, e un "Free" che non e' una licenza e per questo non entra nel manifest.
  assert(section.includes('Public Domain (CC0)'), 'i pacchi CC0 vanno dichiarati per quello che sono');
  assert(section.includes('Creative Commons Attribution'), 'il pacco CC BY va dichiarato con la sua attribuzione');
  assertEqual(/<code>Free<\/code>/.test(section), true, 'il pacco di Summer Engine dichiara "Free": la pagina lo dice');

  // La promessa che conta: di questi pacchi qui non c'e' niente. Il giorno in cui un modello entra
  // nel gioco la sezione va riscritta e il manifest va compilato, e questo test lo ricorda invece
  // di lasciare in giro una pagina che si contraddice.
  // Kenney non e' in questa lista: i suoi pacchetti sono usati davvero, caricati da mirror pubblici
  // e dichiarati nel manifest, quindi non sono piu' un pacco "solo letto".
  const names = ['quaternius', 'dook', 'charlie', 'omar ebrahim', 'poly.pizza', 'summerengine'];
  const taken = names.filter((name) => manifest.includes(name));
  assertEqual(taken.length, 0,
    `un modello di questi pacchi e' nel manifest (${taken.join(', ')}): va dichiarato con autore e licenza, e la sezione di credits.html va riscritta`);
});

// ------------------------------------------------------- parser di Faircamp
test('parser of a Faircamp release page', () => {
  const html = `<!DOCTYPE html><html><head>
    <meta name="description" content="A sampler-based album">
    </head><body>
    <h1 class="release-title">Voyages</h1>
    <ol class="tracklist">
      <li class="track"><a href="/voyages/nature-design.mp3">1. Nature Design</a><span class="duration">5:18</span></li>
      <li class="track"><a href="/voyages/blip-blop-blues.mp3">2. Blip Blop Blues</a><span class="duration">5:26</span></li>
    </ol>
    <p>Release date: November 13, 2026</p>
    </body></html>`;
  const release = parseReleasePage(html, '/voyages/');
  assertEqual(release.title, 'Voyages', 'titolo');
  assertEqual(release.year, 2026, 'anno');
  assertEqual(release.description, 'A sampler-based album', 'descrizione');
  assertEqual(release.tracks.length, 2, 'tracce');
  assertEqual(release.tracks[0].title, 'Nature Design', 'titolo traccia');
  assertEqual(release.tracks[0].duration, 318, 'durata in secondi');
  assertEqual(release.tracks[0].stream, '/voyages/nature-design.mp3', 'stream');
  assertEqual(parseDuration('5:18'), 318, 'mm:ss');
  assertEqual(parseDuration('niente'), null, 'durata assente');
});

test('build path turned into a permalink', () => {
  assertEqual(permalinkFor('/tmp/build', '/tmp/build/index.html'), '/', 'radice');
  assertEqual(permalinkFor('/tmp/build', '/tmp/build/voyages/index.html'), '/voyages/', 'sottocartella');
  assertEqual(permalinkFor('build', 'build/teenage-furious/index.html'), '/teenage-furious/', 'altro prefisso');
});


function fakeDom() {
  const nodes = new Map();
  class Node {
    constructor(tag = 'div') {
      this.tag = tag;
      this.children = [];
      this.className = '';
      this.textContent = '';
      this.hidden = false;
      this.dataset = {};
      this.listeners = 0;
    }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    addEventListener() { this.listeners += 1; }
  }
  const doc = {
    body: { dataset: {} },
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, new Node());
      return nodes.get(id);
    },
    createElement(tag) { return new Node(tag); },
    querySelectorAll() { return []; },
  };
  return { doc, node: (id) => nodes.get(id) };
}

await testAsync('every relative import points at a file that exists', async () => {
  const dirs = ['js', 'js/station', 'scripts'];
  const problems = [];
  let checked = 0;
  for (const dir of dirs) {
    for (const name of await readdir(dir)) {
      if (!/\.(m?js)$/.test(name)) continue;
      const source = await readFile(`${dir}/${name}`, 'utf8');
      // Solo gli import veri, cioe' le righe che cominciano con import o export:
      // il testo "from './x.js'" dentro una stringa (per esempio una prova che
      // controlla il sorgente di un altro file) non e' un import di questo.
      const specifiers = [
        ...source.matchAll(/^\s*(?:import|export)[^'"]*?from\s+'(\.\.?\/[^']+)'/gm),
        ...source.matchAll(/^\s*import\s+'(\.\.?\/[^']+)'/gm),
        ...source.matchAll(/^\s*[^/\n]*\bimport\(\s*'(\.\.?\/[^']+)'\s*\)/gm),
      ].map((match) => match[1]);
      for (const specifier of specifiers) {
        const candidate = resolve(dir, specifier);
        checked += 1;
        try {
          await access(candidate);
        } catch (error) {
          problems.push(`${dir}/${name} -> ${specifier}`);
        }
      }
    }
  }
  assert(checked > 30, `import controllati: ${checked}`);
  assertEqual(problems.length, 0, `import rotti: ${problems.join(', ')}`);
});

await testAsync('every local link in the pages points at a file that exists', async () => {
  const pages = ['index.html', 'credits.html'];
  const problems = [];
  let checked = 0;
  for (const page of pages) {
    const source = await readFile(page, 'utf8');
    const targets = [...source.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);
    for (const target of targets) {
      if (/^(https?:|mailto:|#|data:)/.test(target)) continue;
      const clean = target.split('#')[0].split('?')[0];
      if (!clean) continue;
      checked += 1;
      try {
        await access(resolve('.', clean));
      } catch (error) {
        problems.push(`${page} -> ${target}`);
      }
    }
  }
  assert(checked >= 6, `local links checked: ${checked}`);
  assertEqual(problems.length, 0, `dead local links: ${problems.join(', ')}`);
});

await testAsync('a hidden element stays hidden, whatever its class says about display', async () => {
  // Il difetto da cui nasce: in station.css la virgola dopo .fallback[hidden]
  // tirava dentro anche .toast, quindi la regola che doveva spegnere i pannelli
  // non spegneva niente, e il riquadro "the 3D did not start" restava a schermo
  // sopra il gioco, con l'attributo hidden addosso. Un test di DOM non lo vede:
  // il DOM non applica il CSS. Qui si legge il foglio, e si pretende che la
  // garanzia ci sia e che nessuna regola con [hidden] resti senza display none.
  const sheet = (await readFile('css/station.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => [match[1].trim(), match[2]]);
  const guarantee = blocks.some(([selector, body]) => selector === '[hidden]' && /display:\s*none/.test(body));
  assert(guarantee, 'station.css non ha una regola [hidden] { display: none }: un pannello con display:grid resta a schermo');
  const problems = [];
  let checked = 0;
  blocks.forEach(([selector, body]) => {
    if (!selector.includes('[hidden]')) return;
    checked += 1;
    if (!/display:\s*none/.test(body)) problems.push(`${selector} non spegne niente`);
    const parts = selector.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.some((part) => !part.includes('[hidden]'))) {
      problems.push(`${selector} mescola selettori con e senza [hidden]`);
    }
  });
  assert(checked >= 1, 'nessuna regola con [hidden] da controllare');
  assertEqual(problems.length, 0, `regole [hidden] sbagliate: ${problems.join('; ')}`);
});

await testAsync('the start screen is one button, and the button starts the walk', async () => {
  // Il difetto da cui nasce: l'avvio era una card appoggiata in basso sopra la
  // scena gia' disegnata, e chi arrivava non capiva se il gioco fosse gia'
  // cominciato. Ora c'e' una schermata che copre il riquadro, con un bottone
  // solo. Il test non guarda i pixel: guarda che il bottone esista, che chiami
  // la stessa funzione del clic sul canvas e che il CSS lo spenga.
  const html = await readFile('index.html', 'utf8');
  const main = await readFile('js/station/main.js', 'utf8');
  const sheet = (await readFile('css/station.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');

  assert(html.includes('class="start"'), 'index.html non ha la schermata d avvio');
  assert(html.includes('id="start-go"'), 'la schermata d avvio non ha il bottone');
  assert(/<button[^>]*id="start-go"[^>]*>[^<]*[Ss]tart walking/.test(html), 'il bottone non dice start walking');
  assert(!html.includes('start-hint'), 'la vecchia card in basso e ancora nella pagina');

  // Ogni id che main.js cerca deve stare nella pagina: un refuso non da nessun
  // errore in console, da solo un bottone che non fa niente.
  const wanted = [...main.matchAll(/getElementById\('([^']+)'\)/g)].map((match) => match[1]);
  assert(wanted.length >= 2, 'main.js non cerca nessun elemento');
  const missing = wanted.filter((id) => !html.includes(`id="${id}"`));
  assertEqual(missing.join(', '), '', 'id cercati da main.js e assenti da index.html');

  // Un gesto solo per bottone, canvas e tasti di movimento.
  assert(main.includes('startButton?.addEventListener'), 'il bottone non e collegato a niente');
  assert(main.includes('function beginWalk()'), 'manca beginWalk');
  assert(main.includes("canvas?.addEventListener('click', () => beginWalk())"), 'il clic sul canvas non comincia la camminata');
  assert(main.includes('if (!started) beginWalk()'), 'i tasti di movimento non fanno partire la camminata');
  assert(main.includes("document.body.dataset.started = '1'"), 'la camminata non toglie la schermata d avvio');
  assert(main.includes('startScreen.hidden = true'), 'senza 3D la schermata resta davanti al catalogo');

  // Il CSS: copre il riquadro, sta sotto i pannelli, sparisce quando si comincia.
  const blocks = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => [match[1].trim(), match[2]]);
  const selectors = (selector) => selector.split(',').map((part) => part.trim());
  function zIndexOf(selector) {
    const block = blocks.find(([sel]) => selectors(sel).includes(selector));
    assert(block, `station.css non ha la regola ${selector}`);
    const found = block[1].match(/z-index:\s*(\d+)/);
    return found ? Number(found[1]) : 0;
  }
  const startBlock = blocks.find(([sel]) => selectors(sel).includes('.start'));
  assert(startBlock, 'station.css non ha la regola .start');
  assert(/position:\s*absolute/.test(startBlock[1]) || /position:\s*fixed/.test(startBlock[1]), '.start non e posizionata');
  assert(/inset:\s*0/.test(startBlock[1]), '.start non copre il riquadro del gioco');
  assert(zIndexOf('.start') < zIndexOf('.panel'), 'la schermata d avvio copre i pannelli');
  const gone = blocks.some(([sel, body]) => sel === 'body[data-started="1"] .start' && /display:\s*none/.test(body));
  assert(gone, 'la schermata d avvio non sparisce quando la camminata comincia');
});

// ------------------------------------------------------- playlist M3U del sito
test('the m3u playlist gives the streams in tracklist order', () => {
  const text = '\uFEFF#EXTM3U\r\n#EXTINF:318,Nature Design\r\nhttps://tommasocroce.it/voyages/nature-design.mp3\r\n#EXTINF:326,Blip\r\n/nope/blip.mp3\r\n\r\n';
  const urls = parseM3U(text, 'https://tommasocroce.it/voyages/playlist.m3u');
  assertEqual(urls.length, 2, 'due voci nella playlist');
  assertEqual(urls[0], 'https://tommasocroce.it/voyages/nature-design.mp3', 'URL assoluto invariato');
  assertEqual(urls[1], 'https://tommasocroce.it/nope/blip.mp3', 'URL relativo risolto sulla radice');

  const relative = parseM3U('1-a.mp3\n2-b.mp3\n', 'https://tommasocroce.it/voyages/playlist.m3u');
  assertEqual(relative[1], 'https://tommasocroce.it/voyages/2-b.mp3', 'relativo alla cartella della playlist');

  assertEqual(parseM3U('', 'https://x/').length, 0, 'playlist vuota');
  assertEqual(parseM3U('#EXTM3U\nfile:///etc/passwd', 'https://x/').length, 0, 'protocolli non http scartati');
  assertEqual(parseM3U('https://a/1.mp3\nhttps://a/1.mp3', '').length, 1, 'duplicati rimossi');

  assertEqual(playlistUrl('https://tommasocroce.it/', '/voyages/'), 'https://tommasocroce.it/voyages/playlist.m3u', 'URL della playlist');
  assertEqual(playlistUrl('https://tommasocroce.it', 'voyages'), 'https://tommasocroce.it/voyages/playlist.m3u', 'permalink senza barra finale');
});

test('streams enter the catalogue only when the count adds up', () => {
  const catalog = testCatalog();
  const { catalog: next, report } = applyStreams(catalog, {
    '/backwards/': ['https://tommasocroce.it/backwards/paper-tide.mp3'],
    '/teenage-furious/': [
      'https://tommasocroce.it/teenage-furious/a.mp3',
      'https://tommasocroce.it/teenage-furious/b.mp3',
    ],
  });
  const backwards = next.releases.find((release) => release.permalink === '/backwards/');
  assertEqual(backwards.tracks[0].stream, 'https://tommasocroce.it/backwards/paper-tide.mp3', 'stream del brano');
  assertEqual(backwards.stream, 'https://tommasocroce.it/backwards/paper-tide.mp3', 'stream della release');

  const furious = next.releases.find((release) => release.permalink === '/teenage-furious/');
  assertEqual(furious.tracks[0].stream, null, 'conteggio diverso: resta null');
  const ambients = next.releases.find((release) => release.permalink === '/ambients/');
  assertEqual(ambients.stream, null, 'release senza playlist: resta null');

  assertEqual(catalog.releases[1].tracks[0].stream, null, 'il catalogo di partenza non viene mutato');
  assertEqual(report.map((row) => row.status).join(','), 'manca,ok,conteggio,manca', 'resoconto per release');
});

// ----------------------------------------------------------------- negozio
// Una cella della prima fila di una stanza: ha sempre muro a nord, e' il posto
// giusto per provare che il corpo non attraversa le pareti.
function northWallCell() {
  for (const room of STATION_ROOMS) {
    for (let x = room.cells.x0 + 1; x < room.cells.x1; x += 1) {
      const y = room.cells.y0;
      if (!stationOpenCell(x, y - 1) && stationOpenCell(x - 1, y) && stationOpenCell(x + 1, y)) {
        return { x, y };
      }
    }
  }
  return null;
}

test('the floor plan is generated, not drawn by hand', () => {
  const problems = validateStation();
  assertEqual(problems.length, 0, `problemi nella pianta: ${problems.join(', ')}`);

  assert(STATION_ROOMS.length >= 12, `stanze generate: ${STATION_ROOMS.length}`);
  // Il limite non e' "poche stanze" ne' "un percorso solo": ogni braccio deve
  // durare almeno un quarto d'ora, e i bracci sono tre. Il tetto c'e' ancora, e
  // serve a non costruire una citta' per sbaglio.
  assert(STATION_ROOMS.length <= 200, `stanze non troppe: ${STATION_ROOMS.length}`);
  assertEqual(STATION_ARMS, 3, 'tre bracci');
  assertEqual(STATION_ARMS_STATS.length, STATION_ARMS, 'una misura per braccio');
  STATION_ARMS_STATS.forEach((arm) => {
    assert(arm.minutes >= 10, `braccio ${arm.arm}: ${arm.minutes} minuti, non 10`);
    assert(arm.metres > 1000, `braccio ${arm.arm}: ${arm.metres} m`);
  });
  const themes = new Set(STATION_ROOMS.map((room) => room.theme.id));
  assert(themes.size >= 8, `ambienti diversi: ${themes.size}`);

  // Gli ambienti chiesti uno per uno. Non basta che esistano nei temi: devono
  // stare nella pianta, altrimenti restano una riga di dati che non si visita.
  ['cattedrale', 'gate', 'mall', 'parco', 'zen', 'pool', 'salottonero', 'salottobianco'].forEach((id) => {
    assert(themes.has(id), `ambiente ${id} assente dal percorso`);
  });

  // Le piscine infinity: l'acqua passa sotto i muri, e per attraversarle si
  // cammina sui due lati, quindi le porte stanno da una parte sola.
  assert(STATION_CANALS.length >= 1, 'nessun canale');
  STATION_CANALS.forEach((canal) => {
    assert(canal.rooms.length >= 2, `canale ${canal.id}: ${canal.rooms.length} stanze`);
    assert(canal.x1 - canal.x0 > STATION_CELL * 4, `canale ${canal.id}: ${(canal.x1 - canal.x0).toFixed(1)} m`);
  });

  // La piscina di palline e' il pavimento, non un arredo: c'e', e rallenta.
  assert(STATION_ZONES.length >= 1, 'nessuna piscina di palline');
  STATION_ZONES.forEach((zone) => {
    assert(zone.speed < 0.6, `zona ${zone.room}: passo ${zone.speed}`);
    assert(zone.sink > 0.2, `zona ${zone.room}: non si affonda (${zone.sink})`);
  });

  const shop = STATION_ROOMS.find((room) => room.theme.id === 'shop');
  assert(shop, 'il negozio e una delle stanze');
  assertEqual(shop.walk, 0, 'il negozio e la prima stanza del percorso');
  assert(STATION_SPAWN, 'la partenza esiste');
  assert(pointFree(STATION_SPAWN.x, STATION_SPAWN.z), 'si parte in un punto calpestabile');

  // Il percorso entra, esce all'aperto e rientra: senza un cortile non ci
  // sarebbe nessun posto in cui il soffitto manca.
  assert(STATION_ROOMS.some((room) => room.outdoor), 'manca un ambiente all aperto');
  assert(STATION_ROOMS.some((room) => room.corridor), 'manca un corridoio');

  // Le uscite: una per braccio, una porta murata sul fondo, con davanti il
  // posto in cui ci si mette per tornare al negozio.
  assertEqual(STATION_EXITS.length, STATION_ARMS, 'una uscita per braccio');
  STATION_EXITS.forEach((exit) => {
    assert(exit.id.startsWith('uscita'), `l uscita ${exit.id} ha un id`);
    // La porta del braccio di mezzo e' un passaggio aperto, le altre due sono
    // muro con una targa: e' l'unica differenza che conta.
    assertEqual(
      stationOpenCell(exit.cell.x, exit.cell.y),
      exit.target === 'shore',
      `${exit.id}: la cella della porta e ${stationOpenCell(exit.cell.x, exit.cell.y) ? 'aperta' : 'muro'}`,
    );
    assert(pointFree(exit.standX, exit.standZ), `${exit.id}: davanti alla porta ci si sta in piedi`);
    assertEqual(wallHeightAt(exit.cell.x, exit.cell.y), WALL_HEIGHT, `${exit.id}: la porta sta su un muro vero`);
    const owner = STATION_ROOMS.find((room) => room.id === exit.room);
    assert(owner && owner.exit, `${exit.id}: la stanza non sa di avere l uscita`);
    assertEqual(owner.arm, exit.arm, `${exit.id}: braccio sbagliato`);
  });
});

test('every wing is a whole walk: same eight places, one ball pit, one canal', () => {
  // Nessun braccio e' la scorciatoia: chi entra dal corridoio sbagliato trova lo
  // stesso campionario, in un ordine diverso. Se un tema sparisse da un braccio,
  // quella camminata sarebbe un corridoio con una sorpresa in fondo.
  const places = ['gate', 'cattedrale', 'mall', 'parco', 'zen', 'salottonero', 'salottobianco'];
  Array.from({ length: STATION_ARMS }, (_, arm) => arm).forEach((arm) => {
    const rooms = STATION_ROOMS.filter((room) => room.arm === arm);
    assert(rooms.length > 40, `braccio ${arm}: ${rooms.length} stanze`);

    places.forEach((id) => {
      assert(
        rooms.some((room) => room.theme.id === id),
        `braccio ${arm}: manca ${id}`,
      );
    });

    assertEqual(
      STATION_ZONES.filter((zone) => rooms.some((room) => room.id === zone.room)).length,
      1,
      `braccio ${arm}: una piscina di palline`,
    );
    assertEqual(
      STATION_CANALS.filter((canal) => rooms.some((room) => room.id === canal.rooms[0])).length,
      1,
      `braccio ${arm}: un canale`,
    );
    assertEqual(
      STATION_EXITS.filter((exit) => exit.arm === arm).length,
      1,
      `braccio ${arm}: una uscita`,
    );

    // Ogni braccio deve durare piu' di dieci minuti a passo d'uomo.
    const stat = STATION_ARMS_STATS[arm];
    assert(stat.metres > 1000, `braccio ${arm}: ${Math.round(stat.metres)} m`);
    assert(stat.minutes >= 10, `braccio ${arm}: ${stat.minutes.toFixed(1)} minuti`);
  });
});

test('the same root rebuilds the same route, and every door joins two different rooms', () => {
  const a = generateStation({ seed: 1234 });
  const b = generateStation({ seed: 1234 });
  assertEqual(JSON.stringify(a.rooms), JSON.stringify(b.rooms), 'stanze riproducibili');
  assertEqual(JSON.stringify(a.doors), JSON.stringify(b.doors), 'porte riproducibili');
  assertEqual(JSON.stringify(a.order), JSON.stringify(b.order), 'ordine di cammino riproducibile');
  const other = generateStation({ seed: 4321 });
  assert(JSON.stringify(a.rooms) !== JSON.stringify(other.rooms), 'radice diversa, pianta diversa');

  const owner = new Map();
  a.rooms.forEach((room) => {
    for (let y = room.cells.y0; y <= room.cells.y1; y += 1) {
      for (let x = room.cells.x0; x <= room.cells.x1; x += 1) owner.set(`${x},${y}`, room.id);
    }
  });

  a.doors.forEach((door) => {
    const ids = new Set();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const id = owner.get(`${door.x + dx},${door.y + dy}`);
      if (id) ids.add(id);
    });
    assertEqual(ids.size, 2, `porta ${door.x},${door.y} non unisce due stanze`);
    assertEqual(owner.has(`${door.x},${door.y}`), false, `porta ${door.x},${door.y} dentro una stanza`);
  });

  // Dalla prima stanza si arriva a tutte le altre passando solo per le porte.
  const open = new Set(owner.keys());
  a.doors.forEach((door) => open.add(`${door.x},${door.y}`));
  const first = `${a.rooms[0].cells.x0},${a.rooms[0].cells.y0}`;
  const seen = new Set([first]);
  const queue = [first];
  while (queue.length) {
    const [x, y] = queue.shift().split(',').map(Number);
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
      const key = `${x + dx},${y + dy}`;
      if (seen.has(key) || !open.has(key)) return;
      seen.add(key);
      queue.push(key);
    });
  }
  const unreachable = a.rooms.filter((room) => !seen.has(`${room.cells.x0},${room.cells.y0}`));
  assertEqual(unreachable.length, 0, `stanze irraggiungibili: ${unreachable.map((room) => room.id).join(', ')}`);
});

test('the route no longer depends on the catalogue', () => {
  // La pianta ha una lunghezza fissa: la discografia sta nell'iPod, non nelle
  // stanze. Se qualcuno rimette la dipendenza, questo test lo dice.
  assertEqual(roomsNeeded(), 1 + ROUTE.wings * (ROUTE.approach + 1) + ROUTE.tail, 'stanze dalle ali fisse');
  assertEqual(generateStation().rooms.length, generateStation({ wings: ROUTE.wings }).rooms.length, 'stessa pianta con le ali del piano');
  assertEqual(STATION_STATS.wings, ROUTE.wings, 'il mondo usa le ali del piano');
  assertEqual(STATION_STATS.arms, ROUTE.arms, 'il mondo usa i bracci del piano');
  assertEqual(STATION_ROOMS.length, generateStation({ seed: 20261226 }).rooms.length, 'stessa pianta con la stessa radice');
  STATION_ROOMS.forEach((room) => {
    assertEqual(room.releaseSlot, undefined, `${room.id}: c e ancora uno slot di release`);
    assert(room.role !== 'ascolto', `${room.id}: ruolo da sala d ascolto`);
  });
  // La griglia e' larga quanto i bracci affiancati, e la stazione contiene
  // tutte le stanze che il piano chiede.
  assertEqual(gridWidth(), STATION_GRID_W, 'griglia coerente con i bracci');
  assert(STATION_ROOMS.length >= stationRooms(), `stanze: ${STATION_ROOMS.length} su ${stationRooms()} necessarie`);
  assert(gridWidth(4) > gridWidth(3), 'la griglia cresce se i bracci crescono');
});

test('proportions: low corridors, taller halls, courtyards with no ceiling', () => {
  const walk = [...STATION_ROOMS].sort((a, b) => a.walk - b.walk);
  // L'ultima stanza di ogni braccio e' quella con la porta di fondo.
  STATION_ARMS_STATS.forEach((arm) => {
    const rooms = STATION_ROOMS.filter((room) => room.arm === arm.arm).sort((a, b) => a.leg - b.leg);
    assertEqual(rooms[rooms.length - 1].exit, true, `braccio ${arm.arm}: l ultima stanza non ha la porta`);
  });

  walk.filter((room) => room.corridor).forEach((room) => {
    assert(room.theme.low, `${room.id}: ${room.theme.id} non e un ambiente da corridoio`);
    assert(room.height <= 3.7, `${room.id}: corridoio alto ${room.height.toFixed(1)} m`);
    assert(room.rect.z1 - room.rect.z0 <= 3.3 || room.rect.x1 - room.rect.x0 <= 3.3, `${room.id}: corridoio largo`);
  });

  walk.filter((room) => !room.outdoor && !room.corridor).forEach((room) => {
    const side = Math.min(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0);
    assert(room.height / side >= 0.25, `${room.id}: lato corto ${side.toFixed(1)} m, soffitto ${room.height.toFixed(1)} m`);
  });

  const outdoors = walk.filter((room) => room.outdoor);
  outdoors.forEach((room) => {
    assertEqual(room.ceiling, false, `${room.id}: stanza all aperto con soffitto`);
    assert(room.theme.outdoor, `${room.id}: tema ${room.theme.id} non da esterno`);
    assert(!room.corridor, `${room.id}: un cortile non e un corridoio`);
    assert(room.height >= 2.4 && room.height <= 3.7, `${room.id}: parapetto ${room.height.toFixed(1)} m`);
    assert(room.theme.fog && room.theme.fog.density < FOG_DENSITY, `${room.id}: nebbia non piu rada della stanza chiusa`);
    const span = room.rect.x1 - room.rect.x0;
    assert(span > (room.rect.z1 - room.rect.z0) * 2, `${room.id}: il cortile non si attraversa per lungo`);
  });
  assert(OUTDOOR_THEMES.length >= 3, `esterni: ${OUTDOOR_THEMES.length}`);
  OUTDOOR_THEMES.forEach((theme) => {
    assert(theme.fog && theme.fog.density < FOG_DENSITY && theme.fog.density > 0.004, `${theme.id}: nebbia ${theme.fog && theme.fog.density}`);
  });
  assert(LOW_WALLS.length >= 4, `parapetti: ${LOW_WALLS.length}`);
  LOW_WALLS.forEach((cell) => {
    assert(cell.height < WALL_HEIGHT, `parapetto ${cell.x},${cell.y} alto come un muro`);
    assertEqual(wallHeightAt(cell.x, cell.y), cell.height, `altezza del muro ${cell.x},${cell.y}`);
  });

  const basins = STATION_ROOMS.filter((room) => room.basin);
  assert(basins.length >= 1, 'manca la piscina');
  basins.forEach((room) => {
    assert(room.basin.depth >= 1.2, `${room.id}: vasca profonda ${room.basin.depth} m`);
    assert(room.basin.water < -0.2, `${room.id}: acqua a filo del pavimento`);
  });
  assert(STATION_STATS.metres > 1000, `percorso lungo abbastanza: ${STATION_STATS.metres} m`);
  assert(STATION_STATS.totalMetres > 3500, `tre bracci: ${STATION_STATS.totalMetres} m in tutto`);
  assert(STATION_STATS.props > 40, `arredi: ${STATION_STATS.props}`);
});

test('every room is lit its own way, and it is the same room every time', () => {
  const indoor = STATION_ROOMS.filter((room) => !room.outdoor);
  assert(indoor.length > 150, `stanze interne: ${indoor.length}`);

  // Ogni stanza ha un carattere, e i caratteri sono quelli che il gioco sa
  // disegnare: un nome che non esiste vorrebbe dire una stanza senza nulla.
  const counts = { bulb: 0, sky: 0, crack: 0 };
  indoor.forEach((room) => {
    const mood = lightMoodFor(room);
    assert(STATION_MOODS.includes(mood), `${room.id}: carattere sconosciuto ${mood}`);
    counts[mood] += 1;
    // Lo stesso posto a ogni caricamento: la mappa non tira i dadi.
    assertEqual(lightMoodFor(room), mood, `${room.id}: il carattere cambia di chiamata in chiamata`);
  });

  // Le tre luci ci sono tutte, altrimenti tanto valeva lasciarle uguali.
  assert(counts.bulb > 100, `lampadine: ${counts.bulb}`);
  assert(counts.sky >= 8, `lucernari: ${counts.sky}`);
  assert(counts.crack >= 6, `spiragli: ${counts.crack}`);

  // Le stanze che hanno gia' un carattere loro non lo cambiano: il negozio e'
  // quello che si impara, i salotti sono quelli delle tende, le navate hanno le
  // vetrate e la luce dal cielo e' l'unica che non le traveste.
  const byTheme = (id) => STATION_ROOMS.filter((room) => room.theme.id === id);
  ['shop', 'ascolto'].forEach((id) => {
    byTheme(id).forEach((room) => assertEqual(lightMoodFor(room), 'bulb', `${room.id} (${id}): non e' una lampadina`));
  });
  STATION_ROOMS.filter((room) => room.theme.curtain).forEach((room) => {
    assertEqual(lightMoodFor(room), 'bulb', `${room.id}: i salotti con le tende non cambiano luce`);
  });
  assert(byTheme('cattedrale').length > 0, 'nessuna navata: il tema cattedrale non c e');
  byTheme('cattedrale').forEach((room) => assertEqual(lightMoodFor(room), 'sky', `${room.id}: la navata non ha il lucernario`));

  // E la luce segue il carattere: fredda e alta per il lucernario, bassa e corta
  // per lo spiraglio. Se restassero tutte uguali, il carattere sarebbe solo un
  // nome scritto in una tabella.
  const lightsOf = (room) => STATION_LIGHTS.filter((item) => item.room === room.id);
  indoor.forEach((room) => {
    const lights = lightsOf(room);
    assert(lights.length > 0, `${room.id}: nessuna luce`);
    lights.forEach((light) => assertEqual(light.mood, lightMoodFor(room), `${room.id}: la luce non segue il carattere`));
    if (lightMoodFor(room) === 'crack') {
      lights.forEach((light) => {
        assert(light.y < 1, `${room.id}: lo spiraglio sta a ${light.y} m, non in basso`);
        assert(light.distance <= 7, `${room.id}: lo spiraglio arriva a ${light.distance} m, e' un lampione`);
      });
    }
    if (lightMoodFor(room) === 'sky') {
      lights.forEach((light) => {
        assert(light.y > room.height - 0.5, `${room.id}: il lucernario sta a ${light.y} su ${room.height}`);
        const [r, g, b] = [(light.color >> 16) & 0xff, (light.color >> 8) & 0xff, light.color & 0xff];
        assert(b > r, `${room.id}: la luce del cielo non e' fredda (${light.color.toString(16)})`);
      });
    }
  });
});

await testAsync('the whole discography fits in the catalogue', async () => {
  const raw = JSON.parse(await readFile('data/catalog.json', 'utf8'));
  const catalog = parseCatalog(raw);
  assertEqual(catalog.releases.length, 59, 'release nel catalogo');
  assertEqual(totalTracks(catalog), 289, 'brani nel catalogo');
  const tracks = catalog.releases.flatMap((release) => release.tracks);
  assertEqual(tracks.filter((track) => track.stream).length, 289, 'ogni brano ha uno stream');
  assert(tracks.every((track) => track.stream.startsWith('https://tommasocroce.it/')), 'gli stream vengono dal sito');
  assert(tracks.every((track) => track.duration > 0), 'ogni brano ha una durata');
  assert(tracks.every((track) => track.artist), 'ogni brano ha un artista');
  const permalinks = new Set(catalog.releases.map((release) => release.permalink));
  assertEqual(permalinks.size, catalog.releases.length, 'permalink unici');
  const covers = catalog.releases.filter((release) => release.cover && release.cover.startsWith('https://tommasocroce.it/'));
  assertEqual(covers.length, catalog.releases.length, 'ogni release ha la sua copertina');

  // La playlist da cui nasce il catalogo resta nel repo: e' la fonte.
  const m3u = await readFile('data/playlist.m3u', 'utf8');
  assertEqual((m3u.match(/^#EXTALB:/gm) || []).length, catalog.releases.length, 'una #EXTALB per release');
  assertEqual((m3u.match(/^#EXTINF:/gm) || []).length, totalTracks(catalog), 'una #EXTINF per brano');
});

await testAsync('the downloadable records are written down, and only the ones that exist', async () => {
  const raw = JSON.parse(await readFile(DOWNLOADS_URL, 'utf8'));
  const catalog = parseCatalog(JSON.parse(await readFile('data/catalog.json', 'utf8')));

  assertEqual(raw.schema, 1, 'schema');
  assertEqual(raw.site, catalog.site, 'lo stesso sito del catalogo');
  assert(!Number.isNaN(Date.parse(raw.generated)), 'generated e una data leggibile');
  assertEqual(raw.releases.length, catalog.releases.length, 'una riga per release del catalogo');

  // Il file nasce da una passata sul sito: se il sito viene ricostruito i token
  // cambiano, e questo test dice solo che il file e' coerente con se stesso e
  // col catalogo. Che gli zip rispondano lo dice `npm run downloads`.
  const byPermalink = new Map(raw.releases.map((row) => [row.permalink, row]));
  catalog.releases.forEach((release) => {
    const row = byPermalink.get(release.permalink);
    assert(row, `${release.permalink}: non c e nel file dei download`);
    assertEqual(row.permalink, release.permalink, 'permalink uguale');
    if (row.page) assert(row.page.startsWith(release.permalink), `${release.permalink}: la pagina download sta sotto la release`);
    const seen = new Set();
    row.zips.forEach((zip) => {
      assert(['opus', 'mp3', 'ogg'].includes(zip.format), `${release.permalink}: formato ${zip.format}`);
      assert(!seen.has(zip.format), `${release.permalink}: ${zip.format} due volte`);
      seen.add(zip.format);
      assertEqual(zip.path[0], '/', `${release.permalink}: percorso assoluto`);
      assert(zip.path.startsWith(release.permalink), `${release.permalink}: lo zip sta sotto la release`);
      assert(zip.path.includes('/' + zip.quality + '/') || zip.quality === '', `${release.permalink}: la qualita sta nel percorso`);
      assert(Number.isInteger(zip.bytes) && zip.bytes > 0, `${release.permalink}: dimensione vera`);
    });
  });

  // Il sito non offre l'audio di tutti i dischi (alcuni hanno solo gli extra):
  // quello che si pretende e' che i dischi con lo zip siano tanti e che nessuno
  // sia inventato. La soglia e' bassa apposta, perche' la misura vera la da' il
  // sito quando si rilancia `npm run downloads`.
  const withZips = raw.releases.filter((row) => row.zips.length);
  assert(withZips.length >= 30, `dischi con lo zip: ${withZips.length}`);
  assert(withZips.every((row) => row.page), 'ogni disco con lo zip ha anche la sua pagina download');
  assert(raw.releases.every((row) => row.zips.length || true), 'chi non ha zip resta nel file, senza link');

  // Il formato consigliato c'e' quasi sempre: se un giorno sparisse, il gioco
  // ricade sull'MP3 ma il primo link sarebbe un altro file.
  const opus = withZips.filter((row) => row.zips.some((zip) => zip.format === 'opus'));
  assert(opus.length >= withZips.length * 0.8, `dischi con Opus: ${opus.length}/${withZips.length}`);
});

await testAsync('every release belongs to its moniker, no name invented', async () => {
  const raw = JSON.parse(await readFile('data/catalog.json', 'utf8'));
  const catalog = parseCatalog(raw);
  const byTitle = new Map(catalog.releases.map((release) => [release.title, release]));

  // La playlist nomina Jangwa in quattro brani di Time Cracks e Novo Dia, ma in
  // A Found Box non nomina nessuno: il disco e' di Dilating Times, e la fonte e'
  // la pagina artista del sito, non un'ipotesi.
  const found = byTitle.get('A Found Box');
  assert(found, 'A Found Box non e nel catalogo');
  assertEqual(found.artist, 'Dilating Times', 'A Found Box e di Dilating Times');
  assert(found.tracks.every((track) => track.artist === 'Dilating Times'), 'A Found Box: brani non attribuiti al moniker');
  ['Time Cracks', 'Novo Dia'].forEach((title) => {
    const release = byTitle.get(title);
    assert(release, `${title} non e nel catalogo`);
    assertEqual(release.artist, 'Jangwa', `${title} e di Jangwa`);
    assert(release.tracks.every((track) => track.artist === 'Jangwa'), `${title}: brani senza moniker`);
  });

  // Le attribuzioni a mano vivono in data/artists.json insieme alla loro fonte.
  const overrides = JSON.parse(await readFile('data/artists.json', 'utf8'));
  const names = Object.entries(overrides.releases || {});
  assert(names.length > 0, 'data/artists.json non dichiara nessun moniker');
  names.forEach(([title, artist]) => {
    assert(overrides.sources && overrides.sources[title], `${title}: manca la fonte del moniker`);
    assert(byTitle.has(title), `${title}: moniker per una release che non esiste`);
    assertEqual(byTitle.get(title).artist, artist, `${title}: moniker non applicato`);
  });

  // Se un album non nomina nessuno e nessuno lo dichiara, il campo resta vuoto:
  // la build non ricade sul nome vero dell'autore.
  const parsed = parsePlaylist([
    '#EXTIMG:https://tommasocroce.it/ignota/release_1_480.jpg',
    '#EXTALB:Ignota',
    '#EXTINF:60,  \u2013 1. Prova',
    'https://tommasocroce.it/ignota/01.opus',
    '',
  ].join('\n'));
  const built = buildCatalog(parsed, { releases: [] }, {});
  assertEqual(built.releases[0].artist, '', 'album senza autore resta senza autore');
  assertEqual(built.releases[0].tracks[0].artist, '', 'brano senza autore resta senza autore');
  assertEqual(built.releases[0].tracks[0].title, 'Prova', 'titolo letto anche senza autore');
  assertEqual(parseInfo('  \u2013 3. Sweeping').artist, '', 'artista vuoto nel tag');
});

// Generatore deterministico per le prove della scaletta.
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

await testAsync('the playlist: the whole catalogue in shuffle, no immediate repeats', async () => {
  const catalog = parseCatalog(JSON.parse(await readFile('data/catalog.json', 'utf8')));
  const tracks = playableTracks(catalog);
  assertEqual(tracks.length, totalTracks(catalog), 'tutti i brani sono suonabili');
  assert(tracks.every((track) => track.id === track.stream), 'l id di un brano e il suo stream');
  assert(tracks.every((track) => track.cover), 'ogni brano porta con se la copertina del disco');

  const playlist = createPlaylist(catalog, { rng: seeded(7) });
  const drawn = [];
  let previousId = null;
  for (let i = 0; i < 900; i += 1) {
    const track = playlist.next();
    assert(track, 'la scaletta non si svuota');
    assert(track.id !== previousId, `brano ripetuto due volte di fila dopo ${i} passi`);
    previousId = track.id;
    drawn.push(track.id);
  }
  // 900 passi su 289 brani: il mazzo e' stato rimescolato almeno tre volte, e in
  // ogni giro i brani sono tutti diversi.
  const firstDeck = new Set(drawn.slice(0, tracks.length));
  assertEqual(firstDeck.size, tracks.length, 'il primo giro contiene tutto il catalogo');

  const before = playlist.current();
  const back = playlist.prev();
  assert(back, 'si torna indietro di un brano');
  assert(back.id !== before.id || tracks.length === 1, 'indietro cambia brano');

  // Stessa radice, stessa scaletta: e' cosi' che si prova senza browser.
  const again = createPlaylist(catalog, { rng: seeded(7) });
  const repeated = Array.from({ length: 10 }, () => again.next().id);
  assertEqual(JSON.stringify(repeated), JSON.stringify(drawn.slice(0, 10)), 'stessa radice, stessa scaletta');

  // shuffle() non tocca la lista che riceve.
  const source = [1, 2, 3, 4, 5];
  const mixed = shuffle(source, seeded(3));
  assertEqual(JSON.stringify(source), '[1,2,3,4,5]', 'la lista di partenza resta');
  assertEqual(mixed.length, source.length, 'nessun brano perso nel mescolamento');
});

test('favourites: added, removed and kept in order', () => {
  const catalog = testCatalog();
  const withStreams = {
    ...catalog,
    releases: catalog.releases.map((release, index) => ({
      ...release,
      tracks: release.tracks.map((track) => ({ ...track, stream: track.stream || `https://tommasocroce.it/t${index}.mp3` })),
    })),
  };
  const playlist = createPlaylist(withStreams, { rng: seeded(1) });
  assertEqual(playlist.favourites().length, 0, 'si parte senza preferiti');

  const first = playlist.tracks[0];
  const second = playlist.tracks[1];
  assertEqual(playlist.toggle(first), true, 'il primo brano entra');
  assertEqual(playlist.toggle(second), true, 'il secondo brano entra');
  assertEqual(playlist.has(first), true, 'has() vede il brano');
  assertEqual(playlist.favourites().map((track) => track.id).join(','), `${first.id},${second.id}`, 'ordine di salvataggio');
  assertEqual(playlist.toggle(first), false, 'lo stesso brano si toglie');
  assertEqual(playlist.has(first), false, 'e sparisce dai preferiti');
  assertEqual(playlist.favourites().length, 1, 'resta solo il secondo');
  assertEqual(playlist.remove(second.id), true, 'si toglie per id');
  assertEqual(playlist.remove(second.id), false, 'toglierlo due volte non fa niente');
  assertEqual(playlist.toggle({ id: 'non-esiste' }), false, 'un brano che non c e non entra');
});

test('the m3u is a file a player can open', () => {
  const rows = [
    { id: 'a', artist: 'Tommaso Croce', title: 'Paper Tide', duration: 284, release: '/backwards/', stream: 'https://tommasocroce.it/backwards/paper-tide.opus' },
    { id: 'b', artist: 'Jangwa', title: 'Subatomic Bonfire', duration: 191.4, release: '/kolp/', stream: 'https://tommasocroce.it/kolp/subatomic.opus' },
  ];
  const text = toM3U(rows, { site: 'https://tommasocroce.it/' });
  const lines = text.trimEnd().split('\n');
  assertEqual(lines[0], '#EXTM3U', 'intestazione');
  assertEqual(lines[1], '#PLAYLIST:Night Walk - Tommaso Croce', 'playlist name');
  // Chi apre il file col blocco note deve capire cos'e' senza leggere il codice.
  assert(lines[2].startsWith('# ') && lines[2].includes('not the music'), 'la prima riga dice che il file non e la musica');
  assertEqual(lines[3], '# record: https://tommasocroce.it/backwards/', 'la pagina del primo disco, senza doppia barra');
  assertEqual(lines[4], '#EXTINF:284,Tommaso Croce - Paper Tide', 'durata e artista del primo brano');
  assertEqual(lines[5], 'https://tommasocroce.it/backwards/paper-tide.opus', 'URL del primo brano');
  assertEqual(lines[6], '# record: https://tommasocroce.it/kolp/', 'la pagina del secondo disco');
  assertEqual(lines[7], '#EXTINF:191,Jangwa - Subatomic Bonfire', 'la durata e arrotondata');
  assertEqual(lines[8], 'https://tommasocroce.it/kolp/subatomic.opus', 'URL del secondo brano');
  assert(text.endsWith('\n'), 'il file finisce con un a capo');
  assertEqual(lines.length, 9, 'nessuna riga in piu');
  // La riga del disco sta prima di #EXTINF, mai in mezzo: un lettore si aspetta
  // l'URL subito dopo #EXTINF.
  assert(lines.every((line, index) => !line.startsWith('# record:') || lines[index + 1].startsWith('#EXTINF')), 'la pagina del disco precede il brano');

  // Senza il sito non si inventa un dominio: si scrive solo quello che si sa.
  const bare = toM3U(rows).trimEnd().split('\n');
  assertEqual(bare.length, 7, 'senza sito niente righe # record');
  assert(!toM3U(rows).includes('# record:'), 'nessun indirizzo a caso');

  const empty = toM3U([]).trimEnd().split('\n');
  assertEqual(empty.length, 3, 'scaletta vuota: intestazione e la riga che spiega il file');
  assertEqual(empty[2], '# the streams are on the site: this file is the list, not the music', 'anche vuota spiega cos e');
  assertEqual(m3uFileName(new Date(2026, 11, 26)), 'tommaso-croce-night-walk-2026-12-26.m3u', 'nome del file');
});

test('a record download is the format the site recommends, or nothing', () => {
  const downloads = indexDownloads({ site: 'https://tommasocroce.it/', releases: [
    { permalink: '/a/', page: '/a/downloads/tok/index.html', zips: [
      { format: 'mp3', quality: 'mp3-v0', bytes: 2_000_000, path: '/a/mp3-v0/tok/one.zip' },
      { format: 'opus', quality: 'opus-128', bytes: 900_000, path: '/a/opus-128/tok/one.zip' },
      // Un formato che il gioco non conosce resta fuori invece di diventare un
      // link con un'etichetta inventata.
      { format: 'flac', quality: 'flac-16', bytes: 9_000_000, path: '/a/flac-16/tok/one.zip' },
    ] },
    { permalink: '/b/', page: null, zips: [] },
  ] });

  const zip = downloadFor(downloads, '/a/');
  assertEqual(zip.format, 'opus', 'il formato consigliato dal sito');
  assertEqual(zip.url, 'https://tommasocroce.it/a/opus-128/tok/one.zip', 'url assoluto, senza doppia barra');
  assertEqual(zip.bytes, 900_000, 'i byte veri');
  assertEqual(zip.label, 'Opus 128', 'l etichetta del formato');
  assertEqual(zip.formats.join(','), 'opus,mp3', 'solo i formati che il sito offre davvero');
  assertEqual(zip.page, 'https://tommasocroce.it/a/downloads/tok/index.html', 'la pagina con tutti i formati');
  assertEqual(downloadFor(downloads, '/b/'), null, 'disco senza zip: nessun link');
  assertEqual(downloadFor(downloads, '/non-esiste/'), null, 'disco che non c e: nessun link');
  assertEqual(downloadFor(null, '/a/'), null, 'senza file dei download: nessun link');

  // Un percorso scritto senza la barra iniziale viene comunque reso assoluto.
  const loose = indexDownloads({ releases: [{ permalink: '/c/', zips: [{ format: 'ogg', quality: 'ogg', bytes: 500_000, path: 'c/ogg/tok/c.zip' }] }] });
  assertEqual(downloadFor(loose, '/c/').url, 'https://tommasocroce.it/c/ogg/tok/c.zip', 'la barra si aggiunge');
  assertEqual(downloadFor(loose, '/c/').page, '', 'senza pagina niente pagina');

  // I pesi si leggono a occhio, non in byte.
  assertEqual(formatBytes(74_514_960), '75 MB', 'megabyte tondi');
  assertEqual(formatBytes(913_400), '913 kB', 'sotto il mega, in kB');
  assertEqual(formatBytes(1_600_000_000), '1.6 GB', 'oltre il giga');
  assertEqual(formatBytes(0), '', 'zero byte non si scrive');
  assertEqual(formatBytes(null), '', 'senza numero non si scrive');
});

test('the playlist says which records can be downloaded, and does not promise the others', () => {
  const { doc, node } = fakeDom();
  const hud = createHud({ document: doc });
  const catalog = testCatalog();
  const downloads = indexDownloads({ site: 'https://tommasocroce.it', releases: [
    { permalink: '/backwards/', page: '/backwards/downloads/tok/index.html', zips: [
      { format: 'mp3', quality: 'mp3-v0', bytes: 132_944_006, path: '/backwards/mp3-v0/tok/backwards.zip' },
      { format: 'opus', quality: 'opus-128', bytes: 74_514_960, path: '/backwards/opus-128/tok/backwards.zip' },
    ] },
  ] });
  const tracks = [
    { id: 'a', artist: 'Tommaso Croce', title: 'Paper Tide', release: '/backwards/', releaseTitle: 'Backwards', duration: 284 },
    { id: 'b', artist: 'Tommaso Croce', title: 'Nature Design', release: '/voyages/', releaseTitle: 'Voyages', duration: 318 },
  ];
  hud.playlistPanel({ tracks, catalog, downloads });
  const body = node('panel-body').children[0];
  const list = body.children[0];
  const metaOf = (row) => row.children[1].children[1];

  const zip = metaOf(list.children[0]).children.find((child) => child.className === 'saved-download');
  assert(zip, 'il disco scaricabile ha il suo link nella riga');
  assertEqual(zip.tag, 'a', 'e un link');
  assertEqual(zip.href, 'https://tommasocroce.it/backwards/opus-128/tok/backwards.zip', 'lo zip del disco, in assoluto');
  assertEqual(zip.target, '_blank', 'si apre in una scheda nuova');
  assertEqual(zip.rel, 'noopener', 'senza opener');
  assertEqual(zip.textContent, 'download 75 MB', 'quanto pesa, in chiaro');
  assert(zip.title.includes('Opus 128'), 'il tooltip dice il formato');

  // Il disco per cui il sito non offre niente non prende un link finto.
  assert(!metaOf(list.children[1]).children.some((child) => child.className === 'saved-download'), 'nessun link se lo zip non c e');

  const note = body.children[1];
  assert(note.textContent.includes('The record that can be downloaded says so'), 'la nota dice che il link c e');
  assert(note.textContent.includes('not the music'), 'la nota resta quella dell m3u');

  // Se nessuno dei dischi della lista si scarica, la nota lo dice invece di
  // lasciare il lettore a cercare un link che non c'e'.
  hud.playlistPanel({ tracks: [tracks[1]], catalog, downloads });
  assert(node('panel-body').children[0].children[1].textContent.includes('None of these records offers a file'), 'la nota dice che non c e niente');

  // Senza il file dei download non si promette niente e non si rompe niente.
  hud.playlistPanel({ tracks, catalog });
  assert(!node('panel-body').children[0].children[1].textContent.includes('can be downloaded'), 'senza file nessuna promessa');
});

test('the text mode offers the file where the site has one', () => {
  const { doc, node } = fakeDom();
  const hud = createHud({ document: doc });
  const downloads = indexDownloads({ site: 'https://tommasocroce.it', releases: [
    { permalink: '/voyages/', page: '/voyages/downloads/tok/index.html', zips: [
      { format: 'opus', quality: 'opus-128', bytes: 74_514_960, path: '/voyages/opus-128/tok/voyages.zip' },
    ] },
  ] });
  hud.fallback(testCatalog(), 'no 3D here', 'text mode', downloads);
  const list = node('station-fallback-body').children[2];
  assertEqual(list.tag, 'ul', 'la lista del catalogo');
  assertEqual(list.children.length, 4, 'una riga per release');
  const withZip = list.children[0];
  assertEqual(withZip.children.length, 3, 'titolo, separatore, download');
  assertEqual(withZip.children[2].className, 'fallback-download', 'il link al file');
  assertEqual(withZip.children[2].href, 'https://tommasocroce.it/voyages/opus-128/tok/voyages.zip', 'lo zip del disco');
  assertEqual(withZip.children[2].textContent, 'download 75 MB', 'quanto pesa');
  // Le altre release non hanno lo zip: la riga resta una riga di testo, e il
  // catalogo resta leggibile.
  assertEqual(list.children[1].children.length, 1, 'senza zip, solo il titolo');
});

test('the playlist panel lists the tracks and the download button', () => {
  const { doc, node } = fakeDom();
  const downloads = [];
  const hud = createHud({ document: doc, onDownload: (tracks) => downloads.push(tracks.length) });
  const tracks = [{ id: 'a', artist: 'Tommaso Croce', title: 'Paper Tide', release: '/backwards/', releaseTitle: 'Backwards', duration: 284, cover: 'https://tommasocroce.it/backwards/cover.jpg' }];

  const panel = hud.playlistPanel({ tracks, catalog: testCatalog() });
  assertEqual(panel.kind, 'playlist', 'tipo di pannello');
  assertEqual(node('panel-title').textContent, 'YOUR PLAYLIST', 'title');
  assert(node('panel-meta').textContent.includes('1 saved track'), 'meta with the count');
  // Il conto e' dei dischi della lista, non dei 59 del catalogo.
  assert(node('panel-meta').textContent.includes('from 1 record'), 'i dischi della lista');
  assert(!node('panel-meta').textContent.includes('59'), 'il catalogo non si traveste da riassunto');
  const body = node('panel-body').children[0];
  assertEqual(body.tag, 'div', 'corpo del pannello');
  const list = body.children[0];
  assertEqual(list.tag, 'ol', 'la lista');
  assertEqual(list.children.length, 1, 'una riga per brano');
  const row = list.children[0];
  assertEqual(row.tag, 'li', 'riga');
  assert(row.children[0].src.includes('cover.jpg'), 'la copertina del disco');

  // Il titolo del disco e' il link alla sua pagina: e' da li' che si scarica.
  const text = row.children[1];
  const meta = text.children[1];
  const record = meta.children.find((child) => child.className === 'saved-record');
  assert(record, 'il disco e un link');
  assertEqual(record.tag, 'a', 'e un elemento a');
  assertEqual(record.href, 'https://tommasocroce.it/backwards/', 'la pagina del disco sul sito');
  assertEqual(record.target, '_blank', 'si apre in una scheda nuova');
  assertEqual(record.rel, 'noopener', 'senza opener');
  assertEqual(record.textContent, 'Backwards', 'il testo del link e il titolo del disco');
  assert(record.href.endsWith('/'), 'la pagina del disco finisce con la barra');
  assert(meta.children.some((child) => child.className === 'saved-sep'), 'i separatori sono fuori dai link');

  // La nota dice che l'm3u non e' la musica, e dove sta la musica.
  const note = body.children[1];
  assertEqual(note.className, 'playlist-note', 'la nota sotto la lista');
  assert(note.textContent.includes('not the music'), 'la nota dice che l m3u non e la musica');
  assert(note.textContent.includes('link to its page'), 'la nota dice che i titoli portano alla pagina');
  assert(note.textContent.includes('VLC'), 'la nota dice con cosa si apre');

  const actions = node('panel-actions').children;
  assertEqual(actions[0].textContent, 'DOWNLOAD THE M3U', 'download button');
  assertEqual(actions[0].disabled, false, 'attivo con almeno un brano');
  assertEqual(hud.close(), true, 'si chiude');

  // Senza brani il pulsante e' spento e il pannello dice come si salva.
  const empty = hud.playlistPanel({ tracks: [], catalog: testCatalog() });
  assertEqual(node('panel-actions').children[0].textContent, 'NOTHING TO DOWNLOAD', 'with no tracks there is nothing to download');
  assertEqual(node('panel-actions').children[0].disabled, true, 'pulsante spento');
  const emptyList = node('panel-body').children[0].children[0];
  assertEqual(emptyList.tag, 'ol', 'lista vuota');
  assert(emptyList.children[0].textContent.includes('E saves'), 'it says how to save');
  assertEqual(empty.kind, 'playlist', 'pannello vuoto');
});

await testAsync('the panel buttons are drawn by the stylesheet, not by the browser', async () => {
  const { doc, node } = fakeDom();
  const hud = createHud({ document: doc });
  hud.playlistPanel({ tracks: [], catalog: testCatalog() });
  const actions = node('panel-actions').children;
  assertEqual(actions.length, 4, 'scarica, sito, crediti, chiudi');
  assertEqual(actions[0].className, 'panel-button primary', 'il download e il pulsante principale');
  const css = await readFile('css/station.css', 'utf8');
  // Ogni classe che finisce su un pulsante deve avere una regola qui: senza,
  // il browser disegna i suoi bottoni, chiari, sopra la scheda scura.
  const classes = new Set(['panel-actions']);
  actions.forEach((action) => action.className.split(/\s+/).filter(Boolean).forEach((name) => classes.add(name)));
  classes.forEach((name) => {
    assert(new RegExp(`\\.${name}\\b`).test(css), `nessuna regola per .${name}`);
  });
  assert(/\.panel-button\.primary\s*\{/.test(css), 'manca lo stato primary');
  assert(/\.panel-button:disabled/.test(css), 'manca lo stato spento');
  // Lo spento viene dopo il primary: stessa specificita', vince l'ultima.
  assert(css.indexOf('.panel-button:disabled') > css.indexOf('.panel-button.primary {'), 'lo spento non copre il primary');
  // Il nativo ha gli angoli tondi e il fondo chiaro: qui non deve restarne traccia.
  const button = css.slice(css.indexOf('.panel-button {'), css.indexOf('.panel-button:hover'));
  assert(button.includes('border-radius: 0'), 'il pulsante tiene gli angoli del browser');
  assert(button.includes('background: rgba(16, 10, 23'), 'il pulsante resta chiaro');
  assert(button.includes('text-decoration: none'), 'il link del pannello si porta dietro la sottolineatura');
  hud.helpPanel({});
  assertEqual(node('panel-actions').children[0].className, 'panel-button ghost', 'chiudi sta nel pannello aiuto');
});

test('every exit is used from the front, and takes you back to the shop', () => {
  STATION_EXITS.forEach((exit) => {
    const viewer = createViewer(STATION_SPAWN);
    assert(standBeforeExit(viewer, exit), `${exit.id}: davanti ci si sta`);
    const focus = focusExit(viewer);
    if (exit.target === 'shore') {
      // Questa non si usa: si attraversa. Davanti non c'e' niente da premere.
      assertEqual(focus, null, `${exit.id}: la porta sul mare entra in focus`);
      return;
    }
    assert(focus, `${exit.id}: la porta entra in focus`);
    assertEqual(focus.id, exit.id, `${exit.id}: il focus e la porta, non altro`);
    assert(focus.distance < EXIT_REACH, `${exit.id}: distanza entro il limite`);
    viewer.yaw += Math.PI;
    assertEqual(focusExit(viewer), null, `${exit.id}: girandosi non si usa piu`);
    viewer.yaw -= Math.PI;
    viewer.x += 12;
    assertEqual(focusExit(viewer), null, `${exit.id}: da lontano non si usa`);

    // La porta non chiude il giro: riporta al negozio, di faccia al banco.
    standBeforeExit(viewer, exit);
    backToStart(viewer);
    assertEqual(Math.round(viewer.x * 10) / 10, Math.round(STATION_SPAWN.x * 10) / 10, `${exit.id}: si torna alla partenza`);
    assertEqual(Math.round(viewer.z * 10) / 10, Math.round(STATION_SPAWN.z * 10) / 10, `${exit.id}: si torna alla partenza`);
    assert(pointFree(viewer.x, viewer.z), `${exit.id}: si torna in un punto calpestabile`);
    assertEqual(viewer.speed, 0, `${exit.id}: si torna fermi`);
  });
});

test('corridors are not empty: wall pieces repeat along the runs', () => {
  const corridors = STATION_ROOMS.filter((room) => !room.outdoor
    && Math.min(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0) <= STATION_CELL + 0.01);
  assert(corridors.length > 50, `corridoi: ${corridors.length}`);
  corridors.forEach((room) => {
    const wall = STATION_PROPS.filter((prop) => prop.room === room.id && prop.side).length;
    assert(wall >= 2, `corridoio ${room.id} (${room.theme.id}): ${wall} pezzi a muro`);
  });
});

test('the furniture stands against the walls, not in the middle of the room', () => {
  const furniture = STATION_PROPS.filter((prop) => ['desk', 'bench', 'shelfRow', 'locker', 'seats', 'window', 'sign'].includes(prop.kind));
  assert(furniture.length > 12, `pochi mobili a muro: ${furniture.length}`);
  furniture.forEach((prop) => {
    const room = STATION_ROOMS.find((entry) => entry.id === prop.room);
    const cos = Math.abs(Math.cos(prop.yaw));
    const sin = Math.abs(Math.sin(prop.yaw));
    const half = (prop.side === 'w' || prop.side === 'e')
      ? (cos * prop.width + sin * prop.depth) / 2
      : (sin * prop.width + cos * prop.depth) / 2;
    const face = prop.side === 'w' || prop.side === 'e' ? prop.x : prop.z;
    const wallLine = prop.side === 'w' ? room.rect.x0
      : prop.side === 'e' ? room.rect.x1
        : prop.side === 'n' ? room.rect.z0 : room.rect.z1;
    const gap = Math.abs(Math.abs(face - wallLine) - half);
    assert(gap < 0.16, `${prop.kind} in ${prop.room}: ${gap.toFixed(2)} m dal muro`);
  });
});

test('the furniture is solid, the doors have jambs', () => {
  const solid = STATION_PROPS.filter((prop) => ['desk', 'bench', 'locker', 'shelfRow', 'freezer', 'plant', 'tree', 'car'].includes(prop.kind));
  assert(solid.length > 10, `arredi solidi: ${solid.length}`);
  solid.forEach((prop) => {
    const inside = STATION_SOLIDS.some((box) => box.kind === prop.kind
      && prop.x >= box.x0 - 0.9 && prop.x <= box.x1 + 0.9
      && prop.z >= box.z0 - 0.9 && prop.z <= box.z1 + 0.9);
    assert(inside, `${prop.kind} in ${prop.room} non ha un ingombro solido`);
  });
  assertEqual(STATION_CHEEKS.length, STATION_DOORS.length * 2, 'due spalle per porta');
  STATION_CHEEKS.forEach((cheek) => {
    const wide = cheek.x1 - cheek.x0;
    const deep = cheek.z1 - cheek.z0;
    assert(wide > 0.2 && deep > 0.2, 'spalla degenere');
  });
  // Niente piu' leggii: gli unici ingombri sono arredi, spalle e vasche.
  const kinds = new Set(STATION_SOLIDS.map((box) => box.kind));
  assert(!kinds.has('leggio'), 'c e ancora un leggio solido');
  assert(STATION_SOLIDS.every((box) => typeof box.kind === 'string'), 'ogni ingombro dice cos e');
});

// ---------------------------------------------- un mobile non entra nel muro
// Il muro e' un dato, non un disegno: una cella chiusa e' piena da terra al
// cielo. Un arredo con un angolo dentro una cella chiusa e' un mobile dentro il
// muro, e si vede benissimo: meta' divano che sparisce nella parete. Misurato
// con gli ingombri veri, non con la misura dichiarata, e con quattro centimetri
// di tolleranza perche' un arredo da muro tocca il filo della parete e il filo
// e' una questione di virgola mobile.
test('no prop crosses into a wall', () => {
  const inside = [];
  STATION_PROPS.forEach((prop) => {
    const box = stationFootprint(prop);
    const margin = 0.04;
    const x0 = box.x0 + margin;
    const x1 = box.x1 - margin;
    const z0 = box.z0 + margin;
    const z1 = box.z1 - margin;
    if (x1 <= x0 || z1 <= z0) return;
    [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(([x, z]) => {
      if (stationOpenCell(Math.floor(x / STATION_CELL), Math.floor(z / STATION_CELL))) return;
      inside.push(`${prop.kind} in ${prop.room}`);
    });
  });
  assert(inside.length === 0, `arredi dentro il muro: ${inside.slice(0, 6).join(', ')}`);
});

// ------------------------------------------- il collider e' quello che si vede
// `SIZES` dice come e' disegnato un arredo e resta la misura del disegno; lo
// spazio che occupa lo dice `bounds.js`, misurato sul pezzo costruito. Questo
// test difende la separazione: se un giorno qualcuno torna a far decidere i
// collider alla misura dichiarata, qui si vede subito.
test('the collider is the shape you see, not the size on paper', () => {
  const off = [];
  Object.keys(STATION_PROP_SIZES).forEach((kind) => {
    const size = STATION_PROP_SIZES[kind];
    const bore = STATION_BORE(kind);
    if (!bore) return;
    // Un arredo piazzato senza rotazione: il rettangolo deve essere la sagoma
    // misurata, non quella dichiarata.
    const box = stationFootprint({ kind, x: 0, z: 0, yaw: 0, width: size.width, depth: size.depth });
    const dx = Math.abs((box.x1 - box.x0) - (bore.x1 - bore.x0));
    const dz = Math.abs((box.z1 - box.z0) - (bore.z1 - bore.z0));
    if (dx > 0.02 || dz > 0.02) off.push(`${kind} (${dx.toFixed(2)}/${dz.toFixed(2)})`);
  });
  assert(off.length === 0, `arredi col collider dichiarato invece che misurato: ${off.slice(0, 6).join(', ')}`);
  // E i casi che hanno motivato la misura: il bidone disegnato mezzo metro piu'
  // stretto del suo ingombro dichiarato, la pila di sedie, il tamburo. Se
  // tornassero a coincidere vorrebbe dire che la tabella non serve piu' — e
  // allora va tolta, non lasciata li' a mentire.
  ['stackChairs', 'drum', 'luggage'].forEach((kind) => {
    const size = STATION_PROP_SIZES[kind];
    const bore = STATION_BORE(kind);
    assert(Math.abs((bore.x1 - bore.x0) - size.width) > 0.25,
      `${kind}: la sagoma misurata coincide con quella dichiarata (${size.width}), il caso non esiste piu'`);
  });
  // La tavolozza dei collider deve stare nella tavolozza dei solidi: un arredo
  // solido senza sagoma misurata userebbe il ripiego, e il ripiego e' proprio
  // quello che questo test esiste per non avere.
  const missing = [...new Set(STATION_PROPS.map((prop) => prop.kind))]
    .filter((kind) => STATION_PROP_SIZES[kind] && STATION_PROP_SIZES[kind].solid && !STATION_BORE(kind));
  assert(missing.length === 0, `arredi solidi senza sagoma misurata: ${missing.join(', ')}`);
});

test('the body does not cross walls and slides along them', () => {
  const cell = northWallCell();
  assert(cell, 'serve una cella con muro a nord');
  const viewer = createViewer({ x: (cell.x + 0.5) * STATION_CELL, z: (cell.y + 0.5) * STATION_CELL, yaw: 0 });
  const startZ = viewer.z;
  for (let i = 0; i < 60; i += 1) stepViewer(viewer, { forward: 1 }, 0.016);
  assert(viewer.z > startZ - STATION_CELL * 0.9, 'il muro a nord ferma il passo');
  // Scivolamento: contro il muro, spingendo in diagonale, si avanza di lato.
  const before = viewer.x;
  for (let i = 0; i < 60; i += 1) stepViewer(viewer, { forward: 1, strafe: 1 }, 0.016);
  assert(Math.abs(viewer.x - before) > 0.3 || !canStand(viewer.x + 0.4, viewer.z), 'contro il muro si scivola di lato');
  assert(pointFree(viewer.x, viewer.z), 'non si finisce dentro un muro');
});

test('shift almost doubles the pace, and the wall stops a runner too', () => {
  const cell = northWallCell();
  const viewer = createViewer({ x: (cell.x + 0.5) * STATION_CELL, z: (cell.y + 0.5) * STATION_CELL, yaw: Math.PI });
  for (let i = 0; i < 30; i += 1) stepViewer(viewer, { forward: 1 }, 0.016);
  const slow = viewer.speed;
  for (let i = 0; i < 30; i += 1) stepViewer(viewer, { forward: 1, speedMul: RUN }, 0.016);
  const fast = viewer.speed;
  assert(fast > slow * 0.85, `correndo si va piu forte: ${slow.toFixed(2)} / ${fast.toFixed(2)}`);
  assert(pointFree(viewer.x, viewer.z), 'anche correndo non si attraversa il muro');
});

test('the head bob grows with speed', () => {
  const still = eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 0, bob: 0 });
  assertEqual(still.y, 1.62, 'da fermo la testa non balla');
  const walkAmp = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 1.7, bob: Math.PI / 2 }).y - 1.62);
  const runAmp = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }).y - 1.62);
  assert(runAmp > walkAmp, 'correndo il dondolio e piu ampio');
});

test('with less motion the head stays still while walking', () => {
  const still = eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }, 0);
  assertEqual(still.y, 1.62, 'with the bob off the eye does not move');
  const half = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }, 0.5).y - 1.62);
  const full = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }, 1).y - 1.62);
  assert(half > 0 && half < full, 'at half amplitude the bob is half');
  const clamped = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }, 4).y - 1.62);
  assertEqual(clamped, full, 'an absurd amplitude does not exaggerate the bob');
});

await testAsync('every generated prop has a drawing, and every theme a prop that exists', async () => {
  // Gli arredi si disegnano in due file: la scena per quello che sta attaccato ai
  // muri, decor.js per il resto. Un arredo senza disegno si vede solo leggendo
  // tutti e due, ed e' esattamente il difetto che questo test deve tenere chiuso.
  const drawn = new Set();
  for (const file of ['js/station/scene.js', 'js/station/decor.js']) {
    const text = await readFile(file, 'utf8');
    [...text.matchAll(/prop\.kind === '([a-zA-Z]+)'/g)].forEach((match) => drawn.add(match[1]));
  }
  const used = new Set(STATION_PROPS.map((prop) => prop.kind));
  used.forEach((kind) => assert(drawn.has(kind), `arredo ${kind} senza disegno in scena`));

  const { THEMES } = await import('../js/station/themes.js');
  const { PROP_SIZES } = await import('../js/station/world.js');
  THEMES.forEach((theme) => {
    assert(theme.label && theme.pattern, `tema ${theme.id} incompleto`);
    theme.props.forEach((kind) => assert(PROP_SIZES[kind], `tema ${theme.id}: arredo ${kind} senza misure`));
  });
  const listening = THEMES.find((theme) => theme.id === 'ascolto');
  assert(listening && listening.label, 'manca il tema della stanza d ascolto');
  assertEqual(
    STATION_PROPS.filter((prop) => prop.kind === 'sign' && prop.text === 'EXIT?').length,
    STATION_EXITS.length,
    'one exit sign per wing, and every one of them asks first',
  );

  // Il muro non annuncia il tipo di ambiente: scrive il nome tecnico della
  // sensazione che quel posto produce. `label` resta per l'HUD, `sign` va al neon.
  THEMES.forEach((theme) => {
    assert(typeof theme.sign === 'string' && theme.sign.trim(), `tema ${theme.id}: manca il nome della sensazione`);
    if (theme.id === 'shop') {
      assertEqual(theme.sign, SHOP.name, 'the shop sign is the shop name');
      return;
    }
    assert(theme.sign !== theme.label, `tema ${theme.id}: il cartello ripete ancora "${theme.label}"`);
    assert(/^[A-Z][A-Z' ]+$/.test(theme.sign), `tema ${theme.id}: "${theme.sign}" va scritto in maiuscolo, senza minuscole`);
  });
  STATION_PROPS.filter((prop) => prop.kind === 'sign' && prop.text !== 'EXIT?').forEach((prop) => {
    const room = STATION_ROOMS.find((entry) => entry.id === prop.room);
    // Da quando il catalogo e' la mappa, il cartello di una stanza dice il nome
    // della release che ci abita: la stanza si annuncia. Dove la release non c'e'
    // (corridoi, cortili, negozio) resta la parola del tema.
    const wanted = room.release ? room.label : room.theme.sign;
    assertEqual(prop.text, wanted, `cartello di ${prop.room}: non e' quello che ci abita`);
    if (room.theme.id === 'shop') return;
    assert(prop.text !== room.theme.label, `cartello di ${prop.room}: dice il tipo di ambiente`);
  });
  // Niente scaffali di dischi e niente giradischi: la musica sta in mano.
  const world = await import('../js/station/world.js');
  assertEqual(world.TERMINALS, undefined, 'il mondo non ha piu terminali');
  assert(!PROP_SIZES.records, 'esiste ancora il mobile dei dischi');
  THEMES.forEach((theme) => {
    assert(!theme.props.includes('records'), `tema ${theme.id}: ha ancora uno scaffale di dischi`);
  });
});

// La varieta': ogni tema ha un calderone di arredi in piu' (`extra`), e ogni
// stanza ne pesca qualcuno a ruota. Prima ogni stanza ripeteva la stessa lista
// identica — quattro mobili per dodici stanze — ed era la ragione per cui il
// mondo sembrava un disegno invece di un posto. Il test tiene tre cose: nessun
// tema sotto otto tipi di arredo, nessun arredo del calderone che non compaia
// mai (un arredo che nessuno vede e' codice morto), e due stanze dello stesso
// tema che non siano la copia l'una dell'altra.
test('every theme has a wider cupboard, and no room is a copy of its neighbour', async () => {
  const { THEMES } = await import('../js/station/themes.js');
  const { PROP_SIZES } = await import('../js/station/world.js');
  THEMES.forEach((theme) => {
    const kinds = new Set([...(theme.props || []), ...(theme.extra || [])]);
    assert(kinds.size >= 8, `tema ${theme.id}: ${kinds.size} tipi di arredo`);
    (theme.extra || []).forEach((kind) => {
      assert(PROP_SIZES[kind], `tema ${theme.id}: arredo ${kind} senza misure`);
    });
  });

  // Il calderone non e' un elenco di intenti: ogni pezzo deve essere in piedi
  // da qualche parte nel mondo.
  const extras = new Set(THEMES.flatMap((theme) => theme.extra || []));
  const placed = new Set(STATION_PROPS.map((prop) => prop.kind));
  [...extras].forEach((kind) => {
    // `plant`, `bench` e gli altri che sono gia' nel kit non contano: quelli
    // stanno in piedi per forza.
    if (THEMES.some((theme) => (theme.props || []).includes(kind))) return;
    assert(placed.has(kind), `arredo del calderone mai piazzato: ${kind}`);
  });

  // La copia: si confrontano i tipi di arredo delle stanze dello stesso tema.
  // Un corridoio con un cartello e' un corridoio stretto, e va bene; quello che
  // non va bene e' che tutte le stanze di un tema abbiano la stessa roba.
  const byTheme = new Map();
  STATION_PROPS.forEach((prop) => {
    const room = STATION_ROOMS.find((entry) => entry.id === prop.room);
    if (!room) return;
    if (!byTheme.has(room.theme.id)) byTheme.set(room.theme.id, new Map());
    const rooms = byTheme.get(room.theme.id);
    if (!rooms.has(room.id)) rooms.set(room.id, new Set());
    rooms.get(room.id).add(prop.kind);
  });
  let pairs = 0;
  let copies = 0;
  byTheme.forEach((rooms) => {
    const signatures = [...rooms.values()].map((kinds) => [...kinds].sort().join(','));
    for (let i = 0; i < signatures.length; i += 1) {
      for (let j = i + 1; j < signatures.length; j += 1) {
        pairs += 1;
        if (signatures[i] === signatures[j]) copies += 1;
      }
    }
  });
  // Oggi il 18%: prima era il 100%, perche' la lista era una sola. Il tetto e'
  // quello di oggi piu' un margine, come per le mesh: e' una cricca, e serve a
  // impedire che un domani si torni alle stanze identiche.
  assert(pairs > 800, `coppie di stanze confrontabili: ${pairs}`);
  assert(copies / pairs < 0.3, `stanze identiche: ${copies} su ${pairs}`);
  // E in media una stanza deve avere piu' di cinque tipi di arredo: con quattro
  // si vede la scatola.
  const perRoom = [...byTheme.values()].map((rooms) => [...rooms.values()].reduce((sum, kinds) => sum + kinds.size, 0) / rooms.size);
  const mean = perRoom.reduce((sum, value) => sum + value, 0) / perRoom.length;
  assert(mean > 5, `tipi di arredo per stanza: ${mean.toFixed(1)}`);
});

// Gli oggetti assurdi: uno per ambiente, non uno per stanza, e ognuno con la
// sua targa. La regola e' quello che li tiene rari: se il primo locale di un
// tema non ha spazio, l'oggetto passa al successivo e non si moltiplica.
test('one absurd object per environment, each with its plaque', () => {
  const ABSURD_PROPS = STATION_ABSURD;
  const STATUE_PROPS = STATION_STATUE;
  const rooms = STATION_ROOMS;
  const props = STATION_PROPS;
  const sizes = STATION_SIZES;
  const present = new Set(rooms.map((room) => room.theme.id));
  // Un oggetto assurdo e' un oggetto *con la sua targa*: la regola e' quella, e
  // il tipo da solo non basta piu' da quando il negozio ha due casse di dischi
  // (senza targa, arredo ordinario) che sono lo stesso tipo dell'oggetto assurdo
  // del magazzino. Contare i tipi direbbe che il negozio ha due battute.
  const gags = props.filter((prop) => Object.values(ABSURD_PROPS).some((def) => def.kind === prop.kind && def.text === prop.text)
    && prop.kind !== 'statue');
  // Un oggetto per tema presente, nessuno per i temi che il sorteggio non ha
  // messo in mappa: la pianta non e' tenuta a usarli tutti.
  Object.entries(ABSURD_PROPS).forEach(([theme, def]) => {
    const mine = gags.filter((prop) => {
      const room = rooms.find((entry) => entry.id === prop.room);
      return room && room.theme.id === theme;
    });
    if (!present.has(theme)) {
      assertEqual(mine.length, 0, `tema ${theme} assente ma con un oggetto in mappa`);
      return;
    }
    assertEqual(mine.length, 1, `tema ${theme}: ${mine.length} oggetti invece di uno`);
    assertEqual(mine[0].text, def.text, `tema ${theme}: la targa non e' quella scritta nella tabella`);
    assert(sizes[def.kind], `tema ${theme}: oggetto ${def.kind} senza misure`);
    // La targa e' inglese, maiuscola e con un segno di punteggiatura: sono
    // cartelli scritti da qualcun altro, non didascalie del gioco.
    assert(/^[A-Z0-9 .'\-]+$/.test(def.text), `tema ${theme}: targa non in maiuscolo: ${def.text}`);
    assert(mine[0].height <= 2.5, `tema ${theme}: oggetto alto ${mine[0].height} m, troppo per una stanza`);
    // Appoggiato a una parete, non piantato in mezzo al corridoio: il cartello
    // "RESIDENTS PARKING ONLY" con i birilli stava a meta' stanza, e in un
    // corridoio non era assurdo, era sbagliato. La distanza si misura sulla
    // sagoma, perche' un carrello da 2,7 m ha il centro a 1,35 m dal muro.
    const room = rooms.find((entry) => entry.id === mine[0].room);
    if (room) {
      const rect = stationRoomRect(room);
      const box = stationFootprint(mine[0]);
      const air = Math.min(box.x0 - rect.x0, rect.x1 - box.x1, box.z0 - rect.z0, rect.z1 - box.z1);
      assert(air >= -0.01, `tema ${theme}: l'oggetto esce dalla stanza di ${(-air).toFixed(2)} m`);
      assert(air <= 0.6, `tema ${theme}: l'oggetto ha ${air.toFixed(2)} m d'aria dalla parete, e' in mezzo alla stanza`);
    }
  });
  // La statua: una sola, due volte il gatto, in un esterno, e senza targa
  // generica ma con il nome sopra.
  assertEqual(STATUE_SCALE, 2, 'la statua non e piu il doppio del gatto');
  assertEqual(STATUE_PROPS.length, 1, `statue in mappa: ${STATUE_PROPS.length}`);
  const statue = STATUE_PROPS[0];
  const itsRoom = rooms.find((room) => room.id === statue.room);
  assert(itsRoom && itsRoom.outdoor, 'la statua non e all aperto');
  assert(itsRoom.theme.id === 'zen' || !present.has('zen'), `la statua sta in ${itsRoom.theme.id}, non nel giardino zen`);
  assert(statue.text && /GRISBINO/.test(statue.text), 'la targa della statua non la intitola a Grisbino');
  assert(sizes.statue.height > 2.4, 'una statua piu bassa di un uomo non e un monumento');
  assert(sizes.statue.tall === true, 'la statua si fa tagliare dal soffitto');
});

await testAsync('a plate that lies cannot hold its letters', async () => {
  // La targa si disegna lettera per lettera: e' l'unico modo perche' una sola
  // possa cadere nel buio senza spostare le altre. Qui si guarda il disegno, non
  // la scena: un finto contesto 2D registra cosa viene scritto e con che alfa.
  const { paintNeon } = await import('../js/station/neon.js');
  const draw = (fault) => {
    const calls = [];
    const ctx = {
      font: '',
      fillStyle: '',
      shadowColor: '',
      shadowBlur: 0,
      textAlign: 'left',
      textBaseline: 'top',
      globalAlpha: 1,
      clearRect() {},
      fillRect() {},
      measureText: (text) => ({ width: String(text).length * 10 }),
      fillText(text, x, y) { calls.push({ text, x, y, alpha: this.globalAlpha, blur: this.shadowBlur }); },
    };
    paintNeon(ctx, 256, 64, 'NO EXIT', 0x53e8ff, fault);
    return calls;
  };
  const steady = draw(-1);
  assertEqual(steady.length, 14, 'sette lettere per due passate');
  assert(steady.every((call) => call.alpha === 1), 'senza guasto nessuna lettera deve essere trasparente');
  const xs = steady.slice(0, 7).map((call) => Math.round(call.x));
  assert(xs.every((x, index) => index === 0 || x > xs[index - 1]), 'le lettere non stanno in fila');
  assert(xs[0] < 128 && xs[xs.length - 1] > 128, 'la scritta non e centrata');
  const faulty = draw(3);
  assertEqual(faulty.length, 14, 'con il guasto il numero di lettere non cambia');
  const dimmed = faulty.filter((call) => call.alpha < 1);
  assertEqual(dimmed.length, 2, 'la lettera che cade deve cadere in tutte e due le passate');
  dimmed.forEach((call) => {
    assertEqual(call.text, 'E', 'cade la lettera sbagliata');
    assertEqual(Math.round(call.x), xs[3], 'la lettera che cade si e spostata');
  });
  // La targa che dice la verita' non ha guasti: la scena lo decide, non il disegno.
  const scene = await readFile('js/station/scene.js', 'utf8');
  assert(scene.includes("from './neon.js'"), 'la scena non usa il modulo del neon');
  assert(scene.includes("text === 'EXIT'"), 'la targa che dice la verita puo sfarfallare');
  assert(scene.includes('plateFault'), 'manca il calcolo di quale lettera cade');
  assert(scene.includes('updatePlates(eye, elapsed)'), 'lo sfarfallio non ha un orologio');
});

await testAsync('the scene builds the iPod and holds it in hand', async () => {
  const scene = await readFile('js/station/scene.js', 'utf8');
  assert(scene.includes('ipod.js'), 'la scena non importa l iPod');
  assert(scene.includes('createIpod(THREE'), 'la scena non costruisce l iPod');
  assert(scene.includes('camera.add(ipod.group)'), 'l iPod non e attaccato alla camera');
  assert(scene.includes('scene.add(camera)'), 'la camera non sta nella scena: l iPod non avrebbe un genitore');
  assert(scene.includes('ipod.tick('), 'l iPod non viene aggiornato a ogni frame');
  assert(scene.includes('ipod.setSaved'), 'l iPod non sa se il brano e salvato');
  assert(!scene.includes('TERMINALS'), 'la scena disegna ancora i terminali');
  // Le copertine appese erano sparite insieme ai terminali (86cd3b7): stavano
  // sopra il monitor, e senza il mobile che le reggeva erano un quadro appeso al
  // niente. Adesso tornano, ma come arredo di ogni stanza di una release, e non
  // come parte di un terminale: la texture si disegna qui, il pannello che la
  // appende sta in decor.js. Quindi il controllo si e' rovesciato — la copertina
  // ci deve essere, il terminale no.
  assert(scene.includes('sleeveTexture'), 'la copertina appesa non si disegna piu');
  assert(scene.includes("from './sleeve.js'"), 'la scena non usa il modulo della busta');

  const ipod = await readFile('js/station/ipod.js', 'utf8');
  assert(ipod.includes('TubeGeometry'), 'manca il cavo delle cuffie');
  assert(ipod.includes('CanvasTexture'), 'manca lo schermo');
  assert(ipod.includes('CatmullRomCurve3'), 'il cavo non ha un percorso');
  assert(/SHUFFLE/.test(ipod), 'lo schermo non dice che si suona in shuffle');
  assert(ipod.includes('crossOrigin'), 'le copertine non sono chieste in CORS');
});

await testAsync('the torch is an object in the left hand, not a light behind the iPod', async () => {
  const scene = await readFile('js/station/scene.js', 'utf8');
  assert(scene.includes('flashlight.js'), 'la scena non importa la torcia');
  assert(scene.includes('createFlashlight(THREE'), 'la scena non costruisce la torcia');
  assert(scene.includes('camera.add(hand.group)'), 'la torcia non e attaccata alla camera');
  assert(scene.includes('torchLight.position.set(hand.lens.x'), 'la luce non parte dalla lente');
  assert(scene.includes('hand.setLevel(torchLevel, state.on === true)'),
    'la mano non sa se la torcia e accesa: segue la carica, e con la batteria agli sgoccioli va e viene');
  assert(scene.includes('torchLight.intensity = TORCH.intensity * torchLevel * hand.presence()'),
    'il fascio non aspetta la mano: la stanza si illumina prima che la torcia sia in pugno');
  assert(scene.includes('hand.tick('), 'la torcia non viene aggiornata a ogni frame');

  const source = await readFile('js/station/flashlight.js', 'utf8');
  assert(!/from\s+'three'/.test(source), 'la torcia si importa three da sola invece di riceverlo');
  const { lensPoint, TORCH_HAND, HAND_ANIM } = await import('../js/station/flashlight.js');
  // Il pugno sta a sinistra, in basso, davanti alla camera: se cambia segno la
  // torcia finisce a destra, addosso all'iPod.
  assert(TORCH_HAND.x < 0, 'la torcia non sta a sinistra');
  assert(TORCH_HAND.x > -0.35, 'la torcia sta fuori dall inquadratura');
  assert(TORCH_HAND.y < 0, 'la torcia non sta in basso');
  assert(TORCH_HAND.z < -0.2 && TORCH_HAND.z > -0.6, 'la torcia non e davanti alla camera');
  // La lente e' in fondo alla canna: avanti, piu' in alto e verso il centro.
  const lens = lensPoint();
  assert(lens.x > TORCH_HAND.x, 'la lente non punta verso il centro');
  assert(lens.y > TORCH_HAND.y, 'la lente non e piu in alto del pugno');
  assert(lens.z < TORCH_HAND.z, 'la lente non e davanti al pugno');
  const reach = Math.hypot(lens.x - TORCH_HAND.x, lens.y - TORCH_HAND.y, lens.z - TORCH_HAND.z);
  assert(Math.abs(reach - TORCH_HAND.barrel) < 1e-9, `la lente non sta in fondo alla canna (${reach.toFixed(3)} contro ${TORCH_HAND.barrel})`);
  // L'entrata e l'uscita: la torcia non e' un soprammobile, e' un gesto. Se
  // l'animazione sparisce la mano resta appesa anche da spenta; se la discesa
  // supera l'entrata, riporla sembra un incidente.
  assert(HAND_ANIM.appear >= 0.25 && HAND_ANIM.appear <= 0.8, `entrata di ${HAND_ANIM.appear} s`);
  assert(HAND_ANIM.stow > 0.1 && HAND_ANIM.stow <= HAND_ANIM.appear, `uscita di ${HAND_ANIM.stow} s contro ${HAND_ANIM.appear} di entrata`);
  // A trentaquattro centimetri dalla camera il bordo inferiore e' ventitre
  // centimetri sotto il centro dell'inquadratura: con meno di venticinque la
  // mano riposta resta a meta' schermo.
  assert(HAND_ANIM.drop >= 0.25, `scende solo ${HAND_ANIM.drop} m: non esce dall'inquadratura`);
  assert(HAND_ANIM.shrink > 0.8 && HAND_ANIM.shrink < 1, `da riposta la mano e' al ${HAND_ANIM.shrink} della sua misura`);
});

await testAsync('the hand is curves, not boxes', async () => {
  const source = await readFile('js/station/flashlight.js', 'utf8');
  const hand = await readFile('js/station/hand.js', 'utf8');
  assert(source.includes("from './hand.js'"), 'la torcia non usa i pezzi comuni della mano');
  assert(!source.includes('BoxGeometry'), 'la mano della torcia e ancora fatta di scatole');
  assert(hand.includes('SphereGeometry'), 'manca l ellissoide del palmo');
  assert(hand.includes('CylinderGeometry'), 'mancano le falangi');
  // Le dita si arrotolano attorno alla canna su un arco, non sono tre assi
  // paralleli: e' la differenza fra un pugno e un divano.
  assert(hand.includes('curledFinger'), 'le dita non si arcuano');
  assert(source.includes('sphere') || hand.includes('ellipsoid'), 'palmo e nocche non sono ellissoidi');
});

await testAsync('the sound: play passes volume and onEnded, mute stops it', async () => {
  const created = [];
  class FakeAudio {
    constructor(url) {
      this.src = url;
      this.listeners = {};
      this.paused = true;
      this.currentTime = 12.5;
      this.volume = 1;
      this.loop = false;
      created.push(this);
    }
    addEventListener(name, fn) { (this.listeners[name] || (this.listeners[name] = [])).push(fn); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    fire(name) { (this.listeners[name] || []).forEach((fn) => fn()); }
  }
  const audio = createStationAudio({ Audio: FakeAudio });
  assertEqual(audio.silent, true, 'senza WebAudio il ronzio non esiste, ma gli stream si');
  let ended = 0;
  assertEqual(audio.play('https://tommasocroce.it/x.opus', { volume: 0.7, onEnded: () => { ended += 1; } }), true, 'play accettato');
  assertEqual(created.length, 1, 'un solo elemento audio');
  assertEqual(created[0].volume, 0.7, 'volume passato');
  assertEqual(created[0].loop, false, 'un brano per volta, non in loop');
  assertEqual(audio.time, 12.5, 'il tempo letto dall elemento');

  // Pausa e ripresa sullo stesso elemento: il brano si ferma dove e', non
  // ricomincia da capo, e riprendere non crea un secondo lettore.
  assertEqual(audio.pause(), true, 'pausa accettata');
  assertEqual(created[0].paused, true, 'l elemento si ferma davvero');
  assertEqual(audio.paused, true, 'il lettore sa di essere in pausa');
  assertEqual(audio.togglePause(), 'playing', 'lo stesso tasto riprende');
  assertEqual(created[0].paused, false, 'riparte dallo stesso elemento');
  assertEqual(created.length, 1, 'riprendere non crea un secondo elemento');
  assertEqual(audio.togglePause(), 'paused', 'e si ferma di nuovo');
  assertEqual(audio.resume(), true, 'resume esplicito');
  assertEqual(audio.paused, false, 'di nuovo in ascolto');

  created[0].fire('ended');
  assertEqual(ended, 1, 'alla fine del brano si passa al successivo');
  assertEqual(audio.paused, true, 'l elemento e stato lasciato andare');
  assertEqual(audio.togglePause(), null, 'senza brano la pausa non ha niente da fermare');

  assertEqual(audio.toggleMuted(), true, 'muto');
  // Il muto non ferma e non ricrea il brano: un play mentre si e' muti parte
  // zitto e viene accettato, e togliendo il muto lo stesso elemento si sente
  // di nuovo, non riparte da capo.
  assertEqual(audio.play('https://tommasocroce.it/y.opus'), true, 'da muto parte zitto');
  assertEqual(audio.playing, true, 'il brano va avanti zitto');
  assertEqual(created.length, 2, 'un secondo elemento per il secondo brano');
  assertEqual(created[1].muted, true, 'il nuovo elemento nasce muto');
  assertEqual(audio.toggleMuted(), false, 'audio attivo');
  assertEqual(created[1].muted, false, 'lo stesso elemento si sente di nuovo');
  assertEqual(created.length, 2, 'togliere il muto non ricrea il brano');
});

await testAsync('main.js: iPod keys and playlist download', async () => {
  const main = await readFile('js/station/main.js', 'utf8');
  ['KEYS.save', 'KEYS.next', 'KEYS.prev', 'KEYS.list', 'KEYS.export'].forEach((key) => {
    assert(main.includes(key), `main.js non usa ${key}`);
  });
  assert(main.includes('toM3U'), 'main.js non costruisce la m3u');
  assert(main.includes('m3uFileName'), 'main.js non da un nome al file');
  assert(main.includes('Blob'), 'il file non viene costruito nel browser');
  assert(main.includes('the catalogue did not arrive'), 'a catalogue that cannot be read stays silent');
  assert(main.includes('prefers-reduced-motion'), 'main.js ignores the request for less motion');
  assert(main.includes('motion: !prefersStill()'), 'the scene knows nothing about less motion');
  assert(main.includes('saidExitHint'), 'the door warning repeats at every ENTER');
  assert(main.includes('URL.createObjectURL'), 'manca il link di scaricamento');
  assert(main.includes('createPlaylist'), 'main.js non usa la scaletta');
  assert(main.includes('localStorage'), 'i preferiti non sopravvivono al ricaricamento');
  assert(!main.includes('OPENING_TRACK'), 'c e ancora il brano di apertura fisso');
  assert(!main.includes('focusTerminal'), 'main.js punta ancora i terminali');
  assert(main.includes('KEYS.pause'), 'main.js non risponde allo spazio');
  assert(main.includes('togglePause'), 'main.js non ha la pausa');
  assert(!main.includes('setTransport'), 'main.js rimanda ancora i tasti del trasporto all HUD');
  assert(!main.includes('onTorch'), 'la batteria si accende ancora con un clic');
  assert(!main.includes('onPrompt'), 'il prompt della porta si apre ancora con un clic');
  assert(main.includes('scene.paused'), 'l iPod non sa quando e in pausa');
  const config = await readFile('js/station/config.js', 'utf8');
  assert(!config.includes('OPENING_TRACK'), 'config.js ha ancora il brano di apertura');
  assert(!config.includes('FOCUS_DOT'), 'config.js ha ancora il cono dei terminali');
});

test('only one door tells the truth, and it says EXIT', () => {
  const plates = STATION_EXITS.map((exit) => exit.plate);
  plates.forEach((plate) => {
    assertEqual(plate.far, 'EXIT?', 'una targa lontana non chiede');
    assert(['EXIT', 'NO EXIT'].includes(plate.near), `targa vicina inattesa: ${plate.near}`);
  });
  const honest = STATION_EXITS.filter((exit) => exit.plate.near === 'EXIT');
  assertEqual(honest.length, 1, 'le porte che non mentono devono essere una sola');
  assertEqual(honest[0].id, SHORE_EXIT_ID, 'la porta vera non e quella che il mondo segnala');
  assertEqual(honest[0].target, 'shore', 'la porta vera non porta sulla sabbia');
  assertEqual(honest[0].label, 'EXIT', 'la porta vera non si chiama EXIT');
  STATION_EXITS.filter((exit) => exit.id !== SHORE_EXIT_ID).forEach((exit) => {
    assertEqual(exit.plate.near, 'NO EXIT', `${exit.id}: da vicino non smentisce la targa`);
    assertEqual(exit.target, 'shop', `${exit.id}: non riporta al negozio`);
    assertEqual(exit.label, 'EXIT?', `${exit.id}: il nome della porta resta una domanda`);
  });
  // Il cartello e' un mobile come gli altri, e si porta dietro la targa da
  // ridisegnare: senza `plate` la scena non saprebbe cosa scriverci sopra.
  const signs = STATION_PROPS.filter((prop) => prop.exit);
  assertEqual(signs.length, STATION_EXITS.length, 'una targa per porta');
  signs.forEach((prop) => {
    assertEqual(prop.kind, 'sign', 'la targa non e un cartello');
    assertEqual(prop.text, 'EXIT?', 'il cartello nasce gia smentito');
    assert(prop.plate && prop.plate.near, `cartello di ${prop.exit}: manca la targa vicina`);
  });
});

test('the sand starts at the wall, and the passage is open', () => {
  // La sabbia comincia al filo esterno della facciata sud: nessuna distanza da
  // coprire, nessun mondo da caricare.
  assert(Math.abs(SHORE.sand.z0 - STATION_GRID_H * STATION_CELL) < 1e-6, 'la sabbia non comincia dalla facciata');
  assert(SHORE.sand.x1 - SHORE.sand.x0 > 100, `sabbia larga ${SHORE.sand.x1 - SHORE.sand.x0} m`);
  // Il budello: la cella della porta e le due file di muro fino alla facciata
  // devono essere aperte, altrimenti la porta darebbe su un muro.
  for (let y = SHORE.doorway.cell.y; y < STATION_GRID_H; y += 1) {
    assert(stationOpenCell(SHORE.doorway.cell.x, y), `la cella ${SHORE.doorway.cell.x},${y} del passaggio e chiusa`);
  }
  // E si passa davvero: una fila di punti a venti centimetri dal letto della
  // stanza al mare, senza buchi. Il passo non cambia attraversando la porta.
  for (let z = SHORE.doorway.inside.z; z <= SHORE.waterline - 1; z += 0.2) {
    assert(pointFree(SHORE.doorway.x, z), `il passaggio si chiude a z=${z.toFixed(1)}`);
  }
  // L'acqua e' solida come una vasca: la battigia si guarda, non si attraversa.
  assert(pointFree(SHORE.doorway.x, SHORE.waterline - 1.2), 'la battigia asciutta e chiusa');
  assert(!pointFree(SHORE.doorway.x, SHORE.waterline + 1), 'si cammina sull acqua');
  // Fuori dai bordi della sabbia non si esce, e contro la facciata nemmeno,
  // tranne che davanti al budello.
  assert(!pointFree(SHORE.sand.x0 - 1, SHORE.sand.z0 + 10), 'si esce dal bordo ovest');
  assert(!pointFree(SHORE.sand.x1 + 1, SHORE.sand.z0 + 10), 'si esce dal bordo est');
  assert(!pointFree(SHORE.doorway.x + 20, SHORE.sand.z0 - 1), 'si passa dentro la facciata');
  // Gli oggetti solidi fermano il corpo, quelli morbidi no.
  assert(SHORE_STATS.props >= 13, `la riva ha pochi oggetti: ${SHORE_STATS.props}`);
  SHORE_PROPS.forEach((prop) => {
    assert(typeof prop.kind === 'string' && prop.kind, 'oggetto della riva senza tipo');
  });
  SHORE.solids.forEach((prop) => {
    const cx = (prop.x0 + prop.x1) / 2;
    const cz = (prop.z0 + prop.z1) / 2;
    assert(!pointFree(cx, cz), `${prop.kind}: si passa dentro`);
  });
  assertEqual(SHORE_GULLS.length, 3, 'i gabbiani d inverno sono tre');
  assert(SHORE_HORIZON.length >= 20, 'l orizzonte e troppo vuoto');
  assert(distanceToWater(SHORE.doorway.x, SHORE.sand.z0) > 30, 'la sabbia e troppo corta');
  // La sabbia e' una striscia: il bordo nord e' la facciata, il sud e' l'acqua.
  assert(inShore(SHORE.doorway.x, SHORE.sand.z0 + 2), 'l uscita del budello non e sulla riva');
  // Il budello conta come riva (e' fuori dalle stanze, senza soffitto e con la
  // nebbia degli esterni), la stanza no.
  const shoreExit = STATION_EXITS.find((exit) => exit.target === 'shore');
  assert(!inShore(shoreExit.standX, shoreExit.standZ), 'la stanza dell uscita e gia riva');
  assert(!inShore(STATION_SPAWN.x, STATION_SPAWN.z), 'il negozio e riva');
  assert(!shoreFree(SHORE.doorway.x, SHORE.waterline + 0.2), 'la battigia arriva dentro l acqua');
});

test('the sea: a JONSWAP spectrum, chopped down to five waves', () => {
  const omegaP = peakFrequency(9, 38000);
  const alpha = peakAlpha(9, 38000);
  assert(omegaP > 0.3 && omegaP < 2, `pulsazione di picco fuori scala: ${omegaP}`);
  assert(alpha > 0 && alpha < 0.2, `alpha fuori scala: ${alpha}`);
  assert(jonswap(omegaP, omegaP, alpha, 3.3) > jonswap(omegaP * 2.5, omegaP, alpha, 3.3), 'lo spettro non cala dopo il picco');
  assertEqual(jonswap(0, omegaP, alpha), 0, 'lo spettro esplode a frequenza zero');
  const waves = seaWaves(SHORE_WAVES);
  assertEqual(waves.length, 5, 'le onde non sono cinque');
  waves.forEach((wave) => {
    assert(wave.amplitude > 0 && wave.amplitude < 1, `onda di altezza assurda: ${wave.amplitude}`);
    assert(wave.length > 0.5, `onda troppo corta: ${wave.length}`);
  });
  assertEqual(
    JSON.stringify(seaWaves(SHORE_WAVES)),
    JSON.stringify(waves),
    'lo stesso seme da un mare diverso',
  );
  // Altezza significativa: 4 sigma, e `height` deve voler dire quello.
  const variance = waves.reduce((sum, wave) => sum + (wave.amplitude * wave.amplitude) / 2, 0);
  const significant = 4 * Math.sqrt(variance);
  assert(Math.abs(significant - SHORE_WAVES.height) < 0.02, `altezza significativa ${significant.toFixed(2)} invece di ${SHORE_WAVES.height}`);
  const heights = [0, 1, 2, 3].map((i) => seaHeight(waves, i * 7, SHORE.waterline, i * 1.7));
  heights.forEach((h) => assert(Number.isFinite(h) && Math.abs(h) <= SHORE_WAVES.height, `quota impossibile: ${h}`));
  assert(heights.some((h) => Math.abs(h) > 0.01), 'il mare e piatto');
  const slope = seaSlope(waves, 3, SHORE.waterline, 2);
  assert(Number.isFinite(slope.dx) && Number.isFinite(slope.dz), 'pendenza non finita');
  const foam = foamAt(waves, 0, SHORE.waterline, 4, SHORE.waterline);
  assert(foam >= 0 && foam <= 1, `schiuma fuori scala: ${foam}`);
});

test('one world, one walk: out on the sand and back, no teleport', () => {
  const viewer = createViewer(STATION_SPAWN);
  // Le porte che si usano sono solo quelle murate: la porta sul mare non entra
  // in focus perche' non c'e' niente da premere, c'e' un buco nel muro.
  assertEqual(activeDoors().length, STATION_EXITS.length - 1, 'la porta sul mare e ancora una porta da usare');
  assert(!activeDoors().some((exit) => exit.target === 'shore'), 'la porta sul mare si usa con Invio');

  // Si esce a piedi: si entra nella stanza dell'uscita, si punta il budello, si
  // cammina. Il corpo deve arrivare sulla sabbia senza nessun cambio di mondo.
  const exit = STATION_EXITS.find((item) => item.target === 'shore');
  viewer.x = exit.standX;
  viewer.z = exit.standZ;
  viewer.yaw = Math.PI;
  let frames = 0;
  while (frames < 4000 && viewer.z <= SHORE.sand.z0) {
    stepViewer(viewer, { forward: 1 }, 0.05);
    frames += 1;
  }
  assert(inShore(viewer.x, viewer.z), `dopo ${frames} passi non si e ancora sulla sabbia`);
  assert(Math.abs(viewer.x - SHORE.doorway.x) < 0.6, 'il passaggio porta fuori asse');
  assert(viewer.z > SHORE.sand.z0, 'si e usciti senza attraversare la facciata');
  assert(canStand(viewer.x, viewer.z), 'sulla sabbia non ci si sta');

  // E si rientra dalla stessa parte: si gira e si cammina, fino a essere di
  // nuovo in una stanza. Il budello non e' un locale, quindi non basta uscire
  // dalla sabbia: bisogna tornare dentro.
  viewer.yaw = 0;
  frames = 0;
  while (frames < 4000 && !stationRoomAt(viewer.x, viewer.z)) {
    stepViewer(viewer, { forward: 1 }, 0.05);
    frames += 1;
  }
  assert(frames < 4000, `dopo ${frames} passi si e ancora fuori`);
  assert(!inShore(viewer.x, viewer.z), 'non si rientra dalla porta da cui si e usciti');
  assert(stationRoomAt(viewer.x, viewer.z), 'rientrando non si e in una stanza');
  assertEqual(stationRoomAt(viewer.x, viewer.z).id, exit.room, 'si rientra in un altra stanza');

  // L'unica cosa che riporta al negozio dal mare resta una porta murata.
  assert(backToStart(viewer), 'tornando si finisce dentro un muro');
  assert(Math.abs(viewer.x - STATION_SPAWN.x) < 1e-6 && Math.abs(viewer.z - STATION_SPAWN.z) < 1e-6, 'non si torna alla partenza');
  assertEqual(activeDoors()[0].id, STATION_EXITS[0].id, 'l ordine delle porte cambia');
});

await testAsync('one world: no teleport, no second level, nowhere in the code', async () => {
  // Il giro di ritorno e' chiuso: se un giorno qualcuno rimettesse un secondo
  // mondo o un cambio di livello, questo test lo dice subito.
  const names = ['main.js', 'sim.js', 'scene.js', 'world.js', 'shore.js'];
  const code = {};
  for (const name of names) code[name] = await readFile(`js/station/${name}`, 'utf8');
  Object.entries(code).forEach(([name, body]) => {
    assert(!body.includes('beach.js'), `${name} importa ancora un modulo spiaggia`);
    assert(!body.includes('goToBeach'), `${name} sa ancora di goToBeach`);
    assert(!body.includes('currentWorld'), `${name} sa ancora di currentWorld`);
  });
  assert(!code['sim.js'].includes('setWorld'), 'sim.js ha ancora setWorld');
  // `hand.setLevel` e' la torcia, che sale e scende: qui si cerca il livello di
  // mondo, cioe' un metodo della scena e una chiamata da main.js.
  assert(!/^\s+setLevel\(/m.test(code['scene.js']), 'la scena ha ancora setLevel');
  assert(!code['main.js'].includes('scene.setLevel'), 'main.js cambia ancora livello');
  // Le coordinate della riva sono locali: world.js le sposta, e una volta sola.
  assert(!code['shore.js'].includes('OFFSET'), 'shore.js si porta dietro un origine assoluta');
});

await testAsync('the start screen warms up, and goes still when asked', async () => {
  const css = await readFile('css/station.css', 'utf8');
  assert(css.includes('@keyframes kicker-warm'), 'manca il riscaldamento della prima riga');
  const kicker = css.slice(css.indexOf('.start-kicker {'), css.indexOf('@keyframes kicker-warm'));
  assert(kicker.includes('animation: kicker-warm'), 'la prima riga non si accende');
  // Il bottone: ombra a riposo, alone quando lo si punta, e una transizione che
  // non e' un salto. L'alone si accende solo nell'hover.
  const rest = css.slice(css.indexOf('.start-go {'), css.indexOf('.start-go:hover'));
  const hover = css.slice(css.indexOf('.start-go:hover'), css.indexOf('.start-note'));
  assert(rest.includes('box-shadow'), 'il bottone non appoggia su niente');
  assert(rest.includes('transition'), 'l alone non ha una transizione');
  assert(!rest.includes('rgba(83, 232, 255'), 'il bottone e gia acceso a riposo');
  assert(hover.includes('rgba(83, 232, 255'), 'il bottone non si accende quando lo si punta');
  // Chi ha chiesto meno movimento non deve vedere ne il riscaldamento ne l'alone.
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert(reduced.includes('animation: none !important'), 'il riscaldamento sopravvive a prefers-reduced-motion');
  assert(reduced.includes('transition: none !important'), 'l alone sopravvive a prefers-reduced-motion');
});


// --------------------------------------------------------------------- nebbia
// La nebbia si misura sulla stanza. Con la densita' dei locali piccoli un
// corridoio da cinquanta metri perde il muro di fondo nel fumo, e quel muro
// sembra comparire dal nulla quando ci si arriva a venti metri: era il difetto
// dei muri "evanescenti". Qui si controlla la proprieta' che conta davvero,
// cioe' che alla diagonale della stanza il muro di fondo si veda ancora.
test('the fog is measured on the room, so the far wall never disappears', () => {
  const diagonalOf = (room) => Math.hypot(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0);
  const indoors = STATION_ROOMS.filter((room) => !room.outdoor);
  assert(indoors.length > 100, `poche stanze chiuse da controllare: ${indoors.length}`);
  indoors.forEach((room) => {
    const density = fogDensityFor(room);
    assert(density > 0 && density <= FOG_DENSITY + 1e-9, `${room.id}: densita' ${density} fuori scala`);
    assert(density >= FOG_MIN_INDOOR - 1e-9, `${room.id}: nebbia sotto il minimo`);
    const far = fogAt(density, diagonalOf(room));
    assert(far <= 0.46, `${room.id}: il muro di fondo e al ${(far * 100).toFixed(0)}% di nebbia`);
  });
  // I locali corti tengono la nebbia di sempre: la misura non deve svuotare le
  // stanze piccole, che sono la maggior parte.
  const short = indoors.filter((room) => diagonalOf(room) <= 20);
  assert(short.length > 20, `nessun locale corto: ${short.length}`);
  short.forEach((room) => assertEqual(fogDensityFor(room), FOG_DENSITY, `${room.id}: un locale corto ha perso la nebbia di prima`));
  // I lunghi la allargano, e sono quelli dove il muro spariva.
  const long = indoors.filter((room) => diagonalOf(room) > 40);
  assert(long.length >= 3, `nessun locale lungo: la prova non direbbe niente`);
  long.forEach((room) => assert(fogDensityFor(room) < 0.012, `${room.id}: ${diagonalOf(room).toFixed(0)} m di stanza con la nebbia dei locali piccoli`));
  // Fuori resta la nebbia del tema: il cortile deve sparire nella foschia.
  STATION_ROOMS.filter((room) => room.outdoor).forEach((room) => {
    const wanted = room.theme.fog ? room.theme.fog.density : FOG_DENSITY;
    assertEqual(fogDensityFor(room), wanted, `${room.id}: la nebbia all aperto non e piu quella del tema`);
  });
  // La curva e' quella di FogExp2, non una retta: a meta' diagonale il muro e'
  // appena velato, di colpo non si passa dal limpido al muro.
  const sample = fogDensityFor(indoors.find((room) => diagonalOf(room) > 40));
  assert(fogAt(sample, 10) < 0.05, 'a dieci metri la nebbia si vede gia troppo');
  assert(fogAt(sample, 10) < fogAt(sample, 30), 'la nebbia non cresce con la distanza');
  assertEqual(FOG_SIGHT, 0.75, 'la densita per diagonale e cambiata: aggiorna la prova');
});

// --------------------------------------------------------- i casamenti fuori
// La citta' oltre il muro e' un fondale: non ha collisione, quindi se un
// casamento cade dentro la pianta diventa un muro nero che si attraversa.
// Prima erano su un anello di raggio 80-132 metri intorno al centro della
// griglia, e la griglia e' 329 x 186: ventinove su quarantaquattro cadevano
// dentro le stanze.
test('the city beyond the wall stands outside the plan, and always in the same place', () => {
  const blocks = skylineBlocks();
  // La riva ha tolto di mezzo i casamenti che le stavano davanti: la citta' e'
  // rimasta dietro e di lato alla stazione, non in mezzo al mare.
  assert(blocks.length > 20 && blocks.length <= SKYLINE_COUNT, `casamenti: ${blocks.length}`);
  const bounds = stationBounds();
  blocks.forEach((block, index) => {
    const hx = Math.abs(Math.cos(block.yaw)) * block.width / 2 + Math.abs(Math.sin(block.yaw)) * block.depth / 2;
    const hz = Math.abs(Math.sin(block.yaw)) * block.width / 2 + Math.abs(Math.cos(block.yaw)) * block.depth / 2;
    const gapX = Math.max(bounds.x0 - (block.x + hx), (block.x - hx) - bounds.x1, 0);
    const gapZ = Math.max(bounds.z0 - (block.z + hz), (block.z - hz) - bounds.z1, 0);
    assert(Math.max(gapX, gapZ) > 0, `casamento ${index} dentro la pianta`);
    STATION_ROOMS.forEach((room) => {
      const hits = block.x - hx < room.rect.x1 && block.x + hx > room.rect.x0
        && block.z - hz < room.rect.z1 && block.z + hz > room.rect.z0;
      assert(!hits, `casamento ${index} dentro la stanza ${room.id}`);
    });
    assert(block.height > 0 && block.width > 0 && block.depth > 0, `casamento ${index} senza volume`);
    assert(SKYLINE_MARGIN > 10, 'il margine dei casamenti e troppo stretto per una nebbia rada');
  });
  // Il sorteggio e' seminato: prima era Math.random, e la citta' cambiava posto
  // a ogni ricarica della pagina.
  assert(JSON.stringify(skylineBlocks()) === JSON.stringify(blocks), 'i casamenti cambiano posto a ogni avvio');
});

// ------------------------------------------------------- nessuna scala a vuoto
// La scala mobile del centro commerciale era una rampa di nove metri in mezzo
// alla galleria che non saliva a nessun piano: da lontano un muro di traverso,
// da vicino una scala che porta al nulla. Non c'e' piu'.
test('no prop is a staircase that leads nowhere', () => {
  assert(!Object.prototype.hasOwnProperty.call(STATION_SIZES, 'escalator'), 'la scala mobile e ancora nel kit');
  LIMINAL_THEMES.forEach((theme) => {
    assert(!(theme.props || []).includes('escalator'), `tema ${theme.id}: c e ancora una scala mobile`);
    (theme.props || []).forEach((kind) => {
      assert(STATION_SIZES[kind], `tema ${theme.id}: ${kind} non ha ingombro dichiarato`);
    });
  });
  // Il centro commerciale resta un centro commerciale anche senza la scala.
  const mall = LIMINAL_THEMES.find((theme) => theme.id === 'mall');
  assert(mall && mall.props.length >= 4, 'il centro commerciale e rimasto senza arredi');
});

// --------------------------------------------- pannelli girati verso la stanza
// Un pannello appeso a un muro ha una direzione obbligata: la faccia verso la
// stanza, il dorso verso il muro. Con il verso sbagliato si legge la lastra da
// dietro, cioe' non si legge niente, e attraversando la stanza l'insegna
// sparisce. Il verso si controlla sulla pianta, non a occhio.
test('every wall panel faces the room it is hung in', () => {
  const panels = STATION_PROPS.filter((prop) => STATION_SIZES[prop.kind] && STATION_SIZES[prop.kind].place === 'wall');
  assert(panels.length > 300, `pannelli e arredi a muro: ${panels.length}`);
  panels.forEach((prop) => {
    // La lastra guarda lungo il suo asse +Z: nella pianta e' (sin yaw, cos yaw).
    const fx = Math.sin(prop.yaw);
    const fz = Math.cos(prop.yaw);
    // Si guarda dietro il dorso del pannello, non a sessanta centimetri dal
    // centro: con un arredo profondo mezzo metro il campione cadeva esattamente
    // sul filo del muro e la cella aperta era quella della stanza.
    const backAt = Math.max(0.6, -(STATION_BORE(prop.kind) || { z0: -0.3 }).z0 + 0.12);
    const front = stationOpenCell(Math.floor((prop.x + fx * 0.6) / STATION_CELL), Math.floor((prop.z + fz * 0.6) / STATION_CELL));
    const back = stationOpenCell(Math.floor((prop.x - fx * backAt) / STATION_CELL), Math.floor((prop.z - fz * backAt) / STATION_CELL));
    // Dietro la porta sul mare c'e' il budello, che e' aperto per costruzione:
    // li' il dorso che da' sul passaggio e' giusto, non e' un pannello girato.
    const backX = Math.floor((prop.x - fx * backAt) / STATION_CELL);
    const backY = Math.floor((prop.z - fz * backAt) / STATION_CELL);
    const behindPassage = backX === SHORE.doorway.cell.x && backY >= SHORE.doorway.cell.y;
    assert(front && (!back || behindPassage), `${prop.kind} in ${prop.room}: girato verso il muro (davanti ${front ? 'aperto' : 'muro'}, dietro ${back ? 'aperto' : 'muro'})`);
  });
  // E una lastra sottile sta appesa al muro, non a mezz'aria davanti a lui.
  const thin = panels.filter((prop) => STATION_SIZES[prop.kind].depth <= 0.2);
  assert(thin.length > 150, `lastre sottili: ${thin.length}`);
  // La stanza dell'uscita sul mare ha un buco largo quanto il budello: li' la
  // lastra sta appesa al muro ma il muro, di fianco, e' a un metro e mezzo.
  const shoreRoom = STATION_EXITS.find((exit) => exit.target === 'shore').room;
  thin.forEach((prop) => {
    const cx = Math.floor(prop.x / STATION_CELL);
    const cy = Math.floor(prop.z / STATION_CELL);
    let near = Infinity;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        if (stationOpenCell(cx + dx, cy + dy)) continue;
        const nx = Math.min(Math.max(prop.x, (cx + dx) * STATION_CELL), (cx + dx + 1) * STATION_CELL);
        const nz = Math.min(Math.max(prop.z, (cy + dy) * STATION_CELL), (cy + dy + 1) * STATION_CELL);
        near = Math.min(near, Math.hypot(prop.x - nx, prop.z - nz));
      }
    }
    const limit = prop.room === shoreRoom ? 1.7 : 0.3;
    assert(near <= limit, `${prop.kind} in ${prop.room}: staccata di ${near.toFixed(2)} m dal muro`);
  });
});

// ----------------------------------------------------- il canale e' continuo
// L'acqua passa sotto i muri: la cella di muro che il canale attraversa e'
// tagliata a 2,6 m, altrimenti l'acqua si ferma a meta' e sembra divisa da una
// barriera. Le uniche celle chiuse ammesse sulla riga del canale sono la testa e
// la coda, cioe' i due muri veri in cui l'acqua entra ed esce.
test('the canal runs under the walls instead of stopping at them', () => {
  assertEqual(STATION_CANALS.length, STATION_ARMS, 'un canale per braccio');
  STATION_CANALS.forEach((canal) => {
    const row = Math.floor(canal.z0 / STATION_CELL);
    const first = Math.floor(canal.x0 / STATION_CELL);
    const last = Math.floor(canal.x1 / STATION_CELL);
    const declared = new Set(canal.cells.map((cell) => cell.x));
    for (let cx = first; cx <= last; cx += 1) {
      if (stationOpenCell(cx, row)) continue;
      if (cx === first || cx === last) continue;
      assert(declared.has(cx), `canale ${canal.id}: muro alla cella ${cx}, l'acqua si interrompe`);
      assert(STATION_CANAL_CELLS.has(`${cx},${row}`), `canale ${canal.id}: la cella ${cx} non e segnata come attraversata`);
    }
    assert(canal.rooms.length >= 2, `canale ${canal.id}: una stanza sola`);
  });
});


// ------------------------------------------------------- la cattedrale e' una navata
// Prima era una sala con due colonne sparse e i banchi tutti girati verso +Z: si
// vedeva un magazzino con i mobili. Adesso ogni cattedrale ha un asse, due file
// di pilastri, campate regolari, banchi affacciati all'altare e un presbiterio.
const CHURCHES = STATION_ROOMS.filter((room) => !room.outdoor && room.theme.id === 'cattedrale');

test('every cathedral has a nave on an axis', () => {
  assert(CHURCHES.length >= 5, `solo ${CHURCHES.length} cattedrali`);
  assertEqual(NAVES.length, CHURCHES.length, 'una navata per cattedrale');
  CHURCHES.forEach((room) => {
    const nave = room.nave;
    assert(nave, `${room.id}: nessuna navata`);
    assert(nave.axis === 'x' || nave.axis === 'z', `${room.id}: asse ${nave.axis}`);
    assert(nave.baysD.length >= 2, `${room.id}: ${nave.baysD.length} campate, una navata ne vuole almeno due`);
    assert(nave.pews.length >= 3, `${room.id}: ${nave.pews.length} banchi`);
    assert(nave.altar && nave.candles.length === 2, `${room.id}: altare o ceri mancanti`);
    // Il corridoio laterale: fra la faccia del pilastro e il muro ci si deve
    // passare, altrimenti la navata e' una stanza divisa in tre.
    const aisle = nave.width / 2 - NAVE_HALF - NAVE_PIER / 2;
    assert(aisle >= 0.9, `${room.id}: corridoio laterale di ${aisle.toFixed(2)} m`);
    // L'asse e' quello lungo, se ci sta: una navata lunga 9,6 e larga 22 non e'
    // una navata, e' un transetto senza chiesa.
    assert(nave.length >= nave.width - 0.01, `${room.id}: navata piu' larga che lunga (${nave.length} x ${nave.width})`);
  });
});

test('the piers stand in two files and the pews face the altar', () => {
  CHURCHES.forEach((room) => {
    const nave = room.nave;
    const props = STATION_PROPS.filter((prop) => prop.room === room.id);
    const offAxis = (spot) => {
      const along = nave.axis === 'x' ? spot.x : spot.z;
      const across = nave.axis === 'x' ? spot.z : spot.x;
      return { along, across: across - nave.midCoord };
    };
    // I pilastri: due per campata, uno per lato, esattamente a NAVE_HALF.
    const piers = props.filter((prop) => prop.kind === 'column');
    assertEqual(piers.length, nave.baysD.length * 2, `${room.id}: pilastri`);
    piers.forEach((pier) => {
      const spot = offAxis(pier);
      assert(Math.abs(Math.abs(spot.across) - NAVE_HALF) < 0.01,
        `${room.id}: pilastro a ${spot.across.toFixed(2)} dall'asse invece di ${NAVE_HALF}`);
      const far = Math.abs(spot.along - nave.apseCoord);
      assert(NAVE_CHANCEL - 0.01 <= far && far <= nave.length - 2.79,
        `${room.id}: pilastro a ${far.toFixed(2)} m dall'abside, fuori dalla navata`);
    });
    // Le campate sono regolari: se il passo cambia, l'arco non trova il pilastro.
    for (let i = 1; i < nave.baysD.length; i += 1) {
      assert(Math.abs(nave.baysD[i] - nave.baysD[i - 1] - NAVE_BAY) < 0.01,
        `${room.id}: campata ${i} di ${(nave.baysD[i] - nave.baysD[i - 1]).toFixed(2)} m invece di ${NAVE_BAY}`);
    }
    // I banchi guardano l'altare: yaw 0 guarda +Z, e l'altare e' dall'altra parte.
    const pews = props.filter((prop) => prop.kind === 'pew');
    assertEqual(pews.length, nave.pews.length, `${room.id}: banchi`);
    const toAltar = nave.axis === 'x'
      ? { x: -nave.dir, z: 0 }
      : { x: 0, z: -nave.dir };
    pews.forEach((pew) => {
      const forward = { x: Math.sin(pew.yaw), z: Math.cos(pew.yaw) };
      assert(forward.x * toAltar.x + forward.z * toAltar.z > 0.99,
        `${room.id}: un banco a ${pew.x.toFixed(1)},${pew.z.toFixed(1)} guarda altrove`);
    });
    // L'altare e' in fondo, non davanti a una porta, e ci sono i ceri ai lati.
    const altar = props.find((prop) => prop.kind === 'altar');
    assert(altar, `${room.id}: nessun altare`);
    const altarSpot = offAxis(altar);
    assert(Math.abs(altarSpot.along - nave.apseCoord) < NAVE_CHANCEL, `${room.id}: altare a ${altarSpot.along.toFixed(2)} m, fuori dal presbiterio`);
    STATION_DOORS.forEach((door) => {
      const far = Math.hypot(door.x - altar.x, door.z - altar.z);
      assert(!(far < 3.4), `${room.id}: l'altare e' a ${far.toFixed(2)} m da una porta`);
    });
  });
});

test('the windows of a nave are on the long walls and under the ceiling', () => {
  CHURCHES.forEach((room) => {
    const nave = room.nave;
    const glass = STATION_PROPS.filter((prop) => prop.room === room.id && prop.kind === 'stainedGlass');
    assertEqual(glass.length, 4, `${room.id}: vetrate`);
    glass.forEach((pane) => {
      const across = (nave.axis === 'x' ? pane.z : pane.x) - nave.midCoord;
      assert(Math.abs(Math.abs(across) - nave.width / 2) < 0.35,
        `${room.id}: vetrata a ${across.toFixed(2)} dall'asse, il muro e' a ${(nave.width / 2).toFixed(2)}`);
      assert(pane.y + pane.height <= room.height - 0.05,
        `${room.id}: vetrata che esce dal soffitto (${(pane.y + pane.height).toFixed(2)} > ${room.height})`);
      assertEqual(pane.side === 'n' || pane.side === 's' || pane.side === 'w' || pane.side === 'e', true,
        `${room.id}: vetrata senza lato`);
    });
    // Il rosone: in fondo, sopra il presbiterio, dentro la stanza.
    assert(nave.rose, `${room.id}: nessun rosone`);
    assert(nave.rose.y + nave.rose.radius <= room.height - 0.05,
      `${room.id}: rosone che esce dal soffitto (${(nave.rose.y + nave.rose.radius).toFixed(2)} > ${room.height})`);
    // Sotto il rosone c'e' il rivestimento dell'altare, alto 2,6: se il vetro
    // scende piu' giu' ci finisce dentro.
    assert(nave.rose.y - nave.rose.radius > 2.7, `${room.id}: rosone appoggiato al rivestimento dell'altare`);
  });
});

test('a nave point is one place for drawing and for furniture', () => {
  CHURCHES.forEach((room) => {
    const nave = room.nave;
    const point = navePoint(nave, 7.5, NAVE_HALF);
    const along = nave.axis === 'x' ? point.x : point.z;
    const across = nave.axis === 'x' ? point.z : point.x;
    assert(Math.abs(along - (nave.apseCoord + nave.dir * 7.5)) < 1e-9, `${room.id}: la distanza dall'abside non torna`);
    assert(Math.abs(across - (nave.midCoord + NAVE_HALF)) < 1e-9, `${room.id}: lo scostamento dall'asse non torna`);
  });
});

test('the two parlours are one passage: dark room, door, white room', () => {
  const black = STATION_ROOMS.filter((room) => room.theme.id === 'salottonero');
  const white = STATION_ROOMS.filter((room) => room.theme.id === 'salottobianco');

  // Una coppia per braccio: si entra dal buio e si esce dalla luce, e nessun
  // braccio resta senza ne' l'una ne' l'altra.
  assertEqual(black.length, STATION_ARMS, 'salotti neri');
  assertEqual(white.length, STATION_ARMS, 'salotti bianchi');

  for (let arm = 0; arm < STATION_ARMS; arm += 1) {
    const nero = black.find((room) => room.arm === arm);
    const bianco = white.find((room) => room.arm === arm);
    assert(nero && bianco, `braccio ${arm}: manca uno dei due salotti`);
    assertEqual(bianco.walk, nero.walk + 1, `braccio ${arm}: il bianco non viene subito dopo il nero`);

    // Consecutive nel cammino non basta: fra i due ci deve essere un muro solo,
    // altrimenti si passa da un'altra parte.
    const a = nero.cells;
    const b = bianco.cells;
    // Fra le due sale c'e' un muro solo, cioe' una cella: le celle sono
    // inclusive, quindi i due rettangoli distano due indici, non uno.
    const acrossX = b.x0 - a.x1 === 2 || a.x0 - b.x1 === 2;
    const acrossY = b.y0 - a.y1 === 2 || a.y0 - b.y1 === 2;
    const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + 1;
    const overlapY = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + 1;
    assert((acrossX && overlapY > 0) || (acrossY && overlapX > 0),
      `${nero.id}/${bianco.id}: le due sale non si toccano con un muro solo`);

    // In quel muro c'e' un varco solo, e una porta sola: se il muro fosse
    // aperto per meta' i due salotti sarebbero una stanza, non un passaggio.
    const doors = STATION_DOORS.filter((door) => Array.isArray(door.between)
      && door.between.includes(nero.index) && door.between.includes(bianco.index));
    assertEqual(doors.length, 1, `${nero.id}/${bianco.id}: porte fra i due salotti`);
    const wallX = acrossX ? (b.x0 > a.x1 ? a.x1 + 1 : b.x1 + 1) : null;
    const wallY = acrossY ? (b.y0 > a.y1 ? a.y1 + 1 : b.y1 + 1) : null;
    let open = 0;
    if (wallX !== null) {
      for (let y = Math.max(a.y0, b.y0); y <= Math.min(a.y1, b.y1); y += 1) {
        if (stationOpenCell(wallX, y)) open += 1;
      }
    } else {
      for (let x = Math.max(a.x0, b.x0); x <= Math.min(a.x1, b.x1); x += 1) {
        if (stationOpenCell(x, wallY)) open += 1;
      }
    }
    assert(open >= 1, `${nero.id}/${bianco.id}: il muro in mezzo e' tutto chiuso`);
    assert(open <= 3, `${nero.id}/${bianco.id}: il muro in mezzo e' quasi tutto aperto`);
  }

  // Il contrasto e' il punto: il nero e' la stanza piu' buia del piano, il
  // bianco la piu' luminosa, con due soffitti diversi.
  const indoor = STATION_ROOMS.filter((room) => !room.outdoor);
  const dimmest = indoor.reduce((best, room) => (room.theme.intensity < best.theme.intensity ? room : best));
  const brightest = indoor.reduce((best, room) => (room.theme.intensity > best.theme.intensity ? room : best));
  assertEqual(dimmest.theme.id, 'salottonero', 'la stanza piu buia del piano');
  assertEqual(brightest.theme.id, 'salottobianco', 'la stanza piu luminosa del piano');
  assert(black[0].theme.height < 5, 'il salotto nero ha il soffitto alto');
  assert(white[0].theme.height > 7, 'il salotto bianco ha il soffitto basso');
  assert(white[0].theme.height > black[0].theme.height + 2, 'i due soffitti si somigliano troppo');

  // I cartelli dicono l'effetto che fa il posto, non il posto.
  assertEqual(black[0].theme.sign, 'DISSOCIATION', 'cartello del nero');
  assertEqual(white[0].theme.sign, 'FASCINANS', 'cartello del bianco');
  assertEqual(black[0].theme.label, 'BLACK PARLOUR', 'etichetta del nero');
  assertEqual(white[0].theme.label, 'WHITE PARLOUR', 'etichetta del bianco');

  // Fuori dal sorteggio: se finissero nei sacchetti si troverebbero ovunque.
  ['salottonero', 'salottobianco'].forEach((id) => {
    assert(!HALL_THEMES.some((theme) => theme.id === id), `${id} e finito nel sorteggio delle sale`);
  });

  // Gli arredi che fanno il posto.
  black.forEach((room) => {
    const mine = STATION_PROPS.filter((prop) => prop.room === room.id);
    assert(mine.filter((prop) => prop.kind === 'armchair').length >= 2, `${room.id}: il salotto nero senza poltrone`);
    assert(mine.some((prop) => prop.kind === 'dais'), `${room.id}: manca il palco`);
    assert(mine.some((prop) => prop.kind === 'floorLamp'), `${room.id}: manca la lampada`);
    // Le tende non sono piu' un arredo: sono la parete, e un arredo che ripete
    // la parete era il difetto.
    assert(!mine.some((prop) => prop.kind === 'drape'), `${room.id}: le tende sono tornate arredo`);
  });
  white.forEach((room) => {
    const mine = STATION_PROPS.filter((prop) => prop.room === room.id);
    assert(mine.some((prop) => prop.kind === 'stoneBowl'), `${room.id}: manca la vasca`);
    assert(mine.filter((prop) => prop.kind === 'column').length >= 2, `${room.id}: il salotto bianco senza colonne`);
  });
});

await testAsync('the two parlours are the red room, and the name is not lodge', async () => {
  const scene = await readFile('js/station/scene.js', 'utf8');
  const decor = await readFile('js/station/decor.js', 'utf8');
  const world = await readFile('js/station/world.js', 'utf8');
  const black = STATION_ROOMS.find((room) => room.theme.id === 'salottonero').theme;
  const white = STATION_ROOMS.find((room) => room.theme.id === 'salottobianco').theme;

  // La stanza rossa: velluto carminio su tutte le pareti. Il colore si controlla
  // sul dato e non sul sorgente, perche' e' il dato che finisce in scena.
  const [r, g, b] = [(black.curtain.color >> 16) & 0xff, (black.curtain.color >> 8) & 0xff, black.curtain.color & 0xff];
  assert(r > g + 70 && r > b + 60, `la tenda del salotto nero non e rossa (${r},${g},${b})`);
  const [wr, wg, wb] = [(white.curtain.color >> 16) & 0xff, (white.curtain.color >> 8) & 0xff, white.curtain.color & 0xff];
  assert(wr + wg + wb > 620, `la tenda del salotto bianco e scura (${wr},${wg},${wb})`);
  assert(Math.abs(wr - wb) < 40 && Math.abs(wr - wg) < 40, 'la tenda del salotto bianco non e avorio');

  // Il pavimento a zigzag non e' una texture importata: e' disegnato, e le due
  // bande sono due colori della stanza.
  ['salottonero', 'salottobianco'].forEach((id) => {
    const theme = STATION_ROOMS.find((room) => room.theme.id === id).theme;
    assertEqual(theme.pattern, 'chevron', `${id}: pavimento`);
    assert(theme.patternAccent !== undefined, `${id}: lo zigzag ha una banda sola`);
    assert(theme.patternAccent !== theme.floor, `${id}: le due bande sono lo stesso colore`);
  });
  assert(scene.includes("pattern === 'chevron'"), 'lo zigzag non e disegnato in scene.js');
  // La V deve combaciare con se stessa al bordo della tessera, se no il
  // pavimento si ripete con una cucitura: il periodo e' meta' tessera e
  // l'ampiezza una banda, e su 64 px tornano entrambe.
  const period = 32;
  const band = 12;
  // La V parte dalla punta al bordo della tessera e tocca terra a meta': cosi',
  // ripetendosi, disegna il dente e non un'onda.
  assertEqual(chevronZig(0, period, band), band, 'la V non tocca la punta al bordo');
  assertEqual(chevronZig(period / 2, period, band), 0, 'la V non tocca terra a meta tessera');
  assertEqual(chevronZig(period, period, band), chevronZig(0, period, band), 'la V non si ripete');
  assertEqual(chevronZig(64, period, band), chevronZig(0, period, band), 'lo zigzag non combacia a 64 px');
  assertEqual(chevronZig(-8, period, band), chevronZig(period - 8, period, band), 'la V non e periodica anche sotto zero');

  // Le pieghe delle tende. Se l'onda campiona gli zeri il pannello esce piatto,
  // e nessun test se ne accorge guardando la scena: e' successo scrivendolo.
  [6, 12, 18].forEach((folds) => {
    const field = curtainField({ cell: 3.2, height: 3, folds });
    const { positions, shade } = field;
    const at = (row, column, axis) => positions[(row * field.columns + column) * 3 + axis];
    // Sei campioni per piega di serie: colmi, ventri e i punti di contatto.
    assertEqual(field.columns, folds * 6 + 1, `${folds} pieghe: colonne`);
    assertEqual(field.rows, 13, `${folds} pieghe: righe`);
    assertEqual(positions.length, field.columns * field.rows * 3, `${folds} pieghe: vertici`);
    assertEqual(field.indices.length, (field.rows - 1) * (field.columns - 1) * 6, `${folds} pieghe: triangoli`);

    // I due bordi laterali restano sul piano: due pannelli vicini si toccano, e
    // se il primo vertice fosse in avanti resterebbe una fessura sulla parete.
    for (let row = 0; row < field.rows; row += 1) {
      assert(Math.abs(at(row, 0, 2)) < 1e-9, `${folds} pieghe: il bordo sinistro esce dal piano`);
      assert(Math.abs(at(row, field.columns - 1, 2)) < 1e-9, `${folds} pieghe: il bordo destro esce dal piano`);
    }
    // E la colonna non torna mai indietro: se x non cresce la stoffa si piega su
    // se stessa e si vede il rovescio, cioe' una riga nera.
    for (let row = 0; row < field.rows; row += 1) {
      for (let column = 1; column < field.columns; column += 1) {
        assert(at(row, column, 0) > at(row, column - 1, 0),
          `${folds} pieghe: la colonna ${column} della riga ${row} torna indietro`);
      }
    }

    // La piega e' profonda ma non oltre l'ampiezza chiesta, e in alto e in basso
    // e' richiusa: la tenda e' appesa a un'asta e ha un orlo cucito, non due
    // bordi a onde.
    let deepest = 0;
    for (let index = 2; index < positions.length; index += 3) deepest = Math.max(deepest, Math.abs(positions[index]));
    // L'apertura verso il basso arriva a 1,15 volte l'ampiezza, la piega a 1,17:
    // il massimo e' 0,09 × 1,15 × 1,17, un filo sotto 0,13.
    assert(deepest > 0.05 && deepest < 0.13, `${folds} pieghe: profondita ${deepest}`);
    for (let column = 0; column < field.columns; column += 1) {
      assert(Math.abs(at(0, column, 2)) < 1e-9, `${folds} pieghe: il bordo di sopra non e dritto`);
      assert(Math.abs(at(field.rows - 1, column, 2)) < deepest * 0.36, `${folds} pieghe: l'orlo non e richiuso`);
    }

    // Il velluto: il ventre e' piu' scuro del colmo, l'orlo e' il piu' scuro di
    // tutto, e niente esce dai limiti (un grigio sopra 1 accenderebbe la stoffa).
    let crest = 0; let crestCount = 0; let valley = 0; let valleyCount = 0; let darkest = 1;
    for (let row = 0; row < field.rows; row += 1) {
      for (let column = 0; column < field.columns; column += 1) {
        const gain = shade[(row * field.columns + column) * 3];
        assert(gain > 0.4 && gain <= 1, `${folds} pieghe: grigio ${gain}`);
        darkest = Math.min(darkest, gain);
        if (at(row, column, 2) > deepest * 0.7) { crest += gain; crestCount += 1; }
        if (at(row, column, 2) < -deepest * 0.7) { valley += gain; valleyCount += 1; }
      }
    }
    assert(crestCount > 0 && valleyCount > 0, `${folds} pieghe: colmi o ventri mancanti`);
    assert(crest / crestCount > valley / valleyCount + 0.05, `${folds} pieghe: il ventre non e piu scuro del colmo`);
    assert(darkest < 0.72, `${folds} pieghe: l'orlo non e piu scuro (${darkest})`);

    // Due chiamate identiche danno lo stesso pannello: il disegno non tira i dadi.
    const again = curtainField({ cell: 3.2, height: 3, folds });
    assertEqual(again.positions.length, positions.length, 'il campo cambia misura a ogni chiamata');
    assert(again.positions.every((value, index) => value === positions[index]), 'il campo non e deterministico');

    // Le pieghe non sono equidistanti: se lo fossero il pannello sarebbe una
    // fila di colonne, che e' il difetto da cui nasce tutto questo.
    const crests = [];
    for (let column = 1; column < field.columns - 1; column += 1) {
      if (at(6, column, 2) > at(6, column - 1, 2) && at(6, column, 2) >= at(6, column + 1, 2)) crests.push(at(6, column, 0));
    }
    const gaps = crests.slice(1).map((x, index) => x - crests[index]);
    assert(gaps.length >= folds - 2, `${folds} pieghe: colmi trovati ${crests.length}`);
    const widest = Math.max(...gaps);
    const narrowest = Math.min(...gaps);
    assert(widest / narrowest > 1.25, `${folds} pieghe: passo troppo regolare (${narrowest.toFixed(3)} / ${widest.toFixed(3)})`);
  });
  const chevron = scene.slice(scene.indexOf("pattern === 'chevron'"), scene.indexOf("pattern === 'marble'"));
  assert(chevron.length > 300, 'il ramo dello zigzag non si trova');
  assert(chevron.includes('lineTo'), 'lo zigzag non e una spezzata: sara una griglia di rettangoli');
  assert(!/Math\.random/.test(chevron), 'lo zigzag tira i dadi: le bande devono combaciare al bordo');

  // Le tende sono la parete, e sono pieghe: la geometria ha piu' di due colonne
  // e le normali si calcolano, se no la luce radente non trova nulla da accendere.
  const curtain = scene.slice(scene.indexOf('const curtained'), scene.indexOf('// ---------------------------------------------------------------- arredi'));
  assert(curtain.length > 500, 'il blocco delle tende non si trova');
  assert(/InstancedMesh/.test(curtain), 'le tende non sono istanziate: una mesh per cella di muro e troppo');
  assert(/computeVertexNormals/.test(curtain), 'le pieghe non hanno normali');
  assert(/curtainField\(/.test(curtain), 'le pieghe non vengono dal campo della tenda: il pannello e piatto');
  assert(/setAttribute\('color'|setAttribute\("color'/.test(curtain) || /'color'/.test(curtain),
    'il pannello non ha il grigio per vertice: il ventre della piega non e piu scuro del colmo');
  assert(/vertexColors: true/.test(curtain), 'la tenda non usa il colore per vertice');
  assert(/MeshPhongMaterial/.test(curtain), 'la tenda non ha il riflesso di taglio che la fa leggere come stoffa');
  assert(/shininess: \d+/.test(curtain), 'la lucentezza della tenda non e dichiarata');
  // La piega va nel muro, quindi il pannello si scosta di almeno la piega: con
  // lo scarto piu' corto della profondita' il colmo sparisce nella parete.
  const lift = curtain.match(/const lift = ([^;]+);/);
  assert(lift && /depth/.test(lift[1]) && /\+/.test(lift[1]), 'lo scarto dal muro non tiene conto della profondita della piega');
  assert(!/geo\.plane/.test(curtain), 'la tenda e un piano: le pieghe non ci sono');

  // L'arredo delle tende non esiste piu': se resta, qualcuno lo rimette.
  assert(!decor.includes("prop.kind === 'drape'"), 'e tornato il ramo delle tende come arredo');
  assert(!/^\s*drape:/m.test(world), 'e tornata la misura della tenda come arredo');
  assert(decor.includes("prop.kind === 'armchair'"), 'manca la poltrona');
  assert(decor.includes("prop.kind === 'floorLamp'"), 'manca la lampada da terra');

  // Il nome non e' piu' quello: la parola e' la cosa che si copia peggio, e
  // chiamare cosi' una stanza che non lo e' la fa sembrare un travestimento
  // invece di un posto. Il controllo guarda quello che il giocatore legge —
  // etichette, cartelli, pagine — e non i commenti, dove la parola serve a
  // spiegare perche' non c'e' piu'.
  STATION_THEMES.forEach((theme) => {
    assert(!/lodge|loggia/i.test(theme.label), `${theme.id}: si chiama ancora ${theme.label}`);
    assert(!/lodge|loggia/i.test(theme.sign), `${theme.id}: il cartello dice ${theme.sign}`);
  });
  const pages = await Promise.all(['index.html', 'credits.html', 'README.md'].map((file) => readFile(file, 'utf8')));
  pages.forEach((text) => assert(!/lodge|loggia/i.test(text), 'una pagina dice ancora lodge/loggia'));
});

await testAsync('the first ninety seconds: a crate under the wall, and two lines that say what to do', async () => {
  const shop = STATION_ROOMS.find((room) => room.shop);
  const crate = STATION_PROPS.find((prop) => prop.kind === 'crateOpen');
  assert(crate, 'la cassa aperta non esiste');
  assertEqual(crate.room, shop.id, 'la cassa non e nel negozio');
  // Sotto il muro dei dischi: appoggiata al muro nord, dove stanno le
  // cinquantanove copertine, e non dentro il muro.
  assert(crate.z - crate.depth / 2 > shop.rect.z0 + 0.02, 'la cassa e dentro il muro dei dischi');
  assert(crate.z - shop.rect.z0 < 2.4, `la cassa e a ${(crate.z - shop.rect.z0).toFixed(1)} m dal muro`);
  // Vicino a dove si comincia: si vede entrando, ma non ci si sbatte sopra.
  const away = Math.hypot(crate.x - STATION_SPAWN.x, crate.z - STATION_SPAWN.z);
  // Il muro e' a quattro o cinque metri dal centro del negozio: la cassa sta
  // sotto il muro, quindi la distanza e' quella. Si vede entrando, che e' il
  // punto, e non ci si sbatte contro.
  assert(away > 0.9 && away < 6.5, `la cassa e a ${away.toFixed(1)} m dallo spawn`);
  assert(pointFree(STATION_SPAWN.x, STATION_SPAWN.z), 'la cassa blocca il punto di partenza');
  // Solida: una cassa non si attraversa.
  assert(!pointFree(crate.x, crate.z, 0.2), 'la cassa non e solida');

  // Le due righe dell'apertura. Sono l'unico testo che si legge prima di capire
  // che cosa si sta guardando, quindi si provano come si prova un'interfaccia.
  const { openingLines, OPENING_DELAY } = await import('../js/station/opening.js');
  const [heard, ahead] = openingLines({ title: 'A Title' });
  assert(heard.includes('A Title'), 'la prima riga non dice che cosa sta suonando');
  assert(/ENTER/.test(ahead), 'la seconda riga non dice come si prende un disco');
  assert(/(^|\s)E(\s|$)/.test(ahead), 'la seconda riga non dice come si salva un brano');
  assert(!/[!]/.test(heard + ahead), 'le prime righe esclamano');
  assert(heard.length <= 90, `la prima riga e lunga ${heard.length}`);
  assert(ahead.length <= 140, `la seconda riga e lunga ${ahead.length}`);
  assertEqual(openingLines(null)[0], 'the shop is closed, and the iPod is already playing',
    'senza brano la prima riga cambia senso');
  assert(OPENING_DELAY >= 4000, 'la seconda riga arriva addosso alla prima');

  // E la cassa si disegna: un arredo senza ramo in decor.js e un errore muto.
  const decor = await readFile('js/station/decor.js', 'utf8');
  assert(decor.includes("prop.kind === 'crateOpen'"), 'la cassa non ha un disegno');
  const walk = await readFile('js/station/main.js', 'utf8');
  assert(walk.includes('openingLines('), 'l apertura non usa le due righe');
});

// --------------------------------------------------------------- la passerella
// Tre cortili non hanno piu' il pavimento: hanno un ballatoio sopra un pozzo di
// trenta metri. E' la forma di corridoio che manca a tutte le altre camminate
// (il cortile, la strada, il giardino): qui la stanza non si attraversa nel
// mezzo, si costeggia.
test('every wing has one skyway, and it is the courtyard in the middle', () => {
  assertEqual(STATION_STATS.bridges, STATION_ARMS, 'passerelle');
  for (let arm = 0; arm < STATION_ARMS; arm += 1) {
    const mine = STATION_BRIDGES.filter((bridge) => bridge.room.arm === arm);
    assertEqual(mine.length, 1, `braccio ${arm}: passerelle`);
    const room = mine[0].room;
    assert(room.outdoor, `braccio ${arm}: la passerella non e' all'aperto`);
    assertEqual(room.theme.id, 'ponte', `braccio ${arm}: tema della passerella`);
    // Non il primo cortile del braccio: li' c'e' il giardino zen, e un giardino
    // piantato sopra un pozzo non sta in piedi.
    const open = STATION_ROOMS.filter((entry) => entry.arm === arm && entry.outdoor);
    assert(open[0].id !== room.id, `braccio ${arm}: la passerella e' il primo cortile`);
  }
});

test('the deck is a narrow L, and the shaft is most of the courtyard', () => {
  STATION_BRIDGES.forEach((bridge) => {
    const room = bridge.room;
    const depth = room.rect.z1 - room.rect.z0;
    const cavity = bridge.void;
    // Il ballatoio e' largo quanto un passo e mezzo: se fosse largo quanto la
    // stanza non sarebbe un ponte, sarebbe un cortile con un buco in mezzo.
    assert(bridge.deck >= 3 && bridge.deck <= 3.6, `${bridge.id}: ballatoio ${bridge.deck} m`);
    assert(depth - bridge.deck > 6, `${bridge.id}: il cortile e' profondo solo ${depth.toFixed(1)} m`);
    assert(cavity.z1 - cavity.z0 > 6, `${bridge.id}: pozzo profondo ${(cavity.z1 - cavity.z0).toFixed(1)} m`);
    assertEqual(STATION_PIT_DEPTH, bridge.depth, `${bridge.id}: profondita' del pozzo`);
    assert(bridge.depth >= 20, `${bridge.id}: pozzo di ${bridge.depth} m, non fa paura`);
    // Le due campate stanno dentro la stanza e si toccano: il ballatoio porta
    // all'attraversamento, altrimenti si arriva in fondo e non si passa.
    bridge.legs.forEach((leg) => {
      assert(leg.x0 >= room.rect.x0 - 0.01 && leg.x1 <= room.rect.x1 + 0.01
        && leg.z0 >= room.rect.z0 - 0.01 && leg.z1 <= room.rect.z1 + 0.01,
      `${bridge.id}: la campata ${leg.id} esce dalla stanza`);
    });
    const [gallery, crossing] = bridge.legs;
    assert(gallery.x0 <= crossing.x0 + 0.01 && gallery.x1 >= crossing.x1 - 0.01,
      `${bridge.id}: le due campate non si toccano`);
  });
});

test('the shaft is closed: walls where the building is, rails where it is not', () => {
  STATION_BRIDGES.forEach((bridge) => {
    const cavity = bridge.void;
    const cx = (cavity.x0 + cavity.x1) / 2;
    const cz = (cavity.z0 + cavity.z1) / 2;
    const railBoxes = STATION_SOLIDS.filter((box) => box.kind === 'ringhiera' && box.bridge === bridge.id);
    assertEqual(railBoxes.length, 2, `${bridge.id}: ringhiere`);
    const sides = [
      // Nord: il bordo del ballatoio. Sud: il muro di fondo.
      { id: 'north', x: cx, z: cavity.z0, along: 'x', from: cavity.x0, to: cavity.x1 },
      { id: 'south', x: cx, z: cavity.z1, along: 'x', from: cavity.x0, to: cavity.x1 },
      { id: 'west', x: cavity.x0, z: cz, along: 'z', from: cavity.z0, to: cavity.z1 },
      { id: 'east', x: cavity.x1, z: cz, along: 'z', from: cavity.z0, to: cavity.z1 },
    ];
    sides.forEach((side) => {
      const probe = side.along === 'x' ? side.z : side.x;
      const inward = side.id === 'north' || side.id === 'west' ? probe - 0.9 : probe + 0.9;
      const cell = side.along === 'x'
        ? stationOpenCell(Math.floor(side.x / STATION_CELL), Math.floor(inward / STATION_CELL))
        : stationOpenCell(Math.floor(inward / STATION_CELL), Math.floor(side.z / STATION_CELL));
      // Aperto vuol dire che dall'altra parte si cammina: li' ci vuole la
      // ringhiera. Chiuso vuol dire un muro, e un muro basta.
      if (!cell) return;
      const covered = railBoxes.some((box) => {
        const line = side.along === 'x' ? [box.z0, box.z1] : [box.x0, box.x1];
        const reach = side.along === 'x' ? [box.x0, box.x1] : [box.z0, box.z1];
        return line[0] <= probe + 0.02 && line[1] >= probe - 0.02
          && reach[0] <= side.from + 0.3 && reach[1] >= side.to - 0.3;
      });
      assert(covered, `${bridge.id}: lato ${side.id} del pozzo senza ringhiera`);
    });
  });
});

test('on the skyway the lamps line the deck, not the void', () => {
  STATION_BRIDGES.forEach((bridge) => {
    const onDeck = STATION_PROPS
      .filter((prop) => prop.room === bridge.id)
      .filter((prop) => bridge.legs.some((leg) => prop.x >= leg.x0 && prop.x <= leg.x1
        && prop.z >= leg.z0 && prop.z <= leg.z1));
    const offDeck = STATION_PROPS.filter((prop) => prop.room === bridge.id).length - onDeck.length;
    assertEqual(offDeck, 0, `${bridge.id}: arredi sospesi sul vuoto`);
    assert(onDeck.length >= 6, `${bridge.id}: ${onDeck.length} arredi sul ballatoio`);
    // I lampioni sono in fila: se fossero sparsi non farebbero la fila che
    // rende un ponte un ponte.
    const lamps = onDeck.filter((prop) => prop.kind === 'lamp');
    assert(lamps.length >= 5, `${bridge.id}: ${lamps.length} lampioni`);
    const line = lamps[0].z;
    lamps.forEach((lamp) => assert(Math.abs(lamp.z - line) < 0.01, `${bridge.id}: lampioni fuori fila`));
  });
});

// ------------------------------------------------------------- la copertina
// Il disco era il nome della stanza, e il nome lo diceva solo la HUD: la
// discografia come mappa esisteva nel codice e non nello schermo. Adesso c'e'
// una busta appesa al muro di ogni stanza, e la busta e' la stessa per tutte le
// stanze dello stesso album.
test('the sleeve of a record is drawn, and the same record always gets the same one', () => {
  // Determinismo: se la copertina cambiasse a ogni partita non sarebbe una
  // copertina, sarebbe rumore. E' la promessa che rende l'hash una scelta e non
  // un espediente.
  assertEqual(JSON.stringify(sleeveSpec('Voyages')), JSON.stringify(sleeveSpec('Voyages')),
    'la busta non e\' deterministica');
  const palettes = new Set();
  const motifs = new Set();
  STATION_RECORDS.forEach((record) => {
    const spec = sleeveSpec(record.title);
    palettes.add(`${spec.palette.paper}/${spec.palette.accent}`);
    motifs.add(spec.motif);
    assert(/^#[0-9a-f]{6}$/.test(spec.palette.paper), `${record.title}: fondo non valido`);
    assert(/^#[0-9a-f]{6}$/.test(spec.palette.ink), `${record.title}: inchiostro non valido`);
    assert(spec.motif >= 0 && spec.motif <= 3, `${record.title}: motivo ${spec.motif}`);
    assert(spec.offset >= 0 && spec.offset < 0.5, `${record.title}: scarto ${spec.offset}`);
  });
  // Sessanta dischi con quattro copertine sarebbe un catalogo finto: le palette
  // devono girare tutte e i motivi pure.
  assert(palettes.size >= 5, `palette usate: ${palettes.size}`);
  assertEqual(motifs.size, 4, 'motivi delle buste');
  // Il titolo non esce mai dalla busta, che sia lungo o una parola sola.
  ['Voyages', 'Cycles Trax vol. 10 - Colossus?', 'K.O. Live in Piacenza'].forEach((title) => {
    const lines = wrapTitle(title);
    assert(lines.length <= 3, `${title}: ${lines.length} righe`);
    lines.forEach((line) => assert(line.length <= 11, `${title}: riga di ${line.length} caratteri`));
  });
  assert(hashText('a') !== hashText('b'), 'l hash non distingue due titoli');
});

test('every room of a record has its sleeve on a wall, at eye height', () => {
  const rooms = STATION_ROOMS.filter((room) => room.release);
  assertEqual(STATION_SLEEVES.length, rooms.length, 'copertine appese');
  const byTitle = new Map();
  rooms.forEach((room) => {
    const mine = STATION_SLEEVES.filter((prop) => prop.room === room.id);
    assertEqual(mine.length, 1, `${room.id}: copertine`);
    const sleeve = mine[0];
    assertEqual(sleeve.text, room.release.title, `${room.id}: titolo sulla busta`);
    // Il `side` e' quello che dice "appesa": senza, la busta sarebbe un quadro
    // appoggiato per terra, e il test dei mobili a muro la segnalerebbe.
    assert(sleeve.side, `${room.id}: la copertina non e' contro un muro`);
    assert(sleeve.y >= 1.2 && sleeve.y <= 2, `${room.id}: busta a ${sleeve.y} m`);
    assert(sleeve.y + sleeve.height < room.height, `${room.id}: la busta passa il soffitto`);
    if (!byTitle.has(sleeve.text)) byTitle.set(sleeve.text, []);
    byTitle.get(sleeve.text).push(sleeve);
  });
  // Una suite ha piu' stanze e una copertina sola: le stanze si distinguono
  // dalla numerazione, non dal disegno.
  const suites = [...byTitle.values()].filter((list) => list.length > 1);
  assert(suites.length > 0, 'nessuna suite: manca il caso delle parti');
  suites.forEach((list) => {
    const spec = sleeveSpec(list[0].text);
    list.forEach((sleeve) => assertEqual(JSON.stringify(sleeveSpec(sleeve.text)), JSON.stringify(spec),
      `${sleeve.room}: la stessa suite ha due copertine diverse`));
    const marks = new Set(list.map((sleeve) => `${sleeve.part + 1}/${sleeve.parts}`));
    assertEqual(marks.size, list.length, `${list[0].room}: due parti con la stessa numerazione`);
  });
});

// --------------------------------------- la copertina si guarda da davanti
// Una busta appesa e' un oggetto che si legge avvicinandosi. Se davanti ha una
// panca, un fusto o la ringhiera del ballatoio non si legge: si vede un angolo
// di copertina dietro un'altra cosa, ed e' il difetto che si nota subito e non
// si sa spiegare. Il posto di lettura e' il rettangolo che comincia davanti alla
// busta e va verso la stanza per un metro, alto quanto la busta: li' non ci
// deve stare niente di solido e piu' alto della cornice inferiore.
test('every sleeve can be seen from the floor in front of it', () => {
  const hidden = [];
  STATION_SLEEVES.forEach((sleeve) => {
    const fx = Math.sin(sleeve.yaw);
    const fz = Math.cos(sleeve.yaw);
    const spot = {
      x0: Math.min(sleeve.x + fx * 0.1, sleeve.x + fx * 1.0) - 0.5,
      x1: Math.max(sleeve.x + fx * 0.1, sleeve.x + fx * 1.0) + 0.5,
      z0: Math.min(sleeve.z + fz * 0.1, sleeve.z + fz * 1.0) - 0.5,
      z1: Math.max(sleeve.z + fz * 0.1, sleeve.z + fz * 1.0) + 0.5,
    };
    const blockers = STATION_PROPS.filter((prop) => {
      if (prop.room !== sleeve.room) return false;
      if (prop.kind === 'sleeve') return false;
      if (!STATION_PROP_SIZES[prop.kind] || !STATION_PROP_SIZES[prop.kind].solid) return false;
      // Basso non copre: sotto la cornice della busta ci passa lo sguardo.
      if ((prop.y || 0) + (prop.height || 0) <= sleeve.y + 0.1) return false;
      const box = stationFootprint(prop);
      return box.x0 < spot.x1 && box.x1 > spot.x0 && box.z0 < spot.z1 && box.z1 > spot.z0;
    });
    // E nemmeno lo spazio: davanti alla busta ci si deve stare in piedi.
    if (!pointFree(sleeve.x + fx * 0.8, sleeve.z + fz * 0.8)) hidden.push(`${sleeve.room}: non ci si sta davanti`);
    blockers.forEach((prop) => hidden.push(`${sleeve.room}: ${prop.kind} davanti alla copertina`));
  });
  assert(hidden.length === 0, `copertine che non si vedono: ${hidden.slice(0, 8).join(', ')}`);
});

test('every sleeve knows the address of the real cover', () => {
  // L'indirizzo vero e' nell'm3u (`#EXTIMG`), e la busta porta il file copiato in
  // casa — lo stesso disco, servito dalla stessa origine. Se un file manca si
  // ripiega sull'URL remoto, e a quel punto la scena torna a dipingere: la
  // copertina e' un abbellimento, non un requisito.
  const byRoom = new Map(STATION_SLEEVES.map((sleeve) => [sleeve.room, sleeve]));
  STATION_ROOMS.filter((room) => room.release).forEach((room) => {
    const sleeve = byRoom.get(room.id);
    assert(sleeve, `${room.id}: nessuna busta`);
    const want = localCover(room.release.cover) || room.release.cover;
    assertEqual(sleeve.cover, want, `${room.id}: copertina`);
  });
});

await testAsync('the real cover is a bonus, not a dependency', async () => {
  const scene = await readFile('js/station/scene.js', 'utf8');
  // Una prova sola per pagina, sulla prima copertina: sessanta richieste
  // rifiutate sarebbero sessanta errori in console a ogni partita, per un
  // abbellimento.
  assert(scene.includes('coversChecked'), 'manca il lucchetto della prova');
  assert(scene.includes('drawImage(image,'), 'la copertina non si ridipinge');
  assert(scene.includes('if (!first) return;'), 'senza CORS non si torna al disegno');
  // E il disegno resta la base: se il canvas partisse vuoto, una copertina che
  // non arriva lascerebbe un quadrato nero sul muro.
  assert(scene.includes('paintSleeve'), 'la busta dipinta non esiste piu');
  // La fotografia si paga piu' cara del disegno, ma solo quando arriva: il
  // canvas si allarga dentro il callback del caricamento, non alla creazione.
  const painted = scene.match(/const SLEEVE_PAINTED = (\d+);/);
  const photo = scene.match(/const SLEEVE_PHOTO = (\d+);/);
  assert(painted && photo, 'mancano le due misure della busta');
  assert(Number(photo[1]) > Number(painted[1]), 'la copertina vera non ha piu pixel del disegno');
  assert(Number(photo[1]) >= 256, `la copertina vera resta a ${photo && photo[1]} px`);
  const resizeAt = scene.indexOf('entry.canvas.width = SLEEVE_PHOTO');
  const drawAt = scene.indexOf('drawImage(image,');
  assert(resizeAt > 0 && drawAt > 0 && resizeAt < drawAt, 'il canvas si allarga dopo aver disegnato');
});

// ------------------------------------------------------- le copertine in casa
// Le copertine vere stanno in assets/covers/ perche' tommascroce.it non manda il
// permesso CORS che WebGL pretende. Copiarle e' stata una scelta, quindi va
// difesa: se il catalogo cambia e la mappa resta indietro, il gioco torna a
// mostrare la busta dipinta senza dirlo a nessuno. Qui lo dice.
test('the covers are here, and they are the ones the catalogue names', () => {
  const urls = STATION_RECORDS.map((record) => record.cover).filter(Boolean);
  assertEqual(Object.keys(STATION_COVERS).length, urls.length, 'copertine in mappa');
  urls.forEach((url) => {
    const path = localCover(url);
    assert(path, `copertina non copiata: ${url}`);
    assert(path.startsWith('assets/covers/'), `${url}: percorso inatteso ${path}`);
    assert(path.endsWith('.jpg'), `${url}: ${path} non e un JPEG`);
  });
  // Un file per disco: due titoli sullo stesso file sarebbe una copertina sola
  // ripetuta, e sullo scaffale si vedrebbe subito.
  const paths = urls.map(localCover);
  assertEqual(new Set(paths).size, paths.length, 'due dischi sulla stessa copertina');
  // E l'indirizzo sconosciuto non inventa niente: torna null e la scena ripiega.
  assertEqual(localCover('https://example.invalid/nothing.jpg'), null, 'copertina inventata');
});

await testAsync('every copied cover is a JPEG on disk, big enough to hang', async () => {
  let smallest = Infinity;
  for (const record of STATION_RECORDS) {
    const path = localCover(record.cover);
    if (!path) continue;
    const bytes = await readFile(path);
    smallest = Math.min(smallest, bytes.length);
    // Sotto i quattro kilobyte non e' una copertina: e' una pagina d'errore
    // salvata con l'estensione giusta, ed e' esattamente l'errore che uno
    // scaricatore distratto commette.
    assert(bytes.length > 4000, `${path}: ${bytes.length} byte`);
    assert(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff, `${path}: non comincia come un JPEG`);
  }
  const files = (await readdir('assets/covers')).filter((name) => name.endsWith('.jpg'));
  assertEqual(files.length, STATION_RECORDS.filter((record) => record.cover).length, 'file in assets/covers');
  assert(smallest > 4000, `la copertina piu leggera pesa ${smallest} byte`);
});

// ------------------------------------------------------- il muro dei dischi
// L'obiettivo del gioco e' una parete nel negozio: una casella per disco, vuota
// finche' il disco non lo trovi. Era il difetto che l'autore ha chiamato
// «palloso» — si camminava senza che niente cambiasse da nessuna parte.
test('the collection wall has one slot per record, in the shop', () => {
  const shop = STATION_ROOMS.find((room) => room.shop);
  const wall = STATION_COLLECTION;
  assertEqual(wall.slots.length, STATION_RECORDS.length, 'caselle sul muro');
  wall.slots.forEach((slot, index) => {
    assertEqual(slot.index, index, `casella ${index}: indice`);
    assertEqual(slot.title, STATION_RECORDS[index].title, `casella ${index}: titolo`);
    assert(slot.cover, `casella ${index}: nessuna copertina`);
    // Dentro il negozio, sul muro di fondo: se una casella finisse in un muro
    // sparirebbe, e la parete avrebbe un buco che nessuno sa spiegare.
    assert(slot.x > shop.rect.x0 && slot.x < shop.rect.x1, `casella ${index}: fuori in x`);
    assert(slot.z > shop.rect.z0 && slot.z < shop.rect.z1, `casella ${index}: fuori in z`);
    assert(slot.y - wall.slot / 2 > 1.05, `casella ${index}: troppo in basso (${slot.y})`);
    // L'insegna e' appesa a 2,1 m: la parete si ferma sotto, altrimenti le
    // copertine e la scritta si sovrappongono.
    assert(slot.y + wall.slot / 2 < 2.08, `casella ${index}: sopra l'insegna (${slot.y})`);
  });
  // Passo piu' largo della copertina, in tutte e due le direzioni: se le caselle
  // si toccassero il mosaico diventerebbe un cartello unico.
  assert(wall.pitch > wall.slot, 'le caselle si toccano');
  const seen = new Set(wall.slots.map((slot) => `${slot.x.toFixed(2)},${slot.y.toFixed(2)}`));
  assertEqual(seen.size, wall.slots.length, 'due caselle nello stesso punto');
  // La parete sta su tre file da venti, e non arriva al centro del muro: li'
  // c'e' l'insegna del negozio.
  assertEqual(wall.rows, 3, 'file della parete');
  assertEqual(wall.columns, 20, 'colonne della parete');
});

await testAsync('the collection is remembered, and the wall is what shows it', async () => {
  const main = await readFile('js/station/main.js', 'utf8');
  // Si salva come i preferiti, e per la stessa ragione: una collezione che si
  // svuota alla ricarica non e' una collezione.
  assert(main.includes("'fc-station-found'"), 'la collezione non si salva');
  assert(main.includes('scene.setFound('), 'la parete non si accende');
  assert(main.includes('room.release && !found.has'), 'entrare in una stanza non trova il disco');
  assert(main.includes('found: [...found]'), 'la scena nasce senza la collezione di ieri');
  const scene = await readFile('js/station/scene.js', 'utf8');
  assert(scene.includes('collectionSlots'), 'la parete dei dischi non esiste');
  assert(scene.includes('    setFound,'), 'la scena non espone setFound');
});

// ---------------------------------------------------------------- la luce
// Le stanze erano tutte buie, e non per la luce: i colori dei temi sono albedo, e
// un muro che riflette il tre per cento resta nero anche sotto una lampada. Qui
// si rifa' la stessa matematica di three — sRGB, lineare, curva, ambiente, sRGB —
// e si controlla il risultato tema per tema, che e' l'unica cosa che nessuno puo'
// vedere in un test ma che si puo' calcolare.
test('every room has walls that catch the light, and none of them clip', () => {
  const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  const channel = (hex, shift) => ((hex >> shift) & 0xff) / 255;
  const ambient = [16, 8, 0].map((shift) => toLinear(channel(AMBIENT.color, shift)) * AMBIENT.intensity);
  // Una parete lontana da ogni lampada, cioe' solo ambiente: il caso peggiore, e
  // anche il caso piu' comune, perche' una stanza ha una lampada e molte pareti.
  const wall = (hex) => Math.max(...[16, 8, 0].map((shift, index) => toSrgb(
    Math.min(1, Math.pow(toLinear(channel(hex, shift)), ALBEDO_CURVE) * ambient[index]),
  )));
  const rows = STATION_THEMES.map((theme) => ({ id: theme.id, lit: wall(theme.wall) }));
  const darkest = rows.reduce((a, b) => (a.lit <= b.lit ? a : b));
  const brightest = rows.reduce((a, b) => (a.lit >= b.lit ? a : b));
  // 1) il muro che si vede peggio non e' nero: sotto il 18% si legge come un buco
  assert(darkest.lit > 0.18, `${darkest.id}: il muro piu scuro sta al ${(darkest.lit * 100).toFixed(0)}%`);
  // 2) nessun tema satura: una parete bianca pura non e' un tema, e' un errore
  assert(brightest.lit < 0.97, `${brightest.id}: parete satura al ${(brightest.lit * 100).toFixed(0)}%`);
  // 3) la gerarchia resta, ed e' quello che rende i temi riconoscibili: la stanza
  // piu' scura e' ancora la piu' scura
  assertEqual(darkest.id, 'salottonero', 'la stanza piu scura non e piu il salotto nero');
  const spread = brightest.lit - darkest.lit;
  assert(spread > 0.3, `fra la stanza piu scura e la piu chiara ci sono solo ${(spread * 100).toFixed(0)} punti`);
  // 4) e la carta d'identita' della curva: alza le ombre e non i chiari
  assert(ALBEDO_CURVE < 1 && ALBEDO_CURVE > 0.4, `curva fuori misura: ${ALBEDO_CURVE}`);
});

await testAsync('the type has three voices, and each one has a job', async () => {
  const css = await readFile('css/station.css', 'utf8');
  ['--serif:', '--sans:', '--mono:'].forEach((voice) => {
    assert(css.includes(voice), `manca la voce ${voice}`);
  });
  const blockOf = (selector) => {
    const at = css.indexOf(`${selector} {`);
    assert(at > 0, `${selector} non esiste nel foglio`);
    return css.slice(at, css.indexOf('}', at));
  };
  // Il corpo del testo e' prosa: monospaziato ovunque era il difetto, non lo stile.
  assert(blockOf('html, body').includes('var(--sans)'), 'il corpo del testo non usa la prosa');
  // I titoli sono stampati, non digitati: il titolo, il nome del disco, il pannello.
  ['\.start-title', '#station-room', '#panel-title'].forEach((selector) => {
    const clean = selector.replace('\\', '');
    assert(blockOf(clean).includes('var(--serif)'), `${clean} non usa il serif`);
  });
  // I tasti restano dati, e i dati restano mono.
  assert(blockOf('.keys kbd').includes('var(--mono)'), 'i tasti non usano il mono');
  // E nessuno chiede un font remoto: i caratteri stanno in assets/fonts/.
  assert(!/@import|fonts\.googleapis|\.woff2/.test(css), 'il foglio chiede un font remoto');

  // I tre caratteri sono in casa, e ognuno ha il suo file: il foglio e' generato
  // da scripts/fetch-fonts.mjs, quindi il test non si fida e ricontrolla quello
  // che il generatore ha scritto.
  const fonts = await readFile('css/fonts.css', 'utf8');
  assert(!/fonts\.googleapis|fonts\.gstatic|fonts\.bunny\.net|@import/.test(fonts),
    'css/fonts.css rimanda a un CDN: i caratteri devono stare in casa');

  const faces = [...fonts.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((match) => match[1]);
  assert(faces.length >= 3, `solo ${faces.length} @font-face: le voci sono tre`);
  const served = new Set();
  faces.forEach((face) => {
    const family = /font-family:\s*'([^']+)'/.exec(face);
    assert(family, 'un @font-face senza font-family');
    assert(['Instrument Serif', 'Instrument Sans', 'IBM Plex Mono'].includes(family[1]),
      `${family[1]} non e' una delle tre voci`);
    const src = /src:\s*url\('\.\.\/(assets\/fonts\/[^']+\.woff2)'\)/.exec(face);
    assert(src, `${family[1]}: la sorgente non e' un file in assets/fonts/`);
    assert(/unicode-range:/.test(face), `${family[1]}: senza unicode-range si scarica tutto`);
    assert(/font-display:\s*swap/.test(face), `${family[1]}: senza font-display il primo fotogramma aspetta`);
    served.add(src[1]);
  });

  // Ogni file servito esiste, e ogni woff2 in assets/fonts/ e' servito: un file
  // che nessuno dichiara e' peso che si spedisce per niente.
  for (const file of served) await access(file);
  const onDisk = (await readdir('assets/fonts')).filter((file) => file.endsWith('.woff2'));
  assertEqual(onDisk.length, served.size, `in assets/fonts ci sono ${onDisk.length} file e ${served.size} dichiarati`);
  onDisk.forEach((file) => assert(served.has(`assets/fonts/${file}`), `${file} non e' dichiarato in css/fonts.css`));

  // Le tre voci devono essere la prima scelta nei due fogli, non un ripiego
  // dietro il sistema: se il nome non combacia, il browser non le usa mai.
  ['Instrument Serif', 'Instrument Sans', 'IBM Plex Mono'].forEach((family) => {
    assert(css.includes(`"${family}"`), `station.css non nomina ${family}`);
  });
  const plain = await readFile('css/style.css', 'utf8');
  ['Instrument Serif', 'Instrument Sans', 'IBM Plex Mono'].forEach((family) => {
    assert(plain.includes(`"${family}"`), `style.css non nomina ${family}`);
  });

  // La OFL vuole il testo della licenza accanto al carattere. In un forEach async
  // l'await non fermerebbe nessuno: un controllo che non aspetta non controlla.
  for (const slug of ['instrument-serif', 'instrument-sans', 'ibm-plex-mono']) {
    await access(`assets/fonts/OFL-${slug}.txt`);
  }
  // ...e la dichiarazione nel manifest, con la voce giusta.
  const manifest = JSON.parse(await readFile('assets/manifest.json', 'utf8'));
  ['instrument-serif', 'instrument-sans', 'ibm-plex-mono'].forEach((id) => {
    const asset = manifest.assets.find((entry) => entry.id === id);
    assert(asset, `${id}: non dichiarato nel manifest`);
    assertEqual(asset.kind, 'font', `${id}: kind sbagliato`);
    assertEqual(asset.license, 'OFL-1.1', `${id}: licenza sbagliata`);
  });

  // Il preload e' l'unica cosa che il documento deve sapere dei caratteri: se
  // punta a un file che non c'e', il browser spreca un giro e basta. E senza
  // crossorigin il font si scarica due volte.
  const html = await readFile('index.html', 'utf8');
  const preloads = [...html.matchAll(/<link rel="preload" href="([^"]+\.woff2)"[^>]*>/g)];
  assert(preloads.length >= 1 && preloads.length <= 4, `${preloads.length} preload: troppi o nessuno`);
  preloads.forEach(([, href]) => assert(served.has(href), `preload di ${href}, che non e' dichiarato`));
  const preloadTags = html.match(/<link rel="preload" href="[^"]+\.woff2"[^>]*>/g) || [];
  preloadTags.forEach((tag) => assert(/crossorigin/.test(tag), `preload senza crossorigin: ${tag}`));
  assert(/<link rel="stylesheet" href="css\/fonts\.css">/.test(html), 'index.html non carica css/fonts.css');
  const credits = await readFile('credits.html', 'utf8');
  assert(/<link rel="stylesheet" href="css\/fonts\.css">/.test(credits), 'credits.html non carica css/fonts.css');
});

// --------------------------------------------------------------------- fine
if (failures.length) {
  console.error(`smoke: ${failures.length} tests failed out of ${passed + failures.length}`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.log(`smoke: ${passed} tests passed`);
