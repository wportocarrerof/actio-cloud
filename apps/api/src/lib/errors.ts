import type { ApiErrorResponse } from '@actio/shared';
import { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, string[]>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function formatZodDetails(error: ZodError): Record<string, string[]> {
  const flattened = error.flatten();
  const details: Record<string, string[]> = {};

  for (const [key, messages] of Object.entries(flattened.fieldErrors)) {
    if (messages && messages.length > 0) {
      details[key] = messages;
    }
  }

  if (flattened.formErrors.length > 0) {
    details._form = flattened.formErrors;
  }

  return details;
}

function mapPrismaError(error: Prisma.PrismaClientKnownRequestError): AppError | null {
  if (error.code === 'P2002') {
    const targetRaw = error.meta?.target;
    const target = Array.isArray(targetRaw) ? targetRaw.join(', ') : String(targetRaw ?? '');

    if (target.includes('ruc_dni')) {
      return new AppError(409, 'DUPLICATE_RUC_DNI', 'Ya existe un cliente activo con ese RUC/DNI.');
    }
    if (target.includes('codigo_prefijo')) {
      return new AppError(
        409,
        'DUPLICATE_CODIGO_PREFIJO',
        'Ya existe un cliente activo con ese código prefijo.',
      );
    }
    if (target.includes('operaciones_cliente') || target.includes('nombre_operacion')) {
      return new AppError(
        409,
        'DUPLICATE_OPERACION',
        'Ya existe una operación activa con ese nombre para este cliente.',
      );
    }
    if (target.includes('doc_proveedor')) {
      return new AppError(
        409,
        'DUPLICATE_DOC_PROVEEDOR',
        'Ya existe un proveedor activo con ese RUC/DNI.',
      );
    }
    if (target.includes('cuentas_bancarias_empresa')) {
      return new AppError(
        409,
        'DUPLICATE_NUMERO_CUENTA',
        'Ya existe una cuenta bancaria activa con ese número para la empresa.',
      );
    }
    if (target.includes('cuentas_bancarias') || target.includes('numero_cuenta')) {
      return new AppError(
        409,
        'DUPLICATE_NUMERO_CUENTA',
        'Ya existe una cuenta bancaria activa con ese número para este proveedor.',
      );
    }
    if (target.includes('placa')) {
      return new AppError(
        409,
        'DUPLICATE_PLACA',
        'Ya existe una unidad activa registrada con esa placa.',
      );
    }
    if (target.includes('tarifario_servicios')) {
      return new AppError(
        409,
        'DUPLICATE_TARIFARIO_SERVICIO',
        'Ya existe una tarifa de servicio activa con ese código.',
      );
    }
    if (target.includes('tarifario_correctivos')) {
      return new AppError(
        409,
        'DUPLICATE_TARIFARIO_CORRECTIVO',
        'Ya existe un ítem correctivo/implemento activo con ese código.',
      );
    }
    if (target.includes('proveedor_servicios')) {
      return new AppError(
        409,
        'DUPLICATE_PROVEEDOR_SERVICIO',
        'Este servicio ya se encuentra asignado al proveedor.',
      );
    }
    if (target.includes('servicios')) {
      return new AppError(
        409,
        'DUPLICATE_SERVICIO',
        'Ya existe un servicio activo con ese código o nombre.',
      );
    }
    if (target.includes('codigo_cotizacion') || target.includes('cotizaciones')) {
      return new AppError(
        409,
        'DUPLICATE_CODIGO_COTIZACION',
        'Ya existe una cotización activa con ese código.',
      );
    }
    if (target.includes('codigo_valorizacion') || target.includes('valorizaciones')) {
      return new AppError(
        409,
        'DUPLICATE_CODIGO_VALORIZACION',
        'Ya existe una valorización activa con ese código.',
      );
    }

    return new AppError(409, 'UNIQUE_VIOLATION', 'Ya existe un registro activo con esos datos.');
  }

  if (error.code === 'P2003') {
    return new AppError(
      400,
      'FOREIGN_KEY_VIOLATION',
      'Referencia inválida a un registro relacionado.',
    );
  }

  if (error.code === 'P2025') {
    return new AppError(404, 'RECORD_NOT_FOUND', 'El registro solicitado no existe.');
  }

  return null;
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      const payload: ApiErrorResponse = {
        error: error.message,
        code: error.code,
        ...(error.details ? { details: error.details } : {}),
      };
      return reply.code(error.statusCode).send(payload);
    }

    if (error instanceof ZodError) {
      const payload: ApiErrorResponse = {
        error: 'Datos de entrada inválidos.',
        code: 'VALIDATION_ERROR',
        details: formatZodDetails(error),
      };
      return reply.code(400).send(payload);
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const mapped = mapPrismaError(error);
      if (mapped) {
        const payload: ApiErrorResponse = {
          error: mapped.message,
          code: mapped.code,
        };
        return reply.code(mapped.statusCode).send(payload);
      }
    }

    const fastifyError = error as { statusCode?: unknown; code?: unknown; message?: unknown };
    const fastifyStatus =
      typeof fastifyError.statusCode === 'number' ? fastifyError.statusCode : undefined;

    if (fastifyStatus && fastifyStatus >= 400 && fastifyStatus < 500) {
      const fastifyCode =
        typeof fastifyError.code === 'string' ? fastifyError.code : 'HTTP_ERROR';
      const fastifyMessage =
        typeof fastifyError.message === 'string' && fastifyError.message.length > 0
          ? fastifyError.message
          : 'Solicitud inválida.';
      const payload: ApiErrorResponse = {
        error:
          fastifyStatus === 429
            ? 'Demasiadas solicitudes. Intente nuevamente en unos segundos.'
            : fastifyStatus === 413
              ? 'El tamaño de la solicitud excede el límite permitido.'
              : fastifyMessage,
        code:
          fastifyStatus === 429
            ? 'RATE_LIMIT_EXCEEDED'
            : fastifyStatus === 413
              ? 'PAYLOAD_TOO_LARGE'
              : fastifyCode,
      };
      return reply.code(fastifyStatus).send(payload);
    }

    app.log.error(error);
    const payload: ApiErrorResponse = {
      error: 'Error interno del servidor.',
      code: 'INTERNAL_ERROR',
    };
    return reply.code(500).send(payload);
  });
}
