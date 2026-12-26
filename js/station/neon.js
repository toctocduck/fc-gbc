// Il disegno del neon, da solo: nessun three, nessun DOM che non sia un
// contesto 2D, cosi' i test possono guardare cosa viene scritto e con che
// trasparenza. Sta fuori da scene.js perche' quello importa three e la pianta,
// e una prova sul solo disegno non deve tirare dentro mezzo gioco.
//
// Le targhe delle porte si rifanno al volo: la stessa insegna dice EXIT? da
// lontano e NO EXIT da vicino, e per cambiare parere deve poter ridisegnare la
// propria texture.
const hexColor = (value) => {
  const number = value >>> 0;
  return `#${number.toString(16).padStart(6, '0').slice(-6)}`;
};

export const NEON_TEXTURE = { width: 256, height: 64 };

// Il disegno sta in `paintNeon` perche' le targhe delle porte lo rifanno al
// volo: la stessa insegna dice EXIT? da lontano e NO EXIT da vicino, e per
// cambiare parere deve poter ridisegnare la propria texture.
export function paintNeon(ctx, w, h, text, color = 0x53e8ff, fault = -1) {
  const str = String(text);
  ctx.clearRect(0, 0, w, h);
  let size = 34;
  ctx.font = `bold ${size}px monospace`;
  while (ctx.measureText(str).width > w - 24 && size > 12) {
    size -= 2;
    ctx.font = `bold ${size}px monospace`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Ogni lettera al suo posto, una per una: cosi' una sola puo' cadere nel buio
  // senza spostare le altre. Con la stringa intera non si potrebbe fare, perche'
  // il testo si misura e si centra in un colpo solo.
  const letters = [];
  let total = 0;
  for (const ch of str) {
    const width = ctx.measureText(ch).width;
    letters.push({ ch, width, at: 0 });
    total += width;
  }
  let x = w / 2 - total / 2;
  letters.forEach((letter) => {
    letter.at = x + letter.width / 2;
    x += letter.width;
  });
  // `fault` e' l'indice della lettera che sfarfalla: -1 vuol dire nessuna.
  const alphaOf = (index) => (index === fault ? 0.2 : 1);

  ctx.shadowColor = hexColor(color);
  ctx.shadowBlur = 12;
  ctx.fillStyle = hexColor(color);
  letters.forEach((letter, index) => {
    ctx.globalAlpha = alphaOf(index);
    ctx.fillText(letter.ch, letter.at, h / 2);
  });
  ctx.shadowBlur = 22;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  letters.forEach((letter, index) => {
    ctx.globalAlpha = alphaOf(index);
    ctx.fillText(letter.ch, letter.at, h / 2);
  });
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = hexColor(color);
  ctx.fillRect(6, h / 2 - 1, 6, 2);
  ctx.fillRect(w - 12, h / 2 - 1, 6, 2);
}
