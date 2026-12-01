import type { FastifyInstance } from 'fastify';
import {
  ubigeoDistritosQuerySchema,
  ubigeoProvinciasQuerySchema,
  ubigeoQuerySchema,
} from '../domain/clientes.js';
import { clientesService } from '../services/clientes.service.js';

const UBIGEO_CACHE_CONTROL = 'public, max-age=86400';

export async function ubigeosRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/ubigeos', async (request, reply) => {
    const query = ubigeoQuerySchema.parse(request.query);
    reply.header('Cache-Control', UBIGEO_CACHE_CONTROL);
    return clientesService.listUbigeos(query.q);
  });

  app.get('/api/ubigeos/departamentos', async (_request, reply) => {
    reply.header('Cache-Control', UBIGEO_CACHE_CONTROL);
    return clientesService.listDepartamentos();
  });

  app.get('/api/ubigeos/provincias', async (request, reply) => {
    const query = ubigeoProvinciasQuerySchema.parse(request.query);
    reply.header('Cache-Control', UBIGEO_CACHE_CONTROL);
    return clientesService.listProvincias(query.departamento);
  });

  app.get('/api/ubigeos/distritos', async (request, reply) => {
    const query = ubigeoDistritosQuerySchema.parse(request.query);
    reply.header('Cache-Control', UBIGEO_CACHE_CONTROL);
    return clientesService.listDistritos(query.provincia);
  });
}
