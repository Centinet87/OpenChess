# OpenChess

Plataforma para clubes y academias de ajedrez; cada club vive en su subdominio. Monorepo Nx con npm workspaces y Node 24.

Instalación y arranque en `README.md`, plan del producto en `PLAN.md`. Ramas, commits y reglas de arquitectura:

@CONTRIBUTING.md

## Dónde está cada cosa

- `apps/api`: NestJS 11 con CQRS. Un módulo de negocio por carpeta en `src/app/<módulo>`: `auth`, `billing`, `clubs`, `games`, `linked-accounts`, `ratings`, `tenant`.
- `apps/web`: Next.js 16 y React 19. Rutas en `src/app`, código por feature en `src/features/<feature>/{api,components,hooks,model,screens,styles}` y lo común en `src/shared`.
- `libs/contracts` (`@openchess/contracts`): lo que comparten la API y el front (esquemas zod de cada request, forma de las respuestas, protocolo del WebSocket, códigos de error). Es un solo archivo, `src/index.ts`, sin imports relativos: así Turbopack lo compila sin configuración extra.
- `libs/database` (`@openchess/database`): esquema y migraciones de Prisma en `prisma/`, cliente con RLS en `src/lib/tenant.ts`. `src/generated/` lo escribe `database:generate` y no se edita.
- `libs/{billing,clubs,games,linked-accounts,ratings}` solo tienen restos de compilación sin versionar (`dist`, `out-tsc`). Ese código vive en `apps/api/src/app`.

## Capas de un módulo de la API

`api/` (controllers, DTOs, guards, handlers de CQRS, gateways), `application/` (use cases, comandos, queries y puertos de repositorio), `domain/` (entidades), `infrastructure/` (los puertos implementados con Prisma) e `integration/` (tests contra la base).

- `domain/` y `application/` solo importan rutas relativas y `node:*`; en `games`, también `chess.js`. Nada de Nest, Prisma, zod ni `@openchess/*`. Por eso los use cases son clases planas que `<módulo>.module.ts` arma con `useFactory`.
- Lo exige `eslint.config.mjs`, y `eslint.config.test.mjs` prueba esa configuración. Un error de esas reglas se corrige moviendo el código de capa, no cambiando la regla.
- Un módulo nuevo se agrega a `apiModules` en `eslint.config.mjs`; si falta ahí, las reglas no lo cubren.

## Multi-tenant y RLS

- Front: `apps/web/src/proxy.ts` (lo que antes de Next 16 era `middleware.ts`) reescribe `miclub.<dominio>/x` a `/c/miclub/x`.
- API: `TenantMiddleware` lee el subdominio y deja `requestedClubId` en el contexto de la request (nestjs-cls). El `clubId` que usa RLS lo fija `ClubMemberGuard`, después de `AuthGuard` y de comprobar la membresía. Una ruta con datos de un club lleva los dos guards: sin `ClubMemberGuard`, RLS no devuelve filas.
- Los repositorios inyectan `TenantPrisma` y consultan con `.client`, que en cada consulta baja al rol `app_user` y fija `app.club_id` y `app.user_id`. `$queryRaw`, `$executeRaw` y `$transaction` no fijan ese contexto: varias escrituras atómicas van con `TenantPrisma.transaction()` o `client.$tenantTransaction()`.
- `BASE_PRISMA` es el cliente sin ese contexto: una consulta directa sobre él no baja a `app_user`. Cuando el club no viene en el contexto de la request, se pasa a mano con `tenantTransaction` o `withTenantContext`.

## Base de datos

Postgres 17 local con `docker compose up -d`. Tras cambiar `libs/database/prisma/schema.prisma`: `npx nx run database:migrate` (`prisma migrate dev`) y `npx nx run database:generate`.

## Verificar un cambio

- API: `npx nx run-many -t lint typecheck test -p api`. Si toca repositorios o SQL, además `npx nx run api:test-db`.
- Web: `npx nx run-many -t lint test -p web`. No tiene target `typecheck`: los tipos se revisan en `npx nx build web`.
- `libs/database`: `npx nx run-many -t lint typecheck test -p database` y `npx nx run database:test-db`.
- `libs/contracts`: lo usan la API y el front, así que `npx nx affected -t lint typecheck test`.

`*.spec.ts` son tests sin base de datos. `*.db-spec.ts` corren contra Postgres, viven en `<módulo>/integration/` y en `libs/database/src/lib/`, y necesitan Docker arriba.

## Estilos del front

Sin librería de componentes. Los tokens (`--space-*`) y las clases comunes (`shell`, `page-title`) están en `apps/web/src/shared/styles/base.css`; las features con CSS propio lo tienen en su `styles/`. En el JSX se combinan con utilidades de Tailwind 4 que leen esos tokens, como `mt-(--space-8)`.
