import { describe, expect, it } from 'vitest';
import {
  calcularExcesoKm,
  calcularFechaLimiteValidacion,
  calcularMontoIncidencia,
  calcularTotalesValorizacion,
  roundMoney,
} from './finanzas.js';

describe('finanzas — reglas de negocio críticas', () => {
  describe('roundMoney', () => {
    it('redondea correctamente casos clásicos de punto flotante binario', () => {
      expect(roundMoney(1.005)).toBe(1.01);
      expect(roundMoney(10.235)).toBe(10.24);
      expect(roundMoney(0.1 + 0.2)).toBe(0.3);
      expect(roundMoney(2200 * 0.18)).toBe(396);
    });

    it('rechaza valores no finitos', () => {
      expect(() => roundMoney(Number.NaN)).toThrow();
      expect(() => roundMoney(Number.POSITIVE_INFINITY)).toThrow();
    });
  });

  describe('calcularTotalesValorizacion', () => {
    it('calcula subtotal, IGV 18% y total excluyendo unidades retén no cobrables', () => {
      const result = calcularTotalesValorizacion({
        moneda: 'USD',
        items: [
          { cantidad: 1, precioUnit: 2200, esCobrado: true },
          { cantidad: 3, precioUnit: 95, esCobrado: false }, // Retén asumido por Actio
          { cantidad: 1, precioUnit: 0, adicional: 150.5, esCobrado: true },
        ],
      });

      expect(result).toEqual({
        moneda: 'USD',
        subtotal: 2350.5,
        igv: 423.09,
        total: 2773.59,
      });
    });

    it('soporta valorizaciones inafectas a IGV (ej. persona natural / NO APLICA)', () => {
      const result = calcularTotalesValorizacion({
        moneda: 'PEN',
        afectoIgv: false,
        items: [{ cantidad: 5, precioUnit: 180, esCobrado: true }],
      });

      expect(result).toEqual({
        moneda: 'PEN',
        subtotal: 900,
        igv: 0,
        total: 900,
      });
    });

    it('rechaza montos negativos', () => {
      expect(() =>
        calcularTotalesValorizacion({
          moneda: 'PEN',
          items: [{ cantidad: 1, precioUnit: -10, esCobrado: true }],
        }),
      ).toThrow();
    });
  });

  describe('calcularExcesoKm', () => {
    it('retorna 0 cuando no supera el kilometraje libre contratado', () => {
      expect(
        calcularExcesoKm({
          kmRecorridos: 3800,
          kmIncluidos: 4000,
          tarifaKmAdicional: 0.45,
        }),
      ).toEqual({ kmExcedentes: 0, montoExceso: 0 });
    });

    it('calcula el monto exacto por kilómetros excedentes', () => {
      expect(
        calcularExcesoKm({
          kmRecorridos: 4650,
          kmIncluidos: 4000,
          tarifaKmAdicional: 0.35,
        }),
      ).toEqual({ kmExcedentes: 650, montoExceso: 227.5 });
    });
  });

  describe('calcularMontoIncidencia', () => {
    it('aplica tipo de cambio y markup comercial (ej. 125%) con redondeo exacto', () => {
      expect(
        calcularMontoIncidencia({
          costoBase: 400,
          tipoCambio: 3.25,
          markupPorcentaje: 125,
        }),
      ).toBe(1625);
    });
  });

  describe('calcularFechaLimiteValidacion', () => {
    it('suma 48 horas por defecto a la fecha de recepción del proveedor', () => {
      const recepcion = new Date('2026-11-27T10:00:00.000Z');
      const limite = calcularFechaLimiteValidacion({ fechaRecepcion: recepcion });
      expect(limite.toISOString()).toBe('2026-11-29T10:00:00.000Z');
    });

    it('permite configurar SLA alternativo (ej. 72 horas)', () => {
      const recepcion = new Date('2026-11-27T10:00:00.000Z');
      const limite = calcularFechaLimiteValidacion({ fechaRecepcion: recepcion, plazoHoras: 72 });
      expect(limite.toISOString()).toBe('2026-11-30T10:00:00.000Z');
    });
  });
});
