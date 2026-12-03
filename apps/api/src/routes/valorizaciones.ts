import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { uuidSchema } from '../domain/clientes.js';
import {
  cambiarEstadoValorizacionSchema,
  createValorizacionItemSchema,
  createValorizacionSchema,
  listValorizacionesQuerySchema,
  updateValorizacionItemSchema,
  updateValorizacionSchema,
  valorizacionDisponibilidadQuerySchema,
} from '../domain/valorizaciones.js';
import { resolveActorId } from '../lib/audit.js';
import { valorizacionesService } from '../services/valorizaciones.service.js';

export async function valorizacionesRoutes(
  app: FastifyInstance,
  options: { env: Env },
): Promise<void> {
  const actorOptions = { allowDevHeaderFallback: options.env.NODE_ENV !== 'production' };

  app.get('/api/valorizaciones', async (request) => {
    const query = listValorizacionesQuerySchema.parse(request.query);
    return valorizacionesService.list(query);
  });

  app.get('/api/valorizaciones/disponibilidad', async (request) => {
    const query = valorizacionDisponibilidadQuerySchema.parse(request.query);
    return valorizacionesService.checkDisponibilidad(query);
  });

  app.get<{ Params: { idValorizacion: string } }>(
    '/api/valorizaciones/:idValorizacion',
    async (request) => {
      const idValorizacion = uuidSchema.parse(request.params.idValorizacion);
      return valorizacionesService.getById(idValorizacion);
    },
  );

  app.post('/api/valorizaciones', async (request, reply) => {
    const body = createValorizacionSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await valorizacionesService.create(body, actorId);
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { idValorizacion: string } }>(
    '/api/valorizaciones/:idValorizacion',
    async (request) => {
      const idValorizacion = uuidSchema.parse(request.params.idValorizacion);
      const body = updateValorizacionSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return valorizacionesService.update(idValorizacion, body, actorId);
    },
  );

  app.post<{ Params: { idValorizacion: string } }>(
    '/api/valorizaciones/:idValorizacion/estado',
    async (request) => {
      const idValorizacion = uuidSchema.parse(request.params.idValorizacion);
      const body = cambiarEstadoValorizacionSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return valorizacionesService.cambiarEstado(idValorizacion, body, actorId);
    },
  );

  app.post<{ Params: { idValorizacion: string } }>(
    '/api/valorizaciones/:idValorizacion/duplicar',
    async (request, reply) => {
      const idValorizacion = uuidSchema.parse(request.params.idValorizacion);
      const actorId = await resolveActorId(request, actorOptions);
      const duplicated = await valorizacionesService.duplicar(idValorizacion, actorId);
      return reply.code(201).send(duplicated);
    },
  );

  app.delete<{ Params: { idValorizacion: string } }>(
    '/api/valorizaciones/:idValorizacion',
    async (request, reply) => {
      const idValorizacion = uuidSchema.parse(request.params.idValorizacion);
      const actorId = await resolveActorId(request, actorOptions);
      await valorizacionesService.remove(idValorizacion, actorId);
      return reply.code(204).send();
    },
  );

  // Ítems de valorización
  app.post<{ Params: { idValorizacion: string } }>(
    '/api/valorizaciones/:idValorizacion/items',
    async (request, reply) => {
      const idValorizacion = uuidSchema.parse(request.params.idValorizacion);
      const body = createValorizacionItemSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      const updated = await valorizacionesService.createItem(idValorizacion, body, actorId);
      return reply.code(201).send(updated);
    },
  );

  app.patch<{ Params: { idValorizacionItem: string } }>(
    '/api/valorizacion-items/:idValorizacionItem',
    async (request) => {
      const idValorizacionItem = uuidSchema.parse(request.params.idValorizacionItem);
      const body = updateValorizacionItemSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return valorizacionesService.updateItem(idValorizacionItem, body, actorId);
    },
  );

  app.delete<{ Params: { idValorizacionItem: string } }>(
    '/api/valorizacion-items/:idValorizacionItem',
    async (request) => {
      const idValorizacionItem = uuidSchema.parse(request.params.idValorizacionItem);
      const actorId = await resolveActorId(request, actorOptions);
      return valorizacionesService.removeItem(idValorizacionItem, actorId);
    },
  );
}
