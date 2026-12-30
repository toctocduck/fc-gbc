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
export function curtainWave(folds, amplitude = 0.05) {
  const columns = folds * 4 + 1;
  const wave = [];
  for (let i = 0; i < columns; i += 1) {
    wave.push(amplitude * Math.sin((Math.PI * 2 * folds * i) / (columns - 1)));
  }
  return wave;
}
