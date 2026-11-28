import type { RolUsuario } from '@actio/shared';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from './prisma.js';

export interface AuthenticatedActor {
  idUsuario: string;
  rol: RolUsuario;
}

declare module 'fastify' {
  interface FastifyRequest {
    actor?: AuthenticatedActor;
  }
}

const uuidSchema = z.string().uuid();

export interface ResolveActorOptions {
  /**
   * Permite leer `x-actor-id` únicamente en desarrollo/pruebas locales antes de integrar Auth,
   * validando siempre contra un usuario activo en BD. En producción debe permanecer en `false`.
   */
  allowDevHeaderFallback?: boolean;
}

/**
 * Obtiene el UUID del usuario actor para columnas de auditoría (`id_creado_por`,
 * `id_actualizado_por`, `id_eliminado_por`).
 *
 * Fuente canónica: `request.actor.idUsuario` (establecido por el adaptador de Auth).
 */
export async function resolveActorId(
  request: FastifyRequest,
  options: ResolveActorOptions = {},
): Promise<string | null> {
  if (request.actor?.idUsuario) {
    return request.actor.idUsuario;
  }

  if (!options.allowDevHeaderFallback) {
    return null;
  }

  const raw = request.headers['x-actor-id'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) {
    return null;
  }

  const parsed = uuidSchema.safeParse(value.trim());
  if (!parsed.success) {
    return null;
  }

  const activeUser = await prisma.usuario.findFirst({
    where: { idUsuario: parsed.data, activo: true },
    select: { idUsuario: true },
  });

  return activeUser?.idUsuario ?? null;
}
