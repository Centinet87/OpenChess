import { Inject, Injectable, Logger } from '@nestjs/common';
import { createPrismaClient } from '@openchess/database';
import { ClsService } from 'nestjs-cls';
import { BASE_PRISMA } from './base-prisma.token';

/**
 * Corre una tarea en el contexto RLS de cada club. Lo usan las tareas de
 * arranque y de limpieza que necesitan mirar todas las partidas o todo el
 * ranking: esas tablas tienen FORCE RLS, así que no hay forma de leerlas de
 * una sola vez sin saltarse las políticas club por club.
 *
 * El cliente base (sin RLS) solo se usa acá, y solo para listar los ids de
 * los clubes.
 */
@Injectable()
export class ClubScanner {
  private readonly logger = new Logger(ClubScanner.name);

  constructor(
    private readonly cls: ClsService,
    @Inject(BASE_PRISMA)
    private readonly basePrisma: ReturnType<typeof createPrismaClient>,
  ) {}

  /**
   * Corre `task` una vez por club, con `clubId` ya fijado en el contexto de
   * RLS. Un club que falla no corta a los demás: se loguea y se sigue.
   */
  async forEachClub(
    task: (clubId: string) => Promise<void>,
    onError: string,
  ): Promise<void> {
    const clubs = await this.basePrisma.club.findMany({
      select: { id: true },
    });
    for (const { id: clubId } of clubs) {
      try {
        await this.cls.run(async () => {
          this.cls.set('clubId', clubId);
          await task(clubId);
        });
      } catch (error) {
        this.logger.error(`${onError} (club ${clubId})`, error);
      }
    }
  }
}
