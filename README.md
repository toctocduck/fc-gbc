# Dischi Notturni

Il catalogo di [tommasocroce.it](https://tommasocroce.it) sotto forma di gioco: un negozio di dischi che apre
solo di notte, da attraversare in prima persona. Si entra nel negozio, si cammina, e ogni release ha la sua
sala d'ascolto in fondo a un'ala. Il percorso e' la discografia: ventuno stanze, 576 metri in linea d'aria
fra l'ingresso e la porta chiusa in fondo, quella della prossima uscita, che a piedi diventano 1154. Nel negozio
restano il giradischi e la targa dei credits.

Le stanze non sono disegnate a mano: sono contate e poi generate. Una fascia e' una fila di stanze affiancate,
larghe a caso fra un minimo e quello che avanza, separate da un muro di una cella con una porta. Le fasce si
incastrano una sotto l'altra e la porta fra due fasce sta sempre all'estremita' opposta: per passare alla
fascia successiva bisogna attraversarla tutta, e il negozio si percorre a zig-zag, una stanza per volta.
Le fasce alternate sono corridoi profondi una cella, 3,2 metri: soffitto basso, passo stretto, e poi si apre una
sala. Senza, erano stanze larghe sedici-venticinque metri con il soffitto a 2,4-3,4: un capannone, non un negozio.
Il soffitto di ogni stanza nasce dalla sua forma: un locale grande sale, un corridoio resta basso. Quante
fasce servono lo decide il catalogo: una sala d'ascolto per release, due stanze di avvicinamento fra una e
l'altra, due di riserva in fondo. Stessa radice (`LAYOUT_SEED`), stessa pianta a ogni visita. Ogni stanza riceve
un ambiente dalla lore dei liminal spaces: piscina coperta, stanze gialle, galleria chiusa, uffici, parcheggio,
corridoio d'albergo, reparto, sala partenze, supermercato vuoto, magazzino. Pavimento, soffitto, colore dei muri,
luce e arredi cambiano stanza per stanza. Si cammina piano, si legge, si apre la pagina vera del sito.

Ogni due fasce larghe una e' all'aperto: un cortile, una strada, un giardino, un piazzale. Non e' una stanza
piu' grande, e' l'uscita. La fascia all'aperto e' un locale solo, lungo quanto la griglia (cento metri per
sedici), senza soffitto: sopra la testa c'e' una calotta di cielo con le stelle, oltre il parapetto la sagoma
della citta', e i muri che toccano solo il cortile sono parapetti alti quanto lui invece dei soliti 7,6 metri.
I muri che toccano anche un locale chiuso restano alti: sono la facciata dell'edificio da cui si e' usciti. Si
entra da una porta all'estremita' ovest e si esce a quella est, quindi il cortile si attraversa tutto per lungo,
con i lampioni in fila che spariscono uno alla volta nella nebbia.

La nebbia non e' un filtro fisso: e' quella del locale in cui si sta, e cambia attraversando la soglia in un
secondo e mezzo. Dentro e' fitta (densita' 0,032) e violacea: a venti metri si vede ancora, a cinquanta non c'e'
piu' niente, e la stanza successiva arriva un pezzo per volta. Fuori e' rada (0,012-0,016) e blu, e allora la
facciata in fondo al cortile si vede, ma appena. E' il motivo per cui ogni ambiente appare gradualmente invece di
comparire tutto insieme appena si apre una porta.

Quando esce una release nuova, il percorso si allunga da solo: `npm run catalog` (o `npm run streams`) riscrive
`js/station/wings.js` con il numero di release, la pianta si rigenera con un'ala in piu' e la porta chiusa
diventa il passaggio per la stanza successiva. Nessuna stanza da disegnare, nessuna coordinata da aggiustare.
Se il catalogo e' piu' lungo della pianta, il gioco lo dice invece di fingere: il pannello della porta chiusa
elenca le release che il percorso non ha ancora.

Il gioco e' l'interfaccia. Non e' una demo: e' la pagina che si pubblica.

La vecchia versione top-down in stile Game Boy Color resta in `gbc.html`: stessa pianta concettuale, stesso
catalogo, grafica a tile. Anche quella e' completa, non un museo.

## Perche' in prima persona, e perche' cosi'

Quattro riferimenti dichiarati, nessuno copiato. La simulazione di esplorazione giapponese di fine anni Novanta
per il ritmo (lenta, senza combattimento, con la nebbia che chiude l'orizzonte a pochi metri) e il negozio di dischi come spazio
fisico, con le copertine da leggere a naso in su. La resa e' da prima PlayStation: framebuffer interno 320x240
scalato a pixel quadrati, nessun antialiasing, texture 64x64 con filtro nearest, geometria a scatole.

[level0engine](https://github.com/aedmark/level0engine), aggiunto dopo la prima versione giocabile:
un generatore di spazi liminali in three.js. Non e' stato copiato codice (quello e' un horror con entita' e
sanzioni, questo e' un negozio di dischi), ma tre idee si': le stanze nascono da archetipi strutturali con il
loro kit di arredi, le collisioni stanno in una funzione sola invece che sparse nel disegno, e le proporzioni
contano piu' dei dettagli (un corridoio largo 3,2 m con il soffitto a 2,9 sembra un corridoio; una stanza larga
venti con il soffitto a due sembra un errore).

[tokyo-walk](https://github.com/idanhacm/tokyo-walk) e [daedala-garden](https://metavert.io/3dweb/daedala-garden),
aggiunti dopo: due passeggiate in prima persona, la prima per quartieri di Tokyo con le case che si visitano
dal di dentro, la seconda in un giardino procedurale con acqua, pietre e vegetazione. Non si e' preso ne' il
Giappone ne' il giardino: si e' preso il metodo, cioe' che si cammina senza stacchi dal chiuso all'aperto, che
l'esterno non e' una schermata a parte ma il lato di fuori della stessa pianta, e che la nebbia e' quello che
rivela gli ambienti invece di quello che li nasconde. Da li' vengono i cortili senza soffitto, i parapetti al
posto dei muri, il cielo con le stelle e la sagoma della citta' oltre il muro.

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

Gli arredi sono solidi: una funzione sola, `pointFree` in `world.js`, decide se un punto e' calpestabile, e la
usano il movimento, la validazione e la partita simulata. Si attraversano solo le cose basse per scelta: le
pozzanghere, i cartelli appesi, le vetrine. La vasca della piscina e' scavata nella pietra, profonda 1,65 m,
con l'acqua a -0,32, sponde piastrellate, bordo, corsie e scaletta, e non ci si cammina dentro. Le porte hanno
spalle e architrave: il passaggio e' largo 1,7 m, non 3,2.

Limiti noti: la nebbia chiude l'orizzonte a pochi metri dentro e a una trentina fuori, e le stanze lontane non
si vedono: e' voluto, ma vuol dire che la pianta si scopre camminando, non guardandola. Le ombre sono finte
(nessun shadow map): le lampade illuminano, non proiettano. Il cielo e' una calotta con un gradiente e qualche
stella, non un cielo atmosferico; la citta' oltre il muro sono quarantaquattro scatole nere, non un modello.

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
| `npm test` | 57 test senza browser: percorso generato, corridoi bassi, proporzioni delle stanze, cortili senza soffitto con parapetti bassi e nebbia piu' rada, ali uguali alle release, porte con spalle, arredi addossati ai muri e solidi, vasca, focus degli scaffali, pannelli, porta chiusa, catalogo, licenze, macchina a stati GBC |
| `npm run test:station` | partita simulata nel percorso: BFS su una griglia da mezzo metro con le collisioni vere, cammino fino a tutti i punti di lettura e ritorno |
| `npm run test:headless` | partita simulata della versione Game Boy: quattro porte, jukebox, salvataggio |
| `npm run test:scene` | costruisce la scena vera con un three.js finto e la disegna per dodici frame: prende gli errori di codice, non quelli di resa |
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
js/station/plan.js      quante ali, quante stanze, quanto grande la griglia: il piano, senza geometria
js/station/layout.js    le fasce di stanze, le porte, l'ordine di cammino, la porta chiusa
js/station/wings.js     quante release ha il catalogo (generato dalla build)
js/station/world.js     griglia, stanze, arredi, luci, terminali, sale d'ascolto, porta chiusa; validazione del percorso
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
harness/                three.js finto e scena disegnata senza browser (npm run test:scene)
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
