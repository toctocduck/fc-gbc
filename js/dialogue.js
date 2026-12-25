import { W, H } from './config.js';
import { drawText, wrapText, LINE_COLUMNS } from './font.js';

const BOX_H = 32;
const BOX_Y = H - BOX_H; // 112
const LINES_PER_PAGE = 3;
const TEXT_Y = BOX_Y + 5; // 117
const TAB_Y = BOX_Y - 11; // 101, il nome sta in una linguetta sopra il box

export function createDialogue() {
  return { visible: false, pages: [], page: 0, speaker: '' };
}

export function openDialogue(dialogue, text, speaker = '') {
  const chunks = Array.isArray(text) ? text : [text];
  const lines = chunks.flatMap((chunk) => wrapText(chunk, LINE_COLUMNS));
  const pages = [];
  for (let i = 0; i < lines.length; i += LINES_PER_PAGE) {
    pages.push(lines.slice(i, i + LINES_PER_PAGE));
  }
  dialogue.pages = pages.length ? pages : [['']];
  dialogue.page = 0;
  dialogue.visible = true;
  dialogue.speaker = speaker;
  return dialogue;
}

// Restituisce true quando il dialogo si chiude.
export function advanceDialogue(dialogue) {
  if (!dialogue.visible) return false;
  dialogue.page += 1;
  if (dialogue.page >= dialogue.pages.length) {
    dialogue.visible = false;
    dialogue.page = 0;
    dialogue.pages = [];
    return true;
  }
  return false;
}

export function drawDialogue(screen, dialogue, frame = 0) {
  if (!dialogue.visible) return;

  screen.rect(0, BOX_Y, W, BOX_H, 0);
  screen.rect(1, BOX_Y + 1, W - 2, BOX_H - 2, 3);
  screen.rect(1, BOX_Y + 1, W - 2, 1, 1);
  screen.rect(1, BOX_Y + BOX_H - 2, W - 2, 1, 1);

  if (dialogue.speaker) {
    const width = Math.min(W - 8, dialogue.speaker.length * 6 + 6);
    screen.rect(4, TAB_Y, width, 11, 0);
    screen.rect(5, TAB_Y + 1, width - 2, 9, 3);
    drawText(screen, 7, TAB_Y + 2, dialogue.speaker, 0, width - 4);
  }

  const lines = dialogue.pages[dialogue.page] || [];
  lines.forEach((line, index) => {
    drawText(screen, 5, TEXT_Y + index * 8, line, 0, W - 14);
  });

  if (dialogue.pages.length > 1 && Math.floor(frame / 20) % 2 === 0) {
    drawText(screen, W - 8, TEXT_Y + 16, '>', 0);
  }
}
