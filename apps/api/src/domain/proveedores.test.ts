import { describe, expect, it } from 'vitest';
import {
  createCuentaBancariaSchema,
  createProveedorSchema,
  createProveedorServicioSchema,
  listProveedoresQuerySchema,
} from './proveedores.js';

describe('domain/proveedores — validaciones Zod', () => {
  it('valida proveedor con RUC de 11 dígitos, ubicación obligatoria y normaliza opcionales vacíos', () => {
    const parsed = createProveedorSchema.parse({
      nomProveedor: '  RENTA CAR DEL SUR S.A.C.  ',
      docProveedor: ' 20558123456 ',
      dirProveedor: '   ',
      emailProveedor: '  OPERACIONES@RENTACARSUR.PE ',
      ubigeoDistInei: '040104',
    });

    expect(parsed.nomProveedor).toBe('RENTA CAR DEL SUR S.A.C.');
    expect(parsed.docProveedor).toBe('20558123456');
    expect(parsed.dirProveedor).toBeNull();
    expect(parsed.emailProveedor).toBe('operaciones@rentacarsur.pe');
    expect(parsed.ubigeoDistInei).toBe('040104');
    expect(parsed.activo).toBe(true);
  });

  it('rechaza proveedor sin ubicación o con RUC/DNI inválido', () => {
    const sinUbigeo = createProveedorSchema.safeParse({
      nomProveedor: 'Proveedor Test',
      docProveedor: '20558123456',
    });
    expect(sinUbigeo.success).toBe(false);

    const malDoc = createProveedorSchema.safeParse({
      nomProveedor: 'Proveedor Test',
      docProveedor: '12345',
      ubigeoDistInei: '040101',
    });
    expect(malDoc.success).toBe(false);
  });

  it('exige moneda PEN cuando tipoCuenta es DETRACCION_BN', () => {
    const bad = createCuentaBancariaSchema.safeParse({
      banco: 'Banco de la Nación',
      tipoCuenta: 'DETRACCION_BN',
      moneda: 'USD',
      numeroCuenta: '00-101-998877',
    });
    expect(bad.success).toBe(false);

    const ok = createCuentaBancariaSchema.parse({
      banco: 'Banco de la Nación',
      tipoCuenta: 'DETRACCION_BN',
      moneda: 'PEN',
      numeroCuenta: '00-101-998877',
    });
    expect(ok.moneda).toBe('PEN');
  });

  it('aplica límites por defecto en listProveedoresQuerySchema', () => {
    const parsed = listProveedoresQuerySchema.parse({});
    expect(parsed.limit).toBe(50);
    expect(parsed.offset).toBe(0);
    expect(parsed.activo).toBeUndefined();
  });

  it('exige descripcionTarifa y moneda cuando se especifica costoReferencial en proveedor_servicios', () => {
    const sinDescripcion = createProveedorServicioSchema.safeParse({
      idServicio: '11111111-1111-4111-8111-111111111111',
      moneda: 'USD',
      costoReferencial: 95.5,
    });
    expect(sinDescripcion.success).toBe(false);

    const sinMoneda = createProveedorServicioSchema.safeParse({
      idServicio: '11111111-1111-4111-8111-111111111111',
      descripcionTarifa: 'Alquiler diario sedán',
      costoReferencial: 95.5,
    });
    expect(sinMoneda.success).toBe(false);

    const conMoneda = createProveedorServicioSchema.parse({
      idServicio: '11111111-1111-4111-8111-111111111111',
      descripcionTarifa: '  Alquiler diario sedán  ',
      moneda: 'USD',
      costoReferencial: '95.50',
      unidadMedida: 'DIA',
    });
    expect(conMoneda.descripcionTarifa).toBe('Alquiler diario sedán');
    expect(conMoneda.moneda).toBe('USD');
    expect(conMoneda.costoReferencial).toBe(95.5);
  });
});
