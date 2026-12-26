# Dischi Notturni

La discografia di [tommasocroce.it](https://tommasocroce.it) sotto forma di camminata: si entra in un posto che
apre solo di notte, si attraversa a piedi con un iPod Classic giallo in mano e le cuffie collegate, e la musica
e' la discografia intera in shuffle. Cinquantanove release, 289 brani, quasi ventiquattro ore di ascolto. Chi
cammina sceglie la colonna sonora: se un brano piace lo salva sull'iPod, e alla fine della camminata scarica la
propria scaletta come file `.m3u`.

Non ci sono jukebox, console o scaffali di dischi. Le cose con cui si interagisce sono tre: l'iPod che si tiene in
mano, la torcia nell'altra, e la porta in fondo che chiude il percorso.

## Cosa si vede

La camminata e' in prima persona, con il mirino basso: l'iPod sta in basso a destra, il pollice sul click wheel,
il cavo delle cuffie che esce dall'inquadratura dal basso. Lo schermo e' una texture 256x192 disegnata su canvas:
shuffle, copertina, titolo, artista, tempo trascorso, barra di avanzamento, cuore vuoto o pieno. Cambia brano
mentre si cammina, e il mondo attorno non commenta: la musica e' l'unica cosa che risponde.

Il percorso e' generato: ventisei stanze, venticinque porte, 756 metri in linea d'aria dall'ingresso alla porta
chiusa in fondo, che a piedi diventano 647. Le stanze non sono disegnate a mano, sono contate e poi costruite.
Una fascia e' una fila di stanze affiancate, larghe a caso fra un minimo e quello che avanza, separate da un muro
di una cella con una porta. Le fasce si incastrano una sotto l'altra e la porta fra due fasce sta sempre
all'estremita' opposta: per passare alla fascia successiva bisogna attraversarla tutta, e il posto si percorre a
zig-zag.

Le fasce alternate sono corridoi profondi una cella, 3,2 metri: soffitto basso, passo stretto, e poi si apre una
sala. Il soffitto nasce dalla forma della stanza: un locale grande sale, un corridoio resta basso. Ogni stanza
riceve un ambiente dalla lore dei liminal spaces: piscina coperta, stanze gialle, galleria chiusa, uffici,
parcheggio, corridoio d'albergo, reparto, sala partenze, supermercato vuoto, magazzino. Pavimento, soffitto,
colore dei muri, luce e arredi cambiano stanza per stanza.

Ogni due fasce larghe una e' all'aperto: un cortile, una strada, un giardino, un piazzale. Non e' una stanza piu'
grande, e' il lato di fuori della stessa pianta. La fascia all'aperto e' un locale solo, lungo quanto la griglia,
senza soffitto: sopra la testa c'e' una calotta di cielo con le stelle, oltre il parapetto la sagoma della citta',
e i muri che toccano solo il cortile sono parapetti alti quanto lui invece dei soliti 7,6 metri. I muri che
toccano anche un locale chiuso restano alti: sono la facciata dell'edificio da cui si e' usciti.

La nebbia non e' un filtro fisso: e' quella del locale in cui si sta e cambia attraversando la soglia in un
secondo e mezzo. Dentro e' fitta (densita' 0,032) e violacea: a venti metri si vede ancora, a cinquanta non c'e'
piu' niente, e la stanza successiva arriva un pezzo per volta. Fuori e' rada (0,012-0,016) e blu, e allora la
facciata in fondo al cortile si vede, ma appena. E' il motivo per cui ogni ambiente appare gradualmente invece
di comparire tutto insieme appena si apre una porta.

## L'iPod e la scaletta

Lo shuffle non e' casuale a ogni frame: `js/station/playlist.js` tiene un mazzo mescolato con `Math.random`,
lo consuma, e quando finisce lo rimescola evitando di ripartire con lo stesso brano con cui si era chiuso il
giro precedente. I brani si cambiano con N e P; un brano nuovo parte anche da solo quando il precedente finisce
(l'elemento audio dice quando). Lo spazio ferma il brano dove e' e lo riprende dallo stesso punto, senza creare un
secondo elemento `audio`: la pausa e la ripresa lavorano su quello che sta gia' suonando, e il tempo sullo schermo
dell'iPod si ferma con lui. E salva il brano corrente, E di nuovo lo toglie. I preferiti restano in
`localStorage` sotto `fc-station-saved`, quindi chiudere la pagina non li butta via.

La lista si apre con L: copertina, titolo, artista, release, durata, e per ogni riga un pulsante per togliere.
Il pulsante di scarico genera un `.m3u` nel browser con `Blob` e `URL.createObjectURL`, senza server e senza
rimandare niente a casa: intestazione `#EXTM3U`, `#PLAYLIST:Scaletta - Tommaso Croce`, una riga `#EXTINF` con
durata e autore per brano, poi l'URL assoluto dello stream. Il nome del file e' `tommaso-croce-scaletta-AAAA-MM-GG.m3u`.
Se la lista e' vuota il pulsante e' spento e dice che non c'e' niente da scaricare.

Il catalogo viene dalla playlist completa del sito, non da una build, e le release sono di sette nomi diversi
(TOMMASO CROCE, Jangwa, Dilating Times, PCxTC, Pannelli Solari, Roland Furious e una collaborazione a doppio
nome): sono tutti moniker della stessa persona. `data/playlist.m3u` e' la fonte,
`npm run catalog` la legge e riscrive `data/catalog.json`. Cinquantanove copertine, 289 brani, 86192 secondi.
Le copertine restano sul sito (URL assoluti presi dal campo `#EXTIMG` della playlist) e si chiedono con
`crossOrigin='anonymous'`: se il sito non manda l'intestazione CORS la copertina non compare sullo schermo
dell'iPod e resta la tessera con le iniziali. E' un limite del browser, non un errore da nascondere.

Le release del sito non sono di un autore solo: sono moniker diversi dello stesso musicista, e i nomi veri
stanno nei tag. La playlist pero' li omette su 31 brani: quattro di Time Cracks, tre di Novo Dia, tutti e
ventiquattro di A Found Box. Per i primi due dischi il moniker si legge negli altri brani dello stesso album
(Jangwa); per A Found Box la playlist non nomina nessuno, e il disco e' di Dilating Times secondo la sua pagina
artista ([tommasocroce.it/dilating-times](https://tommasocroce.it/dilating-times/)). Quella tabella sta in
`data/artists.json` con la sua fonte, e se un domani un album non nomina nessuno e nessuno lo dichiara, il campo
resta vuoto e l'iPod mostra il titolo del disco: meglio un buco che un nome sbagliato.

## La torcia, la sagoma, l'ascolto

Tre meccaniche, nessuna delle quali puo' far perdere: non c'e' un modo di finire male la camminata.

La torcia si accende con F. La batteria scende di 1,11 punti al secondo con la luce accesa, quindi da carica dura
novanta secondi, e si ricarica da spenta: 1,0 punti al secondo camminando, 0,3 da fermo. Fermarsi ad aspettare e'
la scelta peggiore, quindi il riposo si fa camminando al buio, che e' anche l'unico modo di vedere la cosa
successiva. Sotto il 22 per cento il fascio non e' piu' continuo: pulsa, e ogni tanto manca del tutto. A zero si
spegne da sola e non si riaccende finche' non ha ripreso un filo di carica. Il cono e' attaccato alla testa, non
alla stanza: illumina quello che si ha davanti per ventisei metri e non accende il soffitto, quindi la stanza
resta buia ai lati. Con la torcia spenta anche la luce d'ambiente cala del ventidue per cento: si vede ancora dove
si mettono i piedi, ma non si legge piu' niente.

Al buio compare una sagoma: una figura scura, ferma, a nove metri e mezzo davanti, dentro la stanza in cui si e'.
Non si avvicina, non insegue, non fa rumore, non toglie niente. Se si accende la torcia sparisce in un quinto di
secondo; se si resta al buio resta li'. Se il locale e' corto o il punto davanti cade dentro un mobile, la sagoma
si sposta piu' vicino, e se nemmeno li' c'e' posto non compare affatto: meglio niente che una figura dentro uno
scaffale. La regola sta in `js/station/presence.js` ed e' geometria pura, quindi i test possono controllare tutte
le stanze in otto direzioni e verificare che non finisca mai in un muro.

Tenendo premuto C si ascolta: la musica scende al diciotto per cento, il ronzio della stanza sale, e dopo un
secondo e due decimi si sente un tonfo basso e lontano, una volta sola, poi piu' niente per venti secondi. Non
indica niente e non serve a niente, se non a sentire che il posto e' grande. La regola dell'attesa e del cooldown
sta in `js/station/listen.js`.

Il quarto effetto e' passivo: la stanza che si lascia resta un po' piu' scura (le sue lampade all'84 per cento).
Non e' memoria del giocatore, e' memoria del posto: il percorso davanti resta la parte piu' leggibile della pianta.

## I comandi in basso

La tabella dei comandi sta in `js/station/commands.js`, non nel markup: dodici righe, ognuna con i tasti, cosa
fanno, una nota dove serve e i nomi dei comandi di `KEYS` che documenta. Sette di quelle righe hanno `strip: true`
e finiscono nella barra in basso, sempre visibile mentre si cammina, a mezza opacita: WASD, Shift, F, C, E, L e H.
Le altre (Invio, N P, spazio, M, Esc) si leggono con H, perche' sulla barra non ci stanno senza coprire il gioco.

Sotto la barra ci sono i tre tasti del trasporto dell'iPod: PRIMA, PAUSA (che diventa PLAY quando il brano e'
fermo) e DOPO. Sono `<button>` veri e non scorciatoie nascoste: su un telefono la tastiera non c'e', quindi senza
quei tre tasti non si potrebbe ne' cambiare brano ne' fermarlo, e chi usa uno screen reader li trova con il nome
dell'azione e con il tasto che li fa da tastiera (P, spazio, N). Compaiono dopo il primo gesto, come la barra.

H apre il pannello dei comandi, lo stesso pannello della scaletta, quindi si chiude con H, con Esc o con il
pulsante, e mentre e' aperto il corpo non cammina e il tempo della torcia si ferma. Dentro c'e' la tabella
completa e le note per chi gioca con le dita: meta' schermo a sinistra per muoversi, meta' a destra per guardare,
la batteria in alto da toccare.

Il vincolo e' che la tabella non invecchi: `npm run test:help` confronta `KEYS` con le righe documentate e
fallisce se un tasto esiste e non e' scritto da nessuna parte, o se una riga nomina un comando che non esiste.
Controlla anche che ogni id cercato da `hud.js` esista in `index.html`, perche' un refuso li' e' un pannello che
non si apre senza nessun errore in console.

## Perche' in prima persona, e perche' cosi'

Quattro riferimenti dichiarati, nessuno copiato. La simulazione di esplorazione giapponese di fine anni Novanta
per il ritmo: lenta, senza combattimento, con la nebbia che chiude l'orizzonte a pochi metri. La resa e' da prima
PlayStation: framebuffer interno 320x240 scalato a pixel quadrati, nessun antialiasing, texture 64x64 con filtro
nearest, geometria a scatole.

[level0engine](https://github.com/aedmark/level0engine): un generatore di spazi liminali in three.js. Non e'
stato copiato codice (quello e' un horror con entita' e sanzioni, questo e' una camminata con un iPod), ma tre
idee si': le stanze nascono da archetipi strutturali con il loro kit di arredi, le collisioni stanno in una
funzione sola invece che sparse nel disegno, e le proporzioni contano piu' dei dettagli (un corridoio largo 3,2 m
con il soffitto a 2,9 sembra un corridoio; una stanza larga venti con il soffitto a due sembra un errore).

[tokyo-walk](https://github.com/idanhacm/tokyo-walk) e [daedala-garden](https://metavert.io/3dweb/daedala-garden):
due passeggiate in prima persona, la prima per quartieri di Tokyo con le case che si visitano dal di dentro, la
seconda in un giardino procedurale con acqua, pietre e vegetazione. Non si e' preso ne' il Giappone ne' il
giardino: si e' preso il metodo, cioe' che si cammina senza stacchi dal chiuso all'aperto, che l'esterno non e'
una schermata a parte ma il lato di fuori della stessa pianta, e che la nebbia e' quello che rivela gli ambienti
invece di quello che li nasconde.

Non e' una scusa per fare meno: e' un vincolo che rende il tutto verificabile. Nessuna immagine di terzi,
nessun motore preconfezionato, nessun asset da scaricare. Geometria, texture e suono sono generati nel browser
alla prima esecuzione. three.js e' l'unica dipendenza esterna, caricata da unpkg e, se fallisce, da jsdelivr.

## Stato

Funziona: movimento a piedi con scivolamento sui muri, corsa tenendo Shift (circa 3,2 m/s, con campo visivo che
si allarga appena), puntamento con il mouse (pointer lock) o con il pollice destro, iPod in mano con schermo
aggiornato mentre si cammina, shuffle senza ripetizioni immediate, salvataggio e rimozione dei preferiti,
pannello con la scaletta, scarico della m3u, porta in fondo con la sua targa, ronzio ambientale sintetico, mute,
nome del locale corrente in alto, torcia con la batteria che si consuma e si ricarica, sagoma visibile solo al
buio, ascolto con C, barra dei comandi in basso e aiuto con H, stanze gia' attraversate un po' piu' scure,
fallback testuale se WebGL o three.js non arrivano.

Nessun brano parte da solo prima di un gesto dell'utente: i browser lo bloccano. Il primo clic o tasto sblocca
l'audio e fa partire il primo brano dello shuffle, insieme al pointer lock che serve comunque per guardarsi
attorno.

Gli arredi sono solidi: una funzione sola, `pointFree` in `world.js`, decide se un punto e' calpestabile, e la
usano il movimento, la validazione e la partita simulata. Si attraversano solo le cose basse per scelta: le
pozzanghere, i cartelli appesi, le vetrine. La vasca della piscina e' scavata nella pietra, profonda 1,65 m, con
l'acqua a -0,32, sponde piastrellate, bordo, corsie e scaletta, e non ci si cammina dentro. Le porte hanno spalle
e architrave: il passaggio e' largo 1,7 m, non 3,2.

Limiti noti: la nebbia chiude l'orizzonte a pochi metri dentro e a una trentina fuori, e le stanze lontane non si
vedono: e' voluto, ma vuol dire che la pianta si scopre camminando, non guardandola. Le ombre sono finte (nessun
shadow map): le lampade illuminano, non proiettano. Il cielo e' una calotta con un gradiente e qualche stella,
non un cielo atmosferico; la citta' oltre il muro sono quarantaquattro scatole nere, non un modello.

## Vederlo

```
npm run serve
```

poi `http://localhost:8080/`. Serve un server statico: con `file://` i moduli ES e il catalogo non si caricano.

Online: <https://toctocduck.github.io/fc-gbc/>, pubblicato dal branch `main`, cartella radice, con `.nojekyll`.
La vecchia versione top-down in stile Game Boy Color resta in `/gbc.html`: stessa pianta concettuale, stesso
catalogo, grafica a tile.

## Una pagina gentile

Il primo messaggio, quello che sta sopra il riquadro prima del clic, non e piu una riga di comandi separati da
barre oblique in maiuscolo: e una scheda di tre frasi brevi, in minuscolo, che dice cosa succede (la musica parte
da sola), come si cammina (piano, con WASD o le frecce) e che i comandi completi arrivano con H. Sparisce al primo
gesto, come prima.

I messaggi brevi dell HUD (brano salvato, torcia scarica, audio muto, stanza all aperto) sono in minuscolo e in
frase, non in maiuscolo telegrafico, e restano tre secondi e mezzo con una dissolvenza di poco piu di tre decimi
invece di sparire di colpo. Il tempo sta in `hud.toast`, la dissolvenza nella classe `is-out` di `.toast`.

Chi ha chiesto al sistema meno movimento (`prefers-reduced-motion: reduce`) non ha la testa che dondola a ogni
passo ne l iPod che oscilla in mano: `main.js` legge la preferenza una volta e la passa come `motion: false` a
`createScene`, che la gira a `eyePosition` (ampiezza del dondolio, ora un secondo argomento) e a `createIpod`
(dondolio della mano). Il disegno, la camminata e la torcia non cambiano.

Premere Invio lontano dalla porta non e piu un rimprovero: la prima volta una riga dice dove si trova la
scaletta, poi il tasto sta zitto per il resto della camminata.

## Comandi

| comando | cosa fa |
| --- | --- |
| `npm test` | 58 test senza browser: percorso generato, corridoi bassi, proporzioni, cortili senza soffitto con parapetti e nebbia piu' rada, catalogo completo 59/289 con il moniker di ogni release, shuffle senza ripetizioni immediate, preferiti, formato della m3u, pannello della scaletta, focus della porta, arredi solidi, iPod agganciato alla camera, dondolio della testa spento con meno movimento |
| `npm run test:station` | partita simulata: flood fill su una griglia da mezzo metro con le collisioni vere, ogni stanza raggiungibile, cammino fino alla porta in fondo e ritorno |
| `npm run test:keys` | i tasti senza browser: Shift premuto e rilasciato nell'ordine che lasciava il tasto dentro, corsa, comandi sovrapposti, azzeramento quando la pagina perde il fuoco |
| `npm run test:help` | la barra dei comandi, i tre tasti del trasporto e l'aiuto con H sopra un DOM finto: ogni tasto di `KEYS` ha la sua riga, la barra mostra solo le righe scelte, PRIMA e DOPO chiamano i brani, PAUSA diventa PLAY, il pannello si apre e si chiude, e ogni id cercato dall'HUD esiste nella pagina |
| `npm run test:mechanics` | torcia, sagoma e ascolto senza browser: novanta secondi di luce, ricarica a piedi e da fermo, sfarfallio sotto soglia, sagoma dentro i limiti di tutte le stanze, attesa e cooldown dell'ascolto |
| `npm run test:headless` | partita simulata della versione Game Boy: quattro porte, jukebox, salvataggio |
| `npm run test:scene` | costruisce la scena vera con un three.js finto e la disegna per dodici frame: prende gli errori di codice, non quelli di resa |
| `npm run licences` | valida `assets/manifest.json` e rifiuta licenze non ammesse o file non dichiarati |
| `npm run check` | tutti e otto, in fila |
| `npm run catalog` | rigenera `data/catalog.json` leggendo `data/playlist.m3u` |
| `npm run serve` | server statico locale sulla porta 8080 |

Comandi in gioco: WASD o frecce per muoversi, mouse per guardare, Shift per correre, F per la torcia, C tenuto
premuto per ascoltare, E per salvare o togliere il brano, N e P per cambiare brano, spazio per la pausa e la
ripresa, L per la scaletta, H per la tabella dei comandi, Invio davanti alla porta in fondo per scaricare la m3u,
M per il silenzio, Esc per chiudere i pannelli. In basso, durante la camminata, restano la barra dei sette comandi
essenziali e i tre tasti PRIMA, PAUSA e DOPO; la barra stessa si tocca per aprire l'aiuto su un telefono. Su touch:
meta' schermo sinistra per muoversi (pollice oltre il bordo per correre), meta' destra per guardare, PRIMA e DOPO
per i brani, PAUSA per fermare la musica.

## Struttura

```
index.html              la camminata: canvas 320x240, HUD, pannelli, fallback
gbc.html                la versione Game Boy Color, completa
credits.html            credits e licenze, generate dal manifest
js/station/config.js    metri, risoluzione interna, nebbia, tasti
js/station/plan.js      quante ali, quante stanze, quanto grande la griglia: il piano, senza geometria
js/station/layout.js    le fasce di stanze, le porte, l'ordine di cammino, la porta chiusa
js/station/themes.js    ambienti: colori, altezze, nebbia, kit di arredi
js/station/world.js     griglia, stanze, arredi, luci, porta chiusa, uscita; validazione del percorso
js/station/playlist.js  mazzo shuffle, preferiti, testo della m3u (nessun DOM, testabile)
js/station/ipod.js      l'iPod: corpo, schermo su canvas, copertina, cuore, cavo, mano
js/station/torch.js     la batteria della torcia: consumo, ricarica, sfarfallio (nessun DOM)
js/station/presence.js  dove sta la sagoma, e quando non c'e' posto per lei
js/station/listen.js    attesa e cooldown dell'ascolto
js/station/commands.js  la tabella dei comandi: barra in basso e aiuto con H
js/station/sim.js       movimento, collisioni a cerchio, bob, focus per distanza e cono
js/station/scene.js     three.js: geometria, texture procedurali, cielo, nebbia per stanza, torcia, sagoma, mano
js/station/hud.js       livello HTML: stato, prompt, scaletta, toast, fallback
js/station/audio.js     ronzio a oscillatori, blip, un elemento audio per gli stream, mute
js/station/main.js      bootstrap, pointer lock, touch, shuffle, scarico della m3u, loop, fallback
js/catalog.js           lettura e validazione del catalogo, URL verso il sito
js/licenses.js          politica delle licenze, in codice
js/*.js                 il gioco Game Boy: tile, sprite, mappa, stato, renderer 2D di riserva
data/playlist.m3u       la playlist completa del sito: la fonte del catalogo
data/catalog.json       il catalogo (59 release, 289 brani, 86192 secondi)
assets/manifest.json    cosa viene ridistribuito, con licenza e fonte
scripts/                test, partite simulate, catalogo dalla playlist, controllo licenze, server locale
harness/                three.js finto e scena disegnata senza browser (npm run test:scene)
docs/INTEGRAZIONE.md    come si collega al sito e come si pubblica
```

## Il catalogo

Il gioco non conosce Faircamp: legge `data/catalog.json`, che nasce da `data/playlist.m3u`. La playlist e' quella
che il sito pubblica, con `#EXTALB`, `#EXTINF`, `#EXTIMG` per artista e copertina di ogni release. Lo script
`scripts/catalog-from-m3u.mjs` la legge, ricava il permalink dal percorso della copertina (`/voyages/`), somma le
durate, e segnala come problemi solo quelli veri: stream duplicati, copertine mancanti, conteggi incoerenti.

La pianta non dipende piu' dal catalogo. Con 59 release una stanza per release non sta in piedi, e un percorso
che si allunga di 150 stanze a ogni uscita non e' esplorabile: `ROUTE.wings` in `plan.js` e' un numero fisso (5),
la griglia resta 33 celle, e la discografia sta dentro l'iPod. Se il catalogo cambia, cambia la scaletta, non il
numero di stanze.

## Licenze

Il codice e le grafica procedurale sono MIT. Gli asset di terzi passano da `assets/manifest.json` e da
`js/licenses.js`: ammesse MIT, ISC, BSD-3-Clause, Apache-2.0, CC0, Unlicense, CC BY 3.0/4.0, OFL 1.1; rifiutate
GPL, AGPL, LGPL, CC BY-SA, CC BY-NC, CC BY-ND e le licenze proprietarie, ognuna con il motivo scritto.

La musica non e' ridistribuita: si riproducono gli stream pubblicati dal sito, e le pagine delle release restano
la fonte autorevole. La playlist scaricata dall'utente contiene URL, non file.

## Limiti noti

- three.js arriva da `unpkg.com` con import map, versione 0.160.0. Non e' vendorizzato: se il CDN non risponde,
  `js/station/main.js` mostra l'elenco del catalogo con i link, senza scena.
- Il framebuffer resta 320x240: l'ingrandimento lo fa il CSS a pixel quadrati, non un ridisegno. Lo schermo
  dell'iPod e' una texture 256x192, quindi in pratica si legge a meta' risoluzione.
- Le copertine dipendono dal CORS di tommasocroce.it. Senza intestazione `Access-Control-Allow-Origin` il canvas
  non puo' usare l'immagine e lo schermo mostra la tessera con le iniziali: il resto dell'iPod funziona lo stesso.
- Nessun asset grafico di terzi: intonaco, moquette, copertine di riserva, insegne e schermo sono disegnati su
  canvas 2D alla prima esecuzione.
- Il ronzio ambientale parte solo dopo un gesto dell'utente, come impongono i browser. Tasto M per il silenzio.
