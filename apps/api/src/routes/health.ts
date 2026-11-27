import type { HealthResponse } from '@actio/shared';
import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';

export async function healthRoutes(app: FastifyInstance, options: { env: Env }): Promise<void> {
  app.get('/api/health', async (): Promise<HealthResponse> => {
    return {
      status: 'ok',
      service: 'actio-api',
      environment: options.env.NODE_ENV,
      timestamp: new Date().toISOString(),
    };
  });
}
