import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { CHALLENGE_TTL_MS } from '@openchess/games';
import { createPrismaClient } from '@openchess/database';
import { ClsService } from 'nestjs-cls';
import { BASE_PRISMA, TenantPrisma } from '../app/infrastructure/prisma.module';

/** Cada cuánto se borran los desafíos vencidos. */
const EVERY_MS = 60 * 60 * 1000;

/**
 * Un desafío que nadie acepta vence al día (`CHALLENGE_TTL_MS`) y deja de
 * listarse, pero la fila `PENDING` se queda para siempre si nadie la borra.
 * Igual que `TokenCleanup`, pero club por club: `games` tiene FORCE RLS.
 *
 * Con varias instancias corre en todas; da lo mismo, borrar es idempotente.
 */
@Injectable()
export class ChallengeCleanup implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChallengeCleanup.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: TenantPrisma,
    private readonly cls: ClsService,
    @Inject(BASE_PRISMA)
    private readonly basePrisma: ReturnType<typeof createPrismaClient>,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      this.run().catch((error: unknown) =>
        this.logger.error('No se pudieron borrar los desafíos vencidos', error),
      );
    }, EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async run(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - CHALLENGE_TTL_MS);
    const clubs = await this.basePrisma.club.findMany({
      select: { id: true },
    });
    let deleted = 0;
    for (const { id: clubId } of clubs) {
      try {
        deleted += await this.cls.run(async () => {
          this.cls.set('clubId', clubId);
          const { count } = await this.prisma.client.game.deleteMany({
            where: { clubId, status: 'PENDING', createdAt: { lt: cutoff } },
          });
          return count;
        });
      } catch (error) {
        this.logger.error(
          `No se pudieron borrar los desafíos vencidos del club ${clubId}`,
          error,
        );
      }
    }
    return deleted;
  }
}
