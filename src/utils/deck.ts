import { Question, ThemeId } from '../types';

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class QuestionDeck {
  private allQuestions: Question[];
  private usedIds = new Set<number>();

  constructor(questions: Question[]) {
    this.allQuestions = [...questions];
  }

  drawByTheme(theme: ThemeId): Question | null {
    const ofTheme = this.allQuestions.filter((q) => q.tema === theme);
    if (ofTheme.length === 0) return this.drawAny();

    let available = ofTheme.filter((q) => !this.usedIds.has(q.id));
    if (available.length === 0) {
      // Reseta apenas as cartas deste tema para continuar sem travar
      ofTheme.forEach((q) => this.usedIds.delete(q.id));
      available = ofTheme;
    }

    const picked = available[Math.floor(Math.random() * available.length)];
    this.usedIds.add(picked.id);
    return picked;
  }

  drawAny(): Question | null {
    if (this.allQuestions.length === 0) return null;
    let available = this.allQuestions.filter((q) => !this.usedIds.has(q.id));
    if (available.length === 0) {
      this.usedIds.clear();
      available = this.allQuestions;
    }
    const picked = available[Math.floor(Math.random() * available.length)];
    this.usedIds.add(picked.id);
    return picked;
  }

  getRemainingCount(theme?: ThemeId): number {
    const pool = theme ? this.allQuestions.filter((q) => q.tema === theme) : this.allQuestions;
    return pool.filter((q) => !this.usedIds.has(q.id)).length;
  }

  reset() {
    this.usedIds.clear();
  }
}
