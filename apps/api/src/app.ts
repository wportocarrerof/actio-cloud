import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadEnv, type Env } from './config/env.js';
import { rawPrisma } from './lib/prisma.js';
import { healthRoutes } from './routes/health.js';

export interface BuildAppOptions {
  env?: Env;
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const env = options.env ?? loadEnv();
  const app = Fastify({
    logger: options.logger ?? env.NODE_ENV !== 'test',
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
  });

  await app.register(healthRoutes, { env });

  app.addHook('onClose', async () => {
    await rawPrisma.$disconnect();
  });

  return app;
}
