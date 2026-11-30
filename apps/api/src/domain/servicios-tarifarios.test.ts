import { describe, expect, it } from 'vitest';
import {
  calcularEstadoVigenciaTarifa,
  calcularPrecioReferencialVenta,
  createServicioSchema,
  createTarifarioCorrectivoSchema,
  createTarifarioServicioSchema,
  normalizeCodigoMaestro,
} from './servicios-tarifarios.js';

describe('Dominio Submódulo 1.4 — Servicios y Tarifarios', () => {
  it('normaliza códigos maestros a mayúsculas y guiones', () => {
    expect(normalizeCodigoMaestro('  tar reg pkp  ')).toBe('TAR-REG-PKP');
  });

  it('calcula el estado de vigencia de una tarifa (PROGRAMADA, VIGENTE, VENCIDA)', () => {
    const ref = new Date('2026-06-15T12:00:00Z');
    expect(
      calcularEstadoVigenciaTarifa(new Date('2026-07-01'), null, ref),
    ).toBe('PROGRAMADA');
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

  it('rechaza tarifa de servicio cuya fecha fin es anterior a fecha inicio', () => {
    const res = createTarifarioServicioSchema.safeParse({
      codigo: 'TAR-01',
      tipoUnidad: 'Camioneta Pickup',
      modalidadServicio: 'REGULAR',
      modalidadOperativa: 'MAQUINA_SECA',
      unidadCobro: 'MENSUAL',
      ciudadRuta: 'Arequipa',
      moneda: 'USD',
      tarifaBase: 2200,
      vigenteDesde: '2026-06-01',
      vigenteHasta: '2026-05-01',
    });
    expect(res.success).toBe(false);
  });

  it('valida ítem de tarifario correctivo con markup decimal y moneda', () => {
    const parsed = createTarifarioCorrectivoSchema.parse({
      codigo: 'imp bot 02',
      categoria: 'IMPLEMENTO',
      descripcion: 'Botiquín MTC Completo',
      monedaCosto: 'PEN',
      costoReferencial: '65.50',
      margenMarkupPct: '125',
    });
    expect(parsed.codigo).toBe('IMP-BOT-02');
    expect(parsed.costoReferencial).toBe(65.5);
    expect(parsed.margenMarkupPct).toBe(125);
  });
});
