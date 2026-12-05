'use client';
import { clubsApi } from '../../clubs/api/clubs.api';
import { ratingsApi } from '../api/ratings.api';

import type { MemberView, ProfileView } from '@openchess/contracts';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { errorMessage } from '../../../shared/api/client';
import { AuthScreen } from '../../auth/components/AuthScreen';
import { Topbar } from '../../auth/components/Topbar';
import { useMe } from '../../auth/hooks/use-me';
import {
  formatDelta,
  formatRating,
  formatRecord,
  scoreLabel,
} from '../model/format';

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: ProfileView; members: MemberView[] };

/** A player's club rating and every rated game, newest first. */
export default function PlayerPage() {
  const { userId } = useParams<{ userId: string }>();
  const session = useMe();
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    if (session.status !== 'ready') return;
    Promise.all([ratingsApi.profile(userId), clubsApi.members()])
      .then(([profile, members]) =>
        setLoad({
          status: 'ready',
          profile: profile.data,
          members: members.data,
        }),
      )
      .catch((e) => setLoad({ status: 'error', message: errorMessage(e) }));
  }, [session.status, userId]);

  if (session.status === 'loading')
    return <main className="shell" aria-busy="true" />;
  if (session.status === 'anonymous') {
    return (
      <main className="shell">
        <Topbar />
        <AuthScreen onSuccess={session.reload} title="Entra a tu club." />
      </main>
    );
  }
  if (load.status === 'loading')
    return <main className="shell" aria-busy="true" />;
  if (load.status === 'error') {
    return (
      <main className="shell">
        <Topbar me={session.me} />
        <h1 className="page-title">{load.message}</h1>
        <p className="lead">
          <a href="/">Volver al club</a>
        </p>
      </main>
    );
  }

  const { profile, members } = load;
  const nameOf = (id: string) =>
    id === session.me.id
      ? 'Tú'
      : (members.find((m) => m.userId === id)?.displayName ?? '—');
  const history = [...profile.history].sort((a, b) =>
    b.playedAt.localeCompare(a.playedAt),
  );

  return (
    <main className="shell">
      <Topbar me={session.me} />
      <p className="eyebrow">
        <a href="/">Volver al club</a>
      </p>
      <h1 className="page-title">{nameOf(profile.userId)}</h1>
      <p className="lead">
        <strong>{formatRating(profile)}</strong> · {formatRecord(profile)}
        {profile.provisional && (
          <span className="muted"> · provisional, pocas partidas</span>
        )}
      </p>

      <section className="card mt-(--space-8)" aria-labelledby="history-title">
        <h2 id="history-title">Partidas con rating</h2>
        {history.length === 0 && (
          <p className="empty">Todavía no juega partidas con rating.</p>
        )}
        <ul className="list">
          {history.map((h) => (
            <li key={h.gameId}>
              <span>
                <a href={`/games/${h.gameId}`}>
                  {scoreLabel(h.score)} contra{' '}
                  {h.opponentId === session.me.id ? 'ti' : nameOf(h.opponentId)}
                </a>
                <div className="muted text-[0.875rem]">
                  {new Date(h.playedAt).toLocaleDateString('es-CL')}
                </div>
              </span>
              <span>
                {h.ratingAfter}{' '}
                <span className="muted">
                  ({formatDelta(h.ratingBefore, h.ratingAfter)})
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
