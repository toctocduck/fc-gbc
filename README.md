# Dischi Notturni

Il catalogo di [tommasocroce.it](https://tommasocroce.it) sotto forma di gioco: un negozio di dischi che apre
solo di notte, da attraversare in prima persona. Si entra nel negozio, sei punti di lettura a parete (quattro
espositori con le release, un giradischi, la targa dei credits), e dietro il negozio la pianta continua.

Le stanze non sono disegnate a mano: sono generate. Una partizione binaria ricorsiva prende la griglia di 33x33
celle, la taglia lasciando un muro di una cella e una porta, e ripete la regola sui due lati fino a quattro livelli.
E' la parte a meta' tra il randomico e il frattale: stessa regola a scale diverse, stessa radice
(`LAYOUT_SEED`), stessa pianta a ogni visita. Ogni stanza riceve un ambiente dalla lore dei liminal spaces:
piscina coperta, stanze gialle, galleria chiusa, uffici, parcheggio, corridoio d'albergo, reparto, sala
partenze, supermercato vuoto, magazzino. Pavimento, soffitto, colore dei muri, luce e arredi cambiano stanza
per stanza. Si cammina piano, si legge, si apre la pagina vera del sito.

Il gioco e' l'interfaccia. Non e' una demo: e' la pagina che si pubblica.

La vecchia versione top-down in stile Game Boy Color resta in `gbc.html`: stessa pianta concettuale, stesso
catalogo, grafica a tile. Anche quella e' completa, non un museo.

## Perche' in prima persona, e perche' cosi'

Due riferimenti dichiarati: la simulazione di esplorazione giapponese di fine anni Novanta per il ritmo (lenta,
senza combattimento, con la nebbia che chiude l'orizzonte a pochi metri) e il negozio di dischi come spazio
fisico, con le copertine da leggere a naso in su. La resa e' da prima PlayStation: framebuffer interno 320x240
scalato a pixel quadrati, nessun antialiasing, texture 64x64 con filtro nearest, geometria a scatole.

Non e' una scusa per fare meno: e' un vincolo che rende il tutto verificabile. Nessuna immagine di terzi,
nessun motore preconfezionato, nessun asset da scaricare. Geometria, texture e suono sono generati nel browser
alla prima esecuzione.

three.js e' l'unica dipendenza esterna, e non si importa piu' come modulo nudo: `js/station/main.js` lo carica da
unpkg e, se il primo tentativo fallisce, da jsdelivr. Se falliscono tutti e due il fallback scrive l'errore vero
invece di dare la colpa a WebGL, che era il messaggio unico di prima e mandava fuori strada. Il fallback distingue
tre casi: nessun WebGL, three.js non scaricato, scena non costruita.

## Stato

Funziona: movimento a piedi con scivolamento sui muri, corsa tenendo Shift (1.9 volte il passo, circa 3.2 m/s,
con campo visivo che si allarga appena), puntamento con il mouse (pointer lock) o con il pollice destro, lettura
degli scaffali a distanza e in cono visivo, pannelli con tracklist e durate, giradischi,
targa dei credits, ronzio ambientale sintetico, mute, memoria degli scaffali gia' letti, nome del locale corrente
in alto, fallback testuale se WebGL o three.js non arrivano.

All'apertura parte "Paper Tide" (primo brano di Backwards) in loop, a volume 0,7: e' l'URL dello stream preso dal
catalogo, non un file aggiunto a mano. I browser bloccano l'audio prima di un gesto dell'utente, quindi la traccia
parte al primo clic o tasto, che il gioco chiede comunque per il pointer lock. Il ronzio sintetico resta spento
finche' suona la traccia e torna quando non suona piu' niente.

Limiti noti: gli arredi non sono solidi, si attraversano. La nebbia chiude l'orizzonte a pochi metri e le stanze
lontane non si vedono: e' voluto, ma vuol dire che la pianta si scopre camminando, non guardandola.

La riproduzione dei brani e' mappata: le playlist `playlist.m3u` che il sito pubblica accanto a ogni release
elencano i file audio nell'ordine della tracklist, e `npm run streams` le legge per riempire `data/catalog.json`.
Oggi tutti e trenta i brani hanno il loro stream. Nessun URL viene dedotto dal titolo: se il numero di file non
combacia con il numero di brani, quella release resta senza stream e il pulsante "Ascolta" resta spento.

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
| `npm test` | 48 test senza browser: pianta generata, porte tra stanze, arredi, collisioni, focus degli scaffali, pannelli, catalogo, licenze, macchina a stati GBC |
| `npm run test:station` | partita simulata nel negozio: BFS sulla griglia, cammino reale fino a tutti e sei i punti di lettura e ritorno |
| `npm run test:headless` | partita simulata della versione Game Boy: quattro porte, jukebox, salvataggio |
| `npm run licences` | valida `assets/manifest.json` e rifiuta licenze non ammesse o file non dichiarati |
| `npm run check` | tutti e quattro, in fila |
| `npm run catalog -- <cartella-build>` | rigenera `data/catalog.json` leggendo un build Faircamp, playlist comprese |
| `npm run streams` | riempie gli stream leggendo le `playlist.m3u` pubblicate accanto a ogni release: `--dry` per provare, `--dir <build>` per leggerle da un build locale |
| `npm run serve` | server statico locale sulla porta 8080 |

## Struttura

```
index.html              il negozio: canvas 320x240, HUD, pannelli, fallback
gbc.html                la versione Game Boy Color, completa
credits.html            credits e licenze, generate dal manifest
js/station/config.js    metri, risoluzione interna, nebbia, tasti
js/station/world.js     griglia 13x13, banco e quattro corsie, sei punti di lettura, espositori, mensole, insegne; validazione della pianta
js/station/sim.js       movimento, collisioni a cerchio, bob, focus per distanza e cono
js/station/scene.js     three.js: geometria, texture procedurali, dorsi dei dischi, vetrine, neon, polvere
js/station/hud.js       livello HTML: prompt, pannelli, giradischi, targa, toast, fallback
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

Comandi: WASD o frecce per muoversi, mouse per guardare, Shift per correre, E per leggere, Esc o X per chiudere,
M per il silenzio. Su touch: meta' schermo sinistra per muoversi (pollice oltre il bordo per correre), meta'
destra per guardare, tocco sul prompt per leggere.

Le quattro release attuali sono state lette dalle pagine vere: Voyages (11 brani), Backwards (4), teenage
furious (5), Ambients (10). Titoli e durate sono reali; gli stream restano vuoti finche' `npm run streams` non li legge dalle playlist del sito, e non sono indovinati.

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
- Nessun asset grafico di terzi: intonaco, moquette, copertine, dorsi, insegne e vetrine sono disegnati su canvas
  2D alla prima esecuzione. Un tileset esterno entra da `assets/`, con licenza dichiarata, quando serve.
- Il ronzio ambientale parte solo dopo un gesto dell'utente, come impongono i browser. Tasto M per il silenzio.
