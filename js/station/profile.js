// La matematica dei disegni che non passano da three: il profilo del pavimento a
// zigzag e l'onda delle pieghe delle tende.
//
// Sta in un file suo perche' il test la deve poter chiamare senza tirare dentro
// il renderer, e perche' e' l'unico posto in cui un errore non si vede: una
// sinusoide campionata male disegna un pannello piatto, e un pannello piatto non
// fa fallire niente — sembra solo una parete. E' successo: con due campioni per
// piega la sinusoide vale zero su ogni vertice, e le tende erano lastre.

// Il profilo del pavimento a zigzag dei due salotti: una V di periodo `period` e
// ampiezza `band`, in pixel di tessera. Se il periodo non divide la larghezza
// della tessera, il pavimento si ripete con una cucitura in mezzo alla stanza —
// e una cucitura su un disegno geometrico si vede da lontano.
export function chevronZig(x, period, band) {
  const wrapped = ((x % period) + period) % period;
  return band * (Math.abs(wrapped - period / 2) / (period / 2));
}

// Lo scostamento dal piano di una tenda, colonna per colonna: un'onda di
// `folds` pieghe che parte da zero, torna a zero e sta dentro `amplitude`.
//
// Quattro campioni per piega, non due. Con due i vertici cadono tutti sugli zeri
// della sinusoide e il pannello esce piatto; con quattro ogni piega ha il suo
// colmo, il suo ventre e i due punti di contatto col pannello di fianco, che e'
// quello che serve perche' due pannelli vicini si tocchino senza gradino.
// Il campo di un pannello di tenda, pronto da mettere in un BufferGeometry:
// posizioni, indice e una luce per vertice.
//
// Una tenda fatta di una striscia a due righe e' un nastro di cartone ondulato:
// le pieghe hanno tutte la stessa ampiezza, scendono dritte dal soffitto al
// pavimento, e i due bordi ondulati dicono "foglio" invece di "stoffa". Qui il
// pannello e' una griglia, e ogni riga ha il suo peso:
//
// - in alto la stoffa e' appesa all'asta: le pieghe sono strette e il bordo
//   superiore e' dritto, perche' una tenda non ha il bordo a onde;
// - scendendo le pieghe si aprono (il peso tira), e la piega si torce appena,
//   cosi' nessuna linea e' verticale;
// - l'ultimo 8% e' l'orlo, cucito: la piega si richiude e il bordo torna dritto.
//
// L'ampiezza e' per *piega*, non per campione: due pieghe vicine non hanno mai
// la stessa larghezza, ed e' quella differenza che si legge come velluto. Il
// rumore e' deterministico (seno di un numero primo) perche' il disegno deve
// essere lo stesso a ogni caricamento.
//
// `shade` e' il grigio da moltiplicare al colore della stanza: il ventre della
// piega sta a 0,5 e il colmo a 1, perche' il velluto beve la luce invece di
// restituirla, e in basso la stoffa e' piu' scura.
export function curtainField(options = {}) {
  const cell = options.cell ?? 3.2;
  const height = options.height ?? 3.2;
  const folds = Math.max(4, options.folds ?? 12);
  const rows = Math.max(3, options.rows ?? 13);
  const amplitude = options.amplitude ?? 0.09;
  // Quanto le pieghe si torcono scendendo (`wander`) e quanto sono irregolari
  // nel passo (`sway`): a zero il pannello e' un radiatore.
  const wander = options.wander ?? 0.3;
  const sway = options.sway ?? 0;
  // Campioni per piega. Con quattro la piega ha il colmo, il ventre e due punti
  // di contatto, ma il ventre e' una cuspide: la faccia di fianco prende la luce
  // di taglio e la piega si legge come un taglio nero. Con sei il ventre e'
  // tondo, e il fondo della piega e' scuro senza essere bucato.
  const samples = Math.max(4, options.samples ?? 6);
  // Di quanto ogni piega e' spostata rispetto alla griglia regolare. Senza
  // questo l'ampiezza cambia ma le pieghe restano equidistanti, e la fila si
  // legge come una riga di colonne: e' l'ultimo pezzo che manca perche' sembri
  // stoffa appesa.
  const jitter = options.jitter ?? 0.16;
  // Quanto il ventre della piega e' piu' scuro del colmo, in grigio da
  // moltiplicare al colore: 0 vuol dire nessuna differenza, 0,5 meta' luce.
  const hollow = options.hollow ?? 0.26;
  const columns = folds * samples + 1;

  // Un'ampiezza per piega, letta a meta strada fra una piega e l'altra. Se si
  // prende l'ampiezza della piega in cui cade il campione si ottiene un salto a
  // ogni confine, e quel salto e' una riga scura verticale: la stoffa ha una
  // cresta, non un gradino. L'interpolazione e' morbida agli estremi (t*t*(3-2t))
  // perche' un salto di derivata si vede lo stesso, come una piega tirata.
  const noiseAt = (fold, seed) => {
    const noise = Math.sin((fold + 1) * seed) * 43758.5453;
    return noise - Math.floor(noise);
  };
  const perFold = [];
  const shift = [];
  for (let fold = 0; fold <= folds; fold += 1) {
    perFold.push(0.62 + 0.55 * noiseAt(fold, 12.9898));
    shift.push((noiseAt(fold, 39.3467) - 0.5) * 2 * jitter);
  }
  // Il valore di una piega, letto a meta strada fra una piega e l'altra: senza
  // interpolazione ogni confine e' un gradino, e un gradino e' una riga scura.
  const smoothAt = (table, u) => {
    const fold = Math.min(folds - 1e-9, Math.max(0, u * folds));
    const index = Math.floor(fold);
    const t = fold - index;
    const smooth = t * t * (3 - 2 * t);
    return table[index] * (1 - smooth) + table[index + 1] * smooth;
  };
  const widthAt = (u) => smoothAt(perFold, u);
  // Lo spostamento vale zero ai due bordi (`sin(pi u)`): due pannelli vicini
  // devono toccarsi, e la piega al bordo e' dove finisce la stoffa.
  const shiftAt = (u) => Math.sin(Math.PI * u) * smoothAt(shift, u);

  const positions = [];
  const shade = [];
  const indices = [];
  for (let row = 0; row < rows; row += 1) {
    const v = row / (rows - 1);
    const open = 0.3 + 0.85 * v;
    const crown = v < 0.06 ? v / 0.06 : 1;
    const hem = v > 0.92 ? 1 - ((v - 0.92) / 0.08) * 0.7 : 1;
    for (let column = 0; column < columns; column += 1) {
      const u = column / (columns - 1);
      // Il passo delle pieghe non e' costante: `sway` sposta la fase avanti e
      // indietro lungo il pannello, e dove si accumula la stoffa le pieghe si
      // stringono davvero, come quando un telo si tira da un lato.
      const phase = Math.PI * 2 * (folds * u + shiftAt(u) + sway * Math.sin(Math.PI * 2 * u));
      const width = widthAt(u);
      const z = amplitude * open * crown * hem * width * Math.sin(phase);
      const lean = amplitude * wander * Math.sin(phase * 0.5 + v * 2.4);
      positions.push(-cell / 2 + cell * u + lean, v * height, z);
      const valley = 0.5 - 0.5 * Math.sin(phase);
      const gain = (1 - hollow * valley) * (0.84 + 0.16 * (1 - v)) * (v > 0.92 ? 0.84 : 1);
      shade.push(gain, gain, gain);
    }
  }
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const a = row * columns + column;
      const b = a + columns;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { positions, shade, indices, columns, rows, folds };
}
