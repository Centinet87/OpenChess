import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Game, GamesUseCases, type GameSnapshot } from '@openchess/games';
import { ClsService } from 'nestjs-cls';
import { ClubScanner } from '../app/infrastructure/club-scanner';
import { GameEventsHub } from './game-events.hub';

/** Margen para no disparar un poco antes de que el reloj llegue a cero. */
const SLACK_MS = 50;

/**
 * Cierra las partidas aunque nadie mande una jugada: agenda un timer para el
 * momento exacto en que se acaba el reloj que corre, o el plazo de la primera
 * jugada (entonces se aborta).
 *
 * Limitación: los timers viven en memoria de esta instancia. Si el proceso se
 * reinicia se pierden; por eso al arrancar se reprograman todas las partidas
 * `in_progress` (ver `scheduleRunningGames`). Con varias instancias, pasar a
 * una cola (BullMQ).
 */
@Injectable()
export class GameClockScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GameClockScheduler.name);
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private unsubscribe?: () => void;

  constructor(
    private readonly hub: GameEventsHub,
    private readonly games: GamesUseCases,
    private readonly cls: ClsService,
    private readonly clubs: ClubScanner,
  ) {}

  async onModuleInit(): Promise<void> {
    this.unsubscribe = this.hub.subscribe((game) => this.schedule(game));
    await this.scheduleRunningGames();
  }

  /**
   * Al arrancar (cada `fly deploy` reinicia el proceso y pierde los timers en
   * memoria), reprograma el reloj de toda partida `in_progress`, club por club
   * (ver `ClubScanner`).
   */
  private scheduleRunningGames(): Promise<void> {
    return this.clubs.forEachClub(async (clubId) => {
      const running = await this.games.list(clubId, ['in_progress']);
      for (const game of running) this.schedule(game);
    }, 'No se pudieron reprogramar los relojes');
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  schedule(game: GameSnapshot): void {
    this.cancel(game.id);
    const now = Date.now();
    const deadline = Game.restore(game).nextDeadline(now);
    if (deadline === null) return;

    const timer = setTimeout(
      () => void this.fire(game),
      Math.max(0, deadline - now) + SLACK_MS,
    );
    timer.unref();
    this.timers.set(game.id, timer);
  }

  private cancel(gameId: string): void {
    clearTimeout(this.timers.get(gameId));
    this.timers.delete(gameId);
  }

  private async fire(game: GameSnapshot): Promise<void> {
    this.timers.delete(game.id);
    try {
      await this.cls.run(async () => {
        this.cls.set('clubId', game.clubId);
        await this.games.checkTimeout(game.id);
      });
    } catch (error) {
      this.logger.error(
        `No se pudo cerrar por tiempo la partida ${game.id}`,
        error,
      );
    }
  }
}
