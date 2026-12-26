# Integrazione con Faircamp

Il gioco e' una pagina separata che legge un file JSON. Faircamp resta il sito canonico: non viene modificato,
non viene esteso con plugin, e non serve toccare il suo HTML.

```
tommasocroce.it          Faircamp, tutte le release, generato dal build
tommasocroce.it/play/    questo gioco, pubblicato a parte
```

## Due giochi, un catalogo

`index.html` e' la camminata in prima persona con l'iPod in mano (moduli in `js/station/`). `gbc.html` e' la
versione top-down in stile Game Boy Color (moduli in `js/`). Sono entrambe complete: nessuna delle due e' una demo.
Leggono lo stesso `data/catalog.json` tramite `js/catalog.js`, quindi non esistono due copie dei dati da tenere
allineate.

## Perche' non si legge l'HTML del sito dal browser

Faircamp non espone API, non pubblica una sitemap e gli slug delle release non derivano dal titolo (verificato:
`/voyages/` esiste, `/quests-music-for-roleplaying/` risponde 404). Un cliente che prova a indovinare gli URL
produce 404 e, se il sito cambia tema, smette di funzionare in silenzio.

Per questo il gioco legge `data/catalog.json`, generato da `npm run catalog` a partire dalla playlist completa
pubblicata dal sito. Nel JSON gli URL sono assoluti e presi dalla playlist, non costruiti a mano.

## Rigenerare il catalogo

```
npm run catalog
npm run check
```

Lo script `scripts/catalog-from-m3u.mjs`:

1. legge `data/playlist.m3u` (intestazione `#EXTM3U`, `#PLAYLIST`, `#EXTALB`, `#EXTINF`, `#EXTIMG`);
2. apre una release a ogni `#EXTALB` e raccoglie i brani che la seguono;
3. prende dall'`#EXTIMG` della release la copertina e ne ricava il permalink dal percorso (`/voyages/`);
4. somma le durate degli `#EXTINF` e le scrive nel blocco `counts` del JSON;
5. conserva anno e descrizione gia' presenti in `data/catalog.json` per le release con lo stesso titolo;
6. risolve i 31 brani in cui il tag non nomina l'artista: prima con gli altri brani dello stesso album (Time
   Cracks e Novo Dia sono Jangwa perche' la playlist lo dice nei loro tag), poi con `data/artists.json`, che per
   A Found Box riporta Dilating Times e la pagina artista da cui il nome e' stato letto. Se nessuna delle due
   strade da' un nome, il campo resta vuoto: `js/station/ipod.js` e `js/station/hud.js` mostrano il titolo del
   disco, e `npm test` verifica che la build non ricada sul nome vero dell'autore.

Il file e' grande: 97 kB con la discografia attuale. Va scritto da `npm run catalog` e pubblicato come file,
non ricopiato dentro un messaggio o un editor che taglia intorno ai 64 kB. Un JSON tagliato a meta' non si legge,
`js/station/main.js` resta con il catalogo vuoto e il negozio parte senza musica: adesso lo dice con "catalogo non
caricato" e un avviso, invece di tacere. Dopo il push la verifica e' una riga sola sul file pubblicato:

```
node -e "fetch('https://toctocduck.github.io/fc-gbc/data/catalog.json?v='+Date.now()).then(r=>r.json()).then(j=>console.log(j.counts))"
```

che deve stampare 59 release, 289 brani, 86192 secondi. Lo stesso vale per `scripts/smoke.mjs`: sopra i 64 kB
va scritto e pubblicato come file, altrimenti resta senza la coda (la chiusura dell'ultimo test e il riepilogo)
e `npm run check` si ferma su un errore di sintassi.

Il parser e' coperto da test con la playlist vera: stream duplicati, copertine mancanti e conteggi incoerenti
fanno fallire il controllo. Finche' la playlist resta la fonte, non c'e' markup di Faircamp da inseguire.

## La pianta non dipende dal catalogo

La pianta non e' un file di coordinate: e' una funzione di `ROUTE.wings`, un numero fisso (5). Con 59 release una
stanza per release non sta in piedi: il percorso diventerebbe lungo centinaia di metri e ogni uscita cambierebbe
la mappa sotto i piedi di chi l'aveva imparata. La discografia sta nell'iPod, non nel numero di stanze.

Il percorso ha 26 stanze in 6 fasce, 756 m in linea d'aria e 647 m a piedi fino alla porta in fondo. In fondo al
percorso c'e' una porta chiusa con la targa: non elenca piu' release mancanti, perche' non manca niente, e' solo
l'uscita. Si usa da vicino e guardandola, e quando si e' davanti il comando di scarico e' attivo.

Le fasce alternate sono corridoi profondi una cella (3,2 m): soffitto basso, tema da corridoio (albergo, uffici,
reparto, parcheggio, stanze gialle). Le fasce pari sono sale profonde tre o quattro celle, e il loro soffitto
parte dal tema e sale con la superficie. Il tema viene scelto in base alla forma della stanza: un aeroporto in un
corridoio da tre metri non avrebbe senso, un albergo in una sala da venti nemmeno. Le sale d'ascolto stanno solo
nelle fasce larghe.

### Le uscite all'aperto

Ogni due fasce larghe una e' all'aperto (`ROUTE.outdoorEvery`), e la fascia all'aperto e' un locale solo, largo
quanto la griglia e profondo `ROUTE.outdoorMin`-`outdoorMax` celle. Non conta fra le stanze necessarie: e' un
luogo di passaggio, non una stanza di avvicinamento, e per questo il conteggio in `layout.js` tiene separato
`indoor` da `rooms.length`. La porta della fascia precedente sta a un'estremita', quella della fascia successiva
all'altra (dipende dalla parita' della fascia), quindi il cortile si attraversa tutto per lungo: cento metri di
nebbia rada, con i lampioni in fila.

Nel mondo (`world.js`) una stanza all'aperto ha `outdoor: true`, `ceiling: false`, e `height` che vale il
parapetto (2,4-3,6 m) invece del soffitto. `LOW_WALLS` raccoglie le celle di muro che toccano solo stanze
all'aperto: la scena le disegna come parapetti con la cimasa, e `wallHeightAt` e' l'unica funzione che dice
quanto e' alto un muro. Le celle che toccano anche un locale chiuso restano alte: sono la facciata.

La nebbia e' per stanza: ogni tema esterno dichiara `fog: { density, color }`, i locali chiusi usano
`FOG_DENSITY` di `config.js`. `scene.js` interpola densita' e colore verso quelli della stanza in cui si trova la
telecamera, con una costante di 2,2 al secondo: attraversando la soglia la nebbia si apre in circa un secondo e
mezzo. E' quello che fa apparire gli ambienti gradualmente, e i test lo verificano (l'harness `test:scene`
cammina in un cortile e controlla che la densita' scenda sotto 0,02 e risalga rientrando).

Il cielo (calotta con gradiente, stelle, skyline) e' escluso dalla nebbia: altrimenti sarebbe nero. Da dentro non
si vede perche' il soffitto lo copre, ed e' esattamente il punto: l'uscita si riconosce dal cielo sopra la testa.

Quando esce una release nuova si rigenera solo il catalogo:

```
npm run catalog
npm run check
```

La mappa non cambia, cambia la scaletta: un brano in piu' nel mazzo, una copertina in piu' sullo schermo. Se
invece si vuole una camminata piu' lunga, si gira `ROUTE.wings` in `plan.js` e la griglia si adegua
(`gridFor`): 33 celle fino a cinque ali, 49 fino a nove, 65 oltre. I test controllano che ogni stanza resti
raggiungibile a piedi qualunque sia il numero.

## L'iPod e la scaletta

`js/station/playlist.js` non tocca il DOM: e' un mazzo mescolato con il `Math.random` iniettato, un cursore, e
le operazioni `next`, `prev`, `pick`, `toggle`, `remove`, `favourites`, `clearFavourites`. A fine mazzo si
rimescola evitando di ripartire con il brano appena ascoltato. `toM3U` scrive intestazione, `#PLAYLIST`, una riga
`#EXTINF` per brano con durata e autore, e l'URL assoluto.

`js/station/ipod.js` costruisce l'oggetto: corpo giallo, dorso cromato, schermo come `CanvasTexture` 256x192
ridisegnata quattro volte al secondo, click wheel, jack, cavo in `TubeGeometry` che esce dal basso
dell'inquadratura, pollice. La copertina e' un `Image` con `crossOrigin='anonymous'`: se il sito non manda CORS
l'immagine non entra nel canvas e resta la tessera con le iniziali. Non e' un errore da nascondere, e' un limite
del browser che dipende dal sito.

`js/station/main.js` collega tutto: `Blob` piu' `URL.createObjectURL` per il file, `localStorage` sotto
`fc-station-saved` per i preferiti, un `Audio` solo con listener `ended` per il brano successivo.

## Torcia, sagoma, ascolto

Tre moduli piccoli, nessuno dei quali importa three.js o il DOM, cosi' le regole si provano in Node
(`npm run test:mechanics`).

`js/station/torch.js` tiene solo numeri: capacita', consumo (1,11 punti al secondo con la luce accesa), ricarica
da spenta (1,0 a piedi, 0,3 da fermo), sfarfallio sotto il 22 per cento, spegnimento a zero e blocco
dell'accensione finche' la batteria non risale. `update(dt, { moving })` non accetta passi piu' lunghi di un
quarto di secondo: senza quel limite, tornando su una scheda lasciata in background per un minuto, la torcia
arriverebbe gia' vuota. `scene.js` riceve solo la luminosita' e la applica a uno `SpotLight` figlio della camera,
con il bersaglio anch'esso figlio della camera: il cono segue lo sguardo senza conti per frame.

`js/station/presence.js` decide dove sta la figura: un punto a nove metri e mezzo davanti, dentro il rettangolo
della stanza corrente (`roomRect`), con un metro e un quarto di margine dalle pareti, scartato se finisce troppo
di lato o troppo vicino. Il test "c'e' posto" arriva da fuori come funzione (`free`), e la scena passa
`pointFree(x, z, 0.34)`: se li' c'e' un mobile si prova piu' vicino, e se non c'e' posto la sagoma non compare.
Si vede solo se la torcia fa meno del 12 per cento di luce, sale in circa mezzo secondo e scende in un quinto di
secondo.

`js/station/listen.js` e' un timer con isteresi: 1,2 secondi di pressione per far scattare l'evento, venti
secondi di cooldown, e l'evento non si ripete finche' il tasto non viene lasciato. `audio.js` espone
`setDuck(0..1)`, `listen(active)` e `event()`; l'ascolto abbassa il volume dell'elemento `<audio>` senza toccare
il ronzio sintetico, che anzi sale.

Il quarto effetto non ha un modulo: `scene.markVisited(id)` abbassa all'84 per cento le lampade della stanza che
si e' appena lasciata, e `main.js` la chiama quando cambia l'id della stanza sotto i piedi.

## La barra dei comandi e l'aiuto

`js/station/commands.js` e' una tabella sola: dodici righe con i tasti da mostrare, la descrizione, una nota
facoltativa, i nomi di `KEYS` che la riga documenta e il flag `strip`. `hud.js` la legge in due modi: `setCommands`
disegna nella barra in basso le righe con `strip` (sette: WASD, Shift, F, C, E, L, H) come `kbd` piu' etichetta,
e `helpPanel` apre la tabella intera nello stesso pannello della scaletta, con `kind: 'help'`, quindi si chiude con
H, con Esc o con il pulsante e mentre e' aperta il corpo non cammina e la torcia non consuma.

N P e lo spazio restano fuori dalla barra di proposito: al loro posto ci sono i tre tasti del trasporto che
`hud.js` disegna in `setTransport`, cioe' PRIMA, PAUSA/PLAY e DOPO dentro `#station-transport`, sotto la barra.
Sono `<button>` veri con `aria-label` e `aria-pressed`, perche' su un telefono la tastiera non c'e' e le tre
scorciatoie da sole lascerebbero il gioco senza comandi per cambiare o fermare il brano.

La pausa e' dell'elemento audio, non della scena: `js/station/audio.js` espone `pause`, `resume` e `togglePause`,
che lavorano sullo stesso `<audio>` gia' avviato, quindi il brano riprende dal punto in cui si era e non riparte da
capo. `togglePause` torna `'paused'`, `'playing'` o `null` quando non c'e' niente da fermare (nessun brano, o muto);
`main.js` usa quel valore per aggiornare i tasti, la riga `IN PAUSA` dell'HUD e lo schermo dell'iPod, dove `PAUSA`
compare in alto e la barra del tempo smette di essere gialla.

Il pannello ha una classe `help-body` con una `dl.key-list`: i tasti a sinistra, la spiegazione a destra, la nota
sotto. Le note per il touch stanno in `TOUCH_NOTES` nello stesso file, perche' su un telefono la barra e' anche il
pulsante che apre l'aiuto: `hud.js` le mette un listener che chiama `onHelp`, e in `main.js` `openHelp` chiude
quello che c'e' gia' aperto, suona un blip e toglie il pointer lock.

La tabella non puo' invecchiare: `scripts/smoke-help.mjs` (`npm run test:help`, 71 controlli) verifica che ogni
chiave di `KEYS` sia documentata (`undocumentedCommands`), che nessuna riga nomini un comando inesistente
(`unknownCommands`), che le righe della barra siano un sottoinsieme proprio, e costruisce l'HUD vero su un DOM
finto per controllare che la barra abbia una voce per riga, che i tre tasti del trasporto chiamino `onPrev`,
`onPause` e `onNext` e che PAUSA diventi PLAY, e che il pannello contenga `2 * righe` elementi. In piu'
confronta gli id cercati da `hud.js` con quelli presenti in `index.html`: un refuso li' non da' errori in console,
da' un pannello che non si apre.

## Testi e movimento ridotto

Le parole della pagina seguono una regola sola: informano, non comandano. I messaggi dell HUD sono in minuscolo e
in frase (`salvato: <titolo>`, `la torcia si e scaricata: si ricarica da spenta, camminando`), restano 3,4 secondi
e si spengono con una dissolvenza di 320 ms, perche un avviso che sparisce di colpo si legge due volte. La scheda
d avvio in `index.html` e tre frasi, non una fila di comandi, e l unico rimprovero che c era (Invio premuto
lontano dalla porta) e diventato un avviso una volta sola per sessione, tenuto da `saidExitHint`.

`prefers-reduced-motion` arriva da `main.js` come `motion: false` in `createScene`, e da li a `eyePosition(viewer,
bounce)` (ampiezza del dondolio, 0 = ferma) e a `createIpod(THREE, { motion })` (dondolio della mano a zero). Il
foglio di stile ha gia un blocco `@media (prefers-reduced-motion: reduce)` che azzera transizioni e animazioni. Il
test nuovo in `scripts/smoke.mjs` controlla che a `bounce` 0 la quota dell occhio non cambi, che a 0,5 sia meta e
che un valore fuori scala non esageri; `harness/run-scene.mjs` costruisce e disegna anche la scena con
`motion: false`, cosi la strada senza dondolio non resta codice mai eseguito.

## Collisioni

Una funzione sola, `pointFree(x, z, radius)` in `js/station/world.js`, decide se un punto e' calpestabile: celle
di muro, ingombri degli arredi solidi (`SOLIDS`), spalle delle porte (`DOOR_CHEEKS`), vasca. La usano il
movimento (`sim.js`), la validazione del mondo e la partita simulata (`scripts/headless-station.mjs`), che fa un
flood fill su una griglia da mezzo metro con la stessa funzione, verifica che tutte le 26 stanze abbiano almeno un
punto raggiungibile, e poi cammina davvero fino alla porta in fondo e torna indietro. Se un mobile chiude un
passaggio, il test a piedi non arriva e la suite fallisce.

## Stato degli stream

`data/catalog.json` contiene la discografia completa: 59 release, 289 brani, 86192 secondi, 59 copertine. Ogni
brano ha il suo stream, preso dall'URL assoluto nella playlist del sito: nessun URL e' dedotto dal titolo. Se un
giorno la playlist smette di elencare un file, quel brano resta senza stream e il player lo salta invece di
inventare un indirizzo.

## Pubblicazione

1. Il repository `toctocduck/fc-gbc` ha Pages attivo dal branch `main`, cartella `/ (root)`, con `.nojekyll`.
   La radice serve la camminata, `/gbc.html` la versione Game Boy, `/credits.html` le licenze.
2. Il gioco risponde su `https://toctocduck.github.io/fc-gbc/`.
3. Per servirlo sotto `tommasocroce.it/play/` ci sono due strade: un reverse proxy che monta il repository
   accanto al build Faircamp, oppure una copia dei file del gioco dentro `play/` nella cartella pubblicata da
   Faircamp. La seconda e' piu' semplice ma va rifatta a ogni deploy del sito.

Se il gioco sta su un dominio diverso, nessun problema: legge solo i propri file e linka il sito con URL
assoluti.

## Licenze

- Il gioco e' MIT. Faircamp e' GPL-3.0 e resta uno strumento di build: non viene ridistribuito con il gioco,
  quindi non ci sono obblighi di copyleft sul gioco. Questa distinzione va tenuta: se un giorno il gioco
  includesse codice Faircamp vendorizzato, la licenza del gioco dovrebbe cambiare.
- three.js e' MIT e viene caricato da CDN, dichiarato in `assets/manifest.json`.
- Un asset grafico o audio di terzi entra solo con licenza ammessa da `js/licenses.js` e riga di attribuzione
  in `credits.html` quando la licenza la richiede.
