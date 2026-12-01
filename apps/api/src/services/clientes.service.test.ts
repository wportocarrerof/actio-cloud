import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../lib/errors.js';
import * as prismaLib from '../lib/prisma.js';
import { clientesService } from './clientes.service.js';

const CLIENTE_ID = '11111111-1111-4111-8111-111111111111';
const ACTOR_ID = '99999999-9999-4999-8999-999999999999';

function createMockTransaction(options: {
  lockedRows?: Array<{ id_cliente: string }>;
  valorizacionesCount?: number;
  cotizacionesCount?: number;
}) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue(options.lockedRows ?? [{ id_cliente: CLIENTE_ID }]),
    valorizacion: {
      count: vi.fn().mockResolvedValue(options.valorizacionesCount ?? 0),
    },
    cotizacion: {
      count: vi.fn().mockResolvedValue(options.cotizacionesCount ?? 0),
    },
    contactoCliente: {
      updateMany: vi.fn().mockResolvedValue({ count: 2 }),
    },
    operacionCliente: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    cliente: {
      update: vi.fn().mockResolvedValue({ idCliente: CLIENTE_ID }),
    },
  };

  vi.spyOn(prismaLib.rawPrisma, '$transaction').mockImplementation(async (callback) =>
    callback(tx as never),
  );

  return tx;
}

describe('clientesService.deleteCliente', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('elimina lógicamente el cliente junto con sus contactos y operaciones en la misma transacción', async () => {
    const tx = createMockTransaction({ valorizacionesCount: 0 });

    await clientesService.deleteCliente(CLIENTE_ID, ACTOR_ID);

    expect(tx.valorizacion.count).toHaveBeenCalledWith({
      where: {
        eliminadoEn: null,
        operacion: { idCliente: CLIENTE_ID },
      },
    });

    const expectedSoftDelete = {
      eliminadoEn: expect.any(Date) as Date,
      idEliminadoPor: ACTOR_ID,
      idActualizadoPor: ACTOR_ID,
      activo: false,
    };

    expect(tx.contactoCliente.updateMany).toHaveBeenCalledWith({
      where: { idCliente: CLIENTE_ID, eliminadoEn: null },
      data: expectedSoftDelete,
    });

    expect(tx.operacionCliente.updateMany).toHaveBeenCalledWith({
      where: { idCliente: CLIENTE_ID, eliminadoEn: null },
      data: expectedSoftDelete,
    });

    expect(tx.cliente.update).toHaveBeenCalledWith({
      where: { idCliente: CLIENTE_ID },
      data: expectedSoftDelete,
    });

    // Verifica que las tres actualizaciones comparten la misma marca temporal
    const contactoTimestamp = tx.contactoCliente.updateMany.mock.calls[0]?.[0]?.data?.eliminadoEn;
    const operacionTimestamp = tx.operacionCliente.updateMany.mock.calls[0]?.[0]?.data?.eliminadoEn;
    const clienteTimestamp = tx.cliente.update.mock.calls[0]?.[0]?.data?.eliminadoEn;
    expect(contactoTimestamp).toBe(operacionTimestamp);
    expect(operacionTimestamp).toBe(clienteTimestamp);
  });

  it('lanza 404 CLIENTE_NOT_FOUND cuando el cliente no existe o ya fue eliminado', async () => {
    const tx = createMockTransaction({ lockedRows: [] });

    await expect(clientesService.deleteCliente(CLIENTE_ID, ACTOR_ID)).rejects.toMatchObject({
      statusCode: 404,
      code: 'CLIENTE_NOT_FOUND',
    } satisfies Partial<AppError>);

    expect(tx.contactoCliente.updateMany).not.toHaveBeenCalled();
    expect(tx.operacionCliente.updateMany).not.toHaveBeenCalled();
    expect(tx.cliente.update).not.toHaveBeenCalled();
  });

  it('lanza 409 CLIENTE_HAS_VALORIZACIONES y no elimina registros si existen valorizaciones activas', async () => {
    const tx = createMockTransaction({ valorizacionesCount: 3 });

    await expect(clientesService.deleteCliente(CLIENTE_ID, ACTOR_ID)).rejects.toMatchObject({
      statusCode: 409,
      code: 'CLIENTE_HAS_VALORIZACIONES',
    } satisfies Partial<AppError>);

    expect(tx.contactoCliente.updateMany).not.toHaveBeenCalled();
    expect(tx.operacionCliente.updateMany).not.toHaveBeenCalled();
    expect(tx.cliente.update).not.toHaveBeenCalled();
  });

  it('lanza 409 CLIENTE_HAS_COTIZACIONES y no elimina registros si existen cotizaciones activas', async () => {
    const tx = createMockTransaction({ valorizacionesCount: 0, cotizacionesCount: 2 });

    await expect(clientesService.deleteCliente(CLIENTE_ID, ACTOR_ID)).rejects.toMatchObject({
      statusCode: 409,
      code: 'CLIENTE_HAS_COTIZACIONES',
    } satisfies Partial<AppError>);

    expect(tx.contactoCliente.updateMany).not.toHaveBeenCalled();
    expect(tx.operacionCliente.updateMany).not.toHaveBeenCalled();
    expect(tx.cliente.update).not.toHaveBeenCalled();
  });
});
