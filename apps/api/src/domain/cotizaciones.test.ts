import { describe, expect, it } from 'vitest';
import {
  calcularCostoProveedorItem,
  calcularSubtotalItemCotizacion,
  calcularTotalesCotizacion,
  createCotizacionItemSchema,
  createCotizacionSchema,
  esTransicionEstadoCotizacionValida,
  esVigenciaCotizacionVencida,
  normalizeCodigoCotizacion,
} from './cotizaciones.js';

describe('domain/cotizaciones — reglas de negocio y validaciones', () => {
  it('normaliza códigos de cotización a mayúsculas con guiones', () => {
    expect(normalizeCodigoCotizacion(' 2026 sdla 1305 ')).toBe('2026-SDLA-1305');
  });

  it('calcula subtotal de línea y totales con IGV 18% y margen de proveedor', () => {
    expect(
      calcularSubtotalItemCotizacion({
        cantidadUnidades: 2,
        cantidadPeriodos: 3,
        tarifaPactada: 620.5,
      }),
    ).toBe(3723);

    expect(
      calcularCostoProveedorItem({
        cantidadUnidades: 2,
        cantidadPeriodos: 3,
        tarifaProveedorPactada: 450,
      }),
    ).toBe(2700);

    const totales = calcularTotalesCotizacion({
      moneda: 'PEN',
      items: [
        {
          cantidadUnidades: 1,
          cantidadPeriodos: 1,
          tarifaPactada: 7200,
          tarifaProveedorPactada: 5600,
        },
        {
          cantidadUnidades: 1,
          cantidadPeriodos: 1,
          tarifaPactada: 10060,
          tarifaProveedorPactada: 7900,
        },
      ],
    });

    expect(totales.moneda).toBe('PEN');
    expect(totales.subtotalEstimado).toBe(17260);
    expect(totales.igvEstimado).toBe(3106.8);
    expect(totales.totalEstimado).toBe(20366.8);
    expect(totales.costoProveedorEstimado).toBe(13500);
    expect(totales.margenBrutoEstimado).toBe(3760);
    expect(totales.margenPorcentaje).toBe(21.78);
    expect(totales.itemsConProveedor).toBe(2);
  });

  it('retorna margenPorcentaje null cuando ningún ítem tiene proveedor con tarifa', () => {
    const totales = calcularTotalesCotizacion({
      moneda: 'USD',
      items: [
        {
          cantidadUnidades: 1,
          cantidadPeriodos: 1,
          tarifaPactada: 2200,
          tarifaProveedorPactada: null,
        },
      ],
    });

    expect(totales.subtotalEstimado).toBe(2200);
    expect(totales.igvEstimado).toBe(396);
    expect(totales.totalEstimado).toBe(2596);
    expect(totales.itemsConProveedor).toBe(0);
    expect(totales.margenPorcentaje).toBeNull();
  });

  it('valida transiciones permitidas de la máquina de estados comercial', () => {
    expect(esTransicionEstadoCotizacionValida('BORRADOR', 'ENVIADA')).toBe(true);
    expect(esTransicionEstadoCotizacionValida('BORRADOR', 'APROBADA')).toBe(false);
    expect(esTransicionEstadoCotizacionValida('ENVIADA', 'APROBADA')).toBe(true);
    expect(esTransicionEstadoCotizacionValida('ENVIADA', 'RECHAZADA')).toBe(true);
    expect(esTransicionEstadoCotizacionValida('ENVIADA', 'VENCIDA')).toBe(true);
    expect(esTransicionEstadoCotizacionValida('ENVIADA', 'BORRADOR')).toBe(true);
    expect(esTransicionEstadoCotizacionValida('RECHAZADA', 'BORRADOR')).toBe(true);
    expect(esTransicionEstadoCotizacionValida('VENCIDA', 'BORRADOR')).toBe(true);
    expect(esTransicionEstadoCotizacionValida('APROBADA', 'BORRADOR')).toBe(false);
    expect(esTransicionEstadoCotizacionValida('APROBADA', 'RECHAZADA')).toBe(false);
  });

  it('detecta vigencia vencida solo en cotizaciones abiertas (BORRADOR / ENVIADA)', () => {
    const ref = new Date('2026-11-30T12:00:00Z');
    expect(esVigenciaCotizacionVencida('ENVIADA', new Date('2026-11-29T00:00:00Z'), ref)).toBe(
      true,
    );
    expect(esVigenciaCotizacionVencida('ENVIADA', new Date('2026-11-30T00:00:00Z'), ref)).toBe(
      false,
    );
    expect(esVigenciaCotizacionVencida('APROBADA', new Date('2026-10-01T00:00:00Z'), ref)).toBe(
      false,
    );
    expect(esVigenciaCotizacionVencida('RECHAZADA', new Date('2026-10-01T00:00:00Z'), ref)).toBe(
      false,
    );
  });

  it('rechaza fechaVigencia anterior a fechaEmision en createCotizacionSchema', () => {
    const result = createCotizacionSchema.safeParse({
      idCliente: '11111111-1111-4111-8111-111111111111',
      canalOrigen: 'WHATSAPP',
      modalidadServicio: 'REGULAR',
      modalidadOperativa: 'MAQUINA_SECA',
      moneda: 'PEN',
      fechaEmision: '2026-11-30',
      fechaVigencia: '2026-11-25',
    });

    expect(result.success).toBe(false);
  });

  it('valida parámetros de ítem de cotización con defaults seguros', () => {
    const parsed = createCotizacionItemSchema.parse({
      tipoUnidad: 'Camioneta Pickup',
      descripcion: 'Alquiler mensual Pickup 4x4',
      unidadCobro: 'MENSUAL',
      tarifaPactada: '2200.00',
      kmLibreIncluido: '4500',
      tarifaKmExcedente: '0.45',
    });

    expect(parsed.cantidadUnidades).toBe(1);
    expect(parsed.cantidadPeriodos).toBe(1);
    expect(parsed.tarifaPactada).toBe(2200);
    expect(parsed.kmLibreIncluido).toBe(4500);
    expect(parsed.tarifaKmExcedente).toBe(0.45);
    expect(parsed.esOpcional).toBe(false);
  });

  it('calcula desglose correcto cuando incluyeIgv = true y excluye ítems alternativos (esOpcional)', () => {
    const totales = calcularTotalesCotizacion({
      moneda: 'USD',
      incluyeIgv: true,
      items: [
        {
          cantidadUnidades: 1,
          cantidadPeriodos: 1,
          tarifaPactada: 1180,
          tarifaProveedorPactada: 750,
          esOpcional: false,
        },
        {
          cantidadUnidades: 1,
          cantidadPeriodos: 1,
          tarifaPactada: 3960,
          tarifaProveedorPactada: 2800,
          esOpcional: true,
        },
      ],
    });

    expect(totales.incluyeIgv).toBe(true);
    expect(totales.totalEstimado).toBe(1180);
    expect(totales.subtotalEstimado).toBe(1000);
    expect(totales.igvEstimado).toBe(180);
    expect(totales.costoProveedorEstimado).toBe(750);
    expect(totales.margenBrutoEstimado).toBe(250);
    expect(totales.margenPorcentaje).toBe(25);
    expect(totales.itemsConProveedor).toBe(1);
  });

  it('permite modalidadOperativa null en IMPLEMENTACION/SPOT y la exige en REGULAR', () => {
    const regularSinOp = createCotizacionSchema.safeParse({
      idCliente: '11111111-1111-4111-8111-111111111111',
      canalOrigen: 'CORREO',
      modalidadServicio: 'REGULAR',
      modalidadOperativa: null,
      moneda: 'USD',
      fechaEmision: '2026-12-01',
    });
    expect(regularSinOp.success).toBe(false);

    const implSinOp = createCotizacionSchema.safeParse({
      idCliente: '11111111-1111-4111-8111-111111111111',
      canalOrigen: 'CORREO',
      modalidadServicio: 'IMPLEMENTACION',
      modalidadOperativa: null,
      moneda: 'USD',
      incluyeIgv: false,
      fechaEmision: '2026-12-01',
    });
    expect(implSinOp.success).toBe(true);

    const spotTraslado = createCotizacionSchema.safeParse({
      idCliente: '11111111-1111-4111-8111-111111111111',
      canalOrigen: 'CORREO',
      modalidadServicio: 'SPOT',
      modalidadOperativa: null,
      moneda: 'PEN',
      fechaEmision: '2026-12-01',
    });
    expect(spotTraslado.success).toBe(true);
  });

  it('acepta ítems de implementación sin tipoUnidad y con unidadCobro SERVICIO/UNIDAD', () => {
    const parsed = createCotizacionItemSchema.parse({
      tipoUnidad: '',
      descripcion: 'Equipo e instalación de radio móvil digital Motorola APX 2500',
      unidadCobro: 'SERVICIO',
      tarifaPactada: 4870,
      esOpcional: true,
    });

    expect(parsed.tipoUnidad).toBeNull();
    expect(parsed.unidadCobro).toBe('SERVICIO');
    expect(parsed.esOpcional).toBe(true);
  });

  it('acepta condicionesPago extensas con saltos de línea hasta 10000 caracteres', () => {
    const textoExtenso = `${'• Condición comercial de ejemplo.\n'.repeat(120)}Fin.`;
    expect(textoExtenso.length).toBeGreaterThan(1500);

    const ok = createCotizacionSchema.safeParse({
      idCliente: '11111111-1111-4111-8111-111111111111',
      canalOrigen: 'WHATSAPP',
      modalidadServicio: 'IMPLEMENTACION',
      moneda: 'USD',
      fechaEmision: '2026-12-01',
      condicionesPago: textoExtenso,
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.condicionesPago).toBe(textoExtenso);
    }

    const excedido = createCotizacionSchema.safeParse({
      idCliente: '11111111-1111-4111-8111-111111111111',
      canalOrigen: 'WHATSAPP',
      modalidadServicio: 'IMPLEMENTACION',
      moneda: 'USD',
      fechaEmision: '2026-12-01',
      condicionesPago: 'a'.repeat(10001),
    });
    expect(excedido.success).toBe(false);
  });
});
