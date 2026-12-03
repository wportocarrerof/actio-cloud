import type { FastifyRequest } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildActorOptions, resolveActorId } from './audit.js';
import { prisma } from './prisma.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const SPOOF_ID = '22222222-2222-4222-8222-222222222222';

function makeRequest(overrides: Partial<FastifyRequest> = {}): FastifyRequest {
  return {
    headers: {},
    ...overrides,
  } as FastifyRequest;
}

describe('audit — resolveActorId', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prioriza request.actor autenticado sobre cualquier cabecera x-actor-id', async () => {
    const findSpy = vi.spyOn(prisma.usuario, 'findFirst');
    const req = makeRequest({
      actor: { idUsuario: USER_ID, rol: 'ADMINISTRACION' },
      headers: { 'x-actor-id': SPOOF_ID },
    });

    const actorId = await resolveActorId(req, { allowDevHeaderFallback: true });

    expect(actorId).toBe(USER_ID);
    expect(findSpy).not.toHaveBeenCalled();
  });

  it('ignora x-actor-id cuando el fallback de desarrollo está deshabilitado', async () => {
    const findSpy = vi.spyOn(prisma.usuario, 'findFirst');
    const req = makeRequest({ headers: { 'x-actor-id': SPOOF_ID } });

    const actorId = await resolveActorId(req, { allowDevHeaderFallback: false });

    expect(actorId).toBeNull();
    expect(findSpy).not.toHaveBeenCalled();
  });

  it('valida existencia y estado activo en BD cuando se usa x-actor-id en desarrollo', async () => {
    const findSpy = vi
      .spyOn(prisma.usuario, 'findFirst')
      .mockResolvedValueOnce({ idUsuario: USER_ID } as never)
      .mockResolvedValueOnce(null);

    const activeReq = makeRequest({ headers: { 'x-actor-id': USER_ID } });
    const unknownReq = makeRequest({ headers: { 'x-actor-id': SPOOF_ID } });
    const invalidReq = makeRequest({ headers: { 'x-actor-id': 'no-es-uuid' } });

    expect(await resolveActorId(activeReq, { allowDevHeaderFallback: true })).toBe(USER_ID);
    expect(await resolveActorId(unknownReq, { allowDevHeaderFallback: true })).toBeNull();
    expect(await resolveActorId(invalidReq, { allowDevHeaderFallback: true })).toBeNull();
    expect(findSpy).toHaveBeenCalledTimes(2);
  });

  it('deshabilita x-actor-id por defecto en buildActorOptions y lo prohíbe siempre en producción', () => {
    expect(buildActorOptions({ NODE_ENV: 'development' })).toEqual({
      allowDevHeaderFallback: false,
    });
    expect(buildActorOptions({ NODE_ENV: 'test', ALLOW_DEV_ACTOR_HEADER: false })).toEqual({
      allowDevHeaderFallback: false,
    });
    expect(buildActorOptions({ NODE_ENV: 'development', ALLOW_DEV_ACTOR_HEADER: true })).toEqual({
      allowDevHeaderFallback: true,
    });
    expect(buildActorOptions({ NODE_ENV: 'production', ALLOW_DEV_ACTOR_HEADER: true })).toEqual({
      allowDevHeaderFallback: false,
    });
  });
});
