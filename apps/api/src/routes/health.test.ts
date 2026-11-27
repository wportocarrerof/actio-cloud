import type { HealthResponse } from '@actio/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { Env } from '../config/env.js';
import * as prismaLib from '../lib/prisma.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 3001,
  CORS_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://postgres:test@localhost:5432/actio_dev?schema=public',
};

describe('GET /api/health', () => {
  it('responde 200 ok cuando PostgreSQL está conectado', async () => {
    vi.spyOn(prismaLib, 'checkDatabaseConnection').mockResolvedValue({
      status: 'connected',
      name: 'actio_dev',
      latencyMs: 3.5,
    });
    vi.spyOn(prismaLib.rawPrisma, '$disconnect').mockResolvedValue();

    const app = await buildApp({ env: testEnv, logger: false });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    await app.close();

    expect(res.statusCode).toBe(200);
    const body = res.json<HealthResponse>();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('actio-api');
    expect(body.database).toEqual({
      status: 'connected',
      name: 'actio_dev',
      latencyMs: 3.5,
    });
  });

  it('responde 503 degraded cuando PostgreSQL no está disponible', async () => {
    vi.spyOn(prismaLib, 'checkDatabaseConnection').mockResolvedValue({
      status: 'disconnected',
    });
    vi.spyOn(prismaLib.rawPrisma, '$disconnect').mockResolvedValue();

    const app = await buildApp({ env: testEnv, logger: false });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    await app.close();

    expect(res.statusCode).toBe(503);
    const body = res.json<HealthResponse>();
    expect(body.status).toBe('degraded');
    expect(body.database.status).toBe('disconnected');
  });
});
