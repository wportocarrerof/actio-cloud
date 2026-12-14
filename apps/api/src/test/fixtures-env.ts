import type { Env } from '../config/env.js';

/**
 * URI PostgreSQL sintácticamente válida sin contraseña embebida para suites con Prisma
 * mockeado, o fallback seguro cuando `DATABASE_URL` viene de `.env` en tests de integración.
 */
export const MOCK_DATABASE_URL = 'postgresql://test_runner@127.0.0.1:5432/actio_test?schema=public';

export function buildTestEnv(overrides: Partial<Env> = {}): Env {
  return {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 3001,
    TRUST_PROXY: false,
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: process.env.DATABASE_URL ?? MOCK_DATABASE_URL,
    ...overrides,
  };
}
