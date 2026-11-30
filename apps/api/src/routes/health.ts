import type { HealthResponse } from '@actio/shared';
import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { checkDatabaseConnection } from '../lib/prisma.js';

export async function healthRoutes(app: FastifyInstance, options: { env: Env }): Promise<void> {
  const isProd = options.env.NODE_ENV === 'production';

  app.get('/api/health', async (_request, reply): Promise<HealthResponse> => {
    const database = await checkDatabaseConnection(!isProd);
    const isHealthy = database.status === 'connected';

    const payload: HealthResponse = {
      status: isHealthy ? 'ok' : 'degraded',
      service: 'actio-api',
      ...(!isProd ? { environment: options.env.NODE_ENV } : {}),
      timestamp: new Date().toISOString(),
      database,
    };

    reply.code(isHealthy ? 200 : 503);
    return payload;
  });
}
