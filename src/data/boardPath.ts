import { ThemeId } from '../types';

export interface BoardSpace {
  index: number; // 0 = LARGADA, 1..60 = casas de tema, 61 = CHEGADA
  x: number; // 0..1000 (viewBox 1000 x 560)
  y: number; // 0..560
  theme: ThemeId | null;
  type: 'start' | 'normal' | 'finish';
}

// Trilha ampliada para 60 casas numeradas (1 a 60) + LARGADA (0) + CHEGADA (61)
// Distribuída em 4 corredores limpos ao redor do estádio central em (500, 290)
// com espaçamento mínimo >= 42px entre qualquer par de casas.
const RAW_COORDS: [number, number][] = [
  // 0: LARGADA (Gol esquerdo)
  [64, 280],

  // 1..4: Sobe pela esquerda rumo ao topo
  [108, 232],
  [108, 180],
  [112, 128],
  [136, 82],

  // 5..18: Corredor superior (esquerda -> direita, y=72)
  [184, 72],
  [232, 72],
  [280, 72],
  [328, 72],
  [376, 72],
  [424, 72],
  [472, 72],
  [520, 72],
  [568, 72],
  [616, 72],
  [664, 72],
  [712, 72],
  [760, 72],
  [808, 76],

  // 19..21: Curva superior direita para o corredor médio-superior
  [852, 98],
  [864, 146],
  [832, 182],

  // 22..33: Corredor médio-superior (direita -> esquerda, y=182, acima do estádio)
  [784, 182],
  [736, 182],
  [688, 182],
  [640, 182],
  [592, 182],
  [544, 182],
  [496, 182],
  [448, 182],
  [400, 182],
  [352, 182],
  [304, 182],
  [256, 182],

  // 34..40: Desce pelo lado esquerdo do campo até o corredor inferior
  [208, 192],
  [172, 228],
  [162, 278],
  [162, 330],
  [162, 382],
  [164, 434],
  [190, 476],

  // 41..53: Corredor inferior (esquerda -> direita, y=486)
  [238, 486],
  [286, 486],
  [334, 486],
  [382, 486],
  [430, 486],
  [478, 486],
  [526, 486],
  [574, 486],
  [622, 486],
  [670, 486],
  [718, 486],
  [766, 486],
  [814, 480],

  // 54..60: Reta final serpenteando pelo lado direito até o gol da CHEGADA
  [858, 458],
  [878, 412],
  [852, 368],
  [804, 356],
  [788, 310],
  [828, 282],
  [876, 280],

  // 61: CHEGADA (Gol direito)
  [934, 280],
];

// Sequência de cores/temas: Vermelho (2), Amarelo (3), Azul (4), Verde (1)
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

export const FINISH_INDEX = BOARD_SPACES.length - 1; // 61 (60 casas + chegada)
export const TOTAL_NUMBERED_SPACES = FINISH_INDEX - 1; // 60
