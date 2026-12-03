import {
  CANALES_ORIGEN_COTIZACION,
  ESTADOS_COTIZACION,
  MODALIDADES_OPERATIVA,
  MODALIDADES_SERVICIO,
  MONEDAS,
  TRANSICIONES_ESTADO_COTIZACION,
  UNIDADES_COBRO_TARIFA,
  type EstadoCotizacion,
  type Moneda,
} from '@actio/shared';
import { z } from 'zod';
import { uuidSchema } from './clientes.js';
import { IGV_PORCENTAJE, roundMoney } from './finanzas.js';
import { formatDateOnlyIso, parseIsoDateUtc } from './flota.js';

export const CODIGO_COTIZACION_REGEX = /^[A-Z0-9][A-Z0-9-]{2,39}$/;

export function normalizeCodigoCotizacion(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '-');
}

export { formatDateOnlyIso, parseIsoDateUtc };

function optionalNullableText(maxLength: number) {
  return z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        return trimmed.length > 0 ? trimmed : null;
      }
      return val;
    },
    z.string().max(maxLength, `Máximo ${maxLength} caracteres.`).nullable().optional(),
  );
}

const optionalNullableUuid = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
    return val;
  },
  z.string().uuid('Debe ser un UUID válido.').nullable().optional(),
);

const requiredIsoDate = (fieldLabel: string) =>
  z
    .string()
    .trim()
    .refine(
      (s) => parseIsoDateUtc(s) !== null,
      `${fieldLabel} debe tener formato YYYY-MM-DD válido.`,
    );

const optionalNullableIsoDate = (fieldLabel: string) =>
  z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        return trimmed.length > 0 ? trimmed : null;
      }
      return val;
    },
    z
      .string()
      .refine(
        (s) => parseIsoDateUtc(s) !== null,
        `${fieldLabel} debe tener formato YYYY-MM-DD válido.`,
      )
      .nullable()
      .optional(),
  );

function moneySchema(fieldLabel: string, maxDecimals = 2) {
  return z.preprocess(
    (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val.trim()) : val),
    z
      .number({ message: `${fieldLabel} debe ser un número válido.` })
      .finite(`${fieldLabel} debe ser un número finito.`)
      .min(0, `${fieldLabel} no puede ser negativo.`)
      .max(99999999, `${fieldLabel} excede el máximo permitido.`)
      .refine(
        (n) => {
          const factor = 10 ** maxDecimals;
          return Math.abs(n * factor - Math.round(n * factor)) < 1e-6;
        },
        `${fieldLabel} admite como máximo ${maxDecimals} decimales.`,
      ),
  );
}

function optionalNullableMoneySchema(fieldLabel: string, maxDecimals = 2) {
  return z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        return trimmed.length > 0 ? Number(trimmed) : null;
      }
      return val;
    },
    z
      .number({ message: `${fieldLabel} debe ser un número válido.` })
      .finite(`${fieldLabel} debe ser un número finito.`)
      .min(0, `${fieldLabel} no puede ser negativo.`)
      .max(99999999, `${fieldLabel} excede el máximo permitido.`)
      .refine(
        (n) => {
          const factor = 10 ** maxDecimals;
          return Math.abs(n * factor - Math.round(n * factor)) < 1e-6;
        },
        `${fieldLabel} admite como máximo ${maxDecimals} decimales.`,
      )
      .nullable()
      .optional(),
  );
}

const optionalNullableInt = (fieldLabel: string, max: number) =>
  z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        return trimmed.length > 0 ? Number(trimmed) : null;
      }
      return val;
    },
    z
      .number({ message: `${fieldLabel} debe ser un número entero.` })
      .int(`${fieldLabel} debe ser un número entero.`)
      .min(0, `${fieldLabel} no puede ser negativo.`)
      .max(max, `${fieldLabel} excede el máximo permitido (${max}).`)
      .nullable()
      .optional(),
  );

const positiveNumberSchema = (fieldLabel: string, max: number, maxDecimals = 2) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val.trim()) : val),
    z
      .number({ message: `${fieldLabel} debe ser un número válido.` })
      .finite(`${fieldLabel} debe ser un número finito.`)
      .gt(0, `${fieldLabel} debe ser mayor a cero.`)
      .max(max, `${fieldLabel} excede el máximo permitido (${max}).`)
      .refine(
        (n) => {
          const factor = 10 ** maxDecimals;
          return Math.abs(n * factor - Math.round(n * factor)) < 1e-6;
        },
        `${fieldLabel} admite como máximo ${maxDecimals} decimales.`,
      ),
  );

const positiveIntSchema = (fieldLabel: string, max: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val.trim()) : val),
    z
      .number({ message: `${fieldLabel} debe ser un entero.` })
      .int(`${fieldLabel} debe ser un entero.`)
      .min(1, `${fieldLabel} debe ser al menos 1.`)
      .max(max, `${fieldLabel} excede el máximo permitido (${max}).`),
  );

const optionalCodigoCotizacionSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed.length > 0 ? normalizeCodigoCotizacion(trimmed) : null;
    }
    return val;
  },
  z
    .string()
    .regex(
      CODIGO_COTIZACION_REGEX,
      'El código debe tener 3 a 40 caracteres (letras A-Z, números y guiones).',
    )
    .nullable()
    .optional(),
);

const optionalNullableModalidadOperativa = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
    return val;
  },
  z.enum(MODALIDADES_OPERATIVA).nullable().optional(),
);

// ============================================================================
// ÍTEMS DE COTIZACIÓN
// ============================================================================

export const createCotizacionItemSchema = z.object({
  idTarifaServicio: optionalNullableUuid,
  idServicio: optionalNullableUuid,
  idUnidad: optionalNullableUuid,
  idProveedorAsignado: optionalNullableUuid,
  orden: positiveIntSchema('El orden', 999).optional(),
  tipoUnidad: optionalNullableText(60),
  descripcion: z
    .string()
    .trim()
    .min(3, 'La descripción es obligatoria (mín. 3 caracteres).')
    .max(240, 'Máximo 240 caracteres.'),
  cantidadUnidades: positiveIntSchema('La cantidad de unidades', 500).optional().default(1),
  cantidadPeriodos: positiveNumberSchema('La cantidad de periodos', 1000, 2).optional().default(1),
  unidadCobro: z.enum(UNIDADES_COBRO_TARIFA),
  tarifaPactada: moneySchema('La tarifa pactada', 2),
  kmLibreIncluido: optionalNullableInt('El kilometraje libre incluido', 200000),
  tarifaKmExcedente: optionalNullableMoneySchema('La tarifa por km excedente', 4),
  tarifaProveedorPactada: optionalNullableMoneySchema('La tarifa pactada de proveedor', 2),
  rutaOSede: optionalNullableText(150),
  esOpcional: z.boolean().optional().default(false),
  observaciones: optionalNullableText(600),
});

export const updateCotizacionItemSchema = z
  .object({
    idTarifaServicio: optionalNullableUuid,
    idServicio: optionalNullableUuid,
    idUnidad: optionalNullableUuid,
    idProveedorAsignado: optionalNullableUuid,
    orden: positiveIntSchema('El orden', 999).optional(),
    tipoUnidad: optionalNullableText(60),
    descripcion: z
      .string()
      .trim()
      .min(3, 'La descripción es obligatoria (mín. 3 caracteres).')
      .max(240, 'Máximo 240 caracteres.')
      .optional(),
    cantidadUnidades: positiveIntSchema('La cantidad de unidades', 500).optional(),
    cantidadPeriodos: positiveNumberSchema('La cantidad de periodos', 1000, 2).optional(),
    unidadCobro: z.enum(UNIDADES_COBRO_TARIFA).optional(),
    tarifaPactada: moneySchema('La tarifa pactada', 2).optional(),
    kmLibreIncluido: optionalNullableInt('El kilometraje libre incluido', 200000),
    tarifaKmExcedente: optionalNullableMoneySchema('La tarifa por km excedente', 4),
    tarifaProveedorPactada: optionalNullableMoneySchema('La tarifa pactada de proveedor', 2),
    rutaOSede: optionalNullableText(150),
    esOpcional: z.boolean().optional(),
    observaciones: optionalNullableText(600),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Debe proporcionar al menos un campo para actualizar el ítem.',
  });

// ============================================================================
// CABECERA DE COTIZACIÓN
// ============================================================================

export const createCotizacionSchema = z
  .object({
    codigoCotizacion: optionalCodigoCotizacionSchema,
    idCliente: uuidSchema,
    idOperacion: optionalNullableUuid,
    idContacto: optionalNullableUuid,
    atencionNombre: optionalNullableText(150),
    canalOrigen: z.enum(CANALES_ORIGEN_COTIZACION),
    modalidadServicio: z.enum(MODALIDADES_SERVICIO),
    modalidadOperativa: optionalNullableModalidadOperativa,
    moneda: z.enum(MONEDAS),
    incluyeIgv: z.boolean().optional().default(false),
    fechaEmision: requiredIsoDate('La fecha de emisión'),
    fechaVigencia: optionalNullableIsoDate('La fecha de vigencia'),
    periodoServicio: optionalNullableText(160),
    condicionesPago: optionalNullableText(10000),
    diasCredito: optionalNullableInt('Los días de crédito', 365),
    observaciones: optionalNullableText(1500),
    items: z.array(createCotizacionItemSchema).max(50, 'Máximo 50 ítems por cotización.').optional(),
  })
  .superRefine((val, ctx) => {
    if (val.modalidadServicio === 'REGULAR' && !val.modalidadOperativa) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['modalidadOperativa'],
        message: 'Seleccione la operación (Máquina Seca o Todo Costo) para Alquiler Regular.',
      });
    }
    if (val.fechaVigencia) {
      const emision = parseIsoDateUtc(val.fechaEmision);
      const vigencia = parseIsoDateUtc(val.fechaVigencia);
      if (emision && vigencia && vigencia < emision) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fechaVigencia'],
          message: 'La fecha de vigencia no puede ser anterior a la fecha de emisión.',
        });
      }
    }
  });

export const updateCotizacionSchema = z
  .object({
    codigoCotizacion: z
      .string()
      .trim()
      .transform(normalizeCodigoCotizacion)
      .refine(
        (v) => CODIGO_COTIZACION_REGEX.test(v),
        'El código debe tener 3 a 40 caracteres (letras A-Z, números y guiones).',
      )
      .optional(),
    idCliente: uuidSchema.optional(),
    idOperacion: optionalNullableUuid,
    idContacto: optionalNullableUuid,
    atencionNombre: optionalNullableText(150),
    canalOrigen: z.enum(CANALES_ORIGEN_COTIZACION).optional(),
    modalidadServicio: z.enum(MODALIDADES_SERVICIO).optional(),
    modalidadOperativa: optionalNullableModalidadOperativa,
    moneda: z.enum(MONEDAS).optional(),
    incluyeIgv: z.boolean().optional(),
    fechaEmision: requiredIsoDate('La fecha de emisión').optional(),
    fechaVigencia: optionalNullableIsoDate('La fecha de vigencia'),
    periodoServicio: optionalNullableText(160),
    condicionesPago: optionalNullableText(10000),
    diasCredito: optionalNullableInt('Los días de crédito', 365),
    observaciones: optionalNullableText(1500),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Debe proporcionar al menos un campo para actualizar la cotización.',
  });

export const cambiarEstadoCotizacionSchema = z.object({
  estado: z.enum(ESTADOS_COTIZACION),
  fechaAprobacion: optionalNullableIsoDate('La fecha de aprobación'),
  motivoRechazo: optionalNullableText(600),
});

export const listCotizacionesQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(120, 'La búsqueda no puede exceder 120 caracteres.')
    .optional(),
  estado: z.enum(ESTADOS_COTIZACION).optional(),
  canalOrigen: z.enum(CANALES_ORIGEN_COTIZACION).optional(),
  modalidadServicio: z.enum(MODALIDADES_SERVICIO).optional(),
  modalidadOperativa: z.enum(MODALIDADES_OPERATIVA).optional(),
  moneda: z.enum(MONEDAS).optional(),
  idCliente: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const cotizacionDisponibilidadQuerySchema = z.object({
  codigoCotizacion: z.string().trim().min(1, 'Debe indicar el código de cotización.').max(40),
  excludeId: uuidSchema.optional(),
});

// ============================================================================
// REGLAS DE NEGOCIO PURAS (CÁLCULOS, VIGENCIA Y MÁQUINA DE ESTADOS)
// ============================================================================

export function calcularSubtotalItemCotizacion(params: {
  cantidadUnidades: number;
  cantidadPeriodos: number;
  tarifaPactada: number;
}): number {
  const { cantidadUnidades, cantidadPeriodos, tarifaPactada } = params;
  if (cantidadUnidades < 1 || cantidadPeriodos <= 0 || tarifaPactada < 0) {
    throw new Error('Parámetros inválidos para calcular el subtotal de línea de cotización.');
  }
  return roundMoney(cantidadUnidades * cantidadPeriodos * tarifaPactada);
}

export function calcularCostoProveedorItem(params: {
  cantidadUnidades: number;
  cantidadPeriodos: number;
  tarifaProveedorPactada: number | null;
}): number | null {
  if (params.tarifaProveedorPactada === null) {
    return null;
  }
  if (params.cantidadUnidades < 1 || params.cantidadPeriodos <= 0 || params.tarifaProveedorPactada < 0) {
    throw new Error('Parámetros inválidos para calcular el costo de proveedor.');
  }
  return roundMoney(params.cantidadUnidades * params.cantidadPeriodos * params.tarifaProveedorPactada);
}

export interface ItemCotizacionResumenCalculo {
  cantidadUnidades: number;
  cantidadPeriodos: number;
  tarifaPactada: number;
  tarifaProveedorPactada: number | null;
  esOpcional?: boolean;
}

export interface TotalesCotizacionCalculados {
  moneda: Moneda;
  incluyeIgv: boolean;
  subtotalEstimado: number;
  igvEstimado: number;
  totalEstimado: number;
  costoProveedorEstimado: number;
  margenBrutoEstimado: number;
  margenPorcentaje: number | null;
  itemsConProveedor: number;
}

/**
 * Calcula subtotal, IGV (18%), total estimado y margen comercial interno
 * respetando una única moneda (`PEN` o `USD`).
 *
 * - Los ítems marcados con `esOpcional = true` se excluyen del total comercial y del costo interno.
 * - Si `incluyeIgv = true`, las tarifas ingresadas ya incluyen IGV y se desglosa la base imponible.
 */
export function calcularTotalesCotizacion(params: {
  moneda: Moneda;
  incluyeIgv?: boolean;
  items: readonly ItemCotizacionResumenCalculo[];
}): TotalesCotizacionCalculados {
  const incluyeIgv = params.incluyeIgv ?? false;
  let sumaLineasCentavos = 0;
  let costoProveedorCentavos = 0;
  let itemsConProveedor = 0;

  for (const item of params.items) {
    if (item.esOpcional) {
      continue;
    }

    const subtotalLinea = calcularSubtotalItemCotizacion({
      cantidadUnidades: item.cantidadUnidades,
      cantidadPeriodos: item.cantidadPeriodos,
      tarifaPactada: item.tarifaPactada,
    });
    sumaLineasCentavos += Math.round(subtotalLinea * 100);

    const costoLinea = calcularCostoProveedorItem({
      cantidadUnidades: item.cantidadUnidades,
      cantidadPeriodos: item.cantidadPeriodos,
      tarifaProveedorPactada: item.tarifaProveedorPactada,
    });
    if (costoLinea !== null) {
      costoProveedorCentavos += Math.round(costoLinea * 100);
      itemsConProveedor += 1;
    }
  }

  const sumaLineas = sumaLineasCentavos / 100;
  let subtotalEstimado: number;
  let igvEstimado: number;
  let totalEstimado: number;

  if (incluyeIgv) {
    totalEstimado = sumaLineas;
    subtotalEstimado = roundMoney(totalEstimado / (1 + IGV_PORCENTAJE));
    igvEstimado = roundMoney(totalEstimado - subtotalEstimado);
  } else {
    subtotalEstimado = sumaLineas;
    igvEstimado = roundMoney(subtotalEstimado * IGV_PORCENTAJE);
    totalEstimado = roundMoney(subtotalEstimado + igvEstimado);
  }

  const costoProveedorEstimado = costoProveedorCentavos / 100;
  const margenBrutoEstimado = roundMoney(subtotalEstimado - costoProveedorEstimado);
  const margenPorcentaje =
    itemsConProveedor > 0 && subtotalEstimado > 0
      ? roundMoney((margenBrutoEstimado / subtotalEstimado) * 100)
      : null;

  return {
    moneda: params.moneda,
    incluyeIgv,
    subtotalEstimado,
    igvEstimado,
    totalEstimado,
    costoProveedorEstimado,
    margenBrutoEstimado,
    margenPorcentaje,
    itemsConProveedor,
  };
}

/**
 * Valida si una transición de estado de cotización está permitida por el flujo comercial.
 */
export function esTransicionEstadoCotizacionValida(
  desde: EstadoCotizacion,
  hacia: EstadoCotizacion,
): boolean {
  return TRANSICIONES_ESTADO_COTIZACION[desde].includes(hacia);
}

/**
 * Indica si una cotización en estado ENVIADA o BORRADOR superó su fecha de vigencia.
 */
export function esVigenciaCotizacionVencida(
  estado: EstadoCotizacion,
  fechaVigencia: Date | null,
  referencia: Date = new Date(),
): boolean {
  if (!fechaVigencia) return false;
  if (estado === 'APROBADA' || estado === 'RECHAZADA') return false;
  const hoyUtc = new Date(
    Date.UTC(referencia.getUTCFullYear(), referencia.getUTCMonth(), referencia.getUTCDate()),
  );
  return fechaVigencia.getTime() < hoyUtc.getTime();
}

export type CreateCotizacionParsed = z.infer<typeof createCotizacionSchema>;
export type UpdateCotizacionParsed = z.infer<typeof updateCotizacionSchema>;
export type CreateCotizacionItemParsed = z.infer<typeof createCotizacionItemSchema>;
export type UpdateCotizacionItemParsed = z.infer<typeof updateCotizacionItemSchema>;
export type CambiarEstadoCotizacionParsed = z.infer<typeof cambiarEstadoCotizacionSchema>;
export type ListCotizacionesQueryParsed = z.infer<typeof listCotizacionesQuerySchema>;
