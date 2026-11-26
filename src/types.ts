export type ThemeId = 1 | 2 | 3 | 4;

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface Question {
  id: number;
  tema: ThemeId;
  pergunta: string;
  opcoes: Record<OptionKey, string>;
  correta: OptionKey;
  audio?: string;
}

export interface QuestionBank {
  temas: Record<string, string>;
  perguntas: Question[];
}

export type GameMode = 'menu' | 'board' | 'buzzer' | 'cards';

export type ControllerLayout = 'playstation' | 'xbox';

export interface PlayerConfig {
  id: number;
  name: string;
  color: string;
  colorDark: string;
  colorLight: string;
  gamepadIndex: number | null; // 0, 1, 2, 3 ou null (qualquer controle/teclado)
}

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortTop: string;
  shortBottom: string;
  color: string;
  bgDark: string;
  bgMid: string;
  badgeBg: string;
  ring: string;
}

export const THEME_META: Record<ThemeId, ThemeMeta> = {
  1: {
    id: 1,
    name: 'Futebol Nacional',
    shortTop: 'FUTEBOL',
    shortBottom: 'NACIONAL',
    color: '#22c55e',
    bgDark: '#0b3d1e',
    bgMid: '#15803d',
    badgeBg: '#4ade80',
    ring: '#86efac',
  },
  2: {
    id: 2,
    name: 'Futebol Internacional',
    shortTop: 'FUTEBOL',
    shortBottom: 'INTERNACIONAL',
    color: '#ef4444',
    bgDark: '#450a0a',
    bgMid: '#991b1b',
    badgeBg: '#f87171',
    ring: '#fca5a5',
  },
  3: {
    id: 3,
    name: 'Futebol de Seleções',
    shortTop: 'FUTEBOL',
    shortBottom: 'DE SELEÇÕES',
    color: '#f59e0b',
    bgDark: '#78350f',
    bgMid: '#d97706',
    badgeBg: '#fbbf24',
    ring: '#fde68a',
  },
  4: {
    id: 4,
    name: 'Pontos Corridos',
    shortTop: 'PONTOS',
    shortBottom: 'CORRIDOS',
    color: '#3b82f6',
    bgDark: '#0f172a',
    bgMid: '#1d4ed8',
    badgeBg: '#38bdf8',
    ring: '#93c5fd',
  },
};

export const PLAYER_PRESETS: Omit<PlayerConfig, 'name' | 'gamepadIndex'>[] = [
  {
    id: 0,
    color: '#22c55e',
    colorDark: '#14532d',
    colorLight: '#86efac',
  },
  {
    id: 1,
    color: '#3b82f6',
    colorDark: '#1e3a8a',
    colorLight: '#93c5fd',
  },
  {
    id: 2,
    color: '#ef4444',
    colorDark: '#7f1d1d',
    colorLight: '#fca5a5',
  },
  {
    id: 3,
    color: '#eab308',
    colorDark: '#713f12',
    colorLight: '#fef08a',
  },
];

export const OPTION_BUTTON_LABELS: Record<
  ControllerLayout,
  Record<OptionKey, { symbol: string; color: string; key: string }>
> = {
  playstation: {
    A: { symbol: '□', color: '#f472b6', key: '1' },
    B: { symbol: '△', color: '#4ade80', key: '2' },
    C: { symbol: '○', color: '#f87171', key: '3' },
    D: { symbol: '✕', color: '#60a5fa', key: '4' },
  },
  xbox: {
    A: { symbol: 'X', color: '#60a5fa', key: '1' },
    B: { symbol: 'Y', color: '#facc15', key: '2' },
    C: { symbol: 'B', color: '#f87171', key: '3' },
    D: { symbol: 'A', color: '#4ade80', key: '4' },
  },
};
