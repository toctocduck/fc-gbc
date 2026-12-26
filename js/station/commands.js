// I comandi del gioco, in un posto solo, per la barra in basso e per l'aiuto.
//
// Scritti qui e non nel markup perche' devono restare allineati a `KEYS` in
// config.js: se un comando esiste e non compare in questa tabella, il test
// `npm run test:help` lo dice. Il campo `commands` elenca le voci di KEYS che la
// riga documenta, `keys` e' quello che si legge sullo schermo, `label` cosa fa.
//
// `strip: true` sono le righe che stanno sempre in basso mentre si cammina: le
// altre si leggono con H.
export const COMMANDS = [
  {
    commands: ['forward', 'back', 'left', 'right'],
    keys: 'WASD',
    label: 'cammina',
    note: 'o le frecce',
    strip: true,
  },
  {
    commands: ['run'],
    keys: 'SHIFT',
    label: 'corri',
    strip: true,
  },
  {
    commands: ['torch'],
    keys: 'F',
    label: 'torcia',
    note: 'la batteria dura novanta secondi e si ricarica da spenta',
    strip: true,
  },
  {
    commands: ['listen'],
    keys: 'C',
    label: 'ascolta',
    note: 'tieni premuto: la musica scende, la stanza sale',
    strip: true,
  },
  {
    commands: ['save'],
    keys: 'E',
    label: 'salva o togli il brano',
    strip: true,
  },
  {
    commands: ['next', 'prev'],
    keys: 'N P',
    label: 'brano dopo e prima',
    note: 'oppure PRIMA e DOPO sotto i comandi',
  },
  {
    commands: ['pause'],
    keys: 'SPAZIO',
    label: 'pausa e riprendi',
    note: 'il brano si ferma dove e, e riparte da li',
  },
  {
    commands: ['list'],
    keys: 'L',
    label: 'la scaletta',
    strip: true,
  },
  {
    commands: ['export'],
    keys: 'INVIO',
    label: 'alla porta in fondo scarica la m3u',
  },
  {
    commands: ['mute'],
    keys: 'M',
    label: 'silenzio',
  },
  {
    commands: ['help'],
    keys: 'H',
    label: 'questi comandi',
    strip: true,
  },
  {
    commands: ['close'],
    keys: 'ESC',
    label: 'chiudi i pannelli',
  },
];

// Quello che vale con le dita invece che con la tastiera. Sta solo nell'aiuto:
// sulla barra in basso non ci sta senza coprire il gioco.
export const TOUCH_NOTES = [
  'meta dello schermo a sinistra per muoversi, pollice oltre il bordo per correre',
  'meta a destra per guardarsi attorno',
  'la batteria in alto si tocca: accende e spegne la torcia',
  'PRIMA, PAUSA e DOPO sotto la barra dei comandi fanno quello che fanno N, spazio e P',
  'davanti alla porta in fondo il pulsante apre la scaletta',
];

// Le righe dell'aiuto, in copia: chi le disegna non deve poterle cambiare.
export function commandRows(rows = COMMANDS) {
  return rows.map((row) => ({
    keys: row.keys,
    label: row.label,
    note: row.note || '',
    commands: [...row.commands],
    strip: Boolean(row.strip),
  }));
}

// Solo le righe della barra in basso, nell'ordine in cui compaiono.
export function stripRows(rows = COMMANDS) {
  return commandRows(rows).filter((row) => row.strip);
}

// Tutti i comandi documentati, una voce per riga.
export function documentedCommands(rows = COMMANDS) {
  return rows.reduce((list, row) => list.concat(row.commands), []);
}

// I comandi che esistono in KEYS ma non sono scritti da nessuna parte: deve
// essere vuoto, e il test lo controlla a ogni giro.
export function undocumentedCommands(keys, rows = COMMANDS) {
  const listed = new Set(documentedCommands(rows));
  return Object.keys(keys || {}).filter((name) => !listed.has(name));
}

// Righe che documentano comandi che non esistono (refuso nella tabella).
export function unknownCommands(keys, rows = COMMANDS) {
  return documentedCommands(rows).filter((name) => !(name in (keys || {})));
}
