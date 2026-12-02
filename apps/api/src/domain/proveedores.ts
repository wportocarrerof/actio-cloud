import {
  CATEGORIAS_SERVICIO,
  MONEDAS,
  TIPOS_CUENTA_BANCARIA,
  UNIDADES_MEDIDA,
} from '@actio/shared';
import { z } from 'zod';
import { normalizeRucDni, RUC_DNI_REGEX, UBIGEO_INEI_REGEX } from './clientes.js';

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

const requiredUbigeo = z
  .string()
  .trim()
  .regex(UBIGEO_INEI_REGEX, 'Debe seleccionar una ubicación válida (Departamento, Provincia y Distrito).');

export const proveedorDisponibilidadQuerySchema = z.object({
  docProveedor: z
    .string()
    .transform(normalizeRucDni)
    .refine((v) => RUC_DNI_REGEX.test(v), 'El RUC/DNI debe tener 8 u 11 dígitos numéricos.'),
  excludeId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .pipe(z.string().uuid('excludeId debe ser UUID válido').optional()),
});

export const listProveedoresQuerySchema = z.object({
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
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

export const createProveedorSchema = z.object({
  nomProveedor: z
    .string()
    .trim()
    .min(2, 'El nombre o razón social del proveedor es obligatorio.')
    .max(200, 'Máximo 200 caracteres.'),
  docProveedor: z
    .string()
    .transform(normalizeRucDni)
    .refine((v) => RUC_DNI_REGEX.test(v), 'El RUC/DNI debe tener 8 u 11 dígitos numéricos.'),
  dirProveedor: optionalNullableText(500),
  nomContacto: optionalNullableText(120),
  telefProveedor: optionalNullableText(30),
  emailProveedor: optionalNullableEmail,
  ubigeoDistInei: requiredUbigeo,
  activo: z.boolean().optional().default(true),
});

export const updateProveedorSchema = createProveedorSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

export const createCuentaBancariaSchema = z
  .object({
    banco: z
      .string()
      .trim()
      .min(2, 'El nombre del banco es obligatorio.')
      .max(80, 'Máximo 80 caracteres.'),
    tipoCuenta: z.enum(TIPOS_CUENTA_BANCARIA).optional().default('CORRIENTE'),
    moneda: z.enum(MONEDAS).optional().default('PEN'),
    numeroCuenta: z
      .string()
      .trim()
      .min(4, 'El número de cuenta es obligatorio.')
      .max(50, 'Máximo 50 caracteres.'),
    cci: optionalNullableText(30),
    titular: optionalNullableText(200),
    esPrincipal: z.boolean().optional().default(false),
    activo: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.tipoCuenta === 'DETRACCION_BN' && data.moneda !== 'PEN') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['moneda'],
        message: 'Las cuentas de detracción del Banco de la Nación deben estar en moneda PEN.',
      });
    }
  });

export const updateCuentaBancariaSchema = z
  .object({
    banco: z
      .string()
      .trim()
      .min(2, 'El nombre del banco es obligatorio.')
      .max(80, 'Máximo 80 caracteres.')
      .optional(),
    tipoCuenta: z.enum(TIPOS_CUENTA_BANCARIA).optional(),
    moneda: z.enum(MONEDAS).optional(),
    numeroCuenta: z
      .string()
      .trim()
      .min(4, 'El número de cuenta es obligatorio.')
      .max(50, 'Máximo 50 caracteres.')
      .optional(),
    cci: optionalNullableText(30),
    titular: optionalNullableText(200),
    esPrincipal: z.boolean().optional(),
    activo: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

export type CreateProveedorParsed = z.infer<typeof createProveedorSchema>;
export type UpdateProveedorParsed = z.infer<typeof updateProveedorSchema>;
export type CreateCuentaBancariaParsed = z.infer<typeof createCuentaBancariaSchema>;
export type UpdateCuentaBancariaParsed = z.infer<typeof updateCuentaBancariaSchema>;

const optionalNullableCosto = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    if (typeof val === 'string') return Number(val.trim());
    return val;
  },
  z
    .number({ invalid_type_error: 'El costo referencial debe ser numérico.' })
    .finite('El costo referencial debe ser un número válido.')
    .min(0, 'El costo referencial no puede ser negativo.')
    .max(99999999, 'El costo referencial excede el máximo permitido.')
    .refine(
      (n) => Math.round(n * 10000) === n * 10000,
      'El costo referencial admite como máximo 4 decimales.',
    )
    .nullable()
    .optional(),
);

const optionalNullableMoneda = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  },
  z.enum(MONEDAS).nullable().optional(),
);

const optionalNullableUnidadMedida = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  },
  z.enum(UNIDADES_MEDIDA).nullable().optional(),
);

export const createProveedorServicioSchema = z
  .object({
    idServicio: z.string().uuid('Debe seleccionar un servicio válido.'),
    descripcionTarifa: z
      .string()
      .trim()
      .min(2, 'Ingrese una descripción clara de la tarifa de compra (mín. 2 caracteres).')
      .max(200, 'Máximo 200 caracteres.'),
    moneda: optionalNullableMoneda,
    costoReferencial: optionalNullableCosto,
    unidadMedida: optionalNullableUnidadMedida,
    observaciones: optionalNullableText(500),
    activo: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (
      data.costoReferencial !== undefined &&
      data.costoReferencial !== null &&
      !data.moneda
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['moneda'],
        message: 'Debe seleccionar la moneda cuando ingresa un costo de compra.',
      });
    }
  });

export const updateProveedorServicioSchema = z
  .object({
    descripcionTarifa: z
      .string()
      .trim()
      .min(2, 'Ingrese una descripción clara de la tarifa de compra (mín. 2 caracteres).')
      .max(200, 'Máximo 200 caracteres.')
      .optional(),
    moneda: optionalNullableMoneda,
    costoReferencial: optionalNullableCosto,
    unidadMedida: optionalNullableUnidadMedida,
    observaciones: optionalNullableText(500),
    activo: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  })
  .superRefine((data, ctx) => {
    if (
      data.costoReferencial !== undefined &&
      data.costoReferencial !== null &&
      data.moneda === null
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['moneda'],
        message: 'Debe seleccionar la moneda cuando ingresa un costo de compra.',
      });
    }
  });

export const listProveedorServiciosQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  idProveedor: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .pipe(z.string().uuid('idProveedor debe ser UUID válido').optional()),
  idServicio: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .pipe(z.string().uuid('idServicio debe ser UUID válido').optional()),
  categoria: z
    .enum(['all', ...CATEGORIAS_SERVICIO])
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
  limit: z.coerce.number().int().min(1).max(200).optional().default(100),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

export type ListProveedorServiciosQuery = z.infer<typeof listProveedorServiciosQuerySchema>;
export type CreateProveedorServicioParsed = z.infer<typeof createProveedorServicioSchema>;
export type UpdateProveedorServicioParsed = z.infer<typeof updateProveedorServicioSchema>;
