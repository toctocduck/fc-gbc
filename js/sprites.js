// Sprite 8x16. 0 = trasparente, 1 = contorno/cloth scuro, 2 = cloth, 3 = pelle.
// Il lato destro e' il sinistro specchiato, come si faceva per risparmiare ROM.
const HEADS = {
  down: [
    '.111111.',
    '13333331',
    '13133131',
    '13333331',
    '13333331',
    '.111111.',
  ],
  up: [
    '.111111.',
    '13333331',
    '13333331',
    '13333331',
    '13333331',
    '.111111.',
  ],
  left: [
    '.111111.',
    '13333331',
    '13133331',
    '13333331',
    '13333331',
    '.111111.',
  ],
};

const TORSO = [
  '..2222..',
  '.222222.',
  '12222221',
  '12222221',
  '.222222.',
  '..2222..',
];

const LEGS_A = ['..1..1..', '..1..1..', '.11..11.', '.00..00.'];
const LEGS_B = ['..1..1..', '.11..1..', '.11..1..', '.00..00.'];

const NPC_BODY = [
  '..1111..',
  '.111111.',
  '11111111',
  '11111111',
  '.111111.',
  '..1111..',
];

export function playerSprite(dir, frame) {
  const head = HEADS[dir] || HEADS.down;
  const legs = frame === 1 ? LEGS_B : LEGS_A;
  return [...head, ...TORSO, ...legs];
}

export function npcSprite(variant = 0) {
  const head = variant === 1 ? HEADS.left : HEADS.down;
  return [...head, ...NPC_BODY, ...(variant === 1 ? LEGS_B : LEGS_A)];
}

// Celle dell'atlante sprite: 4 direzioni x 2 frame per il giocatore,
// poi 2 varianti di NPC. L'ordine e' la garanzia che le UV restino stabili.
export const SPRITE_CELLS = ['down0', 'down1', 'up0', 'up1', 'left0', 'left1', 'npc0', 'npc1'];

export function spriteRows(cell) {
  if (cell === 'npc0') return npcSprite(0);
  if (cell === 'npc1') return npcSprite(1);
  const dir = cell.replace(/[01]$/, '');
  const frame = cell.endsWith('1') ? 1 : 0;
  return playerSprite(dir, frame);
}
