import { ThemeId } from '../types';

export interface BoardSpace {
  index: number; // 0 = LARGADA, 1..39 = casas de tema, 40 = CHEGADA
  x: number; // 0..1000 (viewBox 1000 x 560)
  y: number; // 0..560
  theme: ThemeId | null;
  type: 'start' | 'normal' | 'finish';
}

// Trilha inspirada exatamente no tabuleiro físico da foto:
// Sai do gol esquerdo (LARGADA), sobe pelo campo esquerdo, dá a volta ao redor do estádio central,
// desce por toda a lateral inferior, sobe serpenteando pelo lado direito e termina no gol direito (CHEGADA).
const RAW_COORDS: [number, number][] = [
  // 0: LARGADA (Gol esquerdo)
  [76, 280],
  // Subindo pelo lado esquerdo e contornando o topo do estádio
  [124, 240],
  [175, 224],
  [222, 186],
  [258, 134],
  [310, 96],
  [372, 84],
  [436, 92],
  [496, 124],
  [532, 178],
  [536, 242],
  [512, 304],
  // Passando por baixo do estádio em direção à esquerda
  [456, 336],
  [392, 338],
  [328, 334],
  [264, 332],
  [202, 342],
  [152, 376],
  [146, 434],
  // Correndo toda a linha de baixo da esquerda para a direita
  [196, 474],
  [260, 480],
  [324, 478],
  [388, 476],
  [452, 478],
  [516, 480],
  [580, 478],
  [644, 478],
  [708, 478],
  [772, 472],
  [826, 438],
  // Curva da direita subindo pelo meio-campo direito
  [828, 376],
  [774, 342],
  [708, 340],
  [642, 326],
  [618, 266],
  [646, 204],
  [652, 138],
  [700, 94],
  [768, 108],
  [808, 166],
  [834, 228],
  // 41: CHEGADA (Gol direito)
  [922, 280],
];

// Sequência de temas espelhando o tabuleiro físico: Vermelho (2), Amarelo (3), Azul (4), Verde (1)
const THEME_CYCLE: ThemeId[] = [2, 3, 4, 1];

export const BOARD_SPACES: BoardSpace[] = RAW_COORDS.map(([x, y], index) => {
  if (index === 0) {
    return { index, x, y, theme: null, type: 'start' };
  }
  if (index === RAW_COORDS.length - 1) {
    return { index, x, y, theme: THEME_CYCLE[(index - 1) % 4], type: 'finish' };
  }
  return {
    index,
    x,
    y,
    theme: THEME_CYCLE[(index - 1) % 4],
    type: 'normal',
  };
});

export const FINISH_INDEX = BOARD_SPACES.length - 1;
