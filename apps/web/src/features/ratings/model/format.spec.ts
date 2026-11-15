import type { RatingView } from '@openchess/contracts';
import { formatDelta, formatRating, formatRecord, scoreLabel } from './format';

const base: RatingView = {
  userId: 'u1',
  rating: 1512,
  deviation: 80,
  provisional: false,
  games: 8,
  wins: 5,
  draws: 2,
  losses: 1,
};

describe('ratings format', () => {
  it('marks a provisional rating with a question mark', () => {
    expect(formatRating(base)).toBe('1512');
    expect(formatRating({ ...base, provisional: true })).toBe('1512?');
  });

  it('shows the rating change with its sign', () => {
    expect(formatDelta(1500, 1512)).toBe('+12');
    expect(formatDelta(1500, 1492)).toBe('−8');
    expect(formatDelta(1500, 1500)).toBe('±0');
  });

  it('labels each score', () => {
    expect(scoreLabel(1)).toBe('Ganó');
    expect(scoreLabel(0.5)).toBe('Tablas');
    expect(scoreLabel(0)).toBe('Perdió');
  });

  it('summarises wins, draws and losses', () => {
    expect(formatRecord(base)).toBe('5 G · 2 T · 1 P');
  });
});
