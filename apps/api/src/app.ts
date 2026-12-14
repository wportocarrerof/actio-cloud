import { DOCUMENTO_ADJUNTO_MAX_BYTES } from '@actio/shared';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadEnv, type Env } from './config/env.js';
import { registerErrorHandler } from './lib/errors.js';
import { rawPrisma } from './lib/prisma.js';
import { createStorageAdapter, type StorageAdapter } from './lib/storage.js';
import { archivosRoutes } from './routes/archivos.js';
import { clientesRoutes } from './routes/clientes.js';
import { cotizacionesRoutes } from './routes/cotizaciones.js';
import { empresaRoutes } from './routes/empresa.js';
import { flotaRoutes } from './routes/flota.js';
import { healthRoutes } from './routes/health.js';
import { proveedoresRoutes } from './routes/proveedores.js';
import { serviciosRoutes } from './routes/servicios.js';
import { tarifariosRoutes } from './routes/tarifarios.js';
import { ubigeosRoutes } from './routes/ubigeos.js';
import { valorizacionesRoutes } from './routes/valorizaciones.js';

export interface BuildAppOptions {
  env?: Env;
  logger?: boolean;
  storage?: StorageAdapter;
}

const MAX_JSON_BODY_BYTES = 64 * 1024; // 64 KiB suficiente para DTOs de maestros
const MAX_MULTIPART_FILE_BYTES = DOCUMENTO_ADJUNTO_MAX_BYTES + 1024 * 1024; // 11 MiB (permite que dominio responda 400 claro si excede 8/10 MB)

const DEV_LOCALHOST_ORIGIN_REGEX = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const IPV4_OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const DEV_LAN_ORIGIN_REGEX = new RegExp(
  `^http://(?:192\\.168\\.${IPV4_OCTET}\\.${IPV4_OCTET}|10\\.${IPV4_OCTET}\\.${IPV4_OCTET}\\.${IPV4_OCTET}|172\\.(?:1[6-9]|2\\d|3[01])\\.${IPV4_OCTET}\\.${IPV4_OCTET})(?::\\d+)?$`,
);

function buildCorsOrigin(env: Env) {
  const allowedList = env.CORS_ORIGIN.split(',')
    .map((v) => v.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const allowedSet = new Set(allowedList);

  if (env.NODE_ENV !== 'development') {
    return allowedList.length === 1 ? allowedList[0] : allowedList;
  }

  return (origin: string | undefined, callback: (err: Error | null, allow: boolean) => void) => {
    if (
      !origin ||
      allowedSet.has(origin) ||
      DEV_LOCALHOST_ORIGIN_REGEX.test(origin) ||
      (env.ALLOW_DEV_LAN_CORS === true && DEV_LAN_ORIGIN_REGEX.test(origin))
    ) {
      callback(null, true);
      return;
    }
    callback(null, false);
  };
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const env = options.env ?? loadEnv();
  const storage = options.storage ?? createStorageAdapter(env);
  const app = Fastify({
    logger: options.logger ?? env.NODE_ENV !== 'test',
    bodyLimit: MAX_JSON_BODY_BYTES,
    trustProxy: env.TRUST_PROXY,
    connectionTimeout: 10_000,
    keepAliveTimeout: 72_000,
    requestTimeout: 30_000,
  });

  registerErrorHandler(app);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  });

  await app.register(rateLimit, {
    max: env.NODE_ENV === 'test' ? 1000 : 180,
    timeWindow: '1 minute',
  });

  await app.register(cors, {
    origin: buildCorsOrigin(env),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  await app.register(multipart, {
    limits: {
      files: 2,
      fields: 15,
      fieldSize: 16 * 1024,
      fileSize: MAX_MULTIPART_FILE_BYTES,
    },
  });

  await app.register(healthRoutes, { env });
  await app.register(archivosRoutes, { storage });
  await app.register(ubigeosRoutes);
  await app.register(clientesRoutes, { env });
  await app.register(proveedoresRoutes, { env });
  await app.register(flotaRoutes, { env, storage });
  await app.register(serviciosRoutes, { env });
  await app.register(tarifariosRoutes, { env });
  await app.register(cotizacionesRoutes, { env });
  await app.register(valorizacionesRoutes, { env });
  await app.register(empresaRoutes, { env });

  app.addHook('onClose', async () => {
    await rawPrisma.$disconnect();
  });

  return app;
}
