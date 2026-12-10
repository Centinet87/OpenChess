import { Injectable, type OnModuleInit } from '@nestjs/common';
import { RatingsUseCases, type FinishedGame } from '@openchess/ratings';
import { ClubScanner } from '../app/infrastructure/club-scanner';
import { TenantPrisma } from '../app/infrastructure/prisma.module';

/**
 * Si la API se cae justo después de que una partida termina, el evento
 * GameFinished se pierde: la partida queda FINISHED pero sin contar para el
 * ranking (ver `RatingsListener`, que solo atiende eventos en vivo). Al
 * arrancar, busca esas partidas club por club y las cuenta. Correrlo de nuevo
 * no duplica nada: el índice único de `rating_changes` en (game_id, user_id)
 * lo impide.
 */
@Injectable()
export class MissedGamesReconciler implements OnModuleInit {
  constructor(
    private readonly ratings: RatingsUseCases,
    private readonly prisma: TenantPrisma,
    private readonly clubs: ClubScanner,
  ) {}

  onModuleInit(): Promise<void> {
    return this.clubs.forEachClub(
      (clubId) => this.reconcile(clubId),
      'No se pudo reconciliar el ranking',
    );
  }

  private async reconcile(clubId: string): Promise<void> {
    const finished = await this.prisma.client.game.findMany({
      where: { clubId, status: 'FINISHED' },
      select: { id: true, whiteId: true, blackId: true, result: true },
    });
    if (finished.length === 0) return;

    const counted = await this.prisma.client.ratingChange.findMany({
      where: { clubId, gameId: { in: finished.map((g) => g.id) } },
      select: { gameId: true },
    });
    const countedIds = new Set(counted.map((r) => r.gameId));

    for (const game of finished) {
      if (countedIds.has(game.id)) continue;
      await this.ratings.recordGame({
        gameId: game.id,
        clubId,
        whiteId: game.whiteId,
        blackId: game.blackId,
        result: game.result as FinishedGame['result'],
      });
    }
  }
}
