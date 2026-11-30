import {
  CATEGORIAS_CORRECTIVO,
  CATEGORIAS_SERVICIO,
  MODALIDADES_OPERATIVA,
  MODALIDADES_SERVICIO,
  MONEDAS,
  UNIDADES_COBRO_TARIFA,
  UNIDADES_MEDIDA,
  VINCULOS_UNIDAD,
  type EstadoVigenciaTarifa,
} from '@actio/shared';
import { z } from 'zod';
import { roundMoney } from './finanzas.js';
import { formatDateOnlyIso, parseIsoDateUtc } from './flota.js';

export const CODIGO_MAESTRO_REGEX = /^[A-Z0-9][A-Z0-9-]{1,29}$/;

export function normalizeCodigoMaestro(raw: string): string {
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
    .refine((s) => parseIsoDateUtc(s) !== null, `${fieldLabel} debe tener formato YYYY-MM-DD válido.`);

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
      .refine((s) => parseIsoDateUtc(s) !== null, `${fieldLabel} debe tener formato YYYY-MM-DD válido.`)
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

function optionalNullableMoneySchema(fieldLabel: string, maxDecimals = 4) {
  return z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null || val === '') return null;
      if (typeof val === 'string') return Number(val.trim());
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

const optionalNullableIntNonNegative = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    if (typeof val === 'string') return Number(val.trim());
    return val;
  },
  z
    .number({ message: 'El kilometraje incluido debe ser un número entero.' })
    .int('El kilometraje incluido debe ser un número entero.')
    .min(0, 'El kilometraje incluido no puede ser negativo.')
    .max(999999, 'El kilometraje incluido excede el máximo permitido.')
    .nullable()
    .optional(),
);

export function calcularEstadoVigenciaTarifa(
  vigenteDesde: Date,
  vigenteHasta: Date | null,
  referencia: Date = new Date(),
): EstadoVigenciaTarifa {
  const refUtcMs = Date.UTC(
    referencia.getUTCFullYear(),
    referencia.getUTCMonth(),
    referencia.getUTCDate(),
  );
  const desdeUtcMs = Date.UTC(
    vigenteDesde.getUTCFullYear(),
    vigenteDesde.getUTCMonth(),
    vigenteDesde.getUTCDate(),
  );

  if (refUtcMs < desdeUtcMs) {
    return 'PROGRAMADA';
  }

  if (vigenteHasta !== null) {
    const hastaUtcMs = Date.UTC(
      vigenteHasta.getUTCFullYear(),
      vigenteHasta.getUTCMonth(),
      vigenteHasta.getUTCDate(),
    );
    if (refUtcMs > hastaUtcMs) {
      return 'VENCIDA';
    }
  }

  return 'VIGENTE';
}

export function calcularPrecioReferencialVenta(
  costoReferencial: number,
  margenMarkupPct: number,
): number {
  if (!Number.isFinite(costoReferencial) || !Number.isFinite(margenMarkupPct)) {
    throw new Error('Costo y margen deben ser números finitos.');
  }
  if (costoReferencial < 0 || margenMarkupPct < 0) {
    throw new Error('Costo y margen no pueden ser negativos.');
  }
  return roundMoney(costoReferencial * (margenMarkupPct / 100));
}

// ============================================================================
// Schemas de Servicio (Catálogo Maestro)
// ============================================================================

export const servicioDisponibilidadQuerySchema = z
  .object({
    codigo: z
      .string()
      .transform(normalizeCodigoMaestro)
      .refine(
        (v) => CODIGO_MAESTRO_REGEX.test(v),
        'El código debe tener entre 2 y 30 caracteres alfanuméricos o guion.',
      )
      .optional(),
    nombreServicio: z.string().trim().min(2).max(120).optional(),
    excludeId: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .pipe(z.string().uuid('excludeId debe ser UUID válido').optional()),
  })
  .refine((v) => v.codigo !== undefined || v.nombreServicio !== undefined, {
    message: 'Debe enviar código o nombreServicio para validar disponibilidad.',
  });

export const createServicioSchema = z.object({
  codigo: z
    .string()
    .transform(normalizeCodigoMaestro)
    .refine(
      (v) => CODIGO_MAESTRO_REGEX.test(v),
      'El código debe tener entre 2 y 30 caracteres (letras, números y guion).',
    ),
  nombreServicio: z
    .string()
    .trim()
    .min(2, 'El nombre del servicio es obligatorio.')
    .max(120, 'Máximo 120 caracteres.'),
  categoria: z.enum(CATEGORIAS_SERVICIO).optional().default('ADICIONAL'),
  unidadMedida: z.enum(UNIDADES_MEDIDA).optional().default('SERVICIO'),
  vinculoUnidad: z.enum(VINCULOS_UNIDAD).optional().default('OPCIONAL'),
  requiereKm: z.boolean().optional().default(false),
  aplicaModalidad: z.boolean().optional().default(false),
  esTercerizable: z.boolean().optional().default(true),
  descripcion: optionalNullableText(500),
  activo: z.boolean().optional().default(true),
});

export const updateServicioSchema = createServicioSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

// ============================================================================
// Schemas de Tarifario de Servicios
// ============================================================================

export const tarifarioDisponibilidadQuerySchema = z.object({
  codigo: z
    .string()
    .transform(normalizeCodigoMaestro)
    .refine(
      (v) => CODIGO_MAESTRO_REGEX.test(v),
      'El código debe tener entre 2 y 30 caracteres alfanuméricos o guion.',
    ),
  excludeId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .pipe(z.string().uuid('excludeId debe ser UUID válido').optional()),
});

export const listTarifarioServiciosQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  modalidadServicio: z
    .enum(['all', ...MODALIDADES_SERVICIO])
    .optional()
    .default('all')
    .transform((v) => (v === 'all' ? undefined : v)),
  modalidadOperativa: z
    .enum(['all', ...MODALIDADES_OPERATIVA])
    .optional()
    .default('all')
    .transform((v) => (v === 'all' ? undefined : v)),
  moneda: z
    .enum(['all', ...MONEDAS])
    .optional()
    .default('all')
    .transform((v) => (v === 'all' ? undefined : v)),
  activo: z
    .enum(['true', 'false', 'all'])
    .optional()
    .default('all')
    .transform((v) => {
      if (v === 'true') return true;
      if (v === 'false') return false;
      return undefined;
    }),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

const baseTarifarioServicioSchema = z.object({
  codigo: z
    .string()
    .transform(normalizeCodigoMaestro)
    .refine(
      (v) => CODIGO_MAESTRO_REGEX.test(v),
      'El código de tarifa debe tener entre 2 y 30 caracteres (letras, números y guion).',
    ),
  idServicio: optionalNullableUuid,
  tipoUnidad: z
    .string()
    .trim()
    .min(2, 'El tipo de unidad es obligatorio.')
    .max(50, 'Máximo 50 caracteres.'),
  modalidadServicio: z.enum(MODALIDADES_SERVICIO),
  modalidadOperativa: z.enum(MODALIDADES_OPERATIVA),
  unidadCobro: z.enum(UNIDADES_COBRO_TARIFA),
  ciudadRuta: z
    .string()
    .trim()
    .min(2, 'La ciudad o ruta es obligatoria.')
    .max(120, 'Máximo 120 caracteres.'),
  kmIncluido: optionalNullableIntNonNegative,
  moneda: z.enum(MONEDAS).default('PEN'),
  tarifaBase: moneySchema('La tarifa base', 2),
  tarifaKmAdicional: optionalNullableMoneySchema('La tarifa por KM adicional', 4),
  vigenteDesde: requiredIsoDate('La fecha de inicio de vigencia'),
  vigenteHasta: optionalNullableIsoDate('La fecha de fin de vigencia'),
  observaciones: optionalNullableText(500),
  activo: z.boolean().optional().default(true),
});

export const createTarifarioServicioSchema = baseTarifarioServicioSchema.superRefine(
  (data, ctx) => {
    if (data.vigenteHasta && data.vigenteHasta < data.vigenteDesde) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['vigenteHasta'],
        message: 'La fecha fin de vigencia no puede ser anterior a la fecha de inicio.',
      });
    }
  },
);

export const updateTarifarioServicioSchema = baseTarifarioServicioSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  })
  .superRefine((data, ctx) => {
    if (data.vigenteDesde && data.vigenteHasta && data.vigenteHasta < data.vigenteDesde) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['vigenteHasta'],
        message: 'La fecha fin de vigencia no puede ser anterior a la fecha de inicio.',
      });
    }
  });

// ============================================================================
// Schemas de Tarifario de Implementos y Correctivos
// ============================================================================

export const listTarifarioCorrectivosQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  categoria: z
    .enum(['all', ...CATEGORIAS_CORRECTIVO])
    .optional()
    .default('all')
    .transform((v) => (v === 'all' ? undefined : v)),
  monedaCosto: z
    .enum(['all', ...MONEDAS])
    .optional()
    .default('all')
    .transform((v) => (v === 'all' ? undefined : v)),
  activo: z
    .enum(['true', 'false', 'all'])
    .optional()
    .default('all')
    .transform((v) => {
      if (v === 'true') return true;
      if (v === 'false') return false;
      return undefined;
    }),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

export const createTarifarioCorrectivoSchema = z.object({
  codigo: z
    .string()
    .transform(normalizeCodigoMaestro)
    .refine(
      (v) => CODIGO_MAESTRO_REGEX.test(v),
      'El código debe tener entre 2 y 30 caracteres (letras, números y guion).',
    ),
  categoria: z.enum(CATEGORIAS_CORRECTIVO),
  descripcion: z
    .string()
    .trim()
    .min(2, 'La descripción es obligatoria.')
    .max(200, 'Máximo 200 caracteres.'),
  monedaCosto: z.enum(MONEDAS).default('PEN'),
  costoReferencial: moneySchema('El costo referencial', 2),
  margenMarkupPct: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val.trim()) : val),
    z
      .number({ message: 'El margen (%) debe ser un número válido.' })
      .finite('El margen (%) debe ser un número finito.')
      .min(0, 'El margen (%) no puede ser negativo.')
      .max(1000, 'El margen (%) no puede superar 1000%.'),
  ),
  observaciones: optionalNullableText(500),
  activo: z.boolean().optional().default(true),
});

export const updateTarifarioCorrectivoSchema = createTarifarioCorrectivoSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

export type CreateServicioParsed = z.infer<typeof createServicioSchema>;
export type UpdateServicioParsed = z.infer<typeof updateServicioSchema>;
export type CreateTarifarioServicioParsed = z.infer<typeof createTarifarioServicioSchema>;
export type UpdateTarifarioServicioParsed = z.infer<typeof updateTarifarioServicioSchema>;
export type CreateTarifarioCorrectivoParsed = z.infer<typeof createTarifarioCorrectivoSchema>;
export type UpdateTarifarioCorrectivoParsed = z.infer<typeof updateTarifarioCorrectivoSchema>;
