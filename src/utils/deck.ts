import { Question, ThemeId } from '../types';

const SEEN_QUESTIONS_KEY = 'cobras_da_bola_seen_questions_v1';

/**
 * Gera um número inteiro aleatório [0, maxExclusive) usando crypto.getRandomValues
 * para garantir aleatoriedade real sem padrões repetitivos.
 */
export function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function rollFairDice(): number {
  return secureRandomInt(6) + 1;
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function loadSeenIds(): Set<number> {
  try {
    const raw = localStorage.getItem(SEEN_QUESTIONS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((n) => typeof n === 'number'));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function saveSeenIds(ids: Set<number>) {
  try {
    localStorage.setItem(SEEN_QUESTIONS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore
  }
}

export class QuestionDeck {
  private allQuestions: Question[];
  private usedIds: Set<number>;

  constructor(questions: Question[]) {
    this.allQuestions = shuffleArray(questions);
    // Reaproveita histórico de cartas já jogadas para não repetir a mesma carta ao reabrir o jogo!
    this.usedIds = loadSeenIds();
  }

  drawByTheme(theme: ThemeId): Question | null {
    const ofTheme = this.allQuestions.filter((q) => q.tema === theme);
    if (ofTheme.length === 0) return this.drawAny();

    let available = ofTheme.filter((q) => !this.usedIds.has(q.id));
    if (available.length === 0) {
      ofTheme.forEach((q) => this.usedIds.delete(q.id));
      available = ofTheme;
    }

    const picked = available[secureRandomInt(available.length)];
    this.usedIds.add(picked.id);
    saveSeenIds(this.usedIds);
    return picked;
  }

  drawAny(): Question | null {
    if (this.allQuestions.length === 0) return null;
    let available = this.allQuestions.filter((q) => !this.usedIds.has(q.id));
    if (available.length === 0) {
      this.usedIds.clear();
      available = this.allQuestions;
    }
    const picked = available[secureRandomInt(available.length)];
    this.usedIds.add(picked.id);
    saveSeenIds(this.usedIds);
    return picked;
  }

  getRemainingCount(theme?: ThemeId): number {
    const pool = theme ? this.allQuestions.filter((q) => q.tema === theme) : this.allQuestions;
    return pool.filter((q) => !this.usedIds.has(q.id)).length;
  }

  reset() {
    // No reinício de partida, só embaralha novamente mantendo a memória para variar as cartas;
    // se já viu quase tudo, limpa automaticamente.
    if (this.usedIds.size >= this.allQuestions.length * 0.85) {
      this.usedIds.clear();
      saveSeenIds(this.usedIds);
    }
    this.allQuestions = shuffleArray(this.allQuestions);
  }
}
