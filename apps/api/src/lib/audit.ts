import type { IncomingHttpHeaders } from 'node:http';
import { z } from 'zod';

const uuidSchema = z.string().uuid();

/**
 * Extrae opcionalmente el UUID del usuario actor para columnas de auditoría.
 * Cuando se incorpore el adaptador de Auth, este punto central se reemplaza
 * por el usuario autenticado sin modificar los servicios de negocio.
 */
export function resolveActorId(headers: IncomingHttpHeaders): string | null {
  const raw = headers['x-actor-id'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) {
    return null;
  }
  const parsed = uuidSchema.safeParse(value.trim());
  return parsed.success ? parsed.data : null;
}
