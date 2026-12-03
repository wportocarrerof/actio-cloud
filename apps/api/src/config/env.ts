import { z } from 'zod';

const optionalBooleanEnv = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return val;
}, z.boolean().optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().positive().default(3001),
    TRUST_PROXY: z
      .preprocess((val) => {
        if (typeof val === 'boolean') return val;
        if (typeof val === 'string') return val === 'true' || val === '1';
        return false;
      }, z.boolean())
      .default(false),
    CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
    ALLOW_DEV_ACTOR_HEADER: optionalBooleanEnv,
    ALLOW_DEV_LAN_CORS: optionalBooleanEnv,
    DATABASE_URL: z
      .string()
      .min(1, 'DATABASE_URL es obligatoria en apps/api/.env')
      .regex(/^postgres(ql)?:\/\//i, 'DATABASE_URL debe iniciar con postgresql:// o postgres://'),
    STORAGE_DRIVER: z.enum(['LOCAL', 'S3', 'GCS']).optional(),
    STORAGE_LOCAL_DIR: z.string().trim().min(1).optional(),
    GCS_BUCKET_NAME: z.string().trim().min(1).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER === 'GCS' && !env.GCS_BUCKET_NAME) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['GCS_BUCKET_NAME'],
        message: 'Cuando STORAGE_DRIVER=GCS, GCS_BUCKET_NAME es obligatoria.',
      });
    }

    if (env.NODE_ENV === 'production') {
      if (env.ALLOW_DEV_ACTOR_HEADER === true) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ALLOW_DEV_ACTOR_HEADER'],
          message: 'ALLOW_DEV_ACTOR_HEADER no puede habilitarse en producción.',
        });
      }

      const origins = env.CORS_ORIGIN.split(',')
        .map((v) => v.trim())
        .filter(Boolean);

      if (origins.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGIN'],
          message:
            'En producción, CORS_ORIGIN debe especificar orígenes https:// válidos (sin localhost).',
        });
        return;
      }

      for (const origin of origins) {
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(origin);
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CORS_ORIGIN'],
            message: `CORS_ORIGIN contiene un origen inválido: "${origin}".`,
          });
          continue;
        }

        if (parsedUrl.origin !== origin) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CORS_ORIGIN'],
            message: `CORS_ORIGIN no debe incluir barra final ni rutas: use "${parsedUrl.origin}".`,
          });
          continue;
        }

        const isLocalhost =
          parsedUrl.hostname.toLowerCase() === 'localhost' || parsedUrl.hostname === '127.0.0.1';
        if (parsedUrl.protocol !== 'https:' || isLocalhost) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CORS_ORIGIN'],
            message:
              'En producción, CORS_ORIGIN debe especificar orígenes https:// válidos (sin localhost).',
          });
        }
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return envSchema.parse(source);
}
