import { TIPOS_CONTACTO } from '@actio/shared';
import { z } from 'zod';

export const RUC_DNI_REGEX = /^(\d{8}|\d{11})$/;
export const CODIGO_PREFIJO_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,14}$/;
export const UBIGEO_INEI_REGEX = /^\d{6}$/;

export function normalizeRucDni(value: string): string {
  return value.trim();
}

export function normalizeCodigoPrefijo(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeOptionalText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

const optionalNullableText = (maxLength: number) =>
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
    z.string().max(maxLength, `Máximo ${maxLength} caracteres`).nullable().optional(),
  );

const optionalNullableEmail = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim().toLowerCase();
      return trimmed.length > 0 ? trimmed : null;
    }
    return val;
  },
  z
    .string()
    .email('Correo electrónico inválido')
    .max(150, 'Máximo 150 caracteres')
    .nullable()
    .optional(),
);

export const uuidSchema = z.string().uuid('Identificador UUID inválido');

export const ubigeoQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const ubigeoProvinciasQuerySchema = z.object({
  departamento: z
    .string()
    .trim()
    .regex(/^\d{2}$/, 'El código de departamento INEI debe tener 2 dígitos.'),
});

export const ubigeoDistritosQuerySchema = z.object({
  provincia: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'El código de provincia INEI debe tener 4 dígitos.'),
});

export const clienteDisponibilidadQuerySchema = z
  .object({
    codigoPrefijo: z
      .string()
      .transform(normalizeCodigoPrefijo)
      .refine((v) => v.length === 0 || CODIGO_PREFIJO_REGEX.test(v), 'Prefijo inválido.')
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    rucDni: z
      .string()
      .transform(normalizeRucDni)
      .refine((v) => v.length === 0 || RUC_DNI_REGEX.test(v), 'RUC/DNI inválido.')
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    excludeId: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .pipe(z.string().uuid('excludeId debe ser UUID válido').optional()),
  })
  .refine((d) => Boolean(d.codigoPrefijo || d.rucDni), {
    message: 'Debe especificar codigoPrefijo o rucDni para verificar disponibilidad.',
  });

export const listClientesQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  activo: z
    .enum(['true', 'false', 'all'])
    .optional()
    .default('all')
    .transform((v) => {
      if (v === 'true') return true;
      if (v === 'false') return false;
      return undefined;
    }),
});

export const createClienteSchema = z.object({
  rucDni: z
    .string()
    .transform(normalizeRucDni)
    .refine((v) => RUC_DNI_REGEX.test(v), 'El RUC/DNI debe tener exactamente 8 o 11 dígitos.'),
  codigoPrefijo: z
    .string()
    .transform(normalizeCodigoPrefijo)
    .refine(
      (v) => CODIGO_PREFIJO_REGEX.test(v),
      'El prefijo debe tener entre 2 y 15 caracteres alfanuméricos (A-Z, 0-9, -, _).',
    ),
  ubigeoDistInei: z
    .string()
    .trim()
    .refine((v) => UBIGEO_INEI_REGEX.test(v), 'El código de Ubigeo INEI debe tener 6 dígitos.'),
  razonSocial: z
    .string()
    .trim()
    .min(2, 'La razón social debe tener al menos 2 caracteres.')
    .max(200, 'Máximo 200 caracteres.'),
  direccion: optionalNullableText(500),
  activo: z.boolean().optional().default(true),
});

export const updateClienteSchema = z
  .object({
    rucDni: z
      .string()
      .transform(normalizeRucDni)
      .refine((v) => RUC_DNI_REGEX.test(v), 'El RUC/DNI debe tener exactamente 8 o 11 dígitos.')
      .optional(),
    codigoPrefijo: z
      .string()
      .transform(normalizeCodigoPrefijo)
      .refine(
        (v) => CODIGO_PREFIJO_REGEX.test(v),
        'El prefijo debe tener entre 2 y 15 caracteres alfanuméricos (A-Z, 0-9, -, _).',
      )
      .optional(),
    ubigeoDistInei: z
      .string()
      .trim()
      .refine((v) => UBIGEO_INEI_REGEX.test(v), 'El código de Ubigeo INEI debe tener 6 dígitos.')
      .optional(),
    razonSocial: z
      .string()
      .trim()
      .min(2, 'La razón social debe tener al menos 2 caracteres.')
      .max(200, 'Máximo 200 caracteres.')
      .optional(),
    direccion: optionalNullableText(500),
    activo: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

const diaCorteMensualSchema = z
  .number({ invalid_type_error: 'El día de corte debe ser un número entero entre 1 y 31.' })
  .int('El día de corte debe ser un número entero.')
  .min(1, 'El día de corte mínimo es 1.')
  .max(31, 'El día de corte máximo es 31.')
  .nullable()
  .optional();

export const createOperacionSchema = z.object({
  ubigeoDistInei: z
    .string()
    .trim()
    .refine((v) => UBIGEO_INEI_REGEX.test(v), 'El código de Ubigeo INEI debe tener 6 dígitos.'),
  nombreOperacion: z
    .string()
    .trim()
    .min(2, 'El nombre de la operación debe tener al menos 2 caracteres.')
    .max(100, 'Máximo 100 caracteres.'),
  ciudadSede: z
    .string()
    .trim()
    .min(2, 'La ciudad/sede debe tener al menos 2 caracteres.')
    .max(80, 'Máximo 80 caracteres.'),
  diaCorteMensual: diaCorteMensualSchema,
  requiereOc: z.boolean().optional().default(false),
  requiereHes: z.boolean().optional().default(false),
  requiereOs: z.boolean().optional().default(false),
  requiereFirmaVal: z.boolean().optional().default(false),
  activo: z.boolean().optional().default(true),
});

export const updateOperacionSchema = z
  .object({
    ubigeoDistInei: z
      .string()
      .trim()
      .refine((v) => UBIGEO_INEI_REGEX.test(v), 'El código de Ubigeo INEI debe tener 6 dígitos.')
      .optional(),
    nombreOperacion: z
      .string()
      .trim()
      .min(2, 'El nombre de la operación debe tener al menos 2 caracteres.')
      .max(100, 'Máximo 100 caracteres.')
      .optional(),
    ciudadSede: z
      .string()
      .trim()
      .min(2, 'La ciudad/sede debe tener al menos 2 caracteres.')
      .max(80, 'Máximo 80 caracteres.')
      .optional(),
    diaCorteMensual: diaCorteMensualSchema,
    requiereOc: z.boolean().optional(),
    requiereHes: z.boolean().optional(),
    requiereOs: z.boolean().optional(),
    requiereFirmaVal: z.boolean().optional(),
    activo: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

const optionalNullableUuid = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  },
  z.string().uuid('Identificador de operación inválido').nullable().optional(),
);

export const createContactoSchema = z.object({
  idOperacion: optionalNullableUuid,
  tipoContacto: z.enum(TIPOS_CONTACTO, {
    errorMap: () => ({ message: 'Tipo de contacto inválido (COM, OP o VAL).' }),
  }),
  nombre: z
    .string()
    .trim()
    .min(2, 'El nombre del contacto debe tener al menos 2 caracteres.')
    .max(120, 'Máximo 120 caracteres.'),
  telefono: optionalNullableText(30),
  email: optionalNullableEmail,
  activo: z.boolean().optional().default(true),
});

export const updateContactoSchema = z
  .object({
    idOperacion: optionalNullableUuid,
    tipoContacto: z
      .enum(TIPOS_CONTACTO, {
        errorMap: () => ({ message: 'Tipo de contacto inválido (COM, OP o VAL).' }),
      })
      .optional(),
    nombre: z
      .string()
      .trim()
      .min(2, 'El nombre del contacto debe tener al menos 2 caracteres.')
      .max(120, 'Máximo 120 caracteres.')
      .optional(),
    telefono: optionalNullableText(30),
    email: optionalNullableEmail,
    activo: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

export type CreateClienteParsed = z.infer<typeof createClienteSchema>;
export type UpdateClienteParsed = z.infer<typeof updateClienteSchema>;
export type CreateOperacionParsed = z.infer<typeof createOperacionSchema>;
export type UpdateOperacionParsed = z.infer<typeof updateOperacionSchema>;
export type CreateContactoParsed = z.infer<typeof createContactoSchema>;
export type UpdateContactoParsed = z.infer<typeof updateContactoSchema>;
