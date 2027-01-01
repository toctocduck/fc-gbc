# Night Records

A first-person walk through a building that only opens at night, with a yellow iPod Classic in your hand. The
soundtrack is the whole [tommasocroce.it](https://tommasocroce.it) discography in shuffle: 59 releases, 289 tracks,
23.9 hours. A track you like is saved on the iPod, and the selection comes out as an `.m3u` file — the list, not the
music: the records that the site offers as files say so on their row, one click away.

Live: **https://toctocduck.github.io/fc-gbc/** (no install, no account, no server: the page is the game).

It is made for a desktop: keyboard and mouse. On a phone or a tablet the page shows the catalogue instead, with
every release linked.

## Playing

| Key | What |
| --- | --- |
| `WASD` or arrows | walk |
| `Shift` | run |
| mouse or trackpad | look; where the pointer lock is not allowed, hold the button and drag |
| `F` | torch on and off: the battery drains while it is on |
| `C` | hold to hear the room instead of the music: every place has its own voice |
| `E` | save the track that is playing |
| `N` / `P` | next / previous track |
| `L` | the list, with the `.m3u` download and the record files |
| `+` / `-` | music louder and quieter: the level is kept for the next visit |
| `Enter` | use the door you are looking at |
| `Space` | pause, `M` mute, `H` commands, `X` or `Esc` close |

## The world

There is one world, with absolute coordinates and one collision function. A generated floor plan of 178 rooms on a
grid of 3.2 m cells: a small record shop, an antechamber that hands out three wings, and every wing a complete walk
of its own (cathedral, shopping centre, gate, play area, zen garden, the two parlours as a pair). Each wing ends at a
door that takes you back to the counter with one more lap counted: 1796, 1645 and 1694 metres on foot, 17.6, 16.1
and 16.6 minutes at walking pace, measured with the real collisions.

One of the three doors does not lie. Its plate stops asking and says `EXIT`, and it is not used, it is walked
through: the cell of that door and the two rows of wall behind it are open, so they make a passage 3.2 m wide and
9.6 m long that lets out on a beach at Rimini in February. The sand begins exactly where the south wall of the
station ends, 340 m wide and 46 m to the water; the sea is five sine waves summed on the CPU and stops your feet at
the waterline. You come back the way you went out, on foot. The other two doors stay sealed and keep saying `NO
EXIT`, because they really do take you back inside.

Every third courtyard is a zen garden: moss, reeds, bamboo, step stones, pebbles and fences, seeded in the layout
and built as geometry, not drawn as a texture on the floor. Five of them, forty-eight to fifty-eight pieces each,
with the central path kept clear.

Every room of the catalogue is one record: the ceiling is its duration, the columns are its tracks, the sign is
its title, and its cover hangs on the wall. The 59 covers are copied into `assets/covers/` (`npm run covers`):
the site they come from sends no CORS header, and an image without it cannot be handed to WebGL as a texture, so
they are served from here instead. Until one loads, the sleeve is painted from the title — the same painting for the
same record, every time — and that painting stays as the fallback.

On the shop's back wall there are fifty-nine slots, one per release, dark until you walk into that record's room:
the collection is a wall that fills, not a number in a corner. It is remembered between visits.

One courtyard per wing is a skyway instead. The floor is an L 3.4 m wide (a gallery along the facade, and at the far
end a span across to the opposite one) and the rest of the band is a shaft thirty metres deep, with a wood growing
at the bottom of it. The rails that keep you out of it are also the solid that stops your body: same numbers, one
line. It is the only place in the game where you can see under the floor.

Nothing teleports, nothing loads: the rooms, the courtyards, the fog and the shore are all in the same scene, and
`pointFree(x, z, radius)` in `js/station/world.js` is the single answer to "can the body be here".

## How it is made

- three.js 0.160.0 from a CDN through an import map, no build step, no bundler, no dependencies to install.
- The screen is the game, with no frame around it: the framebuffer is the window divided by a whole number (720x450
  at 2x on a 1440x900 laptop, 1147x480 at 3x on a 3440x1440 ultrawide), so the pixels stay square and the drawing
  fills the glass. No antialiasing, small nearest-filtered textures: the look of a 32-bit console.
- The data lives apart from the drawing. `world.js` is the plan, the walls, the props, the lights, the shore and
  the collisions; `scene.js` turns that data into meshes. Everything that can be checked without a browser is
  checked without a browser.
- Generated, not authored: same `LAYOUT_SEED`, same building. Themes come from the shape of a room, so the plan
  decides and the room builds itself.
- Torch, silhouette, listening, iPod and playlist are separate small modules with numbers only, so they can be
  tested in Node.
- The scene has a budget, not a hope: `harness/run-scene.mjs` counts the meshes, the distinct geometries and the
  materials it builds, prints them on every run, and fails when they grow or when the geometry stops being shared.
  8,726 meshes is the ceiling on everything else, and it is written down instead of estimated.
- Geometries are shared by measurement, not built per prop: 8,512 distinct became 583 with the scene unchanged.
- The catalogue is the map. Every release has its own room, and the room is the release: the ceiling is
  its duration (a three-minute single is a 3.2 m closet, an eighty-seven-minute album is seven metres high),
  the columns are its tracks (one per track, up to six per room), and the sign over the door is its title.
  The longest album in an arm gets two rooms, so you walk it in two parts. Three arms, three thirds of the
  discography, in catalogue order: fifty-nine releases, sixty real rooms, and the corridors between them.
- Seventeen props can be shoved: `cannon-es` 0.20.0 (MIT, 74 KB gzipped, vendored in `js/vendor/`) gives them mass
  and gravity, while the floor under their feet stays the grid. You walk into a crate and it slides out of the
  way; press `K` and the one you are looking at goes further, and a heavy one barely moves. The engine is loaded
  after the first frame and, if it does not arrive, the shop is the shop it was before, with everything standing
  still.

## Repository

```
index.html           the page, the start screen, the import map
css/                 the page and the HUD
js/catalog.js        the catalogue, without the DOM
js/licenses.js       licence checks and attribution lines
js/station/config.js numbers: keys, speeds, palette, seed
js/station/layout.js the floor plan generator
js/station/plan.js   how many rooms a wing needs
js/station/world.js  the world as data: rooms, walls, props, lights, shore, collision
js/station/shore.js  the beach in local coordinates
js/station/sea.js    JONSWAP spectrum, five waves, foam
js/station/scene.js  three.js: everything you see
js/station/decor.js  how a prop is built
js/station/materials.js the walls, drawn in a canvas, one pattern per theme
js/station/themes.js the families of environments
js/station/sim.js    movement and the door in front of you
js/station/hud.js    the DOM: room name, prompts, panels, toasts
js/station/ipod.js   the iPod, the screen, the click wheel
js/station/hand.js   the hand that holds the torch
js/station/audio.js  the streams
data/                catalogue, artists, raw playlist
scripts/             tests, parsers, local server
harness/             the scene drawn with a fake three.js
docs/INTEGRATION.md  the design notes, module by module
credits.html         licences, references, and what was read but not used
```

## Tests

`npm run check` runs everything in Node, with no browser and no WebGL:

```
npm test              smoke: 86 tests on the plan, the catalogue, the downloads, the state machine
npm run test:keys     23 checks on the key table
npm run test:mechanics 1361 checks on torch, playlist, iPod screen, sitting
npm run test:help     62 checks on the command bar and the help panel
npm run licences      every asset declared and allowed
npm run test:station  a simulated player walks all three wings and the beach: 423 checks
npm run test:materials 178 checks on the drawn walls: every theme, every pattern, no text
npm run test:scene    the scene is built and drawn with a fake three.js
```

The walking test is the honest one: a flood fill on a half-metre grid with the same collision function the game
uses, one full lap per wing, then out through the passage, up to the waterline and back inside. If a piece of
furniture closes a passage, the bot never arrives and the suite fails.

## Local use

```
npm run serve     # http://localhost:8080, only because ES modules need a server
npm run catalog   # rebuild data/catalog.json from a Faircamp playlist
npm run downloads # rebuild data/downloads.json by reading the site and checking every zip
```

`npm run downloads` talks to the network on purpose: Faircamp puts a build token in the download paths, so they
cannot be written by hand. Run it again after every rebuild of the site, and check the output: the records the site
does not offer as files are listed as such, and the game never links to one of those.

Publishing is a push to `main`: the site is served from the repository root with `.nojekyll`, so what you see
locally is what is online.

## Licences

Code MIT. The catalogue, the covers and the audio belong to Tommaso Croce and to the artists of each release, and
are streamed from the site, not copied here. Third-party components are declared, checked and attributed in
[`credits.html`](credits.html) and in `assets/manifest.json`; `npm run licences` fails if an asset is not declared
or if its licence is not allowed. Projects that were read and not used are declared too.
