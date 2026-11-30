import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { uuidSchema } from '../domain/clientes.js';
import { listServiciosQuerySchema } from '../domain/flota.js';
import {
  createServicioSchema,
  servicioDisponibilidadQuerySchema,
  updateServicioSchema,
} from '../domain/servicios-tarifarios.js';
import { resolveActorId } from '../lib/audit.js';
import { flotaService } from '../services/flota.service.js';
import { serviciosTarifariosService } from '../services/servicios-tarifarios.service.js';

export async function serviciosRoutes(
  app: FastifyInstance,
  options: { env: Env },
): Promise<void> {
  const actorOptions = { allowDevHeaderFallback: options.env.NODE_ENV !== 'production' };

  app.get('/api/servicios', async (request) => {
    const query = listServiciosQuerySchema.parse(request.query);
    return flotaService.listServicios(query);
  });

  app.get('/api/servicios/disponibilidad', async (request) => {
    const query = servicioDisponibilidadQuerySchema.parse(request.query);
    return serviciosTarifariosService.checkServicioDisponibilidad(query);
  });

  app.post('/api/servicios', async (request, reply) => {
    const body = createServicioSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await serviciosTarifariosService.createServicio(body, actorId);
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { idServicio: string } }>(
    '/api/servicios/:idServicio',
    async (request) => {
      const idServicio = uuidSchema.parse(request.params.idServicio);
      const body = updateServicioSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return serviciosTarifariosService.updateServicio(idServicio, body, actorId);
    },
  );

  app.delete<{ Params: { idServicio: string } }>(
    '/api/servicios/:idServicio',
    async (request, reply) => {
      const idServicio = uuidSchema.parse(request.params.idServicio);
      const actorId = await resolveActorId(request, actorOptions);
      await serviciosTarifariosService.deleteServicio(idServicio, actorId);
      return reply.code(204).send();
    },
  );
}
