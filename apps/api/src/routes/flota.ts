import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { uuidSchema } from '../domain/clientes.js';
import {
  createUnidadDocumentoSchema,
  createUnidadSchema,
  listUnidadesQuerySchema,
  unidadDisponibilidadQuerySchema,
  updateUnidadDocumentoSchema,
  updateUnidadSchema,
} from '../domain/flota.js';
import { resolveActorId } from '../lib/audit.js';
import { flotaService } from '../services/flota.service.js';

export async function flotaRoutes(app: FastifyInstance, options: { env: Env }): Promise<void> {
  const actorOptions = { allowDevHeaderFallback: options.env.NODE_ENV !== 'production' };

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
      await flotaService.deleteUnidad(idUnidad, actorId);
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

  app.delete<{ Params: { idDocumentoUnidad: string } }>(
    '/api/unidad-documentos/:idDocumentoUnidad',
    async (request, reply) => {
      const idDocumentoUnidad = uuidSchema.parse(request.params.idDocumentoUnidad);
      const actorId = await resolveActorId(request, actorOptions);
      await flotaService.deleteDocumentoUnidad(idDocumentoUnidad, actorId);
      return reply.code(204).send();
    },
  );
}
