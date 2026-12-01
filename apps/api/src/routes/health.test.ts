import type { HealthResponse } from '@actio/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { Env } from '../config/env.js';
import * as prismaLib from '../lib/prisma.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 3001,
  TRUST_PROXY: false,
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
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    const body = res.json<HealthResponse>();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('actio-api');
    expect(body.environment).toBe('test');
    expect(body.database).toEqual({
      status: 'connected',
      name: 'actio_dev',
      latencyMs: 3.5,
    });
  });

  it('oculta nombre de BD y entorno en producción', async () => {
    const spy = vi.spyOn(prismaLib, 'checkDatabaseConnection').mockResolvedValue({
      status: 'connected',
      latencyMs: 2.1,
    });
    vi.spyOn(prismaLib.rawPrisma, '$disconnect').mockResolvedValue();

    const prodEnv: Env = { ...testEnv, NODE_ENV: 'production' };
    const app = await buildApp({ env: prodEnv, logger: false });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith(false);
    const body = res.json<HealthResponse>();
    expect(body.environment).toBeUndefined();
    expect(body.database.name).toBeUndefined();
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
