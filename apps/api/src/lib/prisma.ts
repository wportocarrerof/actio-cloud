import type { DatabaseHealth } from '@actio/shared';
import { PrismaClient } from '@prisma/client';

/**
 * Modelos con columnas estándar de auditoría y eliminación lógica (`eliminado_en`).
 * Se excluye explícitamente `Ubigeo` por ser un catálogo oficial de referencia.
 */
export const SOFT_DELETE_MODELS = new Set<string>([
  'Usuario',
  'Cliente',
  'OperacionCliente',
  'ContactoCliente',
  'Proveedor',
  'CuentaBancariaProveedor',
  'Unidad',
  'Servicio',
  'Valorizacion',
  'ValorizacionItem',
]);

const READ_OPERATIONS = new Set<string>([
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
]);

export const rawPrisma = new PrismaClient();

/**
 * Cliente Prisma extendido con filtro automático de soft delete (`eliminadoEn: null`)
 * en lecturas sobre modelos auditables.
 *
 * Para consultar registros eliminados en auditorías administrativas, usar `rawPrisma`
 * o pasar explícitamente `where: { eliminadoEn: { not: null } }`.
 */
export const prisma = rawPrisma.$extends({
  name: 'actio-soft-delete-filter',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (model && SOFT_DELETE_MODELS.has(model) && READ_OPERATIONS.has(operation)) {
          const typedArgs = (args ?? {}) as { where?: Record<string, unknown> };
          const where = typedArgs.where ?? {};
          if (!('eliminadoEn' in where)) {
            typedArgs.where = { ...where, eliminadoEn: null };
          }
          return query(typedArgs as typeof args);
        }
        return query(args);
      },
    },
  },
});

export type ActioPrismaClient = typeof prisma;

/**
 * Genera el payload estándar para borrado lógico (soft delete) con trazabilidad de usuario.
 */
export function buildSoftDeleteData(actorId?: string | null, markInactive = true) {
  const now = new Date();
  return {
    eliminadoEn: now,
    idEliminadoPor: actorId ?? null,
    idActualizadoPor: actorId ?? null,
    ...(markInactive ? { activo: false } : {}),
  };
}

/**
 * Verifica conectividad real con PostgreSQL y devuelve el nombre de la BD y latencia.
 */
export async function checkDatabaseConnection(): Promise<DatabaseHealth> {
  const startedAt = performance.now();
  try {
    const rows = await rawPrisma.$queryRaw<Array<{ db: string }>>`SELECT current_database() AS db`;
    const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const dbName = rows[0]?.db;
    return {
      status: 'connected',
      ...(dbName ? { name: dbName } : {}),
      latencyMs,
    };
  } catch {
    return {
      status: 'disconnected',
    };
  }
}
