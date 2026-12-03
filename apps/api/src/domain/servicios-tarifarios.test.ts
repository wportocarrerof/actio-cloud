import { describe, expect, it } from 'vitest';
import {
  calcularEstadoVigenciaTarifa,
  calcularPrecioReferencialVenta,
  createServicioSchema,
  createTarifarioServicioSchema,
  normalizeCodigoMaestro,
} from './servicios-tarifarios.js';

const SERVICIO_UUID = '88888888-8888-4888-8888-888888888888';

describe('Dominio Submódulo 1.4 — Servicios y Tarifario Único de Venta', () => {
  it('normaliza códigos maestros a mayúsculas y guiones', () => {
    expect(normalizeCodigoMaestro('  tar reg pkp  ')).toBe('TAR-REG-PKP');
  });

  it('calcula el estado de vigencia de una tarifa (PROGRAMADA, VIGENTE, VENCIDA)', () => {
    const ref = new Date('2026-06-15T12:00:00Z');
    expect(calcularEstadoVigenciaTarifa(new Date('2026-07-01'), null, ref)).toBe('PROGRAMADA');
    expect(
      calcularEstadoVigenciaTarifa(new Date('2026-01-01'), new Date('2026-12-31'), ref),
    ).toBe('VIGENTE');
    expect(
      calcularEstadoVigenciaTarifa(new Date('2026-01-01'), new Date('2026-05-31'), ref),
    ).toBe('VENCIDA');
  });

  it('calcula el precio referencial de venta con markup y redondeo controlado', () => {
    expect(calcularPrecioReferencialVenta(65, 125)).toBe(81.25);
    expect(calcularPrecioReferencialVenta(140, 125)).toBe(175);
    expect(() => calcularPrecioReferencialVenta(-1, 125)).toThrow();
  });

  it('valida creación de Servicio normalizando código y defaults', () => {
    const parsed = createServicioSchema.parse({
      codigo: 'serv vip',
      nombreServicio: 'Traslado Ejecutivo VIP',
      categoria: 'FLOTA',
      unidadMedida: 'DIA',
      vinculoUnidad: 'OBLIGATORIA',
      requiereKm: true,
      aplicaModalidad: true,
      esTercerizable: true,
    });
    expect(parsed.codigo).toBe('SERV-VIP');
    expect(parsed.activo).toBe(true);
  });

  it('permite crear tarifa no-flota (alimentación/implementos) sin tipoUnidad ni modalidad', () => {
    const parsed = createTarifarioServicioSchema.parse({
      codigo: 'imp bot 02',
      idServicio: SERVICIO_UUID,
      descripcion: 'Botiquín MTC Completo',
      unidadCobro: 'UNIDAD',
      moneda: 'USD',
      tarifaBase: '25.00',
      monedaCosto: 'PEN',
      costoReferencial: '65.50',
      margenMarkupPct: '125',
      vigenteDesde: '2026-01-01',
    });
    expect(parsed.codigo).toBe('IMP-BOT-02');
    expect(parsed.moneda).toBe('USD');
    expect(parsed.monedaCosto).toBe('PEN');
    expect(parsed.costoReferencial).toBe(65.5);
    expect(parsed.margenMarkupPct).toBe(125);
    expect(parsed.tipoUnidad).toBeUndefined();
  });

  it('permite crear tarifa simplificada con proveedor y costo sin requerir monedaCosto ni vigenteDesde', () => {
    const parsed = createTarifarioServicioSchema.parse({
      idServicio: SERVICIO_UUID,
      idProveedor: '22222222-2222-4222-8222-222222222222',
      descripcion: 'Extintor 6 kg',
      unidadCobro: 'UNIDAD',
      moneda: 'PEN',
      tarifaBase: 137.5,
      costoReferencial: 110,
    });
    expect(parsed.idProveedor).toBe('22222222-2222-4222-8222-222222222222');
    expect(parsed.costoReferencial).toBe(110);
    expect(parsed.monedaCosto).toBeUndefined();
    expect(parsed.vigenteDesde).toBeUndefined();
  });

  it('rechaza tarifa cuya fecha fin es anterior a fecha inicio', () => {
    const res = createTarifarioServicioSchema.safeParse({
      codigo: 'TAR-01',
      idServicio: SERVICIO_UUID,
      descripcion: 'Alquiler SUV Spot',
      tipoUnidad: 'SUV',
      modalidadServicio: 'SPOT',
      modalidadOperativa: 'MAQUINA_SECA',
      unidadCobro: 'DIARIO',
      ciudadRuta: 'Arequipa',
      moneda: 'USD',
      tarifaBase: 140,
      vigenteDesde: '2026-06-01',
      vigenteHasta: '2026-05-01',
    });
    expect(res.success).toBe(false);
  });
});
