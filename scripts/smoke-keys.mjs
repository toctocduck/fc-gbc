// I tasti, provati senza browser.
//
// Il difetto da cui nasce questo file: con Shift premuto il browser manda "W";
// lasciando Shift prima di W il rilascio arriva come "w", quindi un set di
// stringhe grezze trattiene "W" per sempre e il giocatore continua a camminare
// in avanti da solo. Qui si prova la sequenza esatta, nei due ordini.
import { keyName, createKeyState } from '../js/station/keys.js';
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

equal(keyName('W'), 'w', 'la maiuscola si normalizza');
equal(keyName('E'), 'e', 'anche i comandi');
equal(keyName('Shift'), 'Shift', 'i nomi lunghi restano interi');
equal(keyName('ArrowUp'), 'ArrowUp', 'le frecce restano intere');
equal(keyName('Enter'), 'Enter', 'invio resta invio');
equal(keyName(undefined), '', 'un tasto senza nome non entra');
equal(keyName(''), '', 'una stringa vuota non entra');

// Sequenza reale: Shift giu', W giu' (arriva "W"), Shift su, W su (arriva "w").
const state = createKeyState(KEYS);
state.press('Shift');
state.press('W');
ok(state.down('forward'), 'con Shift e W premuti si cammina');
ok(state.down('run'), 'con Shift premuto si corre');
state.release('Shift');
equal(state.down('run'), false, 'lasciando Shift si smette di correre');
ok(state.down('forward'), 'W e ancora giu, quindi si cammina');
state.release('w');
equal(state.down('forward'), false, 'lasciando W non si cammina piu');
equal(state.size(), 0, 'nessun tasto resta dentro');

// Ordine inverso: premuto minuscolo, rilasciato maiuscolo.
const flipped = createKeyState(KEYS);
flipped.press('w');
flipped.release('W');
equal(flipped.down('forward'), false, 'il rilascio in maiuscolo libera il tasto');

// Perdendo il fuoco non arriva nessun keyup.
const blurred = createKeyState(KEYS);
blurred.press('w');
blurred.press('Shift');
blurred.clear();
equal(blurred.size(), 0, 'blur azzera tutto');
equal(blurred.down('forward'), false, 'dopo il blur non si cammina');
equal(blurred.down('run'), false, 'dopo il blur non si corre');

// Comandi diversi convivono: camminare e andare a destra nello stesso momento.
const both = createKeyState(KEYS);
both.press('ArrowUp');
both.press('d');
ok(both.down('forward'), 'freccia su cammina');
ok(both.down('right'), 'd va a destra');
equal(both.down('run'), false, 'senza Shift non si corre');
both.release('ArrowUp');
equal(both.down('forward'), false, 'rilasciando la freccia si ferma');

// Un tasto che non e' un comando non muove niente.
const stranger = createKeyState(KEYS);
stranger.press('z');
equal(stranger.down('forward'), false, 'z non cammina');
equal(stranger.size(), 1, 'z resta registrato');

if (failures.length) {
  console.error(`smoke-keys: ${checks - failures.length}/${checks} controlli passati`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-keys: ${checks} controlli passati`);
