import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { RatingsUseCases, type FinishedGame } from '@openchess/ratings';
import { createPrismaClient } from '@openchess/database';
import { ClsService } from 'nestjs-cls';
import { BASE_PRISMA, TenantPrisma } from '../app/infrastructure/prisma.module';
import { GameEventsHub } from '../games/game-events.hub';
import { ImportedGamesHub } from '../linked-accounts/imported-games.hub';

/**
 * Observer de GameFinished y de las partidas importadas de Lichess o Chess.com:
 * actualiza el ranking del club sin que `games` ni `linked-accounts` sepan que
 * existe. Corre aparte de la jugada, así que un error aquí no la rompe.
 *
 * Limitación: las partidas de un mismo club se cuentan de a una, en orden, con una
 * cola en memoria; así dos partidas que terminan a la vez no pisan el rating del
 * mismo jugador. Con varias instancias, pasar a una cola compartida (BullMQ).
 */
@Injectable()
export class RatingsListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RatingsListener.name);
  private readonly queues = new Map<string, Promise<void>>();
  private readonly unsubscribe: (() => void)[] = [];

  constructor(
    private readonly hub: GameEventsHub,
    private readonly imports: ImportedGamesHub,
    private readonly ratings: RatingsUseCases,
    private readonly cls: ClsService,
    private readonly prisma: TenantPrisma,
    @Inject(BASE_PRISMA)
    private readonly basePrisma: ReturnType<typeof createPrismaClient>,
  ) {}

  async onModuleInit(): Promise<void> {
    this.unsubscribe.push(
      this.hub.subscribe((_game, events) => {
        for (const event of events) {
          if (event.type === 'GameFinished') this.enqueue(event);
        }
      }),
      this.imports.subscribe((game) => {
        // countsForRanking ya exige los dos miembros y un resultado.
        if (!game.whiteUserId || !game.blackUserId) return;
        this.enqueue({
          gameId: game.id,
          clubId: game.clubId,
          whiteId: game.whiteUserId,
          blackId: game.blackUserId,
          result: game.result,
        });
      }),
    );
    await this.reconcileMissedGames();
  }

  /**
   * Si la API se cae justo después de que una partida termina, el evento
   * GameFinished se pierde: la partida queda FINISHED pero sin contar para el
   * ranking. Al arrancar, busca esas partidas club por club (`games` tiene
   * FORCE RLS) y las cuenta. Correrlo de nuevo no duplica nada: el índice
   * único de `rating_changes` en (game_id, user_id) lo impide.
   */
  private async reconcileMissedGames(): Promise<void> {
    const clubs = await this.basePrisma.club.findMany({
      select: { id: true },
    });
    for (const { id: clubId } of clubs) {
      try {
        await this.cls.run(async () => {
          this.cls.set('clubId', clubId);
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
        });
      } catch (error) {
        this.logger.error(
          `No se pudo reconciliar el ranking del club ${clubId}`,
          error,
        );
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.unsubscribe.forEach((off) => off());
    await this.idle();
  }

  /** Espera a que se cuenten las partidas pendientes. */
  async idle(): Promise<void> {
    await Promise.all(this.queues.values());
  }

  private enqueue(event: FinishedGame): void {
    const previous = this.queues.get(event.clubId) ?? Promise.resolve();
    const next = previous.then(() => this.record(event));
    this.queues.set(event.clubId, next);
    void next.then(() => {
      if (this.queues.get(event.clubId) === next)
        this.queues.delete(event.clubId);
    });
  }

  private async record(event: FinishedGame): Promise<void> {
    try {
      await this.cls.run(async () => {
        this.cls.set('clubId', event.clubId);
        await this.ratings.recordGame(event);
      });
    } catch (error) {
      this.logger.error(
        `No se pudo actualizar el ranking con la partida ${event.gameId}`,
        error,
      );
    }
  }
}
