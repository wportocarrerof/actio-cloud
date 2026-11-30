import type { FastifyInstance } from 'fastify';
import { listServiciosQuerySchema } from '../domain/flota.js';
import { flotaService } from '../services/flota.service.js';

export async function serviciosRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/servicios', async (request) => {
    const query = listServiciosQuerySchema.parse(request.query);
    return flotaService.listServicios(query);
  });
}
