import {
  ESTADOS_VALORIZACION,
  MONEDAS,
  TIPOS_CONCEPTO_VALORIZACION,
  TIPOS_VALORIZACION,
  TRANSICIONES_ESTADO_VALORIZACION,
  type EstadoValorizacion,
  type ModalidadServicio,
  type Moneda,
  type TipoValorizacion,
} from '@actio/shared';
import { z } from 'zod';
import { uuidSchema } from './clientes.js';
import { calcularTotalesValorizacion, roundMoney } from './finanzas.js';
import { formatDateOnlyIso, parseIsoDateUtc } from './flota.js';

export const CODIGO_VALORIZACION_REGEX = /^[A-Z0-9][A-Z0-9-]{2,49}$/;

export function normalizeCodigoValorizacion(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '-');
}

export { calcularTotalesValorizacion, formatDateOnlyIso, parseIsoDateUtc };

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

function nonNegativeDecimalSchema(fieldLabel: string, maxDecimals = 2, max = 99_999_999) {
  return z.preprocess(
    (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val.trim()) : val),
    z
      .number({ message: `${fieldLabel} debe ser un número válido.` })
      .finite(`${fieldLabel} debe ser un número finito.`)
      .min(0, `${fieldLabel} no puede ser negativo.`)
      .max(max, `${fieldLabel} excede el máximo permitido.`)
      .refine(
        (n) => {
          const factor = 10 ** maxDecimals;
          return Math.abs(n * factor - Math.round(n * factor)) < 1e-6;
        },
        `${fieldLabel} admite como máximo ${maxDecimals} decimales.`,
      ),
  );
}

const positiveIntSchema = (fieldLabel: string, max: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val.trim()) : val),
    z
      .number({ message: `${fieldLabel} debe ser un entero.` })
      .int(`${fieldLabel} debe ser un entero.`)
      .min(1, `${fieldLabel} debe ser al menos 1.`)
      .max(max, `${fieldLabel} excede el máximo permitido (${max}).`),
  );

const optionalCodigoValorizacionSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed.length > 0 ? normalizeCodigoValorizacion(trimmed) : null;
    }
    return val;
  },
  z
    .string()
    .regex(
      CODIGO_VALORIZACION_REGEX,
      'El código debe tener 3 a 50 caracteres (letras A-Z, números y guiones).',
    )
    .nullable()
    .optional(),
);

// ============================================================================
// SCHEMAS DE ÍTEMS DE VALORIZACIÓN
// ============================================================================

export const createValorizacionItemSchema = z
  .object({
    idCotizacionItem: optionalNullableUuid,
    idUnidad: optionalNullableUuid,
    idTarifaServicio: optionalNullableUuid,
    idProveedor: optionalNullableUuid,
    idServicio: optionalNullableUuid,
    orden: positiveIntSchema('El orden', 999).optional(),
    tipoConcepto: z.enum(TIPOS_CONCEPTO_VALORIZACION),
    descripcion: z
      .string()
      .trim()
      .min(3, 'La descripción es obligatoria (mín. 3 caracteres).')
      .max(240, 'Máximo 240 caracteres.'),
    fechaInicio: optionalNullableIsoDate('La fecha de inicio'),
    fechaFin: optionalNullableIsoDate('La fecha de fin'),
    cantidad: nonNegativeDecimalSchema('La cantidad', 4, 1_000_000).optional().default(1),
    precioUnit: nonNegativeDecimalSchema('El precio unitario', 4),
    descripcionAdicional: optionalNullableText(240),
    adicional: nonNegativeDecimalSchema('El monto adicional', 2).optional().default(0),
    esCobrado: z.boolean().optional().default(true),
    observaciones: optionalNullableText(600),
  })
  .superRefine((val, ctx) => {
    if (val.fechaInicio && val.fechaFin) {
      const inicio = parseIsoDateUtc(val.fechaInicio);
      const fin = parseIsoDateUtc(val.fechaFin);
      if (inicio && fin && fin < inicio) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fechaFin'],
          message: 'La fecha de fin no puede ser anterior a la fecha de inicio.',
        });
      }
    }
  });

export const updateValorizacionItemSchema = z
  .object({
    idCotizacionItem: optionalNullableUuid,
    idUnidad: optionalNullableUuid,
    idTarifaServicio: optionalNullableUuid,
    idProveedor: optionalNullableUuid,
    idServicio: optionalNullableUuid,
    orden: positiveIntSchema('El orden', 999).optional(),
    tipoConcepto: z.enum(TIPOS_CONCEPTO_VALORIZACION).optional(),
    descripcion: z
      .string()
      .trim()
      .min(3, 'La descripción es obligatoria (mín. 3 caracteres).')
      .max(240, 'Máximo 240 caracteres.')
      .optional(),
    fechaInicio: optionalNullableIsoDate('La fecha de inicio'),
    fechaFin: optionalNullableIsoDate('La fecha de fin'),
    cantidad: nonNegativeDecimalSchema('La cantidad', 4, 1_000_000).optional(),
    precioUnit: nonNegativeDecimalSchema('El precio unitario', 4).optional(),
    descripcionAdicional: optionalNullableText(240),
    adicional: nonNegativeDecimalSchema('El monto adicional', 2).optional(),
    esCobrado: z.boolean().optional(),
    observaciones: optionalNullableText(600),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Debe proporcionar al menos un campo para actualizar el ítem.',
  })
  .superRefine((val, ctx) => {
    if (val.fechaInicio && val.fechaFin) {
      const inicio = parseIsoDateUtc(val.fechaInicio);
      const fin = parseIsoDateUtc(val.fechaFin);
      if (inicio && fin && fin < inicio) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fechaFin'],
          message: 'La fecha de fin no puede ser anterior a la fecha de inicio.',
        });
      }
    }
  });

// ============================================================================
// SCHEMAS DE CABECERA DE VALORIZACIÓN
// ============================================================================

export const createValorizacionSchema = z
  .object({
    codigoValorizacion: optionalCodigoValorizacionSchema,
    idCliente: uuidSchema,
    idOperacion: optionalNullableUuid,
    idCotizacion: optionalNullableUuid,
    fechaEmision: requiredIsoDate('La fecha de emisión'),
    periodoInicio: requiredIsoDate('El inicio del periodo'),
    periodoFin: requiredIsoDate('El fin del periodo'),
    tipoValorizacion: z.enum(TIPOS_VALORIZACION),
    moneda: z.enum(MONEDAS),
    numOc: optionalNullableText(60),
    numHes: optionalNullableText(60),
    numOs: optionalNullableText(60),
    firma: optionalNullableText(60),
    condiciones: optionalNullableText(4000),
    observaciones: optionalNullableText(1500),
    importarItemsCotizacion: z.boolean().optional().default(true),
    items: z
      .array(createValorizacionItemSchema)
      .max(100, 'Máximo 100 ítems por valorización.')
      .optional(),
  })
  .superRefine((val, ctx) => {
    const inicio = parseIsoDateUtc(val.periodoInicio);
    const fin = parseIsoDateUtc(val.periodoFin);
    if (inicio && fin && fin < inicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodoFin'],
        message: 'La fecha fin del periodo no puede ser anterior a la fecha inicio.',
      });
    }
  });

export const updateValorizacionSchema = z
  .object({
    codigoValorizacion: z
      .string()
      .transform(normalizeCodigoValorizacion)
      .refine(
        (s) => CODIGO_VALORIZACION_REGEX.test(s),
        'El código debe tener 3 a 50 caracteres (letras A-Z, números y guiones).',
      )
      .optional(),
    idCliente: uuidSchema.optional(),
    idOperacion: optionalNullableUuid,
    idCotizacion: optionalNullableUuid,
    fechaEmision: requiredIsoDate('La fecha de emisión').optional(),
    periodoInicio: requiredIsoDate('El inicio del periodo').optional(),
    periodoFin: requiredIsoDate('El fin del periodo').optional(),
    tipoValorizacion: z.enum(TIPOS_VALORIZACION).optional(),
    moneda: z.enum(MONEDAS).optional(),
    numOc: optionalNullableText(60),
    numHes: optionalNullableText(60),
    numOs: optionalNullableText(60),
    firma: optionalNullableText(60),
    condiciones: optionalNullableText(4000),
    observaciones: optionalNullableText(1500),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Debe proporcionar al menos un campo para actualizar la valorización.',
  })
  .superRefine((val, ctx) => {
    if (val.periodoInicio && val.periodoFin) {
      const inicio = parseIsoDateUtc(val.periodoInicio);
      const fin = parseIsoDateUtc(val.periodoFin);
      if (inicio && fin && fin < inicio) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['periodoFin'],
          message: 'La fecha fin del periodo no puede ser anterior a la fecha inicio.',
        });
      }
    }
  });

export const cambiarEstadoValorizacionSchema = z.object({
  estado: z.enum(ESTADOS_VALORIZACION),
  motivoObservacion: optionalNullableText(1000),
  numOc: optionalNullableText(60),
  numHes: optionalNullableText(60),
  numOs: optionalNullableText(60),
  firma: optionalNullableText(60),
});

export const listValorizacionesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  estado: z.enum(ESTADOS_VALORIZACION).optional(),
  tipoValorizacion: z.enum(TIPOS_VALORIZACION).optional(),
  moneda: z.enum(MONEDAS).optional(),
  idCliente: uuidSchema.optional(),
  idCotizacion: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const valorizacionDisponibilidadQuerySchema = z.object({
  codigoValorizacion: z.string().trim().min(1).max(50),
  excludeId: uuidSchema.optional(),
});

export type CreateValorizacionParsed = z.infer<typeof createValorizacionSchema>;
export type UpdateValorizacionParsed = z.infer<typeof updateValorizacionSchema>;
export type CreateValorizacionItemParsed = z.infer<typeof createValorizacionItemSchema>;
export type UpdateValorizacionItemParsed = z.infer<typeof updateValorizacionItemSchema>;
export type CambiarEstadoValorizacionParsed = z.infer<typeof cambiarEstadoValorizacionSchema>;
export type ListValorizacionesQueryParsed = z.infer<typeof listValorizacionesQuerySchema>;
export type ValorizacionDisponibilidadQueryParsed = z.infer<
  typeof valorizacionDisponibilidadQuerySchema
>;

// ============================================================================
// REGLAS DE DOMINIO PURAS
// ============================================================================

const MS_PER_DAY = 86_400_000;

/**
 * Calcula días calendario inclusivos entre dos fechas (`fechaFin - fechaInicio + 1`).
 * Ej.: 22/05/2026 al 23/05/2026 => 2 días.
 */
export function calcularDiasPeriodo(
  fechaInicio: Date | string | null | undefined,
  fechaFin: Date | string | null | undefined,
): number | null {
  if (!fechaInicio || !fechaFin) return null;
  const start =
    typeof fechaInicio === 'string'
      ? parseIsoDateUtc(fechaInicio)
      : new Date(
          Date.UTC(
            fechaInicio.getUTCFullYear(),
            fechaInicio.getUTCMonth(),
            fechaInicio.getUTCDate(),
          ),
        );
  const end =
    typeof fechaFin === 'string'
      ? parseIsoDateUtc(fechaFin)
      : new Date(
          Date.UTC(fechaFin.getUTCFullYear(), fechaFin.getUTCMonth(), fechaFin.getUTCDate()),
        );

  if (!start || !end || end < start) return null;
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
}

/**
 * Calcula el total de una línea de valorización respetando el flag `esCobrado`.
 * Si el ítem no es cobrado (ej. unidad retén asumida por ACTIO), su total es 0.00.
 */
export function calcularTotalLineaValorizacion(params: {
  cantidad: number;
  precioUnit: number;
  adicional?: number;
  esCobrado: boolean;
}): number {
  const { cantidad, precioUnit, adicional = 0, esCobrado } = params;
  if (!esCobrado) return 0;
  if (cantidad < 0 || precioUnit < 0 || adicional < 0) {
    throw new Error('Los montos y cantidades de un ítem no pueden ser negativos');
  }
  return roundMoney(cantidad * precioUnit + adicional);
}

/**
 * Valida si una transición de estado de valorización está permitida.
 */
export function esTransicionEstadoValorizacionValida(
  actual: EstadoValorizacion,
  siguiente: EstadoValorizacion,
): boolean {
  if (actual === siguiente) return false;
  return TRANSICIONES_ESTADO_VALORIZACION[actual].includes(siguiente);
}

/**
 * Calcula qué requisitos documentales de la operación/sede siguen pendientes.
 */
export function calcularRequisitosPendientes(
  operacion: {
    requiereOc: boolean;
    requiereHes: boolean;
    requiereOs: boolean;
    requiereFirmaVal: boolean;
  } | null,
  docs: {
    numOc: string | null | undefined;
    numHes: string | null | undefined;
    numOs: string | null | undefined;
    firma: string | null | undefined;
  },
): string[] {
  if (!operacion) return [];
  const pendientes: string[] = [];
  if (operacion.requiereOc && !docs.numOc?.trim()) pendientes.push('OC');
  if (operacion.requiereHes && !docs.numHes?.trim()) pendientes.push('HES');
  if (operacion.requiereOs && !docs.numOs?.trim()) pendientes.push('OS');
  if (operacion.requiereFirmaVal && !docs.firma?.trim()) pendientes.push('Firma');
  return pendientes;
}

/**
 * Mapea la modalidad comercial de una cotización al tipo de valorización por defecto.
 */
export function mapModalidadCotizacionATipoValorizacion(
  modalidad: ModalidadServicio,
): TipoValorizacion {
  if (modalidad === 'REGULAR') return 'REG';
  if (modalidad === 'SPOT') return 'SPOT';
  return 'CORR';
}

/**
 * Genera el bloque de condiciones por defecto basado en el formato real de ACTIO Perú.
 */
export function buildDefaultCondicionesValorizacion(
  moneda: Moneda,
  diasCredito?: number | null,
): string {
  const monedaTexto = moneda === 'USD' ? 'DÓLARES AMERICANOS (USD)' : 'SOLES (PEN)';
  const formaPago =
    diasCredito && diasCredito > 0 ? `Crédito ${diasCredito} días` : 'Según acuerdo comercial';
  return [
    `* Moneda: ${monedaTexto}`,
    `* Forma de pago: ${formaPago}`,
    '* Cualquier observación debe ser comunicada en un plazo de 24 h. Una vez transcurrido este plazo, procederemos a la facturación de manera inmediata.',
  ].join('\n');
}
