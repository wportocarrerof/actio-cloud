import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { uuidSchema } from '../domain/clientes.js';
import {
  createTarifarioCorrectivoSchema,
  createTarifarioServicioSchema,
  listTarifarioCorrectivosQuerySchema,
  listTarifarioServiciosQuerySchema,
  tarifarioDisponibilidadQuerySchema,
  updateTarifarioCorrectivoSchema,
  updateTarifarioServicioSchema,
} from '../domain/servicios-tarifarios.js';
import { resolveActorId } from '../lib/audit.js';
import { serviciosTarifariosService } from '../services/servicios-tarifarios.service.js';

export async function tarifariosRoutes(
  app: FastifyInstance,
  options: { env: Env },
): Promise<void> {
  const actorOptions = { allowDevHeaderFallback: options.env.NODE_ENV !== 'production' };

  // Tarifario de Servicios (Precios Comerciales)
  app.get('/api/tarifarios/servicios', async (request) => {
    const query = listTarifarioServiciosQuerySchema.parse(request.query);
    return serviciosTarifariosService.listTarifarioServicios(query);
  });

  app.get('/api/tarifarios/servicios/disponibilidad', async (request) => {
    const query = tarifarioDisponibilidadQuerySchema.parse(request.query);
    return serviciosTarifariosService.checkTarifarioServicioDisponibilidad(query);
  });

  app.post('/api/tarifarios/servicios', async (request, reply) => {
    const body = createTarifarioServicioSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await serviciosTarifariosService.createTarifarioServicio(body, actorId);
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { idTarifaServicio: string } }>(
    '/api/tarifarios/servicios/:idTarifaServicio',
    async (request) => {
      const idTarifaServicio = uuidSchema.parse(request.params.idTarifaServicio);
      const body = updateTarifarioServicioSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return serviciosTarifariosService.updateTarifarioServicio(idTarifaServicio, body, actorId);
    },
  );

  app.delete<{ Params: { idTarifaServicio: string } }>(
    '/api/tarifarios/servicios/:idTarifaServicio',
    async (request, reply) => {
      const idTarifaServicio = uuidSchema.parse(request.params.idTarifaServicio);
      const actorId = await resolveActorId(request, actorOptions);
      await serviciosTarifariosService.deleteTarifarioServicio(idTarifaServicio, actorId);
      return reply.code(204).send();
    },
  );

  // Tarifario de Implementos y Correctivos
  app.get('/api/tarifarios/correctivos', async (request) => {
    const query = listTarifarioCorrectivosQuerySchema.parse(request.query);
    return serviciosTarifariosService.listTarifarioCorrectivos(query);
  });

  app.get('/api/tarifarios/correctivos/disponibilidad', async (request) => {
    const query = tarifarioDisponibilidadQuerySchema.parse(request.query);
    return serviciosTarifariosService.checkTarifarioCorrectivoDisponibilidad(query);
  });

  app.post('/api/tarifarios/correctivos', async (request, reply) => {
    const body = createTarifarioCorrectivoSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await serviciosTarifariosService.createTarifarioCorrectivo(body, actorId);
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { idTarifaCorrectivo: string } }>(
    '/api/tarifarios/correctivos/:idTarifaCorrectivo',
    async (request) => {
      const idTarifaCorrectivo = uuidSchema.parse(request.params.idTarifaCorrectivo);
      const body = updateTarifarioCorrectivoSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return serviciosTarifariosService.updateTarifarioCorrectivo(
        idTarifaCorrectivo,
        body,
        actorId,
      );
    },
  );

  app.delete<{ Params: { idTarifaCorrectivo: string } }>(
    '/api/tarifarios/correctivos/:idTarifaCorrectivo',
    async (request, reply) => {
      const idTarifaCorrectivo = uuidSchema.parse(request.params.idTarifaCorrectivo);
      const actorId = await resolveActorId(request, actorOptions);
      await serviciosTarifariosService.deleteTarifarioCorrectivo(idTarifaCorrectivo, actorId);
      return reply.code(204).send();
    },
  );
}
