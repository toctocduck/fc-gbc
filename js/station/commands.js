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
    label: 'at the exit it takes you back to the shop',
  },
  {
    commands: ['mute'],
    keys: 'M',
    label: 'silence',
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

// What works with fingers instead of a keyboard. It lives only in the help: on
// the bottom bar it would cover the game.
//
// It is short because it is all there is. The HUD used to carry three transport
// buttons, a battery to tap, a bar to tap and a door prompt to tap: four targets
// that repeated keys already written one line above them. They are gone, and the
// HUD is a readout. The cost is on a phone: walking and looking still work, the
// rest needs a keyboard.
export const TOUCH_NOTES = [
  'left half of the screen to move, thumb past the edge to run',
  'right half to look around',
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
