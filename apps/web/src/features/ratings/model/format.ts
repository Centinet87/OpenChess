import type { RatingView, Score } from '@openchess/contracts';

/** 1512, or 1512? while still provisional (as Lichess shows it). */
export function formatRating({ rating, provisional }: RatingView): string {
  return provisional ? `${rating}?` : String(rating);
}

/** +12, −8 or ±0. */
export function formatDelta(before: number, after: number): string {
  const delta = after - before;
  if (delta === 0) return '±0';
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}

const SCORE_LABELS: Record<Score, string> = {
  1: 'Ganó',
  0.5: 'Tablas',
  0: 'Perdió',
};

export function scoreLabel(score: Score): string {
  return SCORE_LABELS[score];
}

/** 5 G · 2 T · 1 P (wins, draws, losses in the Spanish UI). */
export function formatRecord({ wins, draws, losses }: RatingView): string {
  return `${wins} G · ${draws} T · ${losses} P`;
}
