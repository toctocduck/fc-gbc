# assets

Here lives whatever the walk loads as a file, and the manifest that declares its licence.

## One rule

Every file in this folder has to appear in `manifest.json` with `id`, `name`, `kind`, `author`, `source`,
`license`, `modified` and, when it is a file, `file`. `npm run licences` fails if:

- one of those fields is missing;
- the licence is not in the allowed list (`js/licenses.js`);
- the licence requires attribution (CC BY, OFL) and the `attribution` line is empty;
- a file in the folder is not declared in the manifest;
- `modified` is `true` without a `changes` field describing the adaptation.

## Allowed licences

MIT, ISC, BSD-3-Clause, Apache-2.0, CC0-1.0, Unlicense, CC BY 3.0, CC BY 4.0, OFL 1.1.

Excluded, with the reason written in `js/licenses.js`: GPL, AGPL, LGPL (strong copyleft), CC BY-SA (share-alike),
CC BY-NC (non commercial, and the site accepts donations), CC BY-ND (allows a verbatim copy only, which rules
out the kind of reuse a component of this page gets).

## Bringing in an external asset

1. Put the file here, for example `assets/texture.png`, plus any sidecar JSON describing how it is cut.
2. Declare it in the manifest with its real author, source and licence. CC0 needs no attribution, CC BY needs
   the attribution line.
3. Wire it where the procedural texture is built, in `js/station/scene.js`. Until then the scene keeps drawing
   its own textures and the file sits unused.

## Why no third-party graphics, for now

Plaster, carpet, tiles, sky, neon signs, the iPod, its screen and the hand are all drawn on a 2D canvas at first
run. It is the safest choice on licences and the easiest to version: a CC0 package can come in at any time
through the checks above, but as long as there is none there is nothing to attribute.
