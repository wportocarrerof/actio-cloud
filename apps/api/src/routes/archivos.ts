import type { FastifyInstance } from 'fastify';
import { uuidSchema } from '../domain/clientes.js';
import type { StorageAdapter } from '../lib/storage.js';
import { archivosService } from '../services/archivos.service.js';

function buildContentDisposition(disposition: 'inline' | 'attachment', fileName: string): string {
  const asciiFallback = fileName
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\;]/g, '_')
    .slice(0, 180);
  const encoded = encodeURIComponent(fileName);
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export async function archivosRoutes(
  app: FastifyInstance,
  options: { storage: StorageAdapter },
): Promise<void> {
  app.get<{ Params: { idArchivo: string }; Querystring: { v?: string; download?: string } }>(
    '/api/archivos/:idArchivo/contenido',
    async (request, reply) => {
      const idArchivo = uuidSchema.parse(request.params.idArchivo);
      const meta = await archivosService.getArchivoMeta(idArchivo);
      if (!meta) {
        return reply.code(404).send({
          error: 'El archivo solicitado no existe.',
          code: 'ARCHIVO_NOT_FOUND',
        });
      }

      const ifNoneMatch = request.headers['if-none-match'];
      if (ifNoneMatch && ifNoneMatch === meta.etag) {
        return reply.header('ETag', meta.etag).code(304).send();
      }

      const contenido = await archivosService.getArchivoContenido(idArchivo, options.storage);
      if (!contenido) {
        return reply.code(404).send({
          error: 'El archivo solicitado no existe.',
          code: 'ARCHIVO_NOT_FOUND',
        });
      }

      const isDownload = request.query?.download === '1' || request.query?.download === 'true';
      const hasVersionQuery = Boolean(request.query?.v);
      const isPdf = contenido.mimeType === 'application/pdf';

      const response = reply
        .header('Content-Type', contenido.mimeType)
        .header('ETag', contenido.etag)
        .header(
          'Content-Disposition',
          buildContentDisposition(isDownload ? 'attachment' : 'inline', contenido.nombreOriginal),
        )
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cross-Origin-Resource-Policy', 'same-site')
        .header(
          'Cache-Control',
          hasVersionQuery ? 'private, max-age=31536000, immutable' : 'no-cache',
        );

      if (!isPdf) {
        response.header('Content-Security-Policy', "default-src 'none'; sandbox");
      }

      return response.send(contenido.bytes);
    },
  );
}
