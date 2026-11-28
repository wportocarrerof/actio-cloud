import type { FastifyInstance } from 'fastify';
import {
  ubigeoDistritosQuerySchema,
  ubigeoProvinciasQuerySchema,
  ubigeoQuerySchema,
} from '../domain/clientes.js';
import { clientesService } from '../services/clientes.service.js';

export async function ubigeosRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/ubigeos', async (request) => {
    const query = ubigeoQuerySchema.parse(request.query);
    return clientesService.listUbigeos(query.q);
  });

  app.get('/api/ubigeos/departamentos', async () => {
    return clientesService.listDepartamentos();
  });

  app.get('/api/ubigeos/provincias', async (request) => {
    const query = ubigeoProvinciasQuerySchema.parse(request.query);
    return clientesService.listProvincias(query.departamento);
  });

  app.get('/api/ubigeos/distritos', async (request) => {
    const query = ubigeoDistritosQuerySchema.parse(request.query);
    return clientesService.listDistritos(query.provincia);
  });
}
