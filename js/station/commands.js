// The game's commands, in one place, for the bar at the bottom and for the help.
//
// Written here and not in the markup because they have to stay aligned with
// `KEYS` in config.js: if a command exists and does not appear in this table,
// `npm run test:help` says so. The `commands` field lists the KEYS entries the
// row documents, `keys` is what you read on screen, `label` is what it does.
//
// `strip: true` are the rows that stay at the bottom while you walk: the others
// are read with H.
export const COMMANDS = [
  {
    commands: ['forward', 'back', 'left', 'right'],
    keys: 'WASD',
    label: 'walk',
    note: 'or the arrow keys',
    strip: true,
  },
  {
    commands: ['run'],
    keys: 'SHIFT',
    label: 'run',
    strip: true,
  },
  {
    commands: ['torch'],
    keys: 'F',
    label: 'torch',
    note: 'the battery lasts ninety seconds and recharges while it is off',
    strip: true,
  },
  {
    commands: ['listen'],
    keys: 'C',
    label: 'listen',
    note: 'hold it down: the music drops, the room comes up',
    strip: true,
  },
  {
    commands: ['save'],
    keys: 'E',
    label: 'save or drop the track',
    strip: true,
  },
  {
    // `shove` compare nella barra in fondo perche' e' l'unico comando che non si
    // scopre camminando: senza una riga scritta, la fisica del gioco sarebbe una
    // cosa che succede agli altri.
    commands: ['shove'],
    keys: 'K',
    label: 'shove what you are looking at',
    note: 'crates and signs slide and then stop: the heavy ones barely move',
    strip: true,
  },
  {
    commands: ['next', 'prev'],
    keys: 'N P',
    label: 'next and previous track',
  },
  {
    commands: ['pause'],
    keys: 'SPACE',
    label: 'pause and resume',
    note: 'the track stops where it is, and starts again from there',
  },
  {
    commands: ['list'],
    keys: 'L',
    label: 'the playlist',
    strip: true,
  },
  {
    commands: ['export'],
    keys: 'ENTER',
    label: 'use what you are looking at',
    note: 'a sleeve on a wall: that record is yours. a lit sleeve in the shop wall: it plays. a chair: you sit down, and a step gets you up. at the exit it takes you back',
  },
  {
    commands: ['mute'],
    keys: 'M',
    label: 'silence',
  },
  {
    commands: ['volumeUp', 'volumeDown'],
    keys: '+ -',
    label: 'the music, louder and quieter',
    note: 'the level is kept for the next visit',
  },
  {
    commands: ['help'],
    keys: 'H',
    label: 'these commands',
    strip: true,
  },
  {
    commands: ['close'],
    keys: 'ESC',
    label: 'close the panels',
  },
];

// The help rows, as a copy: whoever draws them must not be able to change them.
export function commandRows(rows = COMMANDS) {
  return rows.map((row) => ({
    keys: row.keys,
    label: row.label,
    note: row.note || '',
    commands: [...row.commands],
    strip: Boolean(row.strip),
  }));
}

// Only the rows of the bottom bar, in the order they appear.
export function stripRows(rows = COMMANDS) {
  return commandRows(rows).filter((row) => row.strip);
}

// Every documented command, one entry per row.
export function documentedCommands(rows = COMMANDS) {
  return rows.reduce((list, row) => list.concat(row.commands), []);
}

// The commands that exist in KEYS but are written nowhere: this has to be
// empty, and the test checks it on every run.
export function undocumentedCommands(keys, rows = COMMANDS) {
  const listed = new Set(documentedCommands(rows));
  return Object.keys(keys || {}).filter((name) => !listed.has(name));
}

// Rows that document commands which do not exist (a typo in the table).
export function unknownCommands(keys, rows = COMMANDS) {
  return documentedCommands(rows).filter((name) => !(name in (keys || {})));
}
