import type { FastifyRequest } from 'fastify';
import { AppError } from './errors.js';

export interface SingleMultipartUpload {
  file: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
  };
  fields: Record<string, string>;
}

/**
 * Lee un request multipart/form-data aceptando campos de texto en cualquier orden
 * y exactamente un archivo binario (`file` o cualquier nombre de campo archivo).
 */
export async function readSingleMultipartUpload(
  request: FastifyRequest,
): Promise<SingleMultipartUpload> {
  if (!request.isMultipart()) {
    throw new AppError(
      400,
      'MULTIPART_REQUIRED',
      'La solicitud debe enviarse como multipart/form-data con el archivo adjunto.',
    );
  }

  const fields: Record<string, string> = {};
  let fileData: SingleMultipartUpload['file'] | null = null;

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      if (fileData) {
        // Drenar cualquier archivo adicional para liberar el stream antes de rechazar
        await part.toBuffer();
        throw new AppError(400, 'TOO_MANY_FILES', 'Solo se permite subir un archivo por solicitud.');
      }
      const buffer = await part.toBuffer();
      fileData = {
        buffer,
        filename: part.filename || 'archivo',
        mimetype: part.mimetype || 'application/octet-stream',
      };
    } else {
      fields[part.fieldname] = typeof part.value === 'string' ? part.value : String(part.value ?? '');
    }
  }

  if (!fileData) {
    throw new AppError(400, 'FILE_REQUIRED', 'Debe seleccionar un archivo para subir.');
  }

  return { file: fileData, fields };
}
