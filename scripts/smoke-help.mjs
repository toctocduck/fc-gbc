// La barra dei comandi e l'aiuto con H, provati senza browser.
//
// Due cose si possono sbagliare in silenzio: un comando che esiste in KEYS e non
// e' scritto da nessuna parte (quindi il giocatore non lo scopre), e un pannello
// che si apre senza righe. Qui si controlla la tabella e si costruisce l'HUD
// vero sopra un DOM finto, come fa `smoke.mjs` con gli altri pannelli.
import { readFile } from 'node:fs/promises';
import { COMMANDS, TOUCH_NOTES, commandRows, stripRows, documentedCommands, undocumentedCommands, unknownCommands } from '../js/station/commands.js';
import { createHud } from '../js/station/hud.js';
import { KEYS } from '../js/station/config.js';

const failures = [];
let checks = 0;

function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

function equal(actual, expected, message) {
  checks += 1;
  if (actual !== expected) failures.push(`${message}: ${JSON.stringify(actual)} invece di ${JSON.stringify(expected)}`);
}

// ------------------------------------------------------------- la tabella
equal(undocumentedCommands(KEYS).length, 0, `comandi non documentati: ${undocumentedCommands(KEYS).join(', ')}`);
equal(unknownCommands(KEYS).length, 0, `righe che nominano comandi inesistenti: ${unknownCommands(KEYS).join(', ')}`);
ok(documentedCommands().length >= Object.keys(KEYS).length, 'la tabella copre tutti i tasti');
equal(new Set(documentedCommands()).size, documentedCommands().length, 'nessun comando documentato due volte');
equal(new Set(COMMANDS.map((row) => row.keys)).size, COMMANDS.length, 'nessuna riga con gli stessi tasti');
ok(COMMANDS.every((row) => row.keys && row.keys.trim()), 'ogni riga ha i tasti');
ok(COMMANDS.every((row) => row.label && row.label.trim()), 'ogni riga dice cosa fa');
ok(COMMANDS.every((row) => Array.isArray(row.commands) && row.commands.length), 'ogni riga nomina i suoi comandi');
ok(COMMANDS.some((row) => row.commands.includes('help')), 'il tasto dell aiuto e scritto da qualche parte');
ok(TOUCH_NOTES.length >= 3, 'le note per il touch ci sono');

const strip = stripRows();
ok(strip.length >= 5 && strip.length < COMMANDS.length, `la barra in basso tiene poche righe (${strip.length})`);
ok(strip.every((row) => row.strip), 'nella barra finiscono solo le righe scelte');
ok(strip.some((row) => row.commands.includes('torch')), 'la torcia sta nella barra');
ok(!strip.some((row) => row.commands.includes('close')), 'chiudere i pannelli si legge solo nell aiuto');
ok(COMMANDS.some((row) => row.commands.includes('pause')), 'la pausa e scritta da qualche parte');
ok(COMMANDS.some((row) => row.commands.includes('next') && row.commands.includes('prev')), 'avanti e indietro sono documentati');
ok(!strip.some((row) => row.commands.includes('pause')), 'la pausa non allunga la barra: sta nei tasti sotto');

// La copia non deve poter modificare la tabella originale.
const copy = commandRows();
copy[0].label = 'cambiata';
ok(COMMANDS[0].label !== 'cambiata', 'le righe passate all HUD sono una copia');

// --------------------------------------------------------------- l'HUD vero
function makeDoc() {
  const byId = new Map();
  const doc = {
    body: { dataset: {} },
    createElement(tag) {
      return {
        tag,
        className: '',
        textContent: '',
        hidden: false,
        style: {},
        dataset: {},
        attrs: {},
        children: [],
        listeners: {},
        append(...items) { this.children.push(...items); },
        replaceChildren(...items) { this.children = items; },
        setAttribute(name, value) { this.attrs[name] = String(value); },
        addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
        click() { (this.listeners.click || []).forEach((fn) => fn()); },
      };
    },
    getElementById(id) {
      if (!byId.has(id)) byId.set(id, this.createElement('div'));
      return byId.get(id);
    },
  };
  return doc;
}

let closed = 0;
let helped = 0;
const doc = makeDoc();
const hud = createHud({
  document: doc,
  onClose: () => { closed += 1; },
  onHelp: () => { helped += 1; },
});

const stripNode = doc.getElementById('station-keys');
equal(stripNode.children.length, strip.length, 'la barra disegna una voce per riga');
const first = stripNode.children[0];
equal(first.tag, 'span', 'ogni voce e uno span');
equal(first.children[0].tag, 'kbd', 'i tasti stanno in un kbd');
equal(first.children[0].textContent, strip[0].keys, 'il kbd mostra i tasti della prima riga');
equal(first.children[1].textContent, strip[0].label, 'la voce mostra cosa fa');

// Toccando la barra si apre l'aiuto.
stripNode.click();
equal(helped, 1, 'un tocco sulla barra chiede l aiuto');

// ------------------------------------------------------ i tasti del trasporto
// Tre pulsanti veri sotto la barra: su un telefono la tastiera non c'e', e chi
// non vede lo schermo deve trovare il nome del tasto e quello che fa.
let paused = 0;
let back = 0;
let forward = 0;
const docTransport = makeDoc();
const hudTransport = createHud({
  document: docTransport,
  onPause: () => { paused += 1; },
  onPrev: () => { back += 1; },
  onNext: () => { forward += 1; },
});
const transport = docTransport.getElementById('station-transport');
equal(transport.children.length, 3, 'il trasporto ha tre tasti');
equal(transport.children[0].textContent, 'PRIMA', 'il primo tasto torna indietro');
equal(transport.children[1].textContent, 'PAUSA', 'il centrale mette in pausa');
equal(transport.children[2].textContent, 'DOPO', 'l ultimo tasto va avanti');
ok(String(transport.children[0].attrs['aria-label']).includes('P'), 'il tasto indietro dice il tasto della tastiera');
ok(String(transport.children[2].attrs['aria-label']).includes('N'), 'il tasto avanti dice il tasto della tastiera');
ok(String(transport.children[1].attrs['aria-label']).toLowerCase().includes('pausa'), 'il tasto centrale dice cosa fa');
equal(transport.children[1].attrs['aria-pressed'], 'false', 'da fermo dichiara di non essere premuto');

transport.children[0].click();
transport.children[2].click();
transport.children[1].click();
equal(back, 1, 'PRIMA torna indietro');
equal(forward, 1, 'DOPO va avanti');
equal(paused, 1, 'PAUSA chiama la pausa');

hudTransport.setTransport({ paused: true });
equal(transport.children[1].textContent, 'PLAY', 'in pausa il tasto diventa PLAY');
ok(String(transport.children[1].attrs['aria-label']).toLowerCase().includes('riprendi'), 'in pausa il nome cambia');
equal(transport.children[1].attrs['aria-pressed'], 'true', 'in pausa lo dichiara');
hudTransport.setTransport({ paused: false });
equal(transport.children[1].textContent, 'PAUSA', 'riprendendo torna PAUSA');

// --------------------------------------------------------------- l'aiuto
const panel = hud.helpPanel();
equal(panel.kind, 'help', 'il pannello dei comandi si chiama help');
equal(doc.getElementById('panel-title').textContent, 'COME SI CAMMINA', 'il titolo dell aiuto');
ok(doc.getElementById('panel-meta').textContent.includes(String(COMMANDS.length)), 'il conteggio dei comandi e nel sottotitolo');
equal(hud.isOpen(), true, 'con l aiuto aperto il gioco e in pausa');
equal(hud.current().kind, 'help', 'il pannello aperto e quello dei comandi');

const body = doc.getElementById('panel-body').children[0];
const list = body.children[0];
equal(list.tag, 'dl', 'la tabella e una lista di definizioni');
equal(list.children.length, COMMANDS.length * 2, 'una riga per comando, tasti e spiegazione');
equal(list.children[0].textContent, COMMANDS[0].keys, 'la prima riga parte dai suoi tasti');
const withNote = COMMANDS.findIndex((row) => row.note);
ok(withNote >= 0 && list.children[withNote * 2 + 1].children.length === 2, 'la riga con la nota ha due pezzi');
ok(body.children.some((node) => String(node.textContent || '').includes('Con le dita')), 'le note per il touch sono nel pannello');
ok(doc.getElementById('panel-actions').children.length >= 1, 'il pannello ha il pulsante per chiudere');

// La barra chiude l'aiuto, non lo riapre.
stripNode.click();
equal(hud.isOpen(), false, 'la barra chiude l aiuto gia aperto');
ok(closed >= 1, 'chiudendo si torna al gioco');

// Chiuso, il pannello torna a essere apribile.
hud.helpPanel();
equal(hud.isOpen(), true, 'l aiuto si riapre');
hud.close();

// ------------------------------------------------------------ collegamenti
const config = await readFile('js/station/config.js', 'utf8');
ok(config.includes("help: ['h', 'H']"), 'config.js dichiara H');
ok(config.includes("pause: [' ', 'Spacebar']"), 'config.js dichiara lo spazio per la pausa');

const main = await readFile('js/station/main.js', 'utf8');
ok(main.includes('KEYS.help'), 'main.js risponde a H');
ok(main.includes('KEYS.pause'), 'main.js risponde allo spazio');
ok(main.includes('togglePause'), 'main.js ha la pausa');
ok(main.includes('setTransport'), 'main.js aggiorna i tasti del trasporto');
ok(main.includes('helpPanel'), 'main.js apre il pannello dei comandi');

const html = await readFile('index.html', 'utf8');
ok(html.includes('id="station-keys"'), 'la pagina ha il posto per la barra dei comandi');
ok(html.includes('id="station-transport"'), 'la pagina ha il posto per i tasti del trasporto');
ok(/H mostra tutti i comandi/i.test(html), 'la pagina dice che H mostra i comandi');

const css = await readFile('css/station.css', 'utf8');
ok(css.includes('.keys'), 'la barra ha uno stile suo');
ok(css.includes('.transport-button'), 'i tasti del trasporto hanno uno stile loro');
ok(css.includes('.key-list'), 'la tabella dell aiuto ha uno stile suo');

const hudSource = await readFile('js/station/hud.js', 'utf8');
ok(hudSource.includes('setCommands'), 'l HUD sa disegnare la barra');
ok(hudSource.includes('helpPanel'), 'l HUD sa disegnare l aiuto');

// Ogni id che hud.js cerca deve esistere nella pagina: un refuso qui e' un
// pannello che non si apre, senza nessun errore in console.
const idsBlock = hudSource.match(/const IDS = \[([\s\S]*?)\];/);
ok(Boolean(idsBlock), 'hud.js ha una lista di id');
const ids = idsBlock ? [...idsBlock[1].matchAll(/'([^']+)'/g)].map((match) => match[1]) : [];
ok(ids.length >= 18, `la lista degli id e lunga (${ids.length})`);
const missing = ids.filter((id) => !html.includes(`id="${id}"`));
equal(missing.length, 0, `id cercati dall HUD e assenti dalla pagina: ${missing.join(', ')}`);

if (failures.length) {
  console.error(`smoke-help: ${checks - failures.length}/${checks} controlli passati`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-help: ${checks} controlli passati`);
