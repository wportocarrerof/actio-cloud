import { createHash, randomUUID } from 'node:crypto';
import {
  CATEGORIAS_FOTO_UNIDAD,
  type DocumentoAdjuntoMimeType,
  type FotoUnidadMimeType,
} from '@actio/shared';
import { z } from 'zod';
import { parseIsoDateUtc } from './flota.js';

export type SupportedBinaryMimeType = FotoUnidadMimeType | DocumentoAdjuntoMimeType;

const MIME_TO_EXTENSION: Record<SupportedBinaryMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const FORBIDDEN_PDF_TOKENS = [
  Buffer.from('/JavaScript', 'ascii'),
  Buffer.from('/Launch', 'ascii'),
  Buffer.from('/RichMedia', 'ascii'),
  Buffer.from('/SubmitForm', 'ascii'),
] as const;

function isAsciiWordByte(byte: number): boolean {
  return (
    (byte >= 0x30 && byte <= 0x39) || // 0-9
    (byte >= 0x41 && byte <= 0x5a) || // A-Z
    (byte >= 0x61 && byte <= 0x7a) || // a-z
    byte === 0x5f // _
  );
}

function hasExecutablePdfAction(bytes: Buffer): boolean {
  for (const token of FORBIDDEN_PDF_TOKENS) {
    let idx = bytes.indexOf(token);
    while (idx !== -1) {
      const nextByte = bytes[idx + token.length];
      if (nextByte === undefined || !isAsciiWordByte(nextByte)) {
        return true;
      }
      idx = bytes.indexOf(token, idx + 1);
    }
  }
  return false;
}

/**
 * Inspecciona los bytes iniciales (magic numbers) para determinar el tipo real del archivo.
 */
export function detectBinaryMimeType(bytes: Buffer): SupportedBinaryMimeType | null {
  if (bytes.length < 5) return null;

  // PDF: %PDF- (25 50 44 46 2D)
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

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

export interface ValidateUploadedFileOptions<T extends SupportedBinaryMimeType> {
  allowedMimeTypes: readonly T[];
  maxBytes: number;
  label: string;
}

export type ValidateUploadedFileResult<T extends SupportedBinaryMimeType> =
  | { ok: true; mimeType: T; extension: string; sha256: string }
  | { ok: false; message: string };

export function validateUploadedFile<T extends SupportedBinaryMimeType>(
  bytes: Buffer,
  options: ValidateUploadedFileOptions<T>,
): ValidateUploadedFileResult<T> {
  if (bytes.length === 0) {
    return { ok: false, message: `El archivo de ${options.label} está vacío.` };
  }

  if (bytes.length > options.maxBytes) {
    const maxMb = Math.round((options.maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      ok: false,
      message: `El archivo de ${options.label} excede el tamaño máximo permitido (${maxMb} MB).`,
    };
  }

  const detected = detectBinaryMimeType(bytes);
  if (!detected || !options.allowedMimeTypes.includes(detected as T)) {
    const formats = options.allowedMimeTypes
      .map((m) => MIME_TO_EXTENSION[m].toUpperCase())
      .join(', ');
    return {
      ok: false,
      message: `Formato de archivo no válido para ${options.label}. Solo se admiten: ${formats}.`,
    };
  }

  if (detected === 'application/pdf') {
    const tail = bytes.subarray(Math.max(0, bytes.length - 1024)).toString('latin1');
    if (!tail.includes('%%EOF')) {
      return {
        ok: false,
        message: `El archivo PDF de ${options.label} está incompleto o dañado.`,
      };
    }

    if (hasExecutablePdfAction(bytes)) {
      return {
        ok: false,
        message: 'Por seguridad no se admiten archivos PDF con scripts o acciones ejecutables.',
      };
    }
  }

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  return {
    ok: true,
    mimeType: detected as T,
    extension: MIME_TO_EXTENSION[detected],
    sha256,
  };
}

export function sanitizeOriginalFileName(rawName: string | undefined, fallbackExt: string): string {
  const leaf = (rawName ?? '').replace(/\\/g, '/').split('/').pop() ?? '';
  const base = Array.from(leaf)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f && !'<>:"|?*'.includes(ch);
    })
    .join('')
    .trim();

  if (!base) {
    return `archivo.${fallbackExt}`;
  }
  return base.slice(0, 255);
}

export function buildStorageKey(namespace: string, extension: string, now = new Date()): string {
  const cleanNamespace = namespace.replace(/[^a-z0-9/_-]/gi, '').replace(/^\/+|\/+$/g, '');
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${cleanNamespace}/${year}/${month}/${randomUUID()}.${extension}`;
}

export function buildArchivoUrl(idArchivo: string, sha256: string): string {
  return `/api/archivos/${idArchivo}/contenido?v=${sha256.slice(0, 12)}`;
}

export function buildArchivoDownloadUrl(idArchivo: string, sha256: string): string {
  return `/api/archivos/${idArchivo}/contenido?v=${sha256.slice(0, 12)}&download=1`;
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
    z.string().max(maxLength, `Máximo ${maxLength} caracteres.`).nullable().optional(),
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
    .refine((s) => parseIsoDateUtc(s) !== null, 'La fecha proporcionada no es válida.')
    .nullable()
    .optional(),
);

const booleanFromMultipart = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'on') return true;
    if (lower === 'false' || lower === '0' || lower === 'off') return false;
  }
  return val;
}, z.boolean().optional());

export const createUnidadFotoMetaSchema = z.object({
  categoria: z.enum(CATEGORIAS_FOTO_UNIDAD).optional().default('OTRO'),
  descripcion: optionalNullableText(300),
  fechaToma: optionalNullableIsoDate,
  esPortada: booleanFromMultipart.default(false),
});

export const updateUnidadFotoSchema = z
  .object({
    categoria: z.enum(CATEGORIAS_FOTO_UNIDAD).optional(),
    descripcion: optionalNullableText(300),
    fechaToma: optionalNullableIsoDate,
    orden: z.coerce
      .number()
      .int('El orden debe ser un entero.')
      .min(0, 'El orden no puede ser negativo.')
      .max(9999, 'El orden excede el máximo permitido.')
      .optional(),
    esPortada: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar.',
  });

export type CreateUnidadFotoMetaParsed = z.infer<typeof createUnidadFotoMetaSchema>;
export type UpdateUnidadFotoParsed = z.infer<typeof updateUnidadFotoSchema>;
