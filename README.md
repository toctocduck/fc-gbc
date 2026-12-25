# Stazione FC

Il catalogo di [tommasocroce.it](https://tommasocroce.it) sotto forma di gioco: una stazione di ascolto in fondo
al mare, da attraversare in prima persona. Cinque locali, sei terminali a parete: quattro sono le release, uno e'
la radio di bordo, uno e' la placca dei credits. Si cammina piano, si legge, si apre la pagina vera del sito.

Il gioco e' l'interfaccia. Non e' una demo: e' la pagina che si pubblica.

La vecchia versione top-down in stile Game Boy Color resta in `gbc.html`: stessa pianta concettuale, stesso
catalogo, grafica a tile. Anche quella e' completa, non un museo.

## Perche' in prima persona, e perche' cosi'

Il riferimento dichiarato e' la simulazione di esplorazione giapponese di fine anni Novanta: lenta, senza
combattimento, con la nebbia che chiude l'orizzonte a dieci metri. La resa e' da prima PlayStation: framebuffer
interno 320x240 scalato a pixel quadrati, nessun antialiasing, texture 64x64 con filtro nearest, geometria a
scatole.

Non e' una scusa per fare meno: e' un vincolo che rende il tutto verificabile. Nessuna immagine di terzi,
nessun motore preconfezionato, nessun asset da scaricare. Geometria, texture e suono sono generati nel browser
alla prima esecuzione.

## Stato

Funziona: movimento a piedi con scivolamento sui muri, puntamento con il mouse (pointer lock) o con il pollice
destro, lettura dei terminali a distanza e in cono visivo, pannelli con tracklist e durate, radio di bordo,
placca dei credits, ronzio ambientale sintetico, mute, memoria dei terminali gia' letti, fallback testuale se
WebGL o three.js non arrivano.

Non funziona ancora: la riproduzione audio dei brani. Gli URL degli stream Faircamp non sono indovinabili (gli
slug non seguono il titolo) e non vengono inventati: `data/catalog.json` li tiene a `null` finche' non si
rigenera dai sorgenti del sito. Il pulsante "Ascolta" resta spento invece di fingere.

## Vederlo

```
npm run serve
```

poi `http://localhost:8080/`. Serve un server statico: con `file://` i moduli ES e il catalogo non si caricano.

Online: <https://toctocduck.github.io/fc-gbc/>, pubblicato dal branch `main`, cartella radice, con `.nojekyll`.
La versione Game Boy sta su `/gbc.html`.

## Comandi

| comando | cosa fa |
| --- | --- |
| `npm test` | 42 test senza browser: pianta, collisioni, focus dei terminali, pannelli, catalogo, licenze, macchina a stati GBC |
| `npm run test:station` | partita simulata nella stazione: BFS sulla griglia, cammino reale fino a tutti e sei i terminali e ritorno |
| `npm run test:headless` | partita simulata della versione Game Boy: quattro porte, jukebox, salvataggio |
| `npm run licences` | valida `assets/manifest.json` e rifiuta licenze non ammesse o file non dichiarati |
| `npm run check` | tutti e quattro, in fila |
| `npm run catalog -- <cartella-build>` | rigenera `data/catalog.json` leggendo un build Faircamp |
| `npm run serve` | server statico locale sulla porta 8080 |

## Struttura

```
index.html              la stazione: canvas 320x240, HUD, pannelli, fallback
gbc.html                la versione Game Boy Color, completa
credits.html            credits e licenze, generate dal manifest
js/station/config.js    metri, risoluzione interna, nebbia, tasti
js/station/world.js     griglia 13x13, cinque locali, sei terminali, finestre, luci; validazione della pianta
js/station/sim.js       movimento, collisioni a cerchio, bob, focus per distanza e cono
js/station/scene.js     three.js: geometria, texture procedurali, polvere, flicker delle lampade
js/station/hud.js       livello HTML: prompt, pannelli, radio, placca, toast, fallback
js/station/audio.js     ronzio a oscillatori, blip, un elemento audio per gli stream, mute
js/station/main.js      bootstrap, pointer lock, touch, loop, fallback senza WebGL
js/catalog.js           lettura e validazione del catalogo, URL verso il sito
js/licenses.js          politica delle licenze, in codice
js/*.js                 il gioco Game Boy: tile, sprite, mappa, stato, renderer 2D di riserva
data/catalog.json       il catalogo (quattro release reali, stream da completare)
assets/manifest.json    cosa viene ridistribuito, con licenza e fonte
scripts/                test, partite simulate, build del catalogo, controllo licenze, server locale
docs/INTEGRAZIONE.md    come si collega a Faircamp e come si pubblica
```

## Il catalogo

Il gioco non conosce Faircamp: legge `data/catalog.json`. Faircamp non ha API, non ha sitemap e gli slug delle
release non derivano dal titolo, quindi l'unico dato affidabile e' l'output di build del sito.

```
npm run catalog -- /percorso/del/build
```

Lo script percorre il build, riconosce le pagine release, estrae titolo, anno, tracklist, durate e link ai file
audio, e riscrive `data/catalog.json` con URL assoluti. Il parser e' in `scripts/parse-faircamp.mjs` ed e'
coperto da test con un fixture: se il markup di Faircamp cambia, il test lo dice prima del sito.

Le quattro release attuali sono state lette dalle pagine vere: Voyages (11 brani), Backwards (4), teenage
furious (5), Ambients (10). Titoli e durate sono reali; gli stream sono `null` perche' il build non e'
disponibile qui, e non sono stati inventati.

## Licenze

Il codice e le grafica procedurale sono MIT. Gli asset di terzi passano da `assets/manifest.json` e da
`js/licenses.js`: ammesse MIT, ISC, BSD-3-Clause, Apache-2.0, CC0, Unlicense, CC BY 3.0/4.0, OFL 1.1; rifiutate
GPL, AGPL, LGPL, CC BY-SA, CC BY-NC, CC BY-ND e le licenze proprietarie, ognuna con il motivo scritto. Le
attribuzioni obbligatorie finiscono in `credits.html`.

La musica non e' ridistribuita: si riproducono gli stream pubblicati dal sito, e le pagine delle release
restano la fonte autorevole.

## Limiti noti

- three.js arriva da `unpkg.com` con import map, versione 0.160.0. Non e' vendorizzato: se il CDN non risponde,
  `js/station/main.js` mostra l'elenco del catalogo con i link, senza scena. La versione Game Boy ha in piu' un
  renderer 2D di riserva (`js/render2d.js`) che disegna a 160x144 senza dipendenze.
- Il framebuffer resta 320x240: l'ingrandimento lo fa il CSS a pixel quadrati, non un ridisegno.
- 320x240 su schermo grande e' volutamente grossolano. Chi ha problemi di vista: il testo dei pannelli e'
  DOM, quindi si ingrandisce con lo zoom del browser senza sfocare.
- Nessun asset grafico di terzi: cemento, lamiera, acqua, monitor e poster sono disegnati su canvas 2D alla prima
  esecuzione. Un tileset esterno entra da `assets/`, con licenza dichiarata, quando serve.
- Il ronzio ambientale parte solo dopo un gesto dell'utente, come impongono i browser. Tasto M per il silenzio.
