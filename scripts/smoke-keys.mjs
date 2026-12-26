// The keys, proved without a browser.
//
// The bug this file was born from: with Shift held the browser sends "W"; letting
// go of Shift before W makes the release arrive as "w", so a set of raw strings
// keeps "W" forever and the player walks on alone. Here the exact sequence is
// tried, in both orders.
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
  if (actual !== expected) failures.push(`${message}: ${JSON.stringify(actual)} instead of ${JSON.stringify(expected)}`);
}

equal(keyName('W'), 'w', 'a capital is normalised');
equal(keyName('E'), 'e', 'the commands too');
equal(keyName('Shift'), 'Shift', 'long names stay whole');
equal(keyName('ArrowUp'), 'ArrowUp', 'the arrows stay whole');
equal(keyName('Enter'), 'Enter', 'enter stays enter');
equal(keyName(undefined), '', 'a key with no name does not enter');
equal(keyName(''), '', 'an empty string does not enter');

// Real sequence: Shift down, W down (arrives as "W"), Shift up, W up (arrives as "w").
const state = createKeyState(KEYS);
state.press('Shift');
state.press('W');
ok(state.down('forward'), 'with Shift and W down the body walks');
ok(state.down('run'), 'with Shift down the body runs');
state.release('Shift');
equal(state.down('run'), false, 'releasing Shift stops the run');
ok(state.down('forward'), 'W is still down, so the body walks');
state.release('w');
equal(state.down('forward'), false, 'releasing W stops the walk');
equal(state.size(), 0, 'no key stays inside');

// The other order: pressed lowercase, released uppercase.
const flipped = createKeyState(KEYS);
flipped.press('w');
flipped.release('W');
equal(flipped.down('forward'), false, 'an uppercase release frees the key');

// Losing the focus means no keyup ever arrives.
const blurred = createKeyState(KEYS);
blurred.press('w');
blurred.press('Shift');
blurred.clear();
equal(blurred.size(), 0, 'blur clears everything');
equal(blurred.down('forward'), false, 'after blur the body does not walk');
equal(blurred.down('run'), false, 'after blur the body does not run');

// Different commands live together: walking and turning right at the same time.
const both = createKeyState(KEYS);
both.press('ArrowUp');
both.press('d');
ok(both.down('forward'), 'the up arrow walks');
ok(both.down('right'), 'd turns right');
equal(both.down('run'), false, 'without Shift there is no run');
both.release('ArrowUp');
equal(both.down('forward'), false, 'releasing the arrow stops the walk');

// A key that is not a command moves nothing.
const stranger = createKeyState(KEYS);
stranger.press('z');
equal(stranger.down('forward'), false, 'z does not walk');
equal(stranger.size(), 1, 'z is still recorded');

if (failures.length) {
  console.error(`smoke-keys: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-keys: ${checks} checks passed`);
