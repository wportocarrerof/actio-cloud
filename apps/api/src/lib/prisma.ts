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
  'ProveedorServicio',
  'Unidad',
  'UnidadDocumento',
  'UnidadFoto',
  'Archivo',
  'Servicio',
  'TarifarioServicio',
  'TarifarioCorrectivo',
  'Cotizacion',
  'CotizacionItem',
  'Valorizacion',
  'ValorizacionItem',
  'EmpresaConfiguracion',
  'CuentaBancariaEmpresa',
]);

const READ_OPERATIONS = new Set<string>([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
]);

/**
 * Índices únicos parciales (`WHERE eliminado_en IS NULL`) mantenidos por migraciones SQL.
 * Verificados por tests automatizados para evitar que un diff de Prisma los elimine.
 */
export const REQUIRED_PARTIAL_UNIQUE_INDEXES = [
  'uq_usuarios_email_activo',
  'uq_clientes_ruc_dni_activo',
  'uq_clientes_codigo_prefijo_activo',
  'uq_operaciones_cliente_nombre_activo',
  'uq_proveedores_doc_proveedor_activo',
  'uq_cuentas_bancarias_prov_numero_activo',
  'uq_proveedor_servicios_par_activo',
  'uq_unidades_placa_activo',
  'uq_servicios_codigo_activo',
  'uq_servicios_nombre_servicio_activo',
  'uq_tarifario_servicios_codigo_activo',
  'uq_tarifario_correctivos_codigo_activo',
  'uq_cotizaciones_codigo_cotizacion_activo',
  'uq_valorizaciones_codigo_valorizacion_activo',
  'uq_empresa_configuracion_unica_activa',
  'uq_cuentas_bancarias_empresa_numero_activo',
  'uq_archivos_storage_key_activo',
  'uq_unidad_fotos_portada_activa',
] as const;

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
 * Escapa comodines de SQL LIKE/ILIKE (`\`, `%`, `_`) para búsquedas literales con `contains`.
 */
export function escapeLikeQuery(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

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
 * Verifica conectividad real con PostgreSQL y devuelve estado y latencia.
 * En producción (`exposeDbName = false`) evita exponer el nombre interno de la BD.
 */
export async function checkDatabaseConnection(exposeDbName = true): Promise<DatabaseHealth> {
  const startedAt = performance.now();
  try {
    if (exposeDbName) {
      const rows = await rawPrisma.$queryRaw<Array<{ db: string }>>`SELECT current_database() AS db`;
      const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
      const dbName = rows[0]?.db;
      return {
        status: 'connected',
        ...(dbName ? { name: dbName } : {}),
        latencyMs,
      };
    }

    await rawPrisma.$queryRaw`SELECT 1`;
    const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
    return {
      status: 'connected',
      latencyMs,
    };
  } catch {
    return {
      status: 'disconnected',
    };
  }
}
