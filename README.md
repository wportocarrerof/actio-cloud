# Actio Cloud

Plataforma web de Gestión Operativa, Cotizaciones y Seguimiento de Valorizaciones para **ACTIO Perú C&M E.I.R.L.** (Fase 1).

## Arquitectura del Monorepo

```text
actio-cloud/
├── apps/
│   ├── api/            # Backend REST (Fastify + Prisma + PostgreSQL 19 + Vitest [Etapa 3])
│   └── web/            # Frontend SPA (React + Vite + TypeScript)
├── packages/
│   └── shared/         # Tipos y constantes compartidas (@actio/shared)
├── AGENTS.md           # Reglas del proyecto para desarrollo progresivo y control de cambios
└── artefactos/         # Documentación y respaldos de referencia (local, excluido de Git)
```

## Requisitos Locales

- Node.js >= 22
- pnpm >= 10
- PostgreSQL 19 local (base de datos `actio_dev`)

## Inicio Rápido (Entorno Local)

```bash
# 1. Instalar dependencias
pnpm install

# 2. Configurar variables de entorno locales (si aún no existen)
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
# Editar apps/api/.env con la contraseña real de PostgreSQL 19

# 3. Aplicar migraciones y cargar datos semilla en actio_dev
pnpm db:migrate
pnpm db:seed

# 4. Levantar Frontend + Backend en paralelo (comando único)
pnpm dev
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:3001` (`GET /api/health` valida conexión real a `actio_dev`)

## Scripts Principales

- `pnpm dev` — Compila `@actio/shared` y levanta `api` y `web` en paralelo.
- `pnpm build` — Compila `shared`, `api` y `web`.
- `pnpm typecheck` — Verifica tipos TypeScript en todo el monorepo.
- `pnpm lint` — Ejecuta ESLint en todo el monorepo.
- `pnpm format` / `pnpm format:check` — Formatea o verifica formato con Prettier.
- `pnpm test` / `pnpm test:watch` — Ejecuta pruebas unitarias de backend con Vitest.
- `pnpm db:migrate` / `pnpm db:status` — Aplica o revisa migraciones Prisma sobre `actio_dev`.
- `pnpm db:seed` — Carga datos de prueba realistas (idempotente).
- `pnpm db:studio` — Abre Prisma Studio para explorar `actio_dev`.

## Flujo de Ramas (Git Local)

- `main`: versión estable verificada.
- `feature/<modulo>`: desarrollo incremental por módulo (ej. `feature/modulo-1-maestros`).
