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
import { validateSafeXlsxBuffer } from '../domain/valorizaciones-excel.js';
import { buildActorOptions, resolveActorId } from '../lib/audit.js';
import { AppError } from '../lib/errors.js';
import { buildContentDisposition } from '../lib/http.js';
import { readSingleMultipartUpload } from '../lib/multipart.js';
import { valorizacionesService } from '../services/valorizaciones.service.js';

const EXCEL_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_EXCEL_BYTES = 5 * 1024 * 1024;

export async function valorizacionesRoutes(
  app: FastifyInstance,
  options: { env: Env },
): Promise<void> {
  const actorOptions = buildActorOptions(options.env);
  const excelRateLimit = {
    max: options.env.NODE_ENV === 'test' ? 1000 : 25,
    timeWindow: '1 minute',
  };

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

  // Plantilla Excel e importación batch de correctivos/adicionales
  app.get<{ Params: { idValorizacion: string } }>(
    '/api/valorizaciones/:idValorizacion/items/plantilla-excel',
    { config: { rateLimit: excelRateLimit } },
    async (request, reply) => {
      const idValorizacion = uuidSchema.parse(request.params.idValorizacion);
      const { buffer, fileName } =
        await valorizacionesService.generateCorrectivosTemplate(idValorizacion);

      return reply
        .header('Content-Type', EXCEL_MIME)
        .header('Content-Disposition', buildContentDisposition('attachment', fileName))
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'no-store')
        .send(buffer);
    },
  );

  app.post<{ Params: { idValorizacion: string }; Querystring: { preview?: string } }>(
    '/api/valorizaciones/:idValorizacion/items/importar-excel',
    { config: { rateLimit: excelRateLimit } },
    async (request, reply) => {
      const idValorizacion = uuidSchema.parse(request.params.idValorizacion);
      const { file, fields } = await readSingleMultipartUpload(request);

      const lowerName = file.filename.toLowerCase();
      if (!lowerName.endsWith('.xlsx')) {
        throw new AppError(
          400,
          'INVALID_EXCEL_FILE',
          'Solo se admiten archivos de Excel en formato .xlsx.',
        );
      }

      if (file.buffer.length === 0) {
        throw new AppError(400, 'EMPTY_EXCEL_FILE', 'El archivo Excel está vacío.');
      }

      if (file.buffer.length > MAX_EXCEL_BYTES) {
        throw new AppError(
          400,
          'EXCEL_TOO_LARGE',
          'El archivo Excel supera el tamaño máximo permitido (5 MB).',
        );
      }

      const xlsxSafetyCheck = validateSafeXlsxBuffer(file.buffer);
      if (!xlsxSafetyCheck.ok) {
        throw new AppError(400, xlsxSafetyCheck.code, xlsxSafetyCheck.message);
      }

      const rawDefaultUnidad = fields.idUnidadDefault?.trim() ?? '';
      const idUnidadDefault = rawDefaultUnidad ? uuidSchema.parse(rawDefaultUnidad) : null;
      const isPreview = request.query?.preview === '1' || request.query?.preview === 'true';

      if (isPreview) {
        return valorizacionesService.previewImportExcel(
          idValorizacion,
          file.buffer,
          idUnidadDefault,
        );
      }

      const actorId = await resolveActorId(request, actorOptions);
      const result = await valorizacionesService.importItemsFromExcel(
        idValorizacion,
        file.buffer,
        idUnidadDefault,
        actorId,
      );
      return reply.code(201).send(result);
    },
  );
}
