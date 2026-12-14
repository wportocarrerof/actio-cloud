import type { FastifyInstance } from 'fastify';
import { uuidSchema } from '../domain/clientes.js';
import { buildContentDisposition } from '../lib/http.js';
import type { StorageAdapter } from '../lib/storage.js';
import { archivosService } from '../services/archivos.service.js';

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

      const stream = await options.storage.getObjectStream(meta.storageKey);
      if (!stream) {
        return reply.code(404).send({
          error: 'El archivo registrado no se encontró en el almacenamiento.',
          code: 'ARCHIVO_BINARY_NOT_FOUND',
        });
      }

      try {
        const isDownload = request.query?.download === '1' || request.query?.download === 'true';
        const hasVersionQuery = Boolean(request.query?.v);
        const isPdf = meta.mimeType === 'application/pdf';

        const response = reply
          .header('Content-Type', meta.mimeType)
          .header('Content-Length', meta.tamanoBytes)
          .header('ETag', meta.etag)
          .header(
            'Content-Disposition',
            buildContentDisposition(isDownload ? 'attachment' : 'inline', meta.nombreOriginal),
          )
          .header('X-Content-Type-Options', 'nosniff')
          .header('Cross-Origin-Resource-Policy', 'same-site')
          .header(
            'Cache-Control',
            hasVersionQuery ? 'private, max-age=31536000, immutable' : 'no-cache',
          )
          .header(
            'Content-Security-Policy',
            isPdf && !isDownload
              ? "default-src 'none'; frame-ancestors 'self'; object-src 'self'"
              : "default-src 'none'; frame-ancestors 'self'; sandbox",
          );

        return response.send(stream);
      } catch (error) {
        stream.destroy();
        throw error;
      }
    },
  );
}
