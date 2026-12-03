import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { createUnidadFotoMetaSchema, updateUnidadFotoSchema } from '../domain/archivos.js';
import { uuidSchema } from '../domain/clientes.js';
import {
  createUnidadDocumentoSchema,
  createUnidadSchema,
  listUnidadesQuerySchema,
  unidadDisponibilidadQuerySchema,
  updateUnidadDocumentoSchema,
  updateUnidadSchema,
} from '../domain/flota.js';
import { buildActorOptions, resolveActorId } from '../lib/audit.js';
import { readSingleMultipartUpload } from '../lib/multipart.js';
import type { StorageAdapter } from '../lib/storage.js';
import { flotaService } from '../services/flota.service.js';

export async function flotaRoutes(
  app: FastifyInstance,
  options: { env: Env; storage: StorageAdapter },
): Promise<void> {
  const actorOptions = buildActorOptions(options.env);
  const uploadRateLimit = {
    max: options.env.NODE_ENV === 'test' ? 1000 : 25,
    timeWindow: '1 minute',
  };

  app.get('/api/unidades', async (request) => {
    const query = listUnidadesQuerySchema.parse(request.query);
    return flotaService.listUnidades(query);
  });

  app.get('/api/unidades/disponibilidad', async (request) => {
    const query = unidadDisponibilidadQuerySchema.parse(request.query);
    return flotaService.checkPlacaDisponibilidad(query);
  });

  app.post('/api/unidades', async (request, reply) => {
    const body = createUnidadSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await flotaService.createUnidad(body, actorId);
    return reply.code(201).send(created);
  });

  app.get<{ Params: { idUnidad: string } }>(
    '/api/unidades/:idUnidad',
    async (request) => {
      const idUnidad = uuidSchema.parse(request.params.idUnidad);
      return flotaService.getUnidadDetalle(idUnidad);
    },
  );

  app.patch<{ Params: { idUnidad: string } }>(
    '/api/unidades/:idUnidad',
    async (request) => {
      const idUnidad = uuidSchema.parse(request.params.idUnidad);
      const body = updateUnidadSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return flotaService.updateUnidad(idUnidad, body, actorId);
    },
  );

  app.delete<{ Params: { idUnidad: string } }>(
    '/api/unidades/:idUnidad',
    async (request, reply) => {
      const idUnidad = uuidSchema.parse(request.params.idUnidad);
      const actorId = await resolveActorId(request, actorOptions);
      await flotaService.deleteUnidad(idUnidad, actorId, options.storage);
      return reply.code(204).send();
    },
  );

  // Registro fotográfico de una Unidad
  app.get<{ Params: { idUnidad: string } }>(
    '/api/unidades/:idUnidad/fotos',
    async (request) => {
      const idUnidad = uuidSchema.parse(request.params.idUnidad);
      return flotaService.listFotosUnidad(idUnidad);
    },
  );

  app.post<{ Params: { idUnidad: string } }>(
    '/api/unidades/:idUnidad/fotos',
    { config: { rateLimit: uploadRateLimit } },
    async (request, reply) => {
      const idUnidad = uuidSchema.parse(request.params.idUnidad);
      const { file, fields } = await readSingleMultipartUpload(request);
      const meta = createUnidadFotoMetaSchema.parse(fields);
      const actorId = await resolveActorId(request, actorOptions);
      const created = await flotaService.uploadFotoUnidad(
        idUnidad,
        { bytes: file.buffer, fileName: file.filename },
        meta,
        actorId,
        options.storage,
      );
      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { idFotoUnidad: string } }>(
    '/api/unidad-fotos/:idFotoUnidad',
    async (request) => {
      const idFotoUnidad = uuidSchema.parse(request.params.idFotoUnidad);
      const body = updateUnidadFotoSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return flotaService.updateFotoUnidad(idFotoUnidad, body, actorId);
    },
  );

  app.delete<{ Params: { idFotoUnidad: string } }>(
    '/api/unidad-fotos/:idFotoUnidad',
    async (request, reply) => {
      const idFotoUnidad = uuidSchema.parse(request.params.idFotoUnidad);
      const actorId = await resolveActorId(request, actorOptions);
      await flotaService.deleteFotoUnidad(idFotoUnidad, actorId, options.storage);
      return reply.code(204).send();
    },
  );

  // Documentos vehiculares de una Unidad
  app.get<{ Params: { idUnidad: string } }>(
    '/api/unidades/:idUnidad/documentos',
    async (request) => {
      const idUnidad = uuidSchema.parse(request.params.idUnidad);
      return flotaService.listDocumentosUnidad(idUnidad);
    },
  );

  app.post<{ Params: { idUnidad: string } }>(
    '/api/unidades/:idUnidad/documentos',
    async (request, reply) => {
      const idUnidad = uuidSchema.parse(request.params.idUnidad);
      const body = createUnidadDocumentoSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      const created = await flotaService.createDocumentoUnidad(idUnidad, body, actorId);
      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { idDocumentoUnidad: string } }>(
    '/api/unidad-documentos/:idDocumentoUnidad',
    async (request) => {
      const idDocumentoUnidad = uuidSchema.parse(request.params.idDocumentoUnidad);
      const body = updateUnidadDocumentoSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return flotaService.updateDocumentoUnidad(idDocumentoUnidad, body, actorId);
    },
  );

  app.put<{ Params: { idDocumentoUnidad: string } }>(
    '/api/unidad-documentos/:idDocumentoUnidad/archivo',
    { config: { rateLimit: uploadRateLimit } },
    async (request) => {
      const idDocumentoUnidad = uuidSchema.parse(request.params.idDocumentoUnidad);
      const { file } = await readSingleMultipartUpload(request);
      const actorId = await resolveActorId(request, actorOptions);
      return flotaService.uploadArchivoDocumentoUnidad(
        idDocumentoUnidad,
        { bytes: file.buffer, fileName: file.filename },
        actorId,
        options.storage,
      );
    },
  );

  app.delete<{ Params: { idDocumentoUnidad: string } }>(
    '/api/unidad-documentos/:idDocumentoUnidad/archivo',
    async (request) => {
      const idDocumentoUnidad = uuidSchema.parse(request.params.idDocumentoUnidad);
      const actorId = await resolveActorId(request, actorOptions);
      return flotaService.deleteArchivoDocumentoUnidad(
        idDocumentoUnidad,
        actorId,
        options.storage,
      );
    },
  );

  app.delete<{ Params: { idDocumentoUnidad: string } }>(
    '/api/unidad-documentos/:idDocumentoUnidad',
    async (request, reply) => {
      const idDocumentoUnidad = uuidSchema.parse(request.params.idDocumentoUnidad);
      const actorId = await resolveActorId(request, actorOptions);
      await flotaService.deleteDocumentoUnidad(idDocumentoUnidad, actorId, options.storage);
      return reply.code(204).send();
    },
  );
}
