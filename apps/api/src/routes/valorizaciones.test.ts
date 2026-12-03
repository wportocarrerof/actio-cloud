import 'dotenv/config';
import type {
  ApiErrorResponse,
  ValorizacionDetalleDto,
  ValorizacionDisponibilidadDto,
  ValorizacionDto,
} from '@actio/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import type { Env } from '../config/env.js';
import { prisma, rawPrisma } from '../lib/prisma.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 3001,
  TRUST_PROXY: false,
  CORS_ORIGIN: 'http://localhost:5173',
  DATABASE_URL:
    process.env.DATABASE_URL ?? 'postgresql://postgres:test@localhost:5432/actio_dev?schema=public',
};

describe('Rutas Módulo 4.1 — Valorizaciones a Clientes (integración HTTP + PostgreSQL)', () => {
  const createdValIds: string[] = [];
  let clienteId = '';
  let clientePrefijo = '';
  let operacionId = '';
  let operacionRequiereOc = false;
  let operacionRequiereHes = false;
  let operacionRequiereOs = false;
  let operacionRequiereFirma = false;
  let cotizacionId = '';
  let unidadId = '';

  beforeAll(async () => {
    const cliente = await prisma.cliente.findFirst({
      where: { codigoPrefijo: 'G4S' },
      include: { operaciones: { where: { eliminadoEn: null }, take: 1 } },
    });
    const cotizacion = await prisma.cotizacion.findFirst({
      where: { idCliente: cliente?.idCliente, estado: 'APROBADA' },
      select: { idCotizacion: true },
    });
    const unidad = await prisma.unidad.findFirst({
      where: { NOT: { placa: { startsWith: 'TST-' } } },
      select: { idUnidad: true },
    });

    if (!cliente || !cliente.operaciones[0] || !unidad) {
      throw new Error('Faltan datos semilla de Módulo 1 en actio_dev para ejecutar las pruebas.');
    }

    clienteId = cliente.idCliente;
    clientePrefijo = cliente.codigoPrefijo;
    operacionId = cliente.operaciones[0].idOperacion;
    operacionRequiereOc = cliente.operaciones[0].requiereOc;
    operacionRequiereHes = cliente.operaciones[0].requiereHes;
    operacionRequiereOs = cliente.operaciones[0].requiereOs;
    operacionRequiereFirma = cliente.operaciones[0].requiereFirmaVal;
    cotizacionId = cotizacion?.idCotizacion ?? '';
    unidadId = unidad.idUnidad;
  });

  afterAll(async () => {
    for (const idValorizacion of createdValIds) {
      await rawPrisma.valorizacionItem.deleteMany({ where: { idValorizacion } });
      await rawPrisma.valorizacion.deleteMany({ where: { idValorizacion } });
    }
    await rawPrisma.$disconnect();
  });

  it('ejecuta el ciclo completo: crear borrador, ítems cobrados y retén sin cobro, enviar, observar, aprobar, validar requisitos y bloquear en LISTA', async () => {
    const app = await buildApp({ env: testEnv, logger: false });
    try {
      // 1. Crear valorización manual sin ítems (código autogenerado)
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/valorizaciones',
        payload: {
          idCliente: clienteId,
          idOperacion: operacionId,
          fechaEmision: '2026-02-02',
          periodoInicio: '2026-01-27',
          periodoFin: '2026-01-27',
          tipoValorizacion: 'SPOT',
          moneda: 'USD',
          observaciones: 'Valorización de prueba automatizada M4.1',
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = createRes.json<ValorizacionDetalleDto>();
      createdValIds.push(created.idValorizacion);

      expect(created.codigoValorizacion).toMatch(
        new RegExp(`^2026-VAL\\d{2,}-${clientePrefijo}$`),
      );
      expect(created.estado).toBe('BORR');
      expect(created.subtotal).toBe('0.00');
      expect(created.total).toBe('0.00');

      // 2. Verificar disponibilidad del código creado
      const dispRes = await app.inject({
        method: 'GET',
        url: `/api/valorizaciones/disponibilidad?codigoValorizacion=${encodeURIComponent(created.codigoValorizacion)}`,
      });
      expect(dispRes.statusCode).toBe(200);
      expect(dispRes.json<ValorizacionDisponibilidadDto>().codigoValorizacion.disponible).toBe(
        false,
      );

      // 3. No permite enviar sin ítems
      const envSinItems = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/estado`,
        payload: { estado: 'ENV' },
      });
      expect(envSinItems.statusCode).toBe(400);
      expect(envSinItems.json<ApiErrorResponse>().code).toBe('VALORIZACION_SIN_ITEMS');

      // 4. Agregar ítem cobrado con adicional (138.00 * 1 + 9.00 = 147.00; IGV = 26.46; Total = 173.46)
      const addItemRes = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/items`,
        payload: {
          idUnidad: unidadId,
          tipoConcepto: 'SPOT',
          descripcion: 'Transporte de personal a todo costo Arequipa',
          fechaInicio: '2026-01-27',
          fechaFin: '2026-01-27',
          cantidad: 1,
          precioUnit: 138,
          descripcionAdicional: 'Parking Aeropuerto',
          adicional: 9,
          esCobrado: true,
        },
      });
      expect(addItemRes.statusCode).toBe(201);
      const withItem = addItemRes.json<ValorizacionDetalleDto>();
      expect(withItem.items).toHaveLength(1);
      expect(withItem.subtotal).toBe('147.00');
      expect(withItem.igv).toBe('26.46');
      expect(withItem.total).toBe('173.46');

      // 5. Agregar unidad retén sin cobro (no altera totales)
      const addRetenRes = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/items`,
        payload: {
          tipoConcepto: 'RETEN',
          descripcion: 'Unidad retén por mantenimiento preventivo (asumido por ACTIO)',
          fechaInicio: '2026-01-27',
          fechaFin: '2026-01-27',
          cantidad: 1,
          precioUnit: 138,
          esCobrado: false,
        },
      });
      expect(addRetenRes.statusCode).toBe(201);
      const withReten = addRetenRes.json<ValorizacionDetalleDto>();
      expect(withReten.items).toHaveLength(2);
      expect(withReten.totalItemsSinCobro).toBe(1);
      expect(withReten.subtotal).toBe('147.00');
      expect(withReten.total).toBe('173.46');

      // 6. Enviar -> Observar -> Reenviar -> Aprobar
      const envRes = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/estado`,
        payload: { estado: 'ENV' },
      });
      expect(envRes.statusCode).toBe(200);
      expect(envRes.json<ValorizacionDetalleDto>().estado).toBe('ENV');

      const obsRes = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/estado`,
        payload: { estado: 'OBS', motivoObservacion: 'Adjuntar ticket de parking' },
      });
      expect(obsRes.statusCode).toBe(200);
      expect(obsRes.json<ValorizacionDetalleDto>().motivoObservacion).toBe(
        'Adjuntar ticket de parking',
      );

      const reenvRes = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/estado`,
        payload: { estado: 'ENV' },
      });
      expect(reenvRes.statusCode).toBe(200);
      expect(reenvRes.json<ValorizacionDetalleDto>().motivoObservacion).toBeNull();

      const aprobRes = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/estado`,
        payload: { estado: 'APROB' },
      });
      expect(aprobRes.statusCode).toBe(200);
      expect(aprobRes.json<ValorizacionDetalleDto>().estado).toBe('APROB');

      // 7. Si la sede exige OC/HES/OS/Firma, bloquear paso a LISTA sin ellos
      if (
        operacionRequiereOc ||
        operacionRequiereHes ||
        operacionRequiereOs ||
        operacionRequiereFirma
      ) {
        const listaFail = await app.inject({
          method: 'POST',
          url: `/api/valorizaciones/${created.idValorizacion}/estado`,
          payload: { estado: 'LISTA' },
        });
        expect(listaFail.statusCode).toBe(400);
        expect(listaFail.json<ApiErrorResponse>().code).toBe('REQUISITOS_PENDIENTES');
      }

      // 8. Pasar a LISTA enviando los documentos de respaldo
      const listaRes = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/estado`,
        payload: {
          estado: 'LISTA',
          numOc: 'OC-2026-0099',
          numHes: 'HES-2026-0099',
          numOs: 'OS-2026-0099',
          firma: 'Conformidad firmada',
        },
      });
      expect(listaRes.statusCode).toBe(200);
      const listaDto = listaRes.json<ValorizacionDetalleDto>();
      expect(listaDto.estado).toBe('LISTA');
      expect(listaDto.requisitosPendientes).toEqual([]);

      // 9. Verificar que en LISTA ya no permite editar ni eliminar
      const editLocked = await app.inject({
        method: 'PATCH',
        url: `/api/valorizaciones/${created.idValorizacion}`,
        payload: { observaciones: 'Intento de edición bloqueada' },
      });
      expect(editLocked.statusCode).toBe(409);

      const delLocked = await app.inject({
        method: 'DELETE',
        url: `/api/valorizaciones/${created.idValorizacion}`,
      });
      expect(delLocked.statusCode).toBe(409);

      // 10. Duplicar crea un borrador nuevo con los mismos ítems y código correlativo distinto
      const dupRes = await app.inject({
        method: 'POST',
        url: `/api/valorizaciones/${created.idValorizacion}/duplicar`,
      });
      expect(dupRes.statusCode).toBe(201);
      const dup = dupRes.json<ValorizacionDetalleDto>();
      createdValIds.push(dup.idValorizacion);
      expect(dup.estado).toBe('BORR');
      expect(dup.codigoValorizacion).not.toBe(created.codigoValorizacion);
      expect(dup.items).toHaveLength(2);
      expect(dup.numOc).toBeNull();
    } finally {
      await app.close();
    }
  });

  it('permite crear una valorización desde una cotización aprobada importando sus ítems y listar filtrando por moneda', async () => {
    if (!cotizacionId) return;

    const app = await buildApp({ env: testEnv, logger: false });
    try {
      const createFromCot = await app.inject({
        method: 'POST',
        url: '/api/valorizaciones',
        payload: {
          idCliente: clienteId,
          idOperacion: operacionId,
          idCotizacion: cotizacionId,
          fechaEmision: '2026-05-01',
          periodoInicio: '2026-04-01',
          periodoFin: '2026-04-30',
          tipoValorizacion: 'REG',
          moneda: 'USD',
          importarItemsCotizacion: true,
        },
      });
      expect(createFromCot.statusCode).toBe(201);
      const dto = createFromCot.json<ValorizacionDetalleDto>();
      createdValIds.push(dto.idValorizacion);

      expect(dto.idCotizacion).toBe(cotizacionId);
      expect(dto.items.length).toBeGreaterThan(0);
      expect(Number(dto.total)).toBeGreaterThan(0);

      // Listar y verificar que aparece en el filtro
      const listRes = await app.inject({
        method: 'GET',
        url: `/api/valorizaciones?idCotizacion=${cotizacionId}`,
      });
      expect(listRes.statusCode).toBe(200);
      const list = listRes.json<ValorizacionDto[]>();
      expect(list.some((v) => v.idValorizacion === dto.idValorizacion)).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('serializa creaciones concurrentes sin colisión de código correlativo', async () => {
    const app = await buildApp({ env: testEnv, logger: false });
    try {
      const payload = {
        idCliente: clienteId,
        idOperacion: operacionId,
        fechaEmision: '2026-06-15',
        periodoInicio: '2026-06-01',
        periodoFin: '2026-06-15',
        tipoValorizacion: 'SPOT',
        moneda: 'PEN',
      };

      const [resA, resB] = await Promise.all([
        app.inject({ method: 'POST', url: '/api/valorizaciones', payload }),
        app.inject({ method: 'POST', url: '/api/valorizaciones', payload }),
      ]);

      expect(resA.statusCode).toBe(201);
      expect(resB.statusCode).toBe(201);

      const dtoA = resA.json<ValorizacionDetalleDto>();
      const dtoB = resB.json<ValorizacionDetalleDto>();
      createdValIds.push(dtoA.idValorizacion, dtoB.idValorizacion);

      expect(dtoA.codigoValorizacion).not.toBe(dtoB.codigoValorizacion);
    } finally {
      await app.close();
    }
  });
});
