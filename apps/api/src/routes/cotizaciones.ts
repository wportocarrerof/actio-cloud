import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { uuidSchema } from '../domain/clientes.js';
import {
  cambiarEstadoCotizacionSchema,
  cotizacionDisponibilidadQuerySchema,
  createCotizacionItemSchema,
  createCotizacionSchema,
  listCotizacionesQuerySchema,
  updateCotizacionItemSchema,
  updateCotizacionSchema,
} from '../domain/cotizaciones.js';
import { resolveActorId } from '../lib/audit.js';
import { cotizacionesService } from '../services/cotizaciones.service.js';

export async function cotizacionesRoutes(
  app: FastifyInstance,
  options: { env: Env },
): Promise<void> {
  const actorOptions = { allowDevHeaderFallback: options.env.NODE_ENV !== 'production' };

  app.get('/api/cotizaciones', async (request) => {
    const query = listCotizacionesQuerySchema.parse(request.query);
    return cotizacionesService.list(query);
  });

  app.get('/api/cotizaciones/disponibilidad', async (request) => {
    const query = cotizacionDisponibilidadQuerySchema.parse(request.query);
    return cotizacionesService.checkDisponibilidad(query);
  });

  app.get<{ Params: { idCotizacion: string } }>('/api/cotizaciones/:idCotizacion', async (request) => {
    const idCotizacion = uuidSchema.parse(request.params.idCotizacion);
    return cotizacionesService.getById(idCotizacion);
  });

  app.post('/api/cotizaciones', async (request, reply) => {
    const body = createCotizacionSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await cotizacionesService.create(body, actorId);
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { idCotizacion: string } }>(
    '/api/cotizaciones/:idCotizacion',
    async (request) => {
      const idCotizacion = uuidSchema.parse(request.params.idCotizacion);
      const body = updateCotizacionSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return cotizacionesService.update(idCotizacion, body, actorId);
    },
  );

  app.post<{ Params: { idCotizacion: string } }>(
    '/api/cotizaciones/:idCotizacion/estado',
    async (request) => {
      const idCotizacion = uuidSchema.parse(request.params.idCotizacion);
      const body = cambiarEstadoCotizacionSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return cotizacionesService.cambiarEstado(idCotizacion, body, actorId);
    },
  );

  app.post<{ Params: { idCotizacion: string } }>(
    '/api/cotizaciones/:idCotizacion/duplicar',
    async (request, reply) => {
      const idCotizacion = uuidSchema.parse(request.params.idCotizacion);
      const actorId = await resolveActorId(request, actorOptions);
      const duplicated = await cotizacionesService.duplicar(idCotizacion, actorId);
      return reply.code(201).send(duplicated);
    },
  );

  app.delete<{ Params: { idCotizacion: string } }>(
    '/api/cotizaciones/:idCotizacion',
    async (request, reply) => {
      const idCotizacion = uuidSchema.parse(request.params.idCotizacion);
      const actorId = await resolveActorId(request, actorOptions);
      await cotizacionesService.remove(idCotizacion, actorId);
      return reply.code(204).send();
    },
  );

  // Ítems de cotización
  app.post<{ Params: { idCotizacion: string } }>(
    '/api/cotizaciones/:idCotizacion/items',
    async (request, reply) => {
      const idCotizacion = uuidSchema.parse(request.params.idCotizacion);
      const body = createCotizacionItemSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      const updated = await cotizacionesService.createItem(idCotizacion, body, actorId);
      return reply.code(201).send(updated);
    },
  );

  app.patch<{ Params: { idCotizacionItem: string } }>(
    '/api/cotizacion-items/:idCotizacionItem',
    async (request) => {
      const idCotizacionItem = uuidSchema.parse(request.params.idCotizacionItem);
      const body = updateCotizacionItemSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return cotizacionesService.updateItem(idCotizacionItem, body, actorId);
    },
  );

  app.delete<{ Params: { idCotizacionItem: string } }>(
    '/api/cotizacion-items/:idCotizacionItem',
    async (request) => {
      const idCotizacionItem = uuidSchema.parse(request.params.idCotizacionItem);
      const actorId = await resolveActorId(request, actorOptions);
      return cotizacionesService.removeItem(idCotizacionItem, actorId);
    },
  );
}
