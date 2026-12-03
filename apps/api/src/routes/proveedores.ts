import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { uuidSchema } from '../domain/clientes.js';
import {
  createCuentaBancariaSchema,
  createProveedorSchema,
  createProveedorServicioSchema,
  listProveedoresQuerySchema,
  listProveedorServiciosQuerySchema,
  proveedorDisponibilidadQuerySchema,
  updateCuentaBancariaSchema,
  updateProveedorSchema,
  updateProveedorServicioSchema,
} from '../domain/proveedores.js';
import { resolveActorId } from '../lib/audit.js';
import { proveedoresService } from '../services/proveedores.service.js';

export async function proveedoresRoutes(app: FastifyInstance, options: { env: Env }): Promise<void> {
  const actorOptions = { allowDevHeaderFallback: options.env.NODE_ENV !== 'production' };

  app.get('/api/proveedores', async (request) => {
    const query = listProveedoresQuerySchema.parse(request.query);
    return proveedoresService.listProveedores(query);
  });

  app.get('/api/proveedores/disponibilidad', async (request) => {
    const query = proveedorDisponibilidadQuerySchema.parse(request.query);
    return proveedoresService.checkProveedorDisponibilidad(query);
  });

  app.post('/api/proveedores', async (request, reply) => {
    const body = createProveedorSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await proveedoresService.createProveedor(body, actorId);
    return reply.code(201).send(created);
  });

  app.get<{ Params: { idProveedor: string } }>(
    '/api/proveedores/:idProveedor',
    async (request) => {
      const idProveedor = uuidSchema.parse(request.params.idProveedor);
      return proveedoresService.getProveedorDetalle(idProveedor);
    },
  );

  app.patch<{ Params: { idProveedor: string } }>(
    '/api/proveedores/:idProveedor',
    async (request) => {
      const idProveedor = uuidSchema.parse(request.params.idProveedor);
      const body = updateProveedorSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return proveedoresService.updateProveedor(idProveedor, body, actorId);
    },
  );

  app.delete<{ Params: { idProveedor: string } }>(
    '/api/proveedores/:idProveedor',
    async (request, reply) => {
      const idProveedor = uuidSchema.parse(request.params.idProveedor);
      const actorId = await resolveActorId(request, actorOptions);
      await proveedoresService.deleteProveedor(idProveedor, actorId);
      return reply.code(204).send();
    },
  );

  // Cuentas Bancarias de un Proveedor
  app.get<{ Params: { idProveedor: string } }>(
    '/api/proveedores/:idProveedor/cuentas',
    async (request) => {
      const idProveedor = uuidSchema.parse(request.params.idProveedor);
      return proveedoresService.listCuentasBancarias(idProveedor);
    },
  );

  app.post<{ Params: { idProveedor: string } }>(
    '/api/proveedores/:idProveedor/cuentas',
    async (request, reply) => {
      const idProveedor = uuidSchema.parse(request.params.idProveedor);
      const body = createCuentaBancariaSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      const created = await proveedoresService.createCuentaBancaria(idProveedor, body, actorId);
      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { idCuentaBancaria: string } }>(
    '/api/cuentas-bancarias/:idCuentaBancaria',
    async (request) => {
      const idCuentaBancaria = uuidSchema.parse(request.params.idCuentaBancaria);
      const body = updateCuentaBancariaSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return proveedoresService.updateCuentaBancaria(idCuentaBancaria, body, actorId);
    },
  );

  app.delete<{ Params: { idCuentaBancaria: string } }>(
    '/api/cuentas-bancarias/:idCuentaBancaria',
    async (request, reply) => {
      const idCuentaBancaria = uuidSchema.parse(request.params.idCuentaBancaria);
      const actorId = await resolveActorId(request, actorOptions);
      await proveedoresService.deleteCuentaBancaria(idCuentaBancaria, actorId);
      return reply.code(204).send();
    },
  );

  // Listado global de tarifas de compra de todos los proveedores
  app.get('/api/proveedor-servicios', async (request) => {
    const query = listProveedorServiciosQuerySchema.parse(request.query);
    return proveedoresService.listAllServiciosProveedores(query);
  });

  // Servicios que brinda un Proveedor (N:M proveedor_servicios)
  app.get<{ Params: { idProveedor: string } }>(
    '/api/proveedores/:idProveedor/servicios',
    async (request) => {
      const idProveedor = uuidSchema.parse(request.params.idProveedor);
      return proveedoresService.listServiciosProveedor(idProveedor);
    },
  );

  app.post<{ Params: { idProveedor: string } }>(
    '/api/proveedores/:idProveedor/servicios',
    async (request, reply) => {
      const idProveedor = uuidSchema.parse(request.params.idProveedor);
      const body = createProveedorServicioSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      const created = await proveedoresService.createServicioProveedor(idProveedor, body, actorId);
      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { idProveedorServicio: string } }>(
    '/api/proveedor-servicios/:idProveedorServicio',
    async (request) => {
      const idProveedorServicio = uuidSchema.parse(request.params.idProveedorServicio);
      const body = updateProveedorServicioSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return proveedoresService.updateServicioProveedor(idProveedorServicio, body, actorId);
    },
  );

  app.delete<{ Params: { idProveedorServicio: string } }>(
    '/api/proveedor-servicios/:idProveedorServicio',
    async (request, reply) => {
      const idProveedorServicio = uuidSchema.parse(request.params.idProveedorServicio);
      const actorId = await resolveActorId(request, actorOptions);
      await proveedoresService.deleteServicioProveedor(idProveedorServicio, actorId);
      return reply.code(204).send();
    },
  );
}
