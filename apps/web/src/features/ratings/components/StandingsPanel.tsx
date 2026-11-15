'use client';
import { ratingsApi } from '../api/ratings.api';

import type { StandingView } from '@openchess/contracts';
import { useEffect, useState } from 'react';
import { errorMessage } from '../../../shared/api/client';
import { formatRating, formatRecord } from '../model/format';

/** Club leaderboard; each name opens the player's rating history. */
export function StandingsPanel({ meId }: { meId: string }) {
  const [rows, setRows] = useState<StandingView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ratingsApi
      .standings()
      .then(({ data }) => setRows(data))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  return (
    <section className="card" aria-labelledby="standings-title">
      <h2 id="standings-title">Ranking</h2>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {rows?.length === 0 && (
        <p className="empty">Todavía nadie ha terminado una partida.</p>
      )}
      {rows && rows.length > 0 && (
        <ol className="list">
          {rows.map((r) => (
            <li key={r.userId}>
              <span>
                <span className="muted">{r.position}.</span>{' '}
                <a href={`/ratings/${r.userId}`}>{r.displayName}</a>
                {r.userId === meId && <span className="muted"> (tú)</span>}
                <div className="muted text-[0.875rem]">{formatRecord(r)}</div>
              </span>
              <strong
                title={
                  r.provisional ? 'Provisional: pocas partidas' : undefined
                }
              >
                {formatRating(r)}
              </strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
