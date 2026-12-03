import {
  EMPRESA_LOGO_MAX_BYTES,
  EMPRESA_LOGO_MIME_TYPES,
  MONEDAS,
  TIPOS_CUENTA_BANCARIA,
  type EmpresaLogoMimeType,
} from '@actio/shared';
import { z } from 'zod';
import { UBIGEO_INEI_REGEX } from './clientes.js';

export const RUC_EMPRESA_REGEX = /^\d{11}$/;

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
    z.string().max(maxLength, `Máximo ${maxLength} caracteres.`).nullable().optional(),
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
    .email('Ingrese un correo electrónico válido.')
    .max(150, 'Máximo 150 caracteres.')
    .nullable()
    .optional(),
);

const optionalNullableUrl = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.length === 0) return null;
      return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    }
    return val;
  },
  z
    .string()
    .max(200, 'Máximo 200 caracteres.')
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return (
          (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
          parsed.hostname.includes('.') &&
          !parsed.hostname.startsWith('.') &&
          !parsed.hostname.endsWith('.')
        );
      } catch {
        return false;
      }
    }, 'Ingrese una página web válida (ej. www.actioperu.com o https://actioperu.com).')
    .nullable()
    .optional(),
);

const requiredUbigeo = z
  .string()
  .trim()
  .regex(
    UBIGEO_INEI_REGEX,
    'Debe seleccionar una ubicación válida (Departamento, Provincia y Distrito).',
  );

export function normalizeRucEmpresa(value: string): string {
  return value.replace(/\s+/g, '').trim();
}

export const updateEmpresaConfiguracionSchema = z.object({
  ruc: z
    .string()
    .transform(normalizeRucEmpresa)
    .refine((v) => RUC_EMPRESA_REGEX.test(v), 'El RUC de la empresa debe tener exactamente 11 dígitos.'),
  razonSocial: z
    .string()
    .trim()
    .min(2, 'La razón social es obligatoria.')
    .max(200, 'Máximo 200 caracteres.'),
  nombreComercial: optionalNullableText(200),
  coberturaTexto: optionalNullableText(200),
  correoFacturacion: optionalNullableEmail,
  telefono: optionalNullableText(40),
  sitioWeb: optionalNullableUrl,
  direccion: optionalNullableText(500),
  ubigeoDistInei: requiredUbigeo,
  codigoPostal: optionalNullableText(20),
  cuentaDetraccionBn: optionalNullableText(50),
  condicionesCotizacion: optionalNullableText(2000),
  pieDocumento: optionalNullableText(250),
});

export type UpdateEmpresaConfiguracionDto = z.infer<typeof updateEmpresaConfiguracionSchema>;

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

export const uploadEmpresaLogoSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, 'El nombre de archivo es obligatorio.')
    .max(180, 'Máximo 180 caracteres.'),
  mimeType: z.enum(EMPRESA_LOGO_MIME_TYPES, {
    errorMap: () => ({ message: 'Solo se admiten imágenes PNG, JPG o WebP.' }),
  }),
  dataBase64: z
    .string()
    .trim()
    .min(16, 'El archivo de imagen está vacío o es inválido.')
    .transform((raw) => raw.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').replace(/\s+/g, ''))
    .refine((clean) => clean.length % 4 === 0 && BASE64_PATTERN.test(clean), {
      message: 'El contenido base64 de la imagen es inválido.',
    }),
});

export type UploadEmpresaLogoDto = z.infer<typeof uploadEmpresaLogoSchema>;

/**
 * Inspecciona los bytes iniciales (magic numbers) para validar el tipo real de la imagen.
 */
export function detectImageMimeType(bytes: Buffer): EmpresaLogoMimeType | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF .... WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export function validateDecodedLogo(
  bytes: Buffer,
  declaredMimeType: EmpresaLogoMimeType,
): { ok: true; mimeType: EmpresaLogoMimeType } | { ok: false; message: string } {
  if (bytes.length === 0) {
    return { ok: false, message: 'El archivo del logo está vacío.' };
  }
  if (bytes.length > EMPRESA_LOGO_MAX_BYTES) {
    return { ok: false, message: 'El logo excede el tamaño máximo permitido de 2 MB.' };
  }
  const detected = detectImageMimeType(bytes);
  if (!detected) {
    return { ok: false, message: 'El archivo no es una imagen PNG, JPG o WebP válida.' };
  }
  if (detected !== declaredMimeType) {
    return {
      ok: false,
      message: 'El contenido del archivo no coincide con el formato de imagen declarado.',
    };
  }
  return { ok: true, mimeType: detected };
}

export const createCuentaBancariaEmpresaSchema = z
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
    mostrarEnDocumentos: z.boolean().optional().default(true),
    activo: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.tipoCuenta === 'DETRACCION_BN' && data.moneda !== 'PEN') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['moneda'],
        message: 'Una cuenta de Detracción (Banco de la Nación) debe estar expresada en Soles (PEN).',
      });
    }
  });

export type CreateCuentaBancariaEmpresaDto = z.infer<typeof createCuentaBancariaEmpresaSchema>;

export const updateCuentaBancariaEmpresaSchema = z
  .object({
    banco: z.string().trim().min(2, 'El nombre del banco es obligatorio.').max(80).optional(),
    tipoCuenta: z.enum(TIPOS_CUENTA_BANCARIA).optional(),
    moneda: z.enum(MONEDAS).optional(),
    numeroCuenta: z.string().trim().min(4, 'El número de cuenta es obligatorio.').max(50).optional(),
    cci: optionalNullableText(30),
    titular: optionalNullableText(200),
    esPrincipal: z.boolean().optional(),
    mostrarEnDocumentos: z.boolean().optional(),
    activo: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  })
  .superRefine((data, ctx) => {
    if (data.tipoCuenta === 'DETRACCION_BN' && data.moneda && data.moneda !== 'PEN') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['moneda'],
        message: 'Una cuenta de Detracción (Banco de la Nación) debe estar expresada en Soles (PEN).',
      });
    }
  });

export type UpdateCuentaBancariaEmpresaDto = z.infer<typeof updateCuentaBancariaEmpresaSchema>;
