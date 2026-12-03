import { z } from 'zod';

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
      const origins = env.CORS_ORIGIN.split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      const hasInvalidProdOrigin =
        origins.length === 0 ||
        origins.some(
          (origin) =>
            !origin.startsWith('https://') ||
            /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin),
        );
      if (hasInvalidProdOrigin) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGIN'],
          message:
            'En producción, CORS_ORIGIN debe especificar orígenes https:// válidos (sin localhost).',
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return envSchema.parse(source);
}
