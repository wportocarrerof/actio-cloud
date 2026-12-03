import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import { uuidSchema } from '../domain/clientes.js';
import {
  createCuentaBancariaEmpresaSchema,
  updateCuentaBancariaEmpresaSchema,
  updateEmpresaConfiguracionSchema,
  uploadEmpresaLogoSchema,
} from '../domain/empresa.js';
import { buildActorOptions, resolveActorId } from '../lib/audit.js';
import { empresaService } from '../services/empresa.service.js';

const LOGO_UPLOAD_BODY_LIMIT = 3_500_000; // ~2 MiB en base64 + overhead JSON

export async function empresaRoutes(app: FastifyInstance, options: { env: Env }): Promise<void> {
  const actorOptions = buildActorOptions(options.env);
  const uploadRateLimit = {
    max: options.env.NODE_ENV === 'test' ? 1000 : 25,
    timeWindow: '1 minute',
  };

  app.get('/api/empresa', async () => {
    return empresaService.getEmpresa();
  });

  app.put('/api/empresa', async (request) => {
    const body = updateEmpresaConfiguracionSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    return empresaService.updateEmpresa(body, actorId);
  });

  app.get('/api/empresa/logo', async (request, reply) => {
    const meta = await empresaService.getLogoMeta();
    if (!meta) {
      return reply.code(404).send({
        error: 'La empresa aún no tiene un logo configurado.',
        code: 'LOGO_NOT_FOUND',
      });
    }

    const ifNoneMatch = request.headers['if-none-match'];
    if (ifNoneMatch && ifNoneMatch === meta.etag) {
      return reply.header('ETag', meta.etag).code(304).send();
    }

    const logo = await empresaService.getLogoBinary();
    if (!logo) {
      return reply.code(404).send({
        error: 'La empresa aún no tiene un logo configurado.',
        code: 'LOGO_NOT_FOUND',
      });
    }

    const hasVersionQuery = Boolean(
      request.query && typeof request.query === 'object' && 'v' in request.query,
    );

    return reply
      .header('Content-Type', logo.mimeType)
      .header('ETag', logo.etag)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('Cross-Origin-Resource-Policy', 'same-site')
      .header(
        'Cache-Control',
        hasVersionQuery ? 'private, max-age=31536000, immutable' : 'no-cache',
      )
      .send(logo.bytes);
  });

  app.put(
    '/api/empresa/logo',
    {
      bodyLimit: LOGO_UPLOAD_BODY_LIMIT,
      config: { rateLimit: uploadRateLimit },
    },
    async (request) => {
      const body = uploadEmpresaLogoSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return empresaService.uploadLogo(body, actorId);
    },
  );

  app.delete('/api/empresa/logo', async (request) => {
    const actorId = await resolveActorId(request, actorOptions);
    return empresaService.deleteLogo(actorId);
  });

  // Cuentas Bancarias de la Empresa Emisora
  app.get('/api/empresa/cuentas', async () => {
    return empresaService.listCuentasBancarias();
  });

  app.post('/api/empresa/cuentas', async (request, reply) => {
    const body = createCuentaBancariaEmpresaSchema.parse(request.body);
    const actorId = await resolveActorId(request, actorOptions);
    const created = await empresaService.createCuentaBancaria(body, actorId);
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { idCuentaBancariaEmpresa: string } }>(
    '/api/empresa/cuentas/:idCuentaBancariaEmpresa',
    async (request) => {
      const idCuentaBancariaEmpresa = uuidSchema.parse(request.params.idCuentaBancariaEmpresa);
      const body = updateCuentaBancariaEmpresaSchema.parse(request.body);
      const actorId = await resolveActorId(request, actorOptions);
      return empresaService.updateCuentaBancaria(idCuentaBancariaEmpresa, body, actorId);
    },
  );

  app.delete<{ Params: { idCuentaBancariaEmpresa: string } }>(
    '/api/empresa/cuentas/:idCuentaBancariaEmpresa',
    async (request, reply) => {
      const idCuentaBancariaEmpresa = uuidSchema.parse(request.params.idCuentaBancariaEmpresa);
      const actorId = await resolveActorId(request, actorOptions);
      await empresaService.deleteCuentaBancaria(idCuentaBancariaEmpresa, actorId);
      return reply.code(204).send();
    },
  );
}
