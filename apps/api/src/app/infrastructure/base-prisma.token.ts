/**
 * Token del cliente Prisma sin RLS. Aparte para que `ClubScanner` lo pueda
 * importar sin crear un ciclo con `prisma.module.ts`.
 */
export const BASE_PRISMA = Symbol('BASE_PRISMA');
