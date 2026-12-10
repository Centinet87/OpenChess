import { Injectable, Logger } from '@nestjs/common';
import type { MembershipEvents } from '@openchess/clubs';

export type MemberRemovedListener = (clubId: string, userId: string) => void;

/**
 * Sujeto del patrón Observer para las bajas de miembros. El gateway de
 * partidas se suscribe para cortar los sockets en vivo de quien ya no es
 * miembro, sin que `clubs` sepa que `games` existe.
 */
@Injectable()
export class MembershipEventsHub implements MembershipEvents {
  private readonly logger = new Logger(MembershipEventsHub.name);
  private readonly listeners = new Set<MemberRemovedListener>();

  subscribe(listener: MemberRemovedListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  memberRemoved(clubId: string, userId: string): void {
    for (const listener of this.listeners) {
      try {
        listener(clubId, userId);
      } catch (error) {
        this.logger.error(
          `Falló un suscriptor de la baja de ${userId} en el club ${clubId}`,
          error,
        );
      }
    }
  }
}
