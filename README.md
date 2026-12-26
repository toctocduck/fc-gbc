# Night Records

The discography of [tommasocroce.it](https://tommasocroce.it) as a walk: you step into a place that only opens at
night, cross it on foot with a yellow iPod Classic in your hand and the headphones plugged in, and the music is
the whole discography in shuffle. Fifty-nine releases, 289 tracks, almost twenty-four hours of listening.
Whoever walks picks the soundtrack: a track you like is saved on the iPod, and from the list on the phone you
download your own selection as an `.m3u` file.

There are no jukeboxes, no consoles, no record racks. Three things answer: the iPod in one hand, the torch in the
other, and the door at the bottom of a wing, which does not close the route: it puts you back at the start of it.

## What you see

The walk is first person, with a low centre of view: the iPod sits bottom right, thumb on the click wheel, the
headphone cable leaving the frame from below. Its screen is a 256x192 texture drawn on canvas: shuffle, cover,
title, artist, elapsed time, progress bar, empty or full heart. It changes track as you walk and the world around
it does not comment: music is the only thing that answers.

In the left hand there is the torch: a dark metal barrel crossing the bottom left corner, head forward, a hand
closed on the grip, and a warm patch where the lens is when the battery is on. The cone leaves from that lens, so
the light comes from the hand you see. It used to be a light with no body, hung at the same height as the iPod: the
beam seemed to come out from behind the player, which is exactly what it was doing.

The hand is not a box with fingers painted on it. A palm and a back that are flattened ellipsoids, four fingers
curled around the barrel in three phalanges each with a knuckle at every joint, a thumb crossing over, a wrist and a
cuff leaving the frame from below. It is the one object thirty centimetres from the face, so it is the one object
that has to curve. It also arrives and leaves: it rises into the frame in four tenths of a second with half a turn
of the wrist when you switch the torch on, and it is put away in three tenths when you switch it off, the torch
tilting down as it goes. The beam waits for it in both directions, so there is never light coming from a torch that
is not in the picture yet.

The route is generated: a shop with three wings coming off it, 177 rooms, 176 doors. Each wing is a walk of its
own, about 1700 metres on foot and sixteen minutes at walking pace, and it ends at a door that takes you back to the
shop. There is no end to reach: there are three routes to choose from, and the door at the bottom of a wing puts you
back at the counter with one more lap counted. One of the three doors does not lie: its plate stops asking and says
`EXIT`, and behind it there is a beach at Rimini in February. The rooms are not drawn by hand, they are counted and
then built.

A wing is a row of rooms side by side, randomly wide between a minimum and whatever is left, separated by a
one-cell wall with a door. Wings interlock one under the other and the door between two wings always sits at the
opposite end: to reach the next wing you have to cross the current one whole, and the place is walked in a zig-zag.

## Three wings, one shop

The plan is not a line any more, it is a hand: the shop at the top, as wide as the middle wing, two corridors
leaving its sides, and three wings hanging under it, side by side and independent. You choose by walking out of one
of the two side corridors; nothing tells you which one you are in until the first room. Each wing is a full walk
with its own cathedral, shopping centre, gate, play area and zen garden, so there is no short straw: the three
measured on foot come out at 1797, 1646 and 1689 metres, that is 17.6, 16.1 and 16.6 minutes at 1.7 m/s, the length
the simulated walk in `npm run test:station` measures with the real collisions.

At the bottom of every wing there is a door with a plate. From a distance all three say `EXIT?`, and the question
mark is the honest part: walk the last few metres and the plate rewrites itself, `NO EXIT`, because that door does
not lead out of anything, it leads back to the shop. In front of it, Enter puts you back in the shop, facing the
counter, with the lap counter one higher and a line at the bottom that says so. Walk the same wing again, or take a
different corridor: the three routes add up to 5132 metres on foot, four thousand two hundred as the crow flies, and
nothing is ever finished.

One door only keeps its promise. The plate stops asking, says `EXIT`, and the plate is not a promise the building
can keep on its own: it opens on the sea.

The cost of branching is rooms: 177 against 66, three times the plan for three walks of the same length. The lights
are not three times as many: 214 lamps exist as objects, but only eighteen `PointLight`s are live at any moment, the
nearest ones, moved around as you walk (`aimLights` in `scene.js`, recalculated every four metres). Three integrated
cards would melt on 214 real lights; they do not melt on eighteen.

Alternate wings are corridors one cell deep, 3.2 metres: low ceiling, narrow passage, and then a hall opens up. The
ceiling comes from the shape of the room: a large space rises, a corridor stays low. Every room takes an
environment from the lore of liminal spaces: the shop itself, a listening room, indoor pool, yellow rooms, closed
gallery, offices, car park, hotel corridor, ward, departure hall, gate B7, cathedral, indoor play area, empty
supermarket, warehouse, zen garden, two lodges you walk through one after the other, and four whose names stay in
their own language (駐車場, 창고, САД, الميدان). Floor, ceiling, wall colour, light and furniture change room by
room.

Five of those places are placed by hand instead of drawn: a cathedral soon after the entrance, a closed shopping
centre at a third of the walk, a play area in the middle, a gate two thirds in, and the zen garden in the late
courtyard. The two lodges are placed by hand as well, but as a pair and not one by one: they are the only two rooms
in the whole building that have to touch, with one door between them. With twenty rooms behind the shop a shuffle of
themes shows six or seven of them, and the ones you were looking for can easily stay out; a walk that promises a
cathedral and hands you four offices has not kept its promise. The rest of the route is still drawn.

The neon on the walls never names the room. A sign that says "HOTEL CORRIDOR" tells you nothing you cannot see; the
sign says JAMAIS VU, the word for the way a corridor you have never walked feels familiar. The yellow rooms carry
XANTHOPSIA, the offices DYSCHRONOMETRIA, the ward HYPOESTHESIA, the departure hall DROMOMANIA, the car park
DEREALIZATION, the empty supermarket ANHEDONIA, the listening room HYPERACUSIS. The name of the place stays in the
status line at the top, where it is useful, and only there. Every theme declares both fields: `label` for the
interface, `sign` for the wall.

Every second wing, one cell wide, is outdoors: a courtyard, a street, a garden, a square. It is not a bigger room,
it is the outside of the same plan. The outdoor wing is a single space, as long as the grid, with no ceiling: above
your head a dome of sky with stars, beyond the parapet the shape of the city, and the walls that only touch the
courtyard are parapets as tall as it instead of the usual 7.6 metres. Walls that also touch an indoor room stay
tall: they are the facade of the building you walked out of.

## The door that says EXIT without a question mark

One of the three wings ends at a door that tells the truth, and behind it there is not a room: there is a second
world, five kilometres away in coordinates so that the two never see each other. A beach at Rimini in February,
which is the only season in which that beach is worth walking: 140 metres of cold sand, a closed bathing
establishment with the shutters down, a second one further along, a wooden walkway running down to the water,
umbrellas tied in a bundle, two bins, three breakwater blocks, puddles holding the grey sky, three gulls that do
nothing, and the hotels and two cranes of the port on the horizon (`js/station/beach.js`).

The sea is five sine waves summed on the CPU (`js/station/sea.js`), with the amplitudes coming from a JONSWAP
spectrum: nine metres per second of wind, a short fetch, half a metre of significant wave height, which is what the
Adriatic does in winter. The surface is a 360 by 120 metre plane with 48 by 30 segments, moved vertex by vertex,
normals recomputed every third frame, and a foam strip at the waterline whose opacity breathes. There are no
reflections, no refractions, no caustics: WebGL Water and its ports are raytracers and they do not fit in 320x240.

Water is solid, like the pool: you walk to the edge and stop, you do not wade. The sand is dry sand and the props
are boxes, so the same collision function that stops you against a pillar box stops you against the closed bathing
establishment. The door of that establishment, with a plate that says `BACK`, takes you back to the shop with one
more lap, because on this beach the only exit is the one you came in by.

Two things change when you cross: the fog (density 0.0072, a grey-blue, thin enough to see the horizon) and the
ambient light (1.25, flat and high, a February sky). The sky dome, the stars and the city silhouette belong to the
station and switch off; a second dome with a grey gradient switches on. The torch still works and is useless. The
silhouette that follows you in the dark stays at home: there is nobody on that beach.

## The pool that goes through the walls

The indoor pool is not one basin any more. In three places along the route two or three rooms in a row share the
same water: a strip one cell wide (3.2 metres), drawn once for the whole group, that passes under the walls. The
water is one plane from one room to the next, the bottom has no joints at the walls, and where it crosses a wall the
wall stops at 2.6 metres and starts again above as a lintel: from the next room you see the water arrive. At the two
ends of the strip there is no coping stone, only a dark slot at the waterline, so the water looks like it goes on
under the wall instead of stopping in front of it.

There is one canal per wing, always on the same side of the shop, so the water is not a landmark that only one of
the three walks can claim.

The constraint is not decorative. Water is solid, so a room with the canal across it has two sides and no way
between them: the canal only goes where every door of those rooms falls on the same side. The plan looks for a
contiguous pair or triple of rooms whose doors all sit north of a free row, or all south, and only then turns them
into pool. Where it does not find one, the wing stays an ordinary hall: a single basin is better than a dead end.

## The ball pit you have to walk through

Every wing has one indoor play area and one ball pit, taken by the first play area of that wing.

The ball pit is the opposite idea: nothing is solid there, everything is slow. The whole room, less a
quarter of a metre at the walls, is a ball pit (`ZONES` in `world.js`): a zone, not a piece of furniture. Walking
into it multiplies the step by 0.45 and lowers the eye by 34 centimetres, so the balls reach your chest and the room
takes four times as long to cross as it looks. The slide, the climbing frame and the soft blocks stand inside it,
huge, and they are solid: you go round them, in the balls, because there is no other way through the room.

## The cathedral that is a nave

A cathedral is not a room with two columns in it. The theme used to ask for two columns, two pews, a stained glass
window, an altar and a candle, and the furniture grid dropped them wherever the 3.1-metre lattice found room, all
turned the same way: two pillars standing in the middle of the floor, pews facing +Z no matter where the apse was,
and no window at all, because the glass was 4.2 metres tall starting at 3.4 and the ceiling is at 7.2, so the
placement loop skipped it in silence. Seven rooms were built that way and not one of them ever had a window.

`NAVES` in `world.js` gives every cathedral an axis instead. `naveFor` picks the long side first and the short one
only if the long one does not fit, puts the apse at the end with fewer doors, and lays bays every 3.2 metres from
4.8 metres off the apse: a pier on each side at 2.6 metres from the axis, pews facing the altar, the altar at 2.0,
two candles beside it, a rose window above. `buildProps` reads those lists, so the furniture and the collision agree
with the drawing by construction: one function, `navePoint(nave, d, v)`, turns a distance from the apse and an
offset from the axis into a place on the floor, and both the piers and the arches go through it.

`scene.js` draws the nave over the furniture: two arcades, one arch per bay, a transverse arch across the choir, the
band above every apex up to the ceiling, the stone facing behind the altar, a plinth and a step, and the rose window.
The arches are built from six slats per side, because a box cannot have a semicircle cut out of it: at each height
the opening narrows like a half circle and what is left on either side is solid. At 320x240 six slats read as a
curve; stand under one and you can count them, which is the honest limit of this trick. There is no continuous
cornice at the springing line either: it ran over the openings and closed every arch with a beam, which turned them
back into rectangles.

Seven cathedrals, 43 arches, seven rose windows, four windows per nave on the long walls between 2.6 and 6.0 metres,
side aisles from 1.65 to 3.25 metres. `smoke.mjs` checks the piers come in pairs at 2.6 from the axis, that the bays
are regular, that the pews face the altar, that the altar is inside the choir and not on a doorway, and that every
window fits under the ceiling. `test:scene` checks the meshes: one arch per bay per side plus the transverse one,
each arch starting at the impost line, the band reaching the ceiling, the rose inside the wall.

## Two lodges, back to back

Somewhere in every wing there are two rooms you cross in one breath: a black one you enter, and a white one you
leave by, with a single door between them and nothing else. The idea comes from the two lodges of a television
series, the set does not: no red curtains, no chevron floor, no characters, no name of the series anywhere. What is
borrowed is the shape of the experience, a dark room that makes you feel watched and a bright one that makes you
feel forgiven, and both are built out of the same procedural furniture as the rest of the building.

They are the only pair of rooms in the whole plan that has to touch, so they are not placed like the others. A
shuffle of themes gives a theme to a room; these two need two rooms at once. `signatureHalls` lists the halls of a
wing in walking order, and `world.js` looks for two consecutive halls, both still free, joined by a door, as close
as possible to 55% of the wing. The first gets the black lodge, the second the white one. If no pair is found the
wing gets neither, which is better than the same room twice in two places far apart. Both themes carry
`manual: true`, and `HALL_THEMES` filters them out of the draw bags: a lodge picked at random would turn up in the
middle of an office floor.

The black room: walls 0x1d1726, a slate floor of dark slabs with the joints left showing, a ceiling at 4.6 metres,
one lamp at 0xffb27a with intensity 11 and a reach of 12 metres, and a fog almost black (0x08070c). Four drapes on
the walls, each seven flattened cylinders of grained cloth with a rod at the top, shading fold by fold, and a dais
6 by 4 metres, 22 centimetres off the floor, with a bench beside it. The white room: a marble floor with veins
drawn as polylines, a ceiling at 7.4 metres, white light at intensity 34 and 30 metres of reach, fog 0xf4f0e4, a
stone basin 3.4 metres across with a disc of water inside, two columns and a bench. The ceilings and the lamp
distances are the point: the first room closes over your head, the second opens.

The signs say DISSOCIATION and FASCINANS, the two ways Rudolf Otto describes the numinous, the uncanny and the
blissful, because the neon in this building never names a room. The labels in the status line say BLACK LODGE and
WHITE LODGE, which is what they are.

`smoke.mjs` checks the pair structurally: exactly one pair per wing, the white one immediately after the black one
in the walking order, the two rectangles separated by one cell only, one door record between them and at most three
open cells in the shared wall, the black room the dimmest and the white the brightest of every indoor room, ceilings
4.6 against 7.4, at least two drapes and a dais in the black one, a basin and two columns in the white one, and the
two themes absent from the draw bags. A second test guards the line between inspiration and copy: the slate and
marble floors are drawn by `patternTexture` like every other floor, no colour in the drape has red standing 40
above green and blue, and no file mentions a chevron.

`test:scene` counts the meshes: twelve drapes in three black lodges, eight pieces each, seven folds and a rod, three
basins in three white ones, and the fog colour of the two rooms once the transition has settled, one dark and one
light. That last check needed a real `Color.lerp` in the fake three.js, which was returning `this` and leaving the
fog at its first colour: the test would have passed on nothing.

One placement bug is worth writing down. The stone basin is placed before the columns now, not after. With the
columns first, in one wing out of three they landed near the middle of the room and the basin, 3.4 metres wide,
found no free spot among them and was dropped in silence. A prop that disappears in one room out of three is worse
than a prop that is missing everywhere: the room looks finished and is not.

The fog is not a fixed filter: it belongs to the room you are in and changes as you cross a threshold, in a second
and a half. Outside it is thin (0.012-0.016) and blue, and then the facade at the far end of the courtyard is
visible, but barely. Inside it is violet, and it is measured on the room rather than fixed: `fogDensityFor` in
`world.js` takes `FOG_SIGHT / diagonal`, with `FOG_SIGHT` 0.75, so the wall at the far end of your own room is
always 43% veiled, never more than the old 0.032 and never less than 0.0065. A room shorter than twenty-three metres
keeps 0.032 exactly as before; a fifty-metre corridor opens to 0.015, and its far wall goes from 92% lost to 43%
veiled. That is the bug this formula closes: the fog used to be one number for every indoor room, so the end of a
long corridor was not a wall in the smoke but no wall at all, and it arrived out of nothing twenty metres ahead of
you. Crossing a door cell, which belongs to no room, no longer re-reads the density either: the fog keeps what it
had and only the next room changes it.

## The things that are there for no reason

Every environment has exactly one object that does not belong to it, and one only: the first room of that theme
takes it, the next rooms of the same theme do not. Twenty themes, twenty jokes in `ABSURD` in `world.js`, and with
177 rooms all twenty turn up: twenty objects across the plan, one per theme, five or six per wing. Each one
carries a small brass plaque on a stick: an umbrella stand holding a baguette (`UMBRELLAS ONLY`), a chair facing a
wall (`PLEASE LISTEN QUIETLY`), three rubber ducks on the tiles (`NO DUCKS BEYOND THIS POINT`), an A-frame sign that
says `FLOOR IS DRY`, a shopping trolley with one square wheel (`EVERY TROLLEY HAS ONE`), a photocopier
(`PC LOAD LETTER`), a hotel ice machine (`ICE. OUT OF ORDER SINCE 1974`), a hospital ticket dispenser
(`NOW SERVING B 42`), a supermarket till (`UNEXPECTED ITEM IN BAGGING AREA`), a baggage carousel turning with one
suitcase on it (`PLEASE DO NOT TAKE`), a stack of boxes (`SPARE BOXES. 1 OF 1`), a belt barrier facing a blank wall
(`PLEASE QUEUE HERE FOR NO REASON`), a collection box (`FOR THE ROOF. THE ROOF IS FINE.`), a deckchair inside the
ball pit (`ADULTS MUST BE ACCOMPANIED`), a garden gnome (`HE IS NOT REAL`), an empty bus stop
(`ROUTE 0. NEXT BUS SOON`), a scarecrow (`BIRDS 0. SCARECROW 1.`), a rake leaning against nothing
(`PLEASE DO NOT THINK`) and a red pillar box (`LAST COLLECTION 1897`).

The placement has a rule that is not aesthetic. An object in front of a door does not block a wall, it blocks the
passage: the corridor at the doorway is 1.7 metres wide with the cheeks, so anything within four metres of a door
and across the doorway turns a room into a dead end. The absurd objects are therefore placed on a fine grid that
starts from the walls, and every doorway is cut out of the candidates first. The one that got it wrong was the first
version of the ducks, three metres from a door and right across the only way in: the simulated walk stopped in the
shop and called the other sixty-five rooms unreachable.

## Grisbino, twice the size, in gold

The one monument in the game is in a zen garden: a golden cat on a stone plinth, twice the size of the cat the
model is built from, which puts him at about 2.9 metres plus half a metre of stone. He keeps the hat, the feather
and the four boots, he is turned towards the middle of the garden, and the plaque reads
`GRISBINO. PATRON OF THE UNFINISHED GAME.` The scale is a single number, `STATUE_SCALE` in `world.js`, which the
furniture builder receives from above: there is no second `2` written anywhere in the drawing code, so the plaque
already says "twice" and the geometry cannot drift away from it. The statue is not clipped to the height of the room
(the only prop that is not), because above the parapet of a garden there is no ceiling to break.

The zen garden is placed in every wing, so every walk passes the statue; it falls back to another courtyard if the
draw does not produce one at all, and it does not exist if no outdoor room has room for it: a statue inside a wall is
worse than no statue.

## The iPod and the list

The shuffle is not random per frame: `js/station/playlist.js` keeps a shuffled deck built with `Math.random`,
consumes it, and reshuffles when it runs out while avoiding starting with the track that closed the previous round.
Tracks change with N and P; a new one also starts by itself when the previous ends (the audio element says when).
Space stops the track where it is and resumes it from the same point, without creating a second `audio` element:
pause and resume work on what is already playing, and the time on the iPod screen stops with it. And E saves the
current track, E again removes it. Favourites stay in `localStorage` under `fc-station-saved`, so closing the page
does not throw them away.

The list opens with L: cover, title, artist, release, duration, and on every row a button to remove it. The download
button builds an `.m3u` in the browser with `Blob` and `URL.createObjectURL`, with no server and nothing sent home:
header `#EXTM3U`, `#PLAYLIST:Night Walk - Tommaso Croce`, one `#EXTINF` line with duration and artist per track,
then the absolute stream URL. The file is called `tommaso-croce-night-walk-YYYY-MM-DD.m3u`. When the list is empty
the button is off and says there is nothing to download.

The catalogue comes from the complete playlist of the site, not from a build, and the releases belong to seven
different names (TOMMASO CROCE, Jangwa, Dilating Times, PCxTC, Pannelli Solari, Roland Furious and one two-name
collaboration): all monikers of the same person. `data/playlist.m3u` is the source, `npm run catalog` reads it and
rewrites `data/catalog.json`. Fifty-nine covers, 289 tracks, 86192 seconds. Covers stay on the site (absolute URLs
taken from the `#EXTIMG` field of the playlist) and are requested with `crossOrigin='anonymous'`: if the site sends
no CORS header the cover does not appear on the iPod screen and the card with the initials stays. It is a browser
limit, not an error to hide.

The releases on the site are not by one author: they are different monikers of the same musician, and the real
names live in the tags. The playlist leaves them out on 31 tracks though: four by Time Cracks, three by Novo Dia,
all twenty-four of A Found Box. For the first two the moniker can be read in the other tracks of the same album
(Jangwa); for A Found Box the playlist names nobody, and the album is by Dilating Times according to its artist
page ([tommasocroce.it/dilating-times](https://tommasocroce.it/dilating-times/)). That table lives in
`data/artists.json` with its source, and if one day an album names nobody and nobody declares it, the field stays
empty and the iPod shows the album title: a hole is better than a wrong name.

## Torch, silhouette, listening

Three mechanics, none of which can make you lose: there is no way to end the walk badly.

The torch turns on with F, and the hand carrying it comes up from the bottom of the frame; F again and the hand
is put away. The battery drops by 1.11 points per second with the light on, so a full one lasts ninety
seconds, and it recharges while off: 1.0 points per second walking, 0.3 standing still. Waiting around is the worst
choice, so the rest is taken by walking in the dark, which is also the only way to see the next thing. Below 22 per
cent the beam is no longer continuous: it pulses, and now and then it fails completely. At zero it switches itself
off and does not come back until it has picked up a thread of charge. The cone is attached to the torch in the left
hand, not to the room: it lights what is in front of you for twenty-six metres and does not light the ceiling, so the
room stays dark at the sides. With the torch off the ambient light also drops by twenty-two per cent: you can still see where you
put your feet, but nothing can be read any more.

In the dark a silhouette appears: a dark figure, still, inside the room you are in. Where it stands is decided once,
when it shows up, nine and a half metres ahead of wherever you were looking, and then that is where it stays:
turning around does not drag it along, and when you look back it is in the same place, not in a new one. It does not
come closer, does not chase, makes no sound, takes nothing away. If you switch the torch on it disappears in a fifth
of a second; if you stay in the dark it stays there. If you walk right up to it, closer than three and a half metres,
it withdraws and a new spot is chosen ahead. If the room is short or the point ahead falls inside a piece of
furniture, at that moment it moves closer, and if there is no room there either it does not appear at all: better
nothing than a figure inside a shelf. The rule lives in `js/station/presence.js` and it is pure geometry, so the
tests can check every room in eight directions and verify that it never ends up in a wall, and that a figure already
chosen does not move when the head turns.

Holding C listens: the music drops to eighteen per cent, the hum of the room rises, and after one second and two
tenths you hear a low, distant thud, once only, then nothing for twenty seconds. It points at nothing and is good for
nothing except hearing that the place is big. The rule for the wait and the cooldown lives in
`js/station/listen.js`.

The fourth effect is passive: the room you leave stays a little darker (its lamps at 84 per cent). It is not the
player's memory, it is the memory of the place: the route ahead stays the most readable part of the plan.

## The commands at the bottom

The command table lives in `js/station/commands.js`, not in the markup: twelve rows, each with the keys, what they do,
a note where needed and the names of the `KEYS` commands it documents. Seven of those rows have `strip: true` and end
up in the bottom bar, always visible while walking, at half opacity: WASD, Shift, F, C, E, L and H. The others
(Enter, N P, space, M, Esc) are read with H, because they do not fit in the bar without covering the walk.

The HUD carries no buttons. It did, for a while: three transport buttons (PREV, PAUSE, NEXT) under the bar, the
battery tappable to switch the torch, the bar tappable to open the help and the door prompt tappable to take the
exit. Six targets that repeated keys written one line above them, and the only reason they existed was the phone.
They are gone: on screen the HUD only reads, and everything you can do is a key. Pause and resume are space, the
tracks are N and P, the torch is F, the help is H, the list is L. The paused state is still visible, in the top line,
which writes `PAUSED / artist - title` instead of `PLAYING / ...`.

The cost is on a phone. Walking and looking still work with fingers, and the help says so, but nothing else: no
pause, no track change, no torch, no list, no way out at the door. That is the price of a HUD that does not ask to be
touched, and it was paid on purpose.

H opens the command panel, the same panel as the list, so it closes with H, with Esc or with its button, and while it
is open the body does not walk and the torch clock stops. Inside there is the full table and the two notes for
whoever plays with fingers: left half of the screen to move, right half to look.

The constraint is that the table does not age: `npm run test:help` compares `KEYS` with the documented rows and fails
if a key exists and is written nowhere, or if a row names a command that does not exist. It also checks that every id
`hud.js` looks for exists in `index.html`, because a typo there is a panel that does not open with no error in the
console.

## Why first person, and why like this

Four declared references, none copied. The Japanese exploration simulation of the late Nineties for the pace: slow,
no combat, with fog closing the horizon a few metres away. The rendering is early PlayStation: internal framebuffer
320x240 scaled to square pixels, no antialiasing, 64x64 textures with nearest filtering, geometry made of boxes.

[level0engine](https://github.com/aedmark/level0engine): a generator of liminal spaces in three.js. No code was
copied (that one is horror with entities, this is a walk with an iPod), but three ideas were: rooms come from
structural archetypes with their own furniture kit, collisions live in one function instead of being scattered
through the drawing, and proportions matter more than details (a corridor 3.2 m wide with the ceiling at 2.9 feels
like a corridor; a room twenty wide with the ceiling at two feels like a mistake).

[tokyo-walk](https://github.com/idanhacm/tokyo-walk) and [daedala-garden](https://metavert.io/3dweb/daedala-garden):
two first-person walks, the first through districts of Tokyo with houses you visit from the inside, the second in a
procedural garden with water, stones and plants. Neither Japan nor the garden was taken: the method was, that is
that you walk with no cuts from indoors to outdoors, that the outside is not a separate screen but the outside of
the same plan, and that fog is what reveals the environments instead of what hides them.

It is not an excuse to do less: it is a constraint that makes the whole thing checkable. No third-party images, no
ready-made engine, no asset to download. Geometry, textures and sound are generated in the browser at first run.
three.js is the only external dependency, loaded from unpkg and, if that fails, from jsdelivr.

## State

Working: walking with sliding along walls, running while holding Shift (about 3.2 m/s, with the field of view widening
slightly), aiming with the mouse (pointer lock) or with the right thumb, iPod in hand with the screen updated as you
walk, shuffle without immediate repeats, saving and removing favourites, panel with the list, m3u download, three
wings that branch off the shop, each ending at a door that takes you back with a lap counted, synthetic ambient hum,
mute, name of the current room at the top, torch with a battery that
drains and recharges, silhouette visible only in the dark, listening with C, command bar at the bottom and help with
H, rooms already crossed a little darker, text fallback when WebGL or three.js do not arrive.

No track starts on its own before a gesture from the user: browsers block it. The page opens on a start screen that
covers the whole frame: title, one paragraph, and a single button. The button, a click on the canvas and the movement
keys all call the same `beginWalk()`: they unlock the audio, start the first track of the shuffle, hide the start
screen and ask for the pointer lock that is needed anyway to look around. Keys that do not walk, H and Tab among
them, leave the start screen where it is.

The furniture is solid: one function, `pointFree` in `world.js`, decides whether a point can be walked on, and
movement, validation and the simulated run all use it. Only low things are crossed by choice: puddles, hanging signs,
shop windows. The pool is cut into the stone, 1.65 m deep, with the water at -0.32, tiled sides and a rim of stone
7 cm high, and you do not walk in it. Doors have jambs and a lintel: the passage is 1.7 m wide, not 3.2.

Known limits: fog closes the horizon a few metres away inside and about thirty outside, and distant rooms are not
visible: this is intended, but it means the plan is discovered by walking, not by looking. Shadows are fake (no
shadow map): lamps light, they do not cast. The sky is a dome with a gradient and a few stars, not an atmospheric
sky; the city beyond the wall is forty-four black boxes, not a model.

## Seeing it

```
npm run serve
```

then `http://localhost:8080/`. A static server is needed: with `file://` the ES modules and the catalogue do not load.

Online: <https://toctocduck.github.io/fc-gbc/>, published from the `main` branch, root folder, with `.nojekyll`.

## A gentler page

The page opens on a start screen, not on a card resting at the bottom over the scene already drawn: the card looked
like a notice to read while walking, and you could not tell whether the walk had begun. The screen takes the whole
frame, dims the corners with a radial gradient, and holds a title, one paragraph (iPod in the right hand, torch in the
left, rooms one at a time, no time limit, E saves the track), one button in capitals and one line naming WASD, the
mouse and H. Its z-index is 6, below the panels at 10, so a browser without WebGL sees the catalogue panel in front of
it instead of behind it; `showFallback` also removes it, because a start button that leads nowhere is worse than
none.

The panel keeps its palette to the end: the action row at the bottom (download, site, credits, close) is drawn by
`.panel-button` in `css/station.css`, including the state without tracks, where the download is `:disabled` and says
`NOTHING TO DOWNLOAD`. Without those rules the browser paints its own buttons, light grey, and the labels vanish.

The short HUD messages (track saved, torch flat, audio muted, room outdoors) are lowercase and in sentences, not in
telegraphic capitals, and they stay three and a half seconds with a fade of a little over three tenths instead of
vanishing on the spot. The timing lives in `hud.toast`, the fade in the `is-out` class of `.toast`.

Whoever asked the system for less motion (`prefers-reduced-motion: reduce`) has no head bobbing at every step and no
iPod or torch swaying in hand: `main.js` reads the preference once and passes it as `motion: false` to `createScene`,
which hands it to `eyePosition` (bob amplitude, now a second argument), to `createIpod` and to `createFlashlight`
(hand sway). The drawing, the walk and the torch do not change.

Pressing Enter far from the door is no longer a reproach: the first time one line says where the list is, then the key
stays quiet for the rest of the walk.

## Commands

| command | what it does |
| --- | --- |
| `npm test` | 60 tests without a browser: generated route, low corridors, proportions, courtyards with no ceiling, parapets and thinner fog, full catalogue 59/289 with the moniker of every release, shuffle without immediate repeats, favourites, m3u format, playlist panel, door focus, solid furniture, iPod attached to the camera, the torch in the left hand with its beam leaving from the lens, head bob off with less motion, no dead local link in the pages, no hidden panel left on screen by a CSS rule, no panel button left to the browser defaults, a start screen with one button that calls the same `beginWalk()` as the canvas and the movement keys, and that CSS hides once the walk begins, three independent wings, each lasting at least ten minutes, the eight places that must appear in every wing, one pair of lodges per wing back to back and joined by one door, the black room the dimmest and the white the brightest of the plan, a canal per wing spanning at least two rooms, a ball pit per wing that slows the step and lowers the head, one absurd object per environment with its plaque, a golden statue of Grisbino at twice the size of the cat, the three plates that say `EXIT?` from afar and lie when you get close except one, the beach as a world of its own with solid water and a door that brings you back, the JONSWAP spectrum behind its five waves, and every exit taking you back to the shop instead of ending the game, a plate that loses one letter when it lies, a start screen that warms up without ignoring a request for less motion, fog measured on each room so that the far wall never disappears, a skyline that stands outside the plan and always in the same place, no staircase that leads nowhere, every wall panel facing the room and hung on the wall, a canal that runs under the walls from one room to the next, and a cathedral with a nave: one axis, piers in pairs, pews facing the altar, windows on the long walls and under the ceiling, a hand made of curves instead of boxes, and a credits page that lists the model packs which were only read without claiming one of them |
| `npm run test:station` | simulated run: flood fill on a half-metre grid with the real collisions, every room reachable, and one full lap per wing: walk to the exit, look at it, use it, and check that it puts you back in the shop. Length checked in minutes per wing (1797, 1646 and 1689 metres, 17.6, 16.1 and 16.6). Then the beach: a second flood fill on the sand, a walk to the waterline that has to stop short of it, the way back to the door of the bathing establishment, and the return to the shop |
| `npm run test:keys` | the keys without a browser: Shift pressed and released in the order that used to leave the key stuck inside, running, overlapping commands, and the clearing when the page loses the focus |
| `npm run test:help` | the command bar and the help with H over a fake DOM: every key of `KEYS` has its row, the bar shows only the chosen rows and does not answer a click, no HUD element takes a tap, the page holds exactly one `<button>` (the start screen), the panel opens and closes, and every id the HUD looks for exists in the page |
| `npm run test:mechanics` | torch, silhouette and listening without a browser: ninety seconds of light, recharge walking and standing, flicker below the threshold, silhouette inside the limits of every room and still in its place when the head turns, wait and cooldown of the listening |
| `npm run test:scene` | builds the real scene with a fake three.js, draws it for twelve frames and measures the two hands: the iPod bottom right, the torch bottom left with the beam leaving from its lens, the lens glow following the battery. It catches code and geometry errors, not rendering ones. It also stands in front of each door plate for ten seconds and counts the stutters: the lying ones must lose a letter a few times, in different places, and the honest one never. It also counts the arches of every nave against its bays, checks each arch starts at the impost line and the band above it reaches the ceiling, and that the rose window is inside the wall. It walks into the two lodges as well: twelve drapes of seven folds and a rod, three stone basins, and the fog of the two rooms one dark and one light, which needed a real `Color.lerp` in the fake three.js instead of one that returns itself. Finally it counts the segments of the hand, switches the torch on and off and measures the hand coming up and going away: no box in the hand, no finger made of fewer than eight sides, nothing of the torch on screen while the torch is off, the hand fully up and the beam at full power only once it is up |
| `npm run licences` | validates `assets/manifest.json` and refuses licences that are not allowed or files that are not declared |
| `npm run check` | all seven, in order |
| `npm run catalog` | regenerates `data/catalog.json` from `data/playlist.m3u` |
| `npm run serve` | local static server on port 8080 |

In-game commands: WASD or arrows to move, mouse to look, Shift to run, F for the torch, C held down to listen, E to
save or remove the track, N and P to change track, space to pause and resume, L for the list, H for the command
table, Enter in front of the `EXIT` at the bottom of a wing to go back to the shop (and, on the beach, in front of the door of the bathing establishment to come back), M for silence, Esc to close the panels. At the bottom,
while walking, stay the bar of the seven essential commands, as text: nothing in the HUD is a button. On touch: left
half of the screen to move (thumb past the edge to run), right half to look. Nothing more.

## Layout

```
index.html              the walk: 320x240 canvas, HUD, panels, fallback
credits.html            credits and licences, generated from the manifest
js/station/config.js    metres, internal resolution, fog, keys
js/station/plan.js      how many wings, how many rooms, how big the grid: the plan, without geometry
js/station/layout.js    the shop, the two corridors, the three wings, the doors, the walking order, the exits
js/station/themes.js    environments: colours, heights, fog, furniture kit
js/station/world.js     grid, rooms, furniture, lights, closed door, exit; route validation
js/station/beach.js     the beach: sand, props, gulls, horizon, the door back, its collisions
js/station/sea.js       the JONSWAP spectrum and the five waves summed on the CPU
js/station/playlist.js  shuffle deck, favourites, m3u text (no DOM, testable)
js/station/ipod.js      the iPod: body, canvas screen, cover, heart, cable, hand
js/station/hand.js       curved parts: ellipsoids, phalanges, knuckles, a counter of what a hand is made of
js/station/flashlight.js the torch in the left hand: barrel, head, glow, the hand that holds it, its arrival and its exit, and the lens the beam starts from
js/station/torch.js     the torch battery: drain, recharge, flicker (no DOM)
js/station/presence.js  where the silhouette stands, and when there is no room for it
js/station/listen.js    wait and cooldown of the listening
js/station/commands.js  the command table: bottom bar and help with H
js/station/sim.js       the two worlds, movement, circle collisions, bob, focus by distance and cone, the way back
js/station/scene.js     three.js: geometry, procedural textures, sky, fog measured on the room, torch, silhouette, hand
js/station/decor.js     one builder per kind of furniture: the same room can carry anything the kit declares
js/station/neon.js      the neon lettering, drawn letter by letter, with the one that can go dark
js/station/decor.js     the furniture, one case per kind: forty-odd objects, absurd ones included, each with a plaque
js/station/hud.js       HTML layer: status, prompt, list, toast, fallback
js/station/audio.js     oscillator hum, blips, one audio element for the streams, mute
js/station/main.js      bootstrap, pointer lock, touch, shuffle, m3u download, loop, fallback
js/catalog.js           catalogue reading and validation, URLs back to the site
js/licenses.js          licence policy, in code
data/playlist.m3u       the complete playlist of the site: the source of the catalogue
data/catalog.json       the catalogue (59 releases, 289 tracks, 86192 seconds)
assets/manifest.json    what is redistributed, with licence and source
scripts/                tests, simulated runs, catalogue from the playlist, licence check, local server
harness/                a fake three.js and the scene drawn without a browser (npm run test:scene)
docs/INTEGRATION.md     how it connects to the site and how it is published
```

## The catalogue

The walk does not know Faircamp: it reads `data/catalog.json`, which is born from `data/playlist.m3u`. The playlist is
the one the site publishes, with `#EXTALB`, `#EXTINF`, `#EXTIMG` for the artist and the cover of every release. The
script `scripts/catalog-from-m3u.mjs` reads it, works out the permalink from the cover path (`/voyages/`), adds up the
durations, and reports as problems only the real ones: duplicate streams, missing covers, inconsistent counts.

The plan no longer depends on the catalogue. With 59 releases one room per release does not hold up, and a route that
grows by 150 rooms on every release is not explorable: `ROUTE.wings` in `plan.js` is a fixed number (15), the grid
comes out at 49 cells, and the discography lives inside the iPod. If the catalogue changes, the list changes, not the
number of rooms. Fifteen wings were chosen by measuring, not by taste: at 10 the walk lasts eleven minutes, at 14
fifteen, at 15 fifteen and seven tenths, and at 16 the route stops validating, because with that many props the
furniture begins to close the passages.

## Licences

The code and the procedural graphics are MIT. Third-party assets pass through `assets/manifest.json` and
`js/licenses.js`: MIT, ISC, BSD-3-Clause, Apache-2.0, CC0, Unlicense, CC BY 3.0/4.0 and OFL 1.1 are allowed; GPL,
AGPL, LGPL, CC BY-SA, CC BY-NC, CC BY-ND and proprietary licences are refused, each with its reason written down.

The music is not redistributed: the streams published by the site are played, and the release pages stay the
authoritative source. The list the user downloads contains URLs, not files.

## One inspiration, declared and not imported

<a href="https://www.sandrinewij.be/WNDR/">WNDR</a> by Sandrine Wij is a first-person walk through liminal rooms built
around human phobias with three.js and React Three Fiber. It is published, not open source, and nothing of it is
inside this repository: no code, no shader, no model, no texture, no stylesheet rule and no colour. What was taken is
the mood of one screen and one idea about signs. The line above the title of the start screen stutters while it warms
up (`css/station.css`, my own keyframes), and a plate that is lying cannot hold one of its letters: walk close to
`NO EXIT` and one glyph goes dark for a tenth of a second, on an irregular beat, while the one plate that says
`EXIT` stays steady (`js/station/neon.js`, redrawn glyph by glyph on the canvas texture). Both are written from
scratch here, and the credits page says so.

## Model packs, listed and not downloaded

Five packs of low-poly models were put forward for the furniture and for the hand on the torch, and none of them is
here: no model, no texture, no image file, the furniture is still the geometry of `js/station/decor.js` and the grip
is still the curves of `js/station/hand.js`. They are listed on `credits.html` with the licence each one declares,
because the licence is the part worth reading before the download: two are CC0 in full (Quaternius and Kenney), one is
mixed (the Office pack, CC0 and CC BY model by model), one asks for a line of attribution (Retro Computers by
Charlie), and the FPS viewmodel of a hand with a flashlight publishes its licence as `Free` and nothing else, which is
not a licence with terms and therefore cannot enter `assets/manifest.json` at all. `npm test` checks that this stays true: the day a model of those packs enters
the repository, the test fails until the manifest entry and the paragraph on the credits page are written.

## Known limits

- three.js arrives from `unpkg.com` through an import map, version 0.160.0. It is not vendored: if the CDN does not
  answer, `js/station/main.js` shows the catalogue with its links and no scene.
- The framebuffer stays 320x240: the enlargement is done by CSS with square pixels, not by a redraw. The iPod screen
  is a 256x192 texture, so in practice it is read at half resolution.
- Covers depend on the CORS of tommasocroce.it. Without an `Access-Control-Allow-Origin` header the canvas cannot use
  the image and the screen shows the card with the initials: the rest of the iPod works all the same.
- No third-party graphic asset: plaster, carpet, fallback covers, signs and the screen are drawn on a 2D canvas at
  first run.
- The ambient hum starts only after a gesture from the user, as browsers require. Key M for silence.
- Eighteen `PointLight`s are live at once, not 214: the fixtures are all drawn, the lights are a pool that follows
  you. A room more than about thirty metres away is under the fog anyway, so the swap is invisible.
- The three wings are independent and do not meet: the shop and its two side corridors are the only junction. A wing
  is walked from the shop to its exit and no further, and coming back means walking it again backwards or using the
  door.