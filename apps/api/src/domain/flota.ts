import {
  CATEGORIAS_SERVICIO,
  COMBUSTIBLES,
  ESTADOS_UNIDAD,
  TIPOS_DOCUMENTO_UNIDAD,
  type AlertaMantenimiento,
  type EstadoVigenciaDocumento,
} from '@actio/shared';
import { z } from 'zod';

export const PLACA_REGEX = /^[A-Z0-9-]{5,15}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DOCUMENTO_POR_VENCER_DIAS = 30;

export function normalizePlaca(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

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

const optionalNullableAnio = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return Number(val);
  },
  z
    .number()
    .int('El año debe ser entero.')
    .min(1980, 'El año debe ser mayor o igual a 1980.')
    .max(2100, 'El año no puede superar 2100.')
    .nullable()
    .optional(),
);

const optionalNullableIsoDate = z.preprocess(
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
    .regex(ISO_DATE_REGEX, 'La fecha debe tener formato YYYY-MM-DD.')
    .refine((s) => {
      const parsed = parseIsoDateUtc(s);
      return parsed !== null;
    }, 'La fecha proporcionada no es válida.')
    .nullable()
    .optional(),
);

export function parseIsoDateUtc(value: string): Date | null {
  if (!ISO_DATE_REGEX.test(value)) return null;
  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function formatDateOnlyIso(date: Date | null): string | null {
  if (!date) return null;
  return date.toISOString().slice(0, 10);
}

export interface MantenimientoPreventivoResult {
  kmProximoMantenimiento: number;
  kmRestantesMantenimiento: number;
  alertaMantenimiento: AlertaMantenimiento;
}

export function calcularMantenimientoPreventivo(
  kilometraje: number,
  intervaloMantKm: number,
): MantenimientoPreventivoResult {
  const intervalo = Math.max(1, intervaloMantKm);
  const kmActual = Math.max(0, kilometraje);

  if (kmActual === 0) {
    return {
      kmProximoMantenimiento: intervalo,
      kmRestantesMantenimiento: intervalo,
      alertaMantenimiento: 'OK',
    };
  }

  if (kmActual % intervalo === 0) {
    return {
      kmProximoMantenimiento: kmActual,
      kmRestantesMantenimiento: 0,
      alertaMantenimiento: 'VENCIDO',
    };
  }

  const proximo = Math.ceil(kmActual / intervalo) * intervalo;
  const restantes = proximo - kmActual;
  const umbralProximo = Math.min(500, Math.round(intervalo * 0.1));

  return {
    kmProximoMantenimiento: proximo,
    kmRestantesMantenimiento: restantes,
    alertaMantenimiento: restantes <= umbralProximo ? 'PROXIMO' : 'OK',
  };
}

export interface VigenciaDocumentoResult {
  estadoVigencia: EstadoVigenciaDocumento;
  diasParaVencer: number | null;
}

export function calcularVigenciaDocumento(
  fechaVencimiento: Date | null,
  referencia: Date = new Date(),
): VigenciaDocumentoResult {
  if (!fechaVencimiento) {
    return {
      estadoVigencia: 'SIN_VENCIMIENTO',
      diasParaVencer: null,
    };
  }

  const refUtcMs = Date.UTC(
    referencia.getUTCFullYear(),
    referencia.getUTCMonth(),
    referencia.getUTCDate(),
  );
  const vencUtcMs = Date.UTC(
    fechaVencimiento.getUTCFullYear(),
    fechaVencimiento.getUTCMonth(),
    fechaVencimiento.getUTCDate(),
  );

  const diasParaVencer = Math.round((vencUtcMs - refUtcMs) / MS_PER_DAY);

  if (diasParaVencer < 0) {
    return { estadoVigencia: 'VENCIDO', diasParaVencer };
  }
  if (diasParaVencer <= DOCUMENTO_POR_VENCER_DIAS) {
    return { estadoVigencia: 'POR_VENCER', diasParaVencer };
  }
  return { estadoVigencia: 'VIGENTE', diasParaVencer };
}

export const unidadDisponibilidadQuerySchema = z.object({
  placa: z
    .string()
    .transform(normalizePlaca)
    .refine(
      (v) => PLACA_REGEX.test(v),
      'La placa debe tener entre 5 y 15 caracteres alfanuméricos o guion.',
    ),
  excludeId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .pipe(z.string().uuid('excludeId debe ser UUID válido').optional()),
});

export const listUnidadesQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  origen: z.enum(['all', 'propia', 'proveedor']).optional().default('all'),
  idProveedor: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .pipe(z.string().uuid('idProveedor debe ser UUID válido').optional()),
  estado: z
    .enum(['all', ...ESTADOS_UNIDAD])
    .optional()
    .default('all')
    .transform((v) => (v === 'all' ? undefined : v)),
  combustible: z
    .enum(['all', ...COMBUSTIBLES])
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

export const createUnidadSchema = z.object({
  idProveedor: optionalNullableUuid,
  placa: z
    .string()
    .transform(normalizePlaca)
    .refine(
      (v) => PLACA_REGEX.test(v),
      'La placa debe tener entre 5 y 15 caracteres alfanuméricos o guion (ej. VFA-707).',
    ),
  marca: z
    .string()
    .trim()
    .min(2, 'La marca de la unidad es obligatoria.')
    .max(120, 'Máximo 120 caracteres.'),
  modelo: z
    .string()
    .trim()
    .min(1, 'El modelo de la unidad es obligatorio.')
    .max(120, 'Máximo 120 caracteres.'),
  tipoUnidad: z
    .string()
    .trim()
    .min(2, 'El tipo de unidad es obligatorio.')
    .max(50, 'Máximo 50 caracteres.'),
  combustible: z.enum(COMBUSTIBLES),
  color: optionalNullableText(40),
  anio: optionalNullableAnio,
  kilometraje: z.coerce
    .number()
    .int('El kilometraje debe ser un número entero.')
    .min(0, 'El kilometraje no puede ser negativo.')
    .max(9999999, 'El kilometraje excede el máximo permitido.')
    .optional()
    .default(0),
  intervaloMantKm: z.coerce
    .number()
    .int('El intervalo de mantenimiento debe ser un número entero.')
    .min(500, 'El intervalo mínimo es 500 km.')
    .max(100000, 'El intervalo máximo es 100,000 km.')
    .optional()
    .default(5000),
  estado: z.enum(ESTADOS_UNIDAD).optional().default('DISPONIBLE'),
  fotosUrls: z
    .array(
      z
        .string()
        .trim()
        .max(500, 'Máximo 500 caracteres.')
        .refine((value) => {
          try {
            const parsed = new URL(value);
            return parsed.protocol === 'https:' && Boolean(parsed.hostname);
          } catch {
            return false;
          }
        }, 'La URL de la foto debe usar protocolo seguro https://'),
    )
    .max(20)
    .optional()
    .default([]),
  activo: z.boolean().optional().default(true),
});

export const updateUnidadSchema = createUnidadSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

const baseUnidadDocumentoSchema = z.object({
  tipoDocumento: z.enum(TIPOS_DOCUMENTO_UNIDAD),
  numeroDocumento: optionalNullableText(80),
  entidadEmisora: optionalNullableText(120),
  fechaEmision: optionalNullableIsoDate,
  fechaVencimiento: optionalNullableIsoDate,
  observaciones: optionalNullableText(500),
  activo: z.boolean().optional().default(true),
});

export const createUnidadDocumentoSchema = baseUnidadDocumentoSchema.superRefine((data, ctx) => {
  if (data.fechaEmision && data.fechaVencimiento && data.fechaVencimiento < data.fechaEmision) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['fechaVencimiento'],
      message: 'La fecha de vencimiento no puede ser anterior a la fecha de emisión.',
    });
  }
});

export const updateUnidadDocumentoSchema = baseUnidadDocumentoSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  })
  .superRefine((data, ctx) => {
    if (data.fechaEmision && data.fechaVencimiento && data.fechaVencimiento < data.fechaEmision) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fechaVencimiento'],
        message: 'La fecha de vencimiento no puede ser anterior a la fecha de emisión.',
      });
    }
  });

export const listServiciosQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  activo: z
    .enum(['true', 'false', 'all'])
    .optional()
    .default('true')
    .transform((v) => {
      if (v === 'true') return true;
      if (v === 'false') return false;
      return undefined;
    }),
  esTercerizable: z
    .enum(['true', 'false', 'all'])
    .optional()
    .default('all')
    .transform((v) => {
      if (v === 'true') return true;
      if (v === 'false') return false;
      return undefined;
    }),
  categoria: z
    .enum(['all', ...CATEGORIAS_SERVICIO])
    .optional()
    .default('all')
    .transform((v) => (v === 'all' ? undefined : v)),
});

export type CreateUnidadParsed = z.infer<typeof createUnidadSchema>;
export type UpdateUnidadParsed = z.infer<typeof updateUnidadSchema>;
export type CreateUnidadDocumentoParsed = z.infer<typeof createUnidadDocumentoSchema>;
export type UpdateUnidadDocumentoParsed = z.infer<typeof updateUnidadDocumentoSchema>;
