import { describe, expect, it } from 'vitest';
import { buildSoftDeleteData, SOFT_DELETE_MODELS } from './prisma.js';

describe('prisma — auditoría y soft delete', () => {
  it('incluye todos los modelos auditables y excluye Ubigeo', () => {
    expect(SOFT_DELETE_MODELS.has('Ubigeo')).toBe(false);
    expect(SOFT_DELETE_MODELS.has('Cliente')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Proveedor')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('CuentaBancariaProveedor')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Unidad')).toBe(true);
    expect(SOFT_DELETE_MODELS.has('Valorizacion')).toBe(true);
    expect(SOFT_DELETE_MODELS.size).toBe(10);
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
});
