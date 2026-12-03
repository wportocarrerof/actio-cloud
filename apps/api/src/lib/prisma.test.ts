import 'dotenv/config';
import { afterAll, describe, expect, it } from 'vitest';
import {
  buildSoftDeleteData,
  escapeLikeQuery,
  prisma,
  rawPrisma,
  REQUIRED_PARTIAL_UNIQUE_INDEXES,
  SOFT_DELETE_MODELS,
} from './prisma.js';

describe('prisma — auditoría y soft delete', () => {
  afterAll(async () => {
    await rawPrisma.$disconnect();
  });

  it('incluye todos los modelos auditables y excluye Ubigeo', () => {
    expect(SOFT_DELETE_MODELS.has('Ubigeo')).toBe(false);
    expect(SOFT_DELETE_MODELS.has('Cliente')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Proveedor')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('CuentaBancariaProveedor')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('ProveedorServicio')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Unidad')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('UnidadDocumento')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('UnidadFoto')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Archivo')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Servicio')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('TarifarioServicio')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Cotizacion')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('CotizacionItem')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Valorizacion')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('EmpresaConfiguracion')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('CuentaBancariaEmpresa')).toBe(true);
    expect(SOFT_DELETE_MODELS.size).toBe(19);
  });

  it('construye payload de borrado lógico con actor y marca activo=false', () => {
    const actorId = '11111111-1111-1111-1111-111111111111';
    const data = buildSoftDeleteData(actorId);

    expect(data.eliminadoEn).toBeInstanceOf(Date);
    expect(data.idEliminadoPor).toBe(actorId);
    expect(data.idActualizadoPor).toBe(actorId);
    expect(data.activo).toBe(false);
  });

  it('permite omitir el flag activo en tablas transaccionales sin esa columna', () => {
    const data = buildSoftDeleteData(null, false);

    expect(data.eliminadoEn).toBeInstanceOf(Date);
    expect(data.idEliminadoPor).toBeNull();
    expect('activo' in data).toBe(false);
  });

  it('mantiene todos los índices únicos parciales críticos en PostgreSQL', async () => {
    const rows = await rawPrisma.$queryRaw<Array<{ indexname: string }>>`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
    `;
    const existingIndexes = new Set(rows.map((r) => r.indexname));

    for (const indexName of REQUIRED_PARTIAL_UNIQUE_INDEXES) {
      expect(existingIndexes.has(indexName), `Falta el índice parcial ${indexName}`).toBe(true);
    }
  });

  it('mantiene ON DELETE RESTRICT en cuentas_bancarias_proveedor, proveedor_servicios, unidad_documentos y valorizacion_items', async () => {
    const rows = await rawPrisma.$queryRaw<Array<{ conname: string; confdeltype: string }>>`
      SELECT conname, confdeltype::text AS confdeltype
      FROM pg_constraint
      WHERE conname IN (
        'cuentas_bancarias_proveedor_id_proveedor_fkey',
        'proveedor_servicios_id_proveedor_fkey',
        'proveedor_servicios_id_servicio_fkey',
        'unidad_documentos_id_unidad_fkey',
        'tarifario_servicios_id_servicio_fkey',
        'cotizaciones_id_cliente_fkey',
        'cotizacion_items_id_cotizacion_fkey',
        'cotizacion_items_id_unidad_fkey',
        'valorizaciones_id_cotizacion_fkey',
        'valorizacion_items_id_valorizacion_fkey',
        'valorizacion_items_id_cotizacion_item_fkey',
        'valorizacion_items_id_tarifa_servicio_fkey'
      )
    `;

    expect(rows).toHaveLength(12);
    for (const row of rows) {
      expect(row.confdeltype, `${row.conname} debe usar RESTRICT ('r')`).toBe('r');
    }
  });

  it('escapeLikeQuery evita que % y _ actúen como comodines SQL en contains', async () => {
    expect(escapeLikeQuery('100%_test\\x')).toBe('100\\%\\_test\\\\x');
    const matches = await prisma.ubigeo.findMany({
      where: { distrito: { contains: escapeLikeQuery('%'), mode: 'insensitive' } },
      take: 5,
    });
    expect(matches).toHaveLength(0);
  });

  it('filtra registros eliminados lógicamente también en findUnique', async () => {
    const stamp = Date.now();
    const created = await rawPrisma.servicio.create({
      data: {
        codigo: `TEST_SD_${stamp}`,
        nombreServicio: `TEST_SOFT_DELETE_${stamp}`,
        eliminadoEn: new Date(),
        activo: false,
      },
      select: { idServicio: true },
    });

    try {
      const viaExtended = await prisma.servicio.findUnique({
        where: { idServicio: created.idServicio },
        select: { idServicio: true },
      });
      const viaRaw = await rawPrisma.servicio.findUnique({
        where: { idServicio: created.idServicio },
        select: { idServicio: true },
      });

      expect(viaExtended).toBeNull();
      expect(viaRaw?.idServicio).toBe(created.idServicio);
    } finally {
      await rawPrisma.servicio.delete({ where: { idServicio: created.idServicio } });
    }
  });
});
