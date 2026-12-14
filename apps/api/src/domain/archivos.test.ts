import {
  DOCUMENTO_ADJUNTO_MAX_BYTES,
  DOCUMENTO_ADJUNTO_MIME_TYPES,
  FOTO_UNIDAD_MAX_BYTES,
  FOTO_UNIDAD_MIME_TYPES,
} from '@actio/shared';
import { describe, expect, it } from 'vitest';
import {
  buildStorageKey,
  createUnidadFotoMetaSchema,
  detectBinaryMimeType,
  sanitizeOriginalFileName,
  validateUploadedFile,
} from './archivos.js';
import { assertSafeStorageKey } from '../lib/storage.js';

const SAMPLE_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const SAMPLE_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const SAMPLE_WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const SAMPLE_PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF', 'utf8');

describe('dominio archivos — detección magic bytes y validaciones', () => {
  it('detecta PNG, JPEG, WebP y PDF por magic numbers', () => {
    expect(detectBinaryMimeType(SAMPLE_PNG)).toBe('image/png');
    expect(detectBinaryMimeType(SAMPLE_JPEG)).toBe('image/jpeg');
    expect(detectBinaryMimeType(SAMPLE_WEBP)).toBe('image/webp');
    expect(detectBinaryMimeType(SAMPLE_PDF)).toBe('application/pdf');
    expect(detectBinaryMimeType(Buffer.from('<html>not an image</html>'))).toBeNull();
  });

  it('rechaza PDF cuando solo se permiten fotografías de unidad', () => {
    const res = validateUploadedFile(SAMPLE_PDF, {
      allowedMimeTypes: FOTO_UNIDAD_MIME_TYPES,
      maxBytes: FOTO_UNIDAD_MAX_BYTES,
      label: 'fotografía de la unidad',
    });
    expect(res.ok).toBe(false);
  });

  it('acepta PDF e imágenes en adjuntos de documentos vehiculares', () => {
    const pdfRes = validateUploadedFile(SAMPLE_PDF, {
      allowedMimeTypes: DOCUMENTO_ADJUNTO_MIME_TYPES,
      maxBytes: DOCUMENTO_ADJUNTO_MAX_BYTES,
      label: 'documento vehicular',
    });
    expect(pdfRes.ok).toBe(true);
    if (pdfRes.ok) {
      expect(pdfRes.mimeType).toBe('application/pdf');
      expect(pdfRes.extension).toBe('pdf');
      expect(pdfRes.sha256).toHaveLength(64);
    }

    const imgRes = validateUploadedFile(SAMPLE_JPEG, {
      allowedMimeTypes: DOCUMENTO_ADJUNTO_MIME_TYPES,
      maxBytes: DOCUMENTO_ADJUNTO_MAX_BYTES,
      label: 'documento vehicular',
    });
    expect(imgRes.ok).toBe(true);
  });

  it('rechaza PDF truncado sin marcador %%EOF o con acciones ejecutables (/JavaScript)', () => {
    const truncatedPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'utf8');
    const truncRes = validateUploadedFile(truncatedPdf, {
      allowedMimeTypes: DOCUMENTO_ADJUNTO_MIME_TYPES,
      maxBytes: DOCUMENTO_ADJUNTO_MAX_BYTES,
      label: 'documento vehicular',
    });
    expect(truncRes.ok).toBe(false);

    const jsPdf = Buffer.from(
      '%PDF-1.7\n1 0 obj\n<< /S /JavaScript /JS (app.alert(1)) >>\nendobj\n%%EOF\n',
      'utf8',
    );
    const jsRes = validateUploadedFile(jsPdf, {
      allowedMimeTypes: DOCUMENTO_ADJUNTO_MIME_TYPES,
      maxBytes: DOCUMENTO_ADJUNTO_MAX_BYTES,
      label: 'documento vehicular',
    });
    expect(jsRes.ok).toBe(false);

    const launchPdf = Buffer.from(
      '%PDF-1.7\n1 0 obj\n<< /S /Launch /F (calc.exe) >>\nendobj\n%%EOF\n',
      'utf8',
    );
    expect(
      validateUploadedFile(launchPdf, {
        allowedMimeTypes: DOCUMENTO_ADJUNTO_MIME_TYPES,
        maxBytes: DOCUMENTO_ADJUNTO_MAX_BYTES,
        label: 'documento vehicular',
      }).ok,
    ).toBe(false);

    // Token similar pero con sufijo alfanumérico (no es acción /JavaScript)
    const benignPdf = Buffer.from(
      '%PDF-1.7\n1 0 obj\n<< /JavaScriptInfo (metadata) >>\nendobj\n%%EOF\n',
      'utf8',
    );
    expect(
      validateUploadedFile(benignPdf, {
        allowedMimeTypes: DOCUMENTO_ADJUNTO_MIME_TYPES,
        maxBytes: DOCUMENTO_ADJUNTO_MAX_BYTES,
        label: 'documento vehicular',
      }).ok,
    ).toBe(true);
  });

  it('rechaza archivos vacíos o que exceden el límite configurado', () => {
    const emptyRes = validateUploadedFile(Buffer.alloc(0), {
      allowedMimeTypes: FOTO_UNIDAD_MIME_TYPES,
      maxBytes: FOTO_UNIDAD_MAX_BYTES,
      label: 'fotografía',
    });
    expect(emptyRes.ok).toBe(false);

    const tooLarge = Buffer.concat([SAMPLE_PNG, Buffer.alloc(1024)]);
    const sizeRes = validateUploadedFile(tooLarge, {
      allowedMimeTypes: FOTO_UNIDAD_MIME_TYPES,
      maxBytes: 100,
      label: 'fotografía',
    });
    expect(sizeRes.ok).toBe(false);
  });

  it('sanitiza nombres originales y protege claves de storage contra path traversal', () => {
    expect(sanitizeOriginalFileName('../../etc/passwd', 'jpg')).toBe('passwd');
    expect(sanitizeOriginalFileName('  ', 'png')).toBe('archivo.png');

    const key = buildStorageKey('unidades/abc/fotos', 'jpg', new Date('2026-12-01T12:00:00Z'));
    expect(key).toMatch(/^unidades\/abc\/fotos\/2026\/12\/[0-9a-f-]+\.jpg$/);
    expect(assertSafeStorageKey(key)).toBe(key);

    expect(() => assertSafeStorageKey('../secret.jpg')).toThrow();
    expect(() => assertSafeStorageKey('/etc/passwd')).toThrow();
    expect(() => assertSafeStorageKey('unidades//foto.jpg')).toThrow();
  });

  it('parsea metadatos multipart de fotos de unidad', () => {
    const parsed = createUnidadFotoMetaSchema.parse({
      categoria: 'FRONTAL',
      descripcion: '  Vista frontal sin golpes  ',
      fechaToma: '2026-12-01',
      esPortada: 'true',
    });
    expect(parsed).toEqual({
      categoria: 'FRONTAL',
      descripcion: 'Vista frontal sin golpes',
      fechaToma: '2026-12-01',
      esPortada: true,
    });
  });
});
