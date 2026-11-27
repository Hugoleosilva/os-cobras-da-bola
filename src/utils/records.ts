export type SoloRecordMode = 'x1_solo' | 'descubra_solo';

export interface SoloRecordEntry {
  id: string;
  playerName: string;
  avatarDataUrl: string | null;
  playerColor: string;
  score: number;
  bestStreak: number;
  hits: number;
  total: number;
  dateIso: string;
}

const STORAGE_KEY = 'cobras_da_bola_solo_records_v1';

interface StoredRecords {
  x1_solo: SoloRecordEntry[];
  descubra_solo: SoloRecordEntry[];
}

function readAll(): StoredRecords {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { x1_solo: [], descubra_solo: [] };
    const parsed = JSON.parse(raw);
    return {
      x1_solo: Array.isArray(parsed?.x1_solo) ? parsed.x1_solo : [],
      descubra_solo: Array.isArray(parsed?.descubra_solo) ? parsed.descubra_solo : [],
    };
  } catch {
    return { x1_solo: [], descubra_solo: [] };
  }
}

function writeAll(data: StoredRecords) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota
  }
}

export function getSoloRecords(mode: SoloRecordMode): SoloRecordEntry[] {
  const all = readAll();
  return [...all[mode]].sort((a, b) => b.score - a.score || b.bestStreak - a.bestStreak);
}

export function getBestSoloScore(mode: SoloRecordMode): number {
  const list = getSoloRecords(mode);
  return list.length > 0 ? list[0].score : 0;
}

export function saveSoloRecord(
  mode: SoloRecordMode,
  entry: Omit<SoloRecordEntry, 'id' | 'dateIso'>
): { isNewRecord: boolean; topRecords: SoloRecordEntry[] } {
  const all = readAll();
  const prevBest = all[mode].length > 0 ? Math.max(...all[mode].map((r) => r.score)) : 0;
  const isNewRecord = entry.score > 0 && entry.score > prevBest;

  if (entry.score > 0) {
    const newItem: SoloRecordEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dateIso: new Date().toISOString(),
    };
    const merged = [...all[mode], newItem]
      .sort((a, b) => b.score - a.score || b.bestStreak - a.bestStreak)
      .slice(0, 5);
    all[mode] = merged;
    writeAll(all);
  }

  return { isNewRecord, topRecords: getSoloRecords(mode) };
}

/* ==================== RECORDES DO TABULEIRO SOLO (MENOR Nº DE JOGADAS) ==================== */
export interface BoardSoloRecordEntry {
  id: string;
  playerName: string;
  turns: number;
  hits: number;
  totalQuestions: number;
  accuracy: number;
  dateIso: string;
}

const BOARD_SOLO_KEY = 'cobras_da_bola_board_solo_records_v1';

export function getBoardSoloRecords(): BoardSoloRecordEntry[] {
  try {
    const raw = localStorage.getItem(BOARD_SOLO_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...parsed].sort((a, b) => a.turns - b.turns || b.accuracy - a.accuracy);
  } catch {
    return [];
  }
}

export function getBestBoardSoloTurns(): number | null {
  const list = getBoardSoloRecords();
  return list.length > 0 ? list[0].turns : null;
}

export function saveBoardSoloRecord(
  entry: Omit<BoardSoloRecordEntry, 'id' | 'dateIso'>
): { isNewRecord: boolean; topRecords: BoardSoloRecordEntry[] } {
  const prev = getBoardSoloRecords();
  const prevBest = prev.length > 0 ? prev[0].turns : null;
  const isNewRecord = prevBest === null || entry.turns < prevBest;

  const newItem: BoardSoloRecordEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dateIso: new Date().toISOString(),
  };

  const merged = [...prev, newItem]
    .sort((a, b) => a.turns - b.turns || b.accuracy - a.accuracy)
    .slice(0, 5);

  try {
    localStorage.setItem(BOARD_SOLO_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }

  return { isNewRecord, topRecords: merged };
}
