# fc-gbc

Il catalogo di [tommasocroce.it](https://tommasocroce.it) sotto forma di gioco: una mappa top-down in
stile Game Boy Color, dove ogni edificio e' una release. Cammini, entri, leggi la tracklist, ascolti, e se
vuoi aprire la pagina vera del sito c'e' il link.

Il gioco e' l'interfaccia. Non e' una demo di un motore: e' la pagina che si pubblica.

## Stato

Funziona: movimento, quattro schermate, quattro porte collegate al catalogo, dialogo con due NPC, cartelli,
jukebox, salvataggio delle porte visitate in `localStorage`, pannello di release con tracklist e durate,
pagina credits generata dal manifest delle licenze, pad touch su mobile.

Non funziona ancora: la riproduzione audio. Gli URL degli stream Faircamp non sono indovinabili (gli slug
delle release non seguono il titolo) e non vengono inventati: `data/catalog.json` li tiene a `null` finche'
non si rigenera dai sorgenti del sito. Vedi sotto.

## Vederlo

```
npm run serve
```

poi `http://localhost:8080/`. Serve un server statico: con `file://` i moduli ES e il catalogo non si caricano.

Online: <https://toctocduck.github.io/fc-gbc/>, pubblicato dal branch `main`, cartella radice, con `.nojekyll`.

## Comandi

| comando | cosa fa |
| --- | --- |
| `npm test` | 35 test senza browser: vincoli GBC, mappa, porte raggiungibili, catalogo, licenze, macchina a stati |
| `npm run test:headless` | partita simulata completa: quattro porte, jukebox, quattro schermate, salvataggio |
| `npm run licences` | valida `assets/manifest.json` e rifiuta licenze non ammesse o file non dichiarati |
| `npm run check` | tutti e tre, in fila |
| `npm run catalog -- <cartella-build>` | rigenera `data/catalog.json` leggendo un build Faircamp |
| `npm run serve` | server statico locale sulla porta 8080 |

## Struttura

```
index.html            pagina gioco: canvas, overlay HTML, pad touch
credits.html          credits e licenze, generate dal manifest
js/config.js          costanti GBC: 160x144, tile 8x8, palette, camera ortografica in pixel
js/tiles.js           tile 8x8 come pattern testuali di quattro colori
js/sprites.js         sprite 8x16 del giocatore e degli NPC
js/world.js           quattro schermate 20x18, NPC, cartelli, validazione della mappa
js/player.js          passo interpolato, collisioni, direzione
js/catalog.js         lettura e validazione del catalogo, URL verso il sito
js/licenses.js        politica delle licenze, in codice
js/game.js            macchina a stati: titolo, mondo, dialogo, pannello. Non tocca il DOM
js/render3d.js        three.js: camera ortografica in pixel, atlanti generati a runtime
js/render2d.js        renderer di riserva in canvas 2D, usato se three.js o WebGL non ci sono
js/ui.js              livello HTML: dialoghi, pannello release, jukebox, toast, HUD
js/input.js           tastiera e pad touch
js/audio.js           suoni sintetici e riproduzione degli stream
js/main.js            bootstrap, loop, collegamento fra stato, DOM e renderer
data/catalog.json     il catalogo (quattro release reali, stream da completare)
assets/manifest.json  cosa viene ridistribuito, con licenza e fonte
scripts/              test, build del catalogo, controllo licenze, server locale
docs/INTEGRAZIONE.md  come si collega a Faircamp e come si pubblica
```

## Il catalogo

Il gioco non conosce Faircamp: legge `data/catalog.json`. Faircamp non ha API, non ha sitemap e gli slug delle
release non derivano dal titolo, quindi l'unico dato affidabile e' l'output di build del sito.

```
npm run catalog -- /percorso/del/build
```

Lo script percorre il build, riconosce le pagine release, estrae titolo, anno, tracklist, durate e link ai
file audio, e riscrive `data/catalog.json` con URL assoluti. Il parser e' in `scripts/parse-faircamp.mjs` ed e'
coperto da test con un fixture: se il markup di Faircamp cambia, il test lo dice prima del sito.

Le quattro release attuali sono state lette dalle pagine vere il 25 dicembre 2026: Voyages (11 brani),
Backwards (4), teenage furious (5), Ambients (10). Titoli e durate sono reali; gli stream sono `null` perche'
il build non e' disponibile qui, e non sono stati inventati.

## Licenze

Il codice e la grafica procedurale sono MIT. Gli asset di terzi passano da `assets/manifest.json` e da
`js/licenses.js`: ammesse MIT, ISC, BSD-3-Clause, Apache-2.0, CC0, Unlicense, CC BY 3.0/4.0, OFL 1.1; rifiutate
GPL, AGPL, LGPL, CC BY-SA, CC BY-NC, CC BY-ND e le licenze proprietarie, ognuna con il motivo scritto.
Le attribuzioni obbligatorie finiscono in `credits.html`.

La musica non e' ridistribuita: si riproducono gli stream pubblicati dal sito, e le pagine delle release
restano la fonte autorevole.

## Limiti noti

- three.js arriva da `unpkg.com` con import map, versione 0.160.0. Non e' vendorizzato: se il CDN cambia, il
  gioco passa al renderer 2D di riserva (`js/render2d.js`, stesso risultato a 160x144, nessuna dipendenza).
  Per tornare al 3D senza CDN va copiato `three.module.js` in `vendor/` e cambiata la mappa.
- Il gioco disegna 160x144 pixel reali, ma su schermi grandi la scala intera piu' vicina e' 3x o 4x: e'
  un ingrandimento a pixel quadrati, non un ridisegno.
- Nessun asset grafico di terzi: tile e sprite sono pattern testuali convertiti in texture a runtime. Un
  tileset esterno entra da `assets/`, con licenza dichiarata, quando serve.
- Senza WebGL il gioco mostra un messaggio e il catalogo resta consultabile solo dal sito.
