// Font bitmap 5x7 in stile Game Boy, solo maiuscole.
// Ogni glifo sono 7 righe da 5 bit (bit 4 = colonna sinistra), scritte come
// 7 coppie esadecimali. Gli accenti vengono rimossi: sul GBC il testo era
// quasi sempre maiuscolo e senza diacritici.
const GLYPHS = {
  A: '0E11111F111111',
  B: '1E11111E11111E',
  C: '0E11101010110E',
  D: '1C12111111121C',
  E: '1F10101E10101F',
  F: '1F10101E101010',
  G: '0E11101711110F',
  H: '1111111F111111',
  I: '0E04040404040E',
  J: '0702020202120C',
  K: '11121418141211',
  L: '1010101010101F',
  M: '111B1515111111',
  N: '11191513111111',
  O: '0E11111111110E',
  P: '1E11111E101010',
  Q: '0E11111115120D',
  R: '1E11111E141211',
  S: '0F10100E01011E',
  T: '1F040404040404',
  U: '1111111111110E',
  V: '11111111110A04',
  W: '11111115151B11',
  X: '11110A040A1111',
  Y: '11110A04040404',
  Z: '1F01020408101F',
  0: '0E13151515190E',
  1: '040C040404040E',
  2: '0E11010608101F',
  3: '1F02040201110E',
  4: '02060A121F0202',
  5: '1F101E0101110E',
  6: '0E10101E11110E',
  7: '1F010204080808',
  8: '0E11110E11110E',
  9: '0E11110F01010E',
  ' ': '00000000000000',
  '.': '00000000000C0C',
  ',': '000000000C0408',
  ':': '000C0C000C0C00',
  '-': '0000001F000000',
  '!': '04040404040004',
  '?': '0E110102040004',
  '/': '01020204080810',
  "'": '04040000000000',
  '(': '02040808080402',
  ')': '08040202020408',
  '+': '0004041F040400',
  '&': '0C12140815120D',
  '*': '000A041F040A00',
  '"': '0A0A0000000000',
};

export const ADVANCE = 6;
export const LINE_HEIGHT = 8;
export const LINE_COLUMNS = 24;

export function glyphRows(char) {
  const hex = GLYPHS[char] || GLYPHS['?'];
  const rows = [];
  for (let i = 0; i < 14; i += 2) rows.push(parseInt(hex.slice(i, i + 2), 16));
  return rows;
}

export function glyphCount() {
  return Object.keys(GLYPHS).length;
}

export function normalize(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

export function drawText(screen, x, y, text, color = 3, maxWidth = 0) {
  let cx = x;
  let cy = y;
  for (const char of normalize(text)) {
    if (char === '\n') {
      cx = x;
      cy += LINE_HEIGHT;
      continue;
    }
    if (maxWidth && cx + 5 > x + maxWidth) break;
    const rows = glyphRows(char);
    for (let row = 0; row < 7; row++) {
      const bits = rows[row];
      for (let col = 0; col < 5; col++) {
        if (bits & (1 << (4 - col))) screen.rect(cx + col, cy + row, 1, 1, color);
      }
    }
    cx += ADVANCE;
  }
  return cx;
}

// Spezza il testo in righe da al massimo `columns` caratteri, senza tagliare
// parole quando possibile. Funzione pura, usata dal box di dialogo.
export function wrapText(text, columns = LINE_COLUMNS) {
  const words = normalize(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line.length) {
      line = word;
      continue;
    }
    if (line.length + 1 + word.length <= columns) {
      line += ' ' + word;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line.length) lines.push(line);
  return lines;
}
