import { describe, expect, it } from 'vitest';
import {
  buildDefaultCondicionesValorizacion,
  calcularDiasPeriodo,
  calcularRequisitosPendientes,
  calcularTotalLineaValorizacion,
  createValorizacionItemSchema,
  createValorizacionSchema,
  esTransicionEstadoValorizacionValida,
  mapModalidadCotizacionATipoValorizacion,
  normalizeCodigoValorizacion,
} from './valorizaciones.js';

describe('dominio — Valorizaciones a Clientes (Módulo 4.1)', () => {
  it('calcula días inclusivos del periodo correctamente', () => {
    expect(calcularDiasPeriodo('2026-05-22', '2026-05-23')).toBe(2);
    expect(calcularDiasPeriodo('2026-02-01', '2026-02-01')).toBe(1);
    expect(calcularDiasPeriodo('2026-04-01', '2026-04-30')).toBe(30);
    expect(calcularDiasPeriodo('2026-05-25', '2026-05-20')).toBeNull();
    expect(calcularDiasPeriodo(null, '2026-05-20')).toBeNull();
  });

  it('calcula el total de línea y respeta el flag esCobrado (retén sin cobro)', () => {
    expect(
      calcularTotalLineaValorizacion({
        cantidad: 1,
        precioUnit: 138,
        adicional: 9,
        esCobrado: true,
      }),
    ).toBe(147);

    expect(
      calcularTotalLineaValorizacion({
        cantidad: 2,
        precioUnit: 485,
        adicional: 489.4,
        esCobrado: true,
      }),
    ).toBe(1459.4);

    // Unidad retén asumida por ACTIO no suma al total
    expect(
      calcularTotalLineaValorizacion({
        cantidad: 5,
        precioUnit: 200,
        adicional: 50,
        esCobrado: false,
      }),
    ).toBe(0);
  });

  it('valida transiciones de estado del flujo controlado', () => {
    expect(esTransicionEstadoValorizacionValida('BORR', 'ENV')).toBe(true);
    expect(esTransicionEstadoValorizacionValida('BORR', 'POSP')).toBe(true);
    expect(esTransicionEstadoValorizacionValida('BORR', 'LISTA')).toBe(false);
    expect(esTransicionEstadoValorizacionValida('ENV', 'OBS')).toBe(true);
    expect(esTransicionEstadoValorizacionValida('OBS', 'ENV')).toBe(true);
    expect(esTransicionEstadoValorizacionValida('ENV', 'APROB')).toBe(true);
    expect(esTransicionEstadoValorizacionValida('APROB', 'LISTA')).toBe(true);
    expect(esTransicionEstadoValorizacionValida('LISTA', 'BORR')).toBe(false);
    expect(esTransicionEstadoValorizacionValida('POSP', 'BORR')).toBe(true);
  });

  it('calcula requisitos documentales pendientes según la configuración de la sede', () => {
    const operacionExigente = {
      requiereOc: true,
      requiereHes: true,
      requiereOs: false,
      requiereFirmaVal: true,
    };

    expect(
      calcularRequisitosPendientes(operacionExigente, {
        numOc: null,
        numHes: '',
        numOs: null,
        firma: null,
      }),
    ).toEqual(['OC', 'HES', 'Firma']);

    expect(
      calcularRequisitosPendientes(operacionExigente, {
        numOc: 'OC-2026-01',
        numHes: 'HES-99',
        numOs: null,
        firma: 'Conformidad firmada',
      }),
    ).toEqual([]);

    expect(
      calcularRequisitosPendientes(null, {
        numOc: null,
        numHes: null,
        numOs: null,
        firma: null,
      }),
    ).toEqual([]);
  });

  it('normaliza códigos, mapea modalidad a tipo y genera condiciones por defecto', () => {
    expect(normalizeCodigoValorizacion(' 2026 val01 g4s ')).toBe('2026-VAL01-G4S');
    expect(mapModalidadCotizacionATipoValorizacion('REGULAR')).toBe('REG');
    expect(mapModalidadCotizacionATipoValorizacion('SPOT')).toBe('SPOT');
    expect(mapModalidadCotizacionATipoValorizacion('IMPLEMENTACION')).toBe('CORR');
    expect(mapModalidadCotizacionATipoValorizacion('CORRECTIVO')).toBe('CORR');

    const condUsd = buildDefaultCondicionesValorizacion('USD', 15);
    expect(condUsd).toContain('DÓLARES AMERICANOS (USD)');
    expect(condUsd).toContain('Crédito 15 días');
    expect(condUsd).toContain('24 h');
  });

  it('rechaza periodos invertidos y montos negativos en los schemas Zod', () => {
    const resPeriodo = createValorizacionSchema.safeParse({
      idCliente: '11111111-1111-4111-8111-111111111111',
      fechaEmision: '2026-05-25',
      periodoInicio: '2026-05-25',
      periodoFin: '2026-05-20',
      tipoValorizacion: 'SPOT',
      moneda: 'PEN',
    });
    expect(resPeriodo.success).toBe(false);

    const resItem = createValorizacionItemSchema.safeParse({
      tipoConcepto: 'SPOT',
      descripcion: 'Alquiler Hilux 4x4',
      cantidad: 2,
      precioUnit: -100,
    });
    expect(resItem.success).toBe(false);
  });
});
