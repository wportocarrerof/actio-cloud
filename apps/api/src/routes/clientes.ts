import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import {
  clienteDisponibilidadQuerySchema,
  createClienteSchema,
  createContactoSchema,
  createOperacionSchema,
  listClientesQuerySchema,
  updateClienteSchema,
  updateContactoSchema,
  updateOperacionSchema,
  uuidSchema,
} from '../domain/clientes.js';
import { resolveActorId } from '../lib/audit.js';
import { clientesService } from '../services/clientes.service.js';

export async function clientesRoutes(app: FastifyInstance, options: { env: Env }): Promise<void> {
  const actorOptions = { allowDevHeaderFallback: options.env.NODE_ENV !== 'production' };

  app.get('/api/clientes', async (request) => {
    const query = listClientesQuerySchema.parse(request.query);
    return clientesService.listClientes(query);
  });

  app.get('/api/clientes/disponibilidad', async (request) => {
    const query = clienteDisponibilidadQuerySchema.parse(request.query);
    return clientesService.checkClienteDisponibilidad(query);
  });

  app.post('/api/clientes', async (request, reply) => {
    const body = createClienteSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await clientesService.createCliente(body, actorId);
    return reply.code(201).send(created);
  });

  app.get<{ Params: { idCliente: string } }>('/api/clientes/:idCliente', async (request) => {
    const idCliente = uuidSchema.parse(request.params.idCliente);
    return clientesService.getClienteDetalle(idCliente);
  });

  app.patch<{ Params: { idCliente: string } }>('/api/clientes/:idCliente', async (request) => {
    const idCliente = uuidSchema.parse(request.params.idCliente);
    const body = updateClienteSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    return clientesService.updateCliente(idCliente, body, actorId);
  });

  app.delete<{ Params: { idCliente: string } }>(
    '/api/clientes/:idCliente',
    async (request, reply) => {
      const idCliente = uuidSchema.parse(request.params.idCliente);
      const actorId = await resolveActorId(request, actorOptions);
      await clientesService.deleteCliente(idCliente, actorId);
      return reply.code(204).send();
    },
  );

  // Operaciones / Sedes de un Cliente
  app.get<{ Params: { idCliente: string } }>(
    '/api/clientes/:idCliente/operaciones',
    async (request) => {
      const idCliente = uuidSchema.parse(request.params.idCliente);
      return clientesService.listOperaciones(idCliente);
    },
  );

  app.post<{ Params: { idCliente: string } }>(
    '/api/clientes/:idCliente/operaciones',
    async (request, reply) => {
      const idCliente = uuidSchema.parse(request.params.idCliente);
      const body = createOperacionSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      const created = await clientesService.createOperacion(idCliente, body, actorId);
      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { idOperacion: string } }>(
    '/api/operaciones/:idOperacion',
    async (request) => {
      const idOperacion = uuidSchema.parse(request.params.idOperacion);
      const body = updateOperacionSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return clientesService.updateOperacion(idOperacion, body, actorId);
    },
  );

  app.delete<{ Params: { idOperacion: string } }>(
    '/api/operaciones/:idOperacion',
    async (request, reply) => {
      const idOperacion = uuidSchema.parse(request.params.idOperacion);
      const actorId = await resolveActorId(request, actorOptions);
      await clientesService.deleteOperacion(idOperacion, actorId);
      return reply.code(204).send();
    },
  );

  // Contactos de un Cliente
  app.get<{ Params: { idCliente: string } }>(
    '/api/clientes/:idCliente/contactos',
    async (request) => {
      const idCliente = uuidSchema.parse(request.params.idCliente);
      return clientesService.listContactos(idCliente);
    },
  );

  app.post<{ Params: { idCliente: string } }>(
    '/api/clientes/:idCliente/contactos',
    async (request, reply) => {
      const idCliente = uuidSchema.parse(request.params.idCliente);
      const body = createContactoSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      const created = await clientesService.createContacto(idCliente, body, actorId);
      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { idContacto: string } }>('/api/contactos/:idContacto', async (request) => {
    const idContacto = uuidSchema.parse(request.params.idContacto);
    const body = updateContactoSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    return clientesService.updateContacto(idContacto, body, actorId);
  });

  app.delete<{ Params: { idContacto: string } }>(
    '/api/contactos/:idContacto',
    async (request, reply) => {
      const idContacto = uuidSchema.parse(request.params.idContacto);
      const actorId = await resolveActorId(request, actorOptions);
      await clientesService.deleteContacto(idContacto, actorId);
      return reply.code(204).send();
    },
  );
}
