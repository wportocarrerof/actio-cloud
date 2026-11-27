# Actio Cloud

Plataforma web de Gestión Operativa, Cotizaciones y Seguimiento de Valorizaciones para **ACTIO Perú C&M E.I.R.L.** (Fase 1).

## Arquitectura del Monorepo

```text
actio-cloud/
├── apps/
│   ├── api/            # Backend REST (Fastify + TypeScript + Prisma [Etapa 2] + Vitest [Etapa 3])
│   └── web/            # Frontend SPA (React + Vite + TypeScript)
├── packages/
│   └── shared/         # Tipos y constantes compartidas (@actio/shared)
├── AGENTS.md           # Reglas del proyecto para desarrollo progresivo y control de cambios
└── artefactos/         # Documentación y respaldos de referencia (local, excluido de Git)
```

## Requisitos Locales

- Node.js >= 22
- pnpm >= 10
- PostgreSQL 19 local (para Etapa 2+)

## Inicio Rápido (Entorno Local)

```bash
# 1. Instalar dependencias
pnpm install

# 2. Copiar variables de entorno de ejemplo
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

# 3. Ejecutar API + Web en paralelo
pnpm dev
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:3001` (`GET /api/health`)

## Scripts Principales

- `pnpm dev` — Compila `@actio/shared` y levanta `api` y `web` en paralelo.
- `pnpm build` — Compila `shared`, `api` y `web`.
- `pnpm typecheck` — Verifica tipos TypeScript en todo el monorepo.
- `pnpm lint` — Ejecuta ESLint en todo el monorepo.
- `pnpm format` / `pnpm format:check` — Formatea o verifica formato con Prettier.

## Flujo de Ramas (Git Local)

- `main`: versión estable verificada.
- `feature/<modulo>`: desarrollo incremental por módulo (ej. `feature/modulo-1-maestros`).
