import { describe, expect, it } from 'vitest';
import {
  calcularMantenimientoPreventivo,
  calcularVigenciaDocumento,
  createUnidadDocumentoSchema,
  createUnidadSchema,
  listUnidadesQuerySchema,
  normalizePlaca,
} from './flota.js';

describe('domain/flota — reglas de dominio y validaciones Zod', () => {
  it('normaliza placas eliminando espacios y convirtiendo a mayúsculas', () => {
    expect(normalizePlaca('  vfa - 707 ')).toBe('VFA-707');
    expect(normalizePlaca(' ckr 296 ')).toBe('CKR296');
  });

  it('calcula mantenimiento preventivo correctamente para OK, PROXIMO y VENCIDO', () => {
    expect(calcularMantenimientoPreventivo(0, 5000)).toEqual({
      kmProximoMantenimiento: 5000,
      kmRestantesMantenimiento: 5000,
      alertaMantenimiento: 'OK',
    });

    expect(calcularMantenimientoPreventivo(42500, 5000)).toEqual({
      kmProximoMantenimiento: 45000,
      kmRestantesMantenimiento: 2500,
      alertaMantenimiento: 'OK',
    });

    expect(calcularMantenimientoPreventivo(44650, 5000)).toEqual({
      kmProximoMantenimiento: 45000,
      kmRestantesMantenimiento: 350,
      alertaMantenimiento: 'PROXIMO',
    });

    expect(calcularMantenimientoPreventivo(45000, 5000)).toEqual({
      kmProximoMantenimiento: 45000,
      kmRestantesMantenimiento: 0,
      alertaMantenimiento: 'VENCIDO',
    });
  });

  it('calcula vigencia documental sin drift de zona horaria (VIGENTE, POR_VENCER, VENCIDO, SIN_VENCIMIENTO)', () => {
    const ref = new Date(Date.UTC(2026, 10, 29, 23, 30, 0));

    expect(calcularVigenciaDocumento(null, ref)).toEqual({
      estadoVigencia: 'SIN_VENCIMIENTO',
      diasParaVencer: null,
    });

    expect(calcularVigenciaDocumento(new Date(Date.UTC(2026, 10, 24)), ref)).toEqual({
      estadoVigencia: 'VENCIDO',
      diasParaVencer: -5,
    });

    expect(calcularVigenciaDocumento(new Date(Date.UTC(2026, 11, 14)), ref)).toEqual({
      estadoVigencia: 'POR_VENCER',
      diasParaVencer: 15,
    });

    expect(calcularVigenciaDocumento(new Date(Date.UTC(2027, 2, 1)), ref)).toEqual({
      estadoVigencia: 'VIGENTE',
      diasParaVencer: 92,
    });
  });

  it('valida unidad propia y rechaza fechaVencimiento anterior a fechaEmision', () => {
    const parsed = createUnidadSchema.parse({
      placa: ' vfa-707 ',
      marca: ' Toyota ',
      modelo: ' Hilux 4x4 ',
      tipoUnidad: ' Camioneta Pickup ',
      combustible: 'DIESEL',
      anio: '2024',
      kilometraje: 42500,
      intervaloMantKm: 5000,
    });

    expect(parsed.placa).toBe('VFA-707');
    expect(parsed.idProveedor).toBeUndefined();
    expect(parsed.anio).toBe(2024);

    const badDoc = createUnidadDocumentoSchema.safeParse({
      tipoDocumento: 'SOAT',
      fechaEmision: '2026-12-01',
      fechaVencimiento: '2026-11-01',
    });
    expect(badDoc.success).toBe(false);
  });

  it('aplica defaults en listUnidadesQuerySchema', () => {
    const parsed = listUnidadesQuerySchema.parse({});
    expect(parsed.origen).toBe('all');
    expect(parsed.estado).toBeUndefined();
    expect(parsed.activo).toBeUndefined();
    expect(parsed.limit).toBe(50);
  });

  it('restringe fotosUrls únicamente a protocolo https://', () => {
    const base = {
      placa: 'VFA-707',
      marca: 'Toyota',
      modelo: 'Hilux',
      tipoUnidad: 'Camioneta',
      combustible: 'DIESEL' as const,
    };

    expect(
      createUnidadSchema.safeParse({ ...base, fotosUrls: ['https://cdn.actioperu.com/img.jpg'] })
        .success,
    ).toBe(true);
    expect(
      createUnidadSchema.safeParse({ ...base, fotosUrls: ['javascript:alert(1)'] }).success,
    ).toBe(false);
    expect(
      createUnidadSchema.safeParse({ ...base, fotosUrls: ['data:text/html;base64,PHNjcmlwdD4='] })
        .success,
    ).toBe(false);
    expect(
      createUnidadSchema.safeParse({ ...base, fotosUrls: ['http://127.0.0.1:3001/logo'] }).success,
    ).toBe(false);
  });
});
