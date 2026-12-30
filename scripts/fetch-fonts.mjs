// I caratteri: li scarica una volta e li tiene in casa.
//
// Prima c'erano tre pile di sistema, e la ragione era onesta — la pagina non
// doveva chiedere niente a nessuno per scrivere — ma il prezzo era che il gioco
// cambiava faccia fra macOS e Windows: Georgia contro Iowan Old Style non sono
// la stessa voce, sono due voci diverse per caso. La soluzione non e' chiedere i
// font a un CDN mentre si gioca (fonts.bunny.net e fonts.googleapis.com sono la
// stessa tavolozza: se il CDN e' lento o bloccato, o se si gioca in treno, il
// gioco resta senza voce), e' scaricarli adesso e servirli da GitHub Pages
// insieme al resto. Stessa origine, nessuna richiesta di terze parti, niente
// FOIT: il browser ha il file in casa.
//
// Perche' questi tre:
//   Instrument Serif — i titoli. Serif ad alto contrasto, disegnato per il
//     grande: sulla schermata d'avvio dice "busta stampata", non "terminale".
//     Scartato Fraunces, che ha piu' carattere (assi ottici e un po' di storta
//     di proposito) ma pesa quattro assi e litiga con una tavolozza gia' carica
//     di magenta e ciano; scartata Bodoni Moda, che a dodici pixel si sfalda.
//   Instrument Sans — la prosa. Nata insieme alla serif, stessa ossatura: titolo
//     e corpo sembrano la stessa pubblicazione. Variabile, quindi un file solo
//     copre il 400 e il 600 che il foglio usa.
//   IBM Plex Mono — i dati: tasti, durate, contatori, pulsanti. Monospaziato
//     umanista: resta un numero di serie, non un prompt di shell. Scartato
//     JetBrains Mono, che e' un carattere per IDE e si vede.
//
// Il negozio di Google serve i variable; Bunny serve solo le istanze statiche
// per peso (sei file invece di due per una famiglia variable). Per questo la
// sorgente e' Google — i caratteri sono OFL in entrambi i casi, e una volta in
// casa il CDN non conta piu'.
//
// Sottogruppi: `latin` e `latin-ext`. Il catalogo ha tre caratteri sopra l'ASCII
// (ì, ñ, Š) e Š sta in latin-ext: senza quel file il nome del disco cadrebbe sul
// ripiego di sistema a meta' parola. Gli altri sottogruppi (cirillico,
// vietnamita) non servono e non si scaricano.
//
// Uso: node scripts/fetch-fonts.mjs  (npm run fonts)
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = 'assets/fonts';
const OUT_CSS = 'css/fonts.css';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const FONTS = [
  {
    family: 'Instrument Serif',
    slug: 'instrument-serif',
    query: 'Instrument+Serif',
    voice: 'serif',
    role: 'i titoli: schermata d\'avvio, nome del disco nella HUD, titolo del pannello',
    subsets: ['latin', 'latin-ext'],
    license: 'ofl/instrumentserif',
  },
  {
    family: 'Instrument Sans',
    slug: 'instrument-sans',
    query: 'Instrument+Sans:wght@400..700',
    voice: 'sans',
    role: 'la prosa: aiuti, descrizioni, testi lunghi',
    subsets: ['latin', 'latin-ext'],
    license: 'ofl/instrumentsans',
  },
  {
    family: 'IBM Plex Mono',
    slug: 'ibm-plex-mono',
    query: 'IBM+Plex+Mono:wght@400',
    voice: 'mono',
    role: 'i dati: tasti, durate, contatori, pulsanti',
    subsets: ['latin'],
    license: 'ofl/ibmplexmono',
  },
];

const extrairBlocos = (css) => {
  // Il CSS di Google mette il nome del sottogruppo in un commento prima di ogni
  // @font-face. E' l'unico modo per sapere quale file e' `latin` e quale
  // `latin-ext`, e quindi quale va scaricato.
  const out = [];
  const re = /\/\*\s*([a-z-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css))) out.push({ subset: m[1], body: m[2] });
  return out;
};

const corpo = (body, field) => {
  const m = new RegExp(`${field}\\s*:\\s*([^;]+);`).exec(body);
  return m ? m[1].trim() : '';
};

const fontsCss = [];

for (const font of FONTS) {
  const url = `https://fonts.googleapis.com/css2?family=${font.query}&display=swap`;
  const response = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!response.ok) throw new Error(`${font.family}: il CSS ha risposto ${response.status}`);
  const css = await response.text();

  const wanted = extrairBlocos(css).filter((bloco) => font.subsets.includes(bloco.subset));
  if (wanted.length !== font.subsets.length) {
    throw new Error(`${font.family}: attesi ${font.subsets.length} sottogruppi, arrivati ${wanted.length}`);
  }

  await mkdir(OUT_DIR, { recursive: true });

  for (const bloco of wanted) {
    const src = /url\((https:[^)]+)\)/.exec(bloco.body);
    if (!src) throw new Error(`${font.family} ${bloco.subset}: nessun url nel @font-face`);
    // Solo woff2: il woff e il ttf sono per browser morti e qui non si usa niente
    // che non sia Chrome/Firefox/Safari da anni.
    if (!src[1].endsWith('.woff2')) throw new Error(`${font.family}: la sorgente non e' woff2`);
    const bytes = Buffer.from(await (await fetch(src[1])).arrayBuffer());
    const file = `${font.slug}-${bloco.subset}.woff2`;
    await writeFile(path.join(OUT_DIR, file), bytes);

    const style = corpo(bloco.body, 'font-style') || 'normal';
    const weight = corpo(bloco.body, 'font-weight') || '400';
    const range = corpo(bloco.body, 'unicode-range');

    fontsCss.push([
      '@font-face {',
      `  font-family: '${font.family}';`,
      `  font-style: ${style};`,
      `  font-weight: ${weight};`,
      '  font-display: swap;',
      `  src: url('../${OUT_DIR}/${file}') format('woff2');`,
      range ? `  unicode-range: ${range};` : null,
      '}',
    ].filter(Boolean).join('\n'));
    console.log(`  ${file.padEnd(30)} ${String(Math.round(bytes.length / 1024)).padStart(4)} KB  ${weight}`);
  }

  // La OFL vuole il testo della licenza accanto al carattere. Lo prende dal repo
  // dei font di Google, dove e' la copia canonica.
  const licenseUrl = `https://raw.githubusercontent.com/google/fonts/main/${font.license}/OFL.txt`;
  const license = await fetch(licenseUrl);
  if (!license.ok) throw new Error(`${font.family}: licenza ${license.status}`);
  const licenseFile = path.join(OUT_DIR, `OFL-${font.slug}.txt`);
  await writeFile(licenseFile, await license.text());
  console.log(`  ${path.basename(licenseFile).padEnd(30)} licenza OFL 1.1`);
}

const header = `/* I caratteri del gioco. File generato da scripts/fetch-fonts.mjs: non si
   tocca a mano, si rigenera con \`npm run fonts\`.

   Stanno in assets/fonts/ e arrivano da GitHub Pages insieme al resto, quindi la
   pagina non chiede niente a nessun CDN per scrivere: si gioca anche offline,
   senza FOIT e senza una terza parte che sa chi sta leggendo.

   Tre voci, tre mestieri: ${FONTS.map((font) => `${font.family} per ${font.role}`).join('; ')}.
   Ogni famiglia e' divisa in sottogruppi con unicode-range: il browser scarica
   \`latin\` e prende \`latin-ext\` solo se compare un carattere che sta la' dentro.

   Licenza: SIL Open Font License 1.1, testo integrale in assets/fonts/OFL-*.txt. */

`;

await writeFile(OUT_CSS, header + fontsCss.join('\n\n') + '\n');

const files = (await readdir(OUT_DIR)).filter((f) => f.endsWith('.woff2'));
let total = 0;
for (const file of files) total += (await readFile(path.join(OUT_DIR, file))).length;
console.log(`\nfonts: ${files.length} files, ${Math.round(total / 1024)} KB -> ${OUT_CSS}`);

// Un controllo che vale la pena fare qui e non a runtime: la OFL richiede che il
// nome della licenza resti, e che il carattere non sia venduto da solo. Non
// facciamo nessuna delle due cose, e il test verifica che i file siano
// dichiarati nel manifest con la voce giusta.
const missing = FONTS.filter((font) => !files.includes(`${font.slug}-latin.woff2`));
if (missing.length) throw new Error(`manca il sottogruppo latin di ${missing.map((f) => f.family).join(', ')}`);
