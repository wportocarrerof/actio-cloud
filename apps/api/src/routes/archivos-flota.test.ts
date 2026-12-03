import 'dotenv/config';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  ApiErrorResponse,
  UnidadDetalleDto,
  UnidadDocumentoDto,
  UnidadFotoDto,
} from '@actio/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import type { Env } from '../config/env.js';
import { rawPrisma } from '../lib/prisma.js';
import { LocalFilesystemStorageAdapter } from '../lib/storage.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 3001,
  TRUST_PROXY: false,
  CORS_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://postgres:test@localhost:5432/actio_dev?schema=public',
};

// 1x1 PNG válido (67 bytes)
const VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

// PDF mínimo válido
const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n', 'utf8');

function buildMultipartPayload(params: {
  boundary: string;
  fields?: Record<string, string>;
  file?: { name: string; filename: string; contentType: string; content: Buffer };
}): Buffer {
  const chunks: Buffer[] = [];
  const { boundary, fields = {}, file } = params;

  for (const [key, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`,
        'utf8',
      ),
    );
  }

  if (file) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
        'utf8',
      ),
    );
    chunks.push(file.content);
    chunks.push(Buffer.from('\r\n', 'utf8'));
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return Buffer.concat(chunks);
}

describe('Integración — Registro fotográfico de unidades y adjuntos en documentos', () => {
  let tempDir = '';
  let idUnidad = '';
  let idDocumento = '';
  const createdArchivoIds: string[] = [];
  const createdFotoIds: string[] = [];

  beforeAll(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'actio-storage-test-'));
    const suffix = String(Date.now()).slice(-6);
    const unidad = await rawPrisma.unidad.create({
      data: {
        placa: `TST-${suffix}`,
        marca: 'Toyota',
        modelo: 'Hilux',
        tipoUnidad: 'Camioneta Pickup',
        combustible: 'DIESEL',
        color: 'Blanco',
        anio: 2025,
        kilometraje: 12000,
      },
      select: { idUnidad: true },
    });
    idUnidad = unidad.idUnidad;

    const doc = await rawPrisma.unidadDocumento.create({
      data: {
        idUnidad,
        tipoDocumento: 'SOAT',
        numeroDocumento: `SOAT-TST-${suffix}`,
        entidadEmisora: 'Rímac',
      },
      select: { idDocumentoUnidad: true },
    });
    idDocumento = doc.idDocumentoUnidad;
  });

  afterAll(async () => {
    if (createdFotoIds.length > 0) {
      await rawPrisma.unidadFoto.deleteMany({
        where: { idFotoUnidad: { in: createdFotoIds } },
      });
    }
    if (idDocumento) {
      await rawPrisma.unidadDocumento.updateMany({
        where: { idDocumentoUnidad: idDocumento },
        data: { idArchivo: null },
      });
      await rawPrisma.unidadDocumento.deleteMany({
        where: { idDocumentoUnidad: idDocumento },
      });
    }
    if (createdArchivoIds.length > 0) {
      await rawPrisma.archivo.deleteMany({
        where: { idArchivo: { in: createdArchivoIds } },
      });
    }
    if (idUnidad) {
      await rawPrisma.unidad.deleteMany({ where: { idUnidad } });
    }
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
    await rawPrisma.$disconnect();
  });

  it('sube fotos, asigna portada automática, cambia portada, sirve binario con ETag/304 y promueve portada al eliminar', async () => {
    const storage = new LocalFilesystemStorageAdapter(tempDir);
    const app = await buildApp({ env: testEnv, logger: false, storage });

    try {
      // 1. Subir primera foto (debe quedar como portada automáticamente)
      const b1 = '----ActioTestBoundary1';
      const res1 = await app.inject({
        method: 'POST',
        url: `/api/unidades/${idUnidad}/fotos`,
        headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
        payload: buildMultipartPayload({
          boundary: b1,
          fields: {
            categoria: 'FRONTAL',
            descripcion: 'Frente completo',
            fechaToma: '2026-12-01',
          },
          file: {
            name: 'file',
            filename: 'frontal.png',
            contentType: 'image/png',
            content: VALID_PNG,
          },
        }),
      });

      expect(res1.statusCode).toBe(201);
      const foto1 = res1.json<UnidadFotoDto>();
      createdFotoIds.push(foto1.idFotoUnidad);
      createdArchivoIds.push(foto1.idArchivo);

      expect(foto1.categoria).toBe('FRONTAL');
      expect(foto1.esPortada).toBe(true);
      expect(foto1.archivo.mimeType).toBe('image/png');
      expect(foto1.archivo.url).toContain(`/api/archivos/${foto1.idArchivo}/contenido`);

      // 2. Descargar binario y comprobar ETag -> 304
      const binRes = await app.inject({ method: 'GET', url: foto1.archivo.url });
      expect(binRes.statusCode).toBe(200);
      expect(binRes.headers['content-type']).toBe('image/png');
      expect(binRes.rawPayload.equals(VALID_PNG)).toBe(true);
      const etag = String(binRes.headers.etag);

      const notModified = await app.inject({
        method: 'GET',
        url: foto1.archivo.url,
        headers: { 'if-none-match': etag },
      });
      expect(notModified.statusCode).toBe(304);

      // 3. Rechazar archivo no imagen en fotos de unidad
      const bBad = '----ActioTestBoundaryBad';
      const badRes = await app.inject({
        method: 'POST',
        url: `/api/unidades/${idUnidad}/fotos`,
        headers: { 'content-type': `multipart/form-data; boundary=${bBad}` },
        payload: buildMultipartPayload({
          boundary: bBad,
          file: {
            name: 'file',
            filename: 'falso.png',
            contentType: 'image/png',
            content: VALID_PDF,
          },
        }),
      });
      expect(badRes.statusCode).toBe(400);
      expect(badRes.json<ApiErrorResponse>().code).toBe('INVALID_UPLOAD_FILE');

      // 4. Subir segunda foto marcada como portada (debe desmarcar la primera atómicamente)
      const b2 = '----ActioTestBoundary2';
      const res2 = await app.inject({
        method: 'POST',
        url: `/api/unidades/${idUnidad}/fotos`,
        headers: { 'content-type': `multipart/form-data; boundary=${b2}` },
        payload: buildMultipartPayload({
          boundary: b2,
          fields: {
            categoria: 'LATERAL_IZQ',
            esPortada: 'true',
          },
          file: {
            name: 'file',
            filename: 'lateral.png',
            contentType: 'image/png',
            content: VALID_PNG,
          },
        }),
      });

      expect(res2.statusCode).toBe(201);
      const foto2 = res2.json<UnidadFotoDto>();
      createdFotoIds.push(foto2.idFotoUnidad);
      createdArchivoIds.push(foto2.idArchivo);
      expect(foto2.esPortada).toBe(true);

      const detalleRes = await app.inject({ method: 'GET', url: `/api/unidades/${idUnidad}` });
      expect(detalleRes.statusCode).toBe(200);
      const detalle = detalleRes.json<UnidadDetalleDto>();
      expect(detalle.totalFotos).toBe(2);
      expect(detalle.fotoPortadaUrl).toBe(foto2.archivo.url);
      expect(detalle.fotos.filter((f) => f.esPortada)).toHaveLength(1);

      // 5. Eliminar foto2 (portada) -> debe promover automáticamente a foto1, devolver 404 y purgar el binario físico
      const foto2ArchivoRow = await rawPrisma.archivo.findUnique({
        where: { idArchivo: foto2.idArchivo },
        select: { storageKey: true },
      });
      expect(foto2ArchivoRow?.storageKey).toBeTruthy();
      expect(await storage.exists(foto2ArchivoRow!.storageKey)).toBe(true);

      const delRes = await app.inject({
        method: 'DELETE',
        url: `/api/unidad-fotos/${foto2.idFotoUnidad}`,
      });
      expect(delRes.statusCode).toBe(204);
      expect(await storage.exists(foto2ArchivoRow!.storageKey)).toBe(false);

      const deletedBin = await app.inject({ method: 'GET', url: foto2.archivo.url });
      expect(deletedBin.statusCode).toBe(404);

      const fotosAfter = await app.inject({
        method: 'GET',
        url: `/api/unidades/${idUnidad}/fotos`,
      });
      expect(fotosAfter.statusCode).toBe(200);
      const remaining = fotosAfter.json<UnidadFotoDto[]>();
      expect(remaining).toHaveLength(1);
      expect(remaining[0]?.idFotoUnidad).toBe(foto1.idFotoUnidad);
      expect(remaining[0]?.esPortada).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('adjunta y reemplaza PDF en documento vehicular y permite quitarlo', async () => {
    const storage = new LocalFilesystemStorageAdapter(tempDir);
    const app = await buildApp({ env: testEnv, logger: false, storage });

    try {
      const bPdf = '----ActioTestBoundaryPdf';
      const uploadRes = await app.inject({
        method: 'PUT',
        url: `/api/unidad-documentos/${idDocumento}/archivo`,
        headers: { 'content-type': `multipart/form-data; boundary=${bPdf}` },
        payload: buildMultipartPayload({
          boundary: bPdf,
          file: {
            name: 'file',
            filename: 'SOAT-2026.pdf',
            contentType: 'application/pdf',
            content: VALID_PDF,
          },
        }),
      });

      expect(uploadRes.statusCode).toBe(200);
      const docWithPdf = uploadRes.json<UnidadDocumentoDto>();
      expect(docWithPdf.idArchivo).toBeTruthy();
      expect(docWithPdf.archivo?.mimeType).toBe('application/pdf');
      if (docWithPdf.idArchivo) createdArchivoIds.push(docWithPdf.idArchivo);

      // Servir PDF inline
      const pdfBin = await app.inject({ method: 'GET', url: docWithPdf.archivo!.url });
      expect(pdfBin.statusCode).toBe(200);
      expect(pdfBin.headers['content-type']).toBe('application/pdf');
      expect(pdfBin.headers['content-security-policy']).toContain("frame-ancestors 'self'");
      expect(pdfBin.rawPayload.equals(VALID_PDF)).toBe(true);

      const pdfArchivoRow = await rawPrisma.archivo.findUnique({
        where: { idArchivo: docWithPdf.idArchivo! },
        select: { storageKey: true },
      });
      expect(pdfArchivoRow?.storageKey).toBeTruthy();
      expect(await storage.exists(pdfArchivoRow!.storageKey)).toBe(true);

      // Quitar adjunto
      const delAdjRes = await app.inject({
        method: 'DELETE',
        url: `/api/unidad-documentos/${idDocumento}/archivo`,
      });
      expect(delAdjRes.statusCode).toBe(200);
      const docWithoutPdf = delAdjRes.json<UnidadDocumentoDto>();
      expect(docWithoutPdf.idArchivo).toBeNull();
      expect(docWithoutPdf.archivo).toBeNull();
      expect(await storage.exists(pdfArchivoRow!.storageKey)).toBe(false);

      // El archivo anterior quedó soft-deleted y devuelve 404
      const oldPdfRes = await app.inject({ method: 'GET', url: docWithPdf.archivo!.url });
      expect(oldPdfRes.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});
