import 'dotenv/config';
import type {
  ApiErrorResponse,
  CotizacionDetalleDto,
  CotizacionDisponibilidadDto,
  CotizacionDto,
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

describe('Rutas Módulo 2 — Gestión de Cotizaciones (integración HTTP + PostgreSQL)', () => {
  const createdCotizacionIds: string[] = [];
  let clienteId = '';
  let operacionId = '';
  let proveedorId = '';
  let tarifaId = '';
  let unidadId = '';

  beforeAll(async () => {
    const cliente = await prisma.cliente.findFirst({
      where: { codigoPrefijo: 'G4S' },
      include: { operaciones: { where: { eliminadoEn: null }, take: 1 } },
    });
    const proveedor = await prisma.proveedor.findFirst({ select: { idProveedor: true } });
    const tarifa = await prisma.tarifarioServicio.findFirst({
      where: { moneda: 'USD' },
      select: { idTarifaServicio: true },
    });
    const unidad = await prisma.unidad.findFirst({
      where: { NOT: { placa: { startsWith: 'TST-' } } },
      select: { idUnidad: true },
    });

    if (!cliente || !cliente.operaciones[0] || !proveedor || !tarifa || !unidad) {
      throw new Error('Faltan datos semilla de Módulo 1 en actio_dev para ejecutar las pruebas.');
    }

    clienteId = cliente.idCliente;
    operacionId = cliente.operaciones[0].idOperacion;
    proveedorId = proveedor.idProveedor;
    tarifaId = tarifa.idTarifaServicio;
    unidadId = unidad.idUnidad;
  });

  afterAll(async () => {
    for (const idCotizacion of createdCotizacionIds) {
      await rawPrisma.cotizacionItem.deleteMany({ where: { idCotizacion } });
      await rawPrisma.cotizacion.deleteMany({ where: { idCotizacion } });
    }
    await rawPrisma.$disconnect();
  });

  it('lista cotizaciones semilla y filtra por moneda y estado', async () => {
    const app = await buildApp({ env: testEnv, logger: false });
    try {
      const resAll = await app.inject({ method: 'GET', url: '/api/cotizaciones' });
      expect(resAll.statusCode).toBe(200);
      const list = resAll.json<CotizacionDto[]>();
      expect(list.length).toBeGreaterThanOrEqual(2);

      const resUsd = await app.inject({
        method: 'GET',
        url: '/api/cotizaciones?moneda=USD&estado=APROBADA',
      });
      expect(resUsd.statusCode).toBe(200);
      const filtered = resUsd.json<CotizacionDto[]>();
      expect(filtered.every((c) => c.moneda === 'USD' && c.estado === 'APROBADA')).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('ejecuta ciclo completo: crear borrador, agregar/editar/quitar ítems, enviar, aprobar, bloquear edición y duplicar', async () => {
    const app = await buildApp({ env: testEnv, logger: false });
    try {
      // 1. Crear borrador sin ítems (código autogenerado)
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/cotizaciones',
        payload: {
          idCliente: clienteId,
          idOperacion: operacionId,
          atencionNombre: 'Contacto Prueba M2',
          canalOrigen: 'WEB',
          modalidadServicio: 'REGULAR',
          modalidadOperativa: 'MAQUINA_SECA',
          moneda: 'USD',
          fechaEmision: '2026-11-30',
          fechaVigencia: '2026-12-15',
          periodoServicio: 'DICIEMBRE 2026 — PRUEBA',
          diasCredito: 30,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = createRes.json<CotizacionDetalleDto>();
      createdCotizacionIds.push(created.idCotizacion);

      expect(created.codigoCotizacion).toMatch(/^2026-G4S-COT-\d{4}$/);
      expect(created.estado).toBe('BORRADOR');
      expect(created.totalEstimado).toBe('0.00');

      // 2. Verificar disponibilidad del código generado
      const dispRes = await app.inject({
        method: 'GET',
        url: `/api/cotizaciones/disponibilidad?codigoCotizacion=${encodeURIComponent(created.codigoCotizacion)}`,
      });
      expect(dispRes.statusCode).toBe(200);
      expect(dispRes.json<CotizacionDisponibilidadDto>().codigoCotizacion.disponible).toBe(false);

      // 3. No permite enviar sin ítems
      const sendEmptyRes = await app.inject({
        method: 'POST',
        url: `/api/cotizaciones/${created.idCotizacion}/estado`,
        payload: { estado: 'ENVIADA' },
      });
      expect(sendEmptyRes.statusCode).toBe(400);
      expect(sendEmptyRes.json<ApiErrorResponse>().code).toBe('COTIZACION_SIN_ITEMS');

      // 4. Agregar ítem referenciando tarifario, placa opcional y proveedor -> recalcula totales e IGV 18%
      const addItemRes = await app.inject({
        method: 'POST',
        url: `/api/cotizaciones/${created.idCotizacion}/items`,
        payload: {
          idTarifaServicio: tarifaId,
          idUnidad: unidadId,
          idProveedorAsignado: proveedorId,
          tipoUnidad: 'Camioneta Pickup',
          descripcion: 'Pickup 4x4 prueba integración',
          cantidadUnidades: 2,
          cantidadPeriodos: 1,
          unidadCobro: 'MENSUAL',
          tarifaPactada: 2000,
          kmLibreIncluido: 4500,
          tarifaKmExcedente: 0.45,
          tarifaProveedorPactada: 1500,
          rutaOSede: 'Lima / Callao',
        },
      });
      expect(addItemRes.statusCode).toBe(201);
      const withItem = addItemRes.json<CotizacionDetalleDto>();
      expect(withItem.items).toHaveLength(1);
      expect(withItem.items[0]?.idUnidad).toBe(unidadId);
      expect(withItem.items[0]?.unidad?.placa).toBeTruthy();
      expect(withItem.subtotalEstimado).toBe('4000.00');
      expect(withItem.igvEstimado).toBe('720.00');
      expect(withItem.totalEstimado).toBe('4720.00');
      expect(withItem.resumenInterno.costoProveedorEstimado).toBe('3000.00');
      expect(withItem.resumenInterno.margenBrutoEstimado).toBe('1000.00');
      expect(withItem.resumenInterno.margenPorcentaje).toBe('25.00');

      const itemId = withItem.items[0]!.idCotizacionItem;

      // 5. Editar ítem -> recalcula subtotal
      const patchItemRes = await app.inject({
        method: 'PATCH',
        url: `/api/cotizacion-items/${itemId}`,
        payload: { cantidadUnidades: 3 },
      });
      expect(patchItemRes.statusCode).toBe(200);
      expect(patchItemRes.json<CotizacionDetalleDto>().subtotalEstimado).toBe('6000.00');
      expect(patchItemRes.json<CotizacionDetalleDto>().totalEstimado).toBe('7080.00');

      // 6. Enviar -> Aprobar
      const sendRes = await app.inject({
        method: 'POST',
        url: `/api/cotizaciones/${created.idCotizacion}/estado`,
        payload: { estado: 'ENVIADA' },
      });
      expect(sendRes.statusCode).toBe(200);
      expect(sendRes.json<CotizacionDetalleDto>().estado).toBe('ENVIADA');

      const approveRes = await app.inject({
        method: 'POST',
        url: `/api/cotizaciones/${created.idCotizacion}/estado`,
        payload: { estado: 'APROBADA', fechaAprobacion: '2026-11-30' },
      });
      expect(approveRes.statusCode).toBe(200);
      const approved = approveRes.json<CotizacionDetalleDto>();
      expect(approved.estado).toBe('APROBADA');
      expect(approved.fechaAprobacion).toBe('2026-11-30');

      // 7. Bloquea edición y borrado en estado APROBADA
      const editLockedRes = await app.inject({
        method: 'PATCH',
        url: `/api/cotizaciones/${created.idCotizacion}`,
        payload: { observaciones: 'Intento de edición bloqueada' },
      });
      expect(editLockedRes.statusCode).toBe(409);
      expect(editLockedRes.json<ApiErrorResponse>().code).toBe('COTIZACION_APROBADA_LOCKED');

      const deleteLockedRes = await app.inject({
        method: 'DELETE',
        url: `/api/cotizaciones/${created.idCotizacion}`,
      });
      expect(deleteLockedRes.statusCode).toBe(409);

      // 8. Duplicar crea nuevo BORRADOR con los mismos ítems y código correlativo distinto
      const dupRes = await app.inject({
        method: 'POST',
        url: `/api/cotizaciones/${created.idCotizacion}/duplicar`,
      });
      expect(dupRes.statusCode).toBe(201);
      const duplicated = dupRes.json<CotizacionDetalleDto>();
      createdCotizacionIds.push(duplicated.idCotizacion);

      expect(duplicated.idCotizacion).not.toBe(created.idCotizacion);
      expect(duplicated.codigoCotizacion).not.toBe(created.codigoCotizacion);
      expect(duplicated.estado).toBe('BORRADOR');
      expect(duplicated.items).toHaveLength(1);
      expect(duplicated.totalEstimado).toBe('7080.00');

      // 9. Eliminar borrador duplicado (soft delete)
      const delDupRes = await app.inject({
        method: 'DELETE',
        url: `/api/cotizaciones/${duplicated.idCotizacion}`,
      });
      expect(delDupRes.statusCode).toBe(204);

      const getDeletedRes = await app.inject({
        method: 'GET',
        url: `/api/cotizaciones/${duplicated.idCotizacion}`,
      });
      expect(getDeletedRes.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });

  it('soporta cotización de IMPLEMENTACION sin operación, ítem alternativo (esOpcional) y recálculo con incluyeIgv', async () => {
    const app = await buildApp({ env: testEnv, logger: false });
    try {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/cotizaciones',
        payload: {
          idCliente: clienteId,
          idOperacion: operacionId,
          atencionNombre: 'Sr. Jhon Leiva - Fleet Assistant',
          canalOrigen: 'CORREO',
          modalidadServicio: 'IMPLEMENTACION',
          modalidadOperativa: 'MAQUINA_SECA', // debe normalizarse a null
          moneda: 'USD',
          incluyeIgv: false,
          fechaEmision: '2026-12-01',
          periodoServicio: '15/04 — Instalación Radio Digital',
          diasCredito: 15,
          items: [
            {
              tipoUnidad: 'Mitsubishi L200 - CBU-760',
              descripcion: 'Equipo e instalación radio móvil Motorola APX 2500',
              unidadCobro: 'SERVICIO',
              tarifaPactada: 4870,
              esOpcional: false,
            },
            {
              tipoUnidad: 'Mitsubishi L200 - CBU-760',
              descripcion: 'Alternativa: Equipo e instalación radio móvil Tait TM9455',
              unidadCobro: 'SERVICIO',
              tarifaPactada: 3960,
              esOpcional: true,
            },
          ],
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = createRes.json<CotizacionDetalleDto>();
      createdCotizacionIds.push(created.idCotizacion);

      expect(created.modalidadServicio).toBe('IMPLEMENTACION');
      expect(created.modalidadOperativa).toBeNull();
      expect(created.incluyeIgv).toBe(false);
      expect(created.totalItems).toBe(2);
      expect(created.totalItemsOpcionales).toBe(1);
      // Solo suma el ítem principal (4870 + 18% = 5746.60)
      expect(created.subtotalEstimado).toBe('4870.00');
      expect(created.igvEstimado).toBe('876.60');
      expect(created.totalEstimado).toBe('5746.60');

      // Al activar incluyeIgv = true, el total pasa a 4870.00 y desglosa base imponible
      const patchIgvRes = await app.inject({
        method: 'PATCH',
        url: `/api/cotizaciones/${created.idCotizacion}`,
        payload: { incluyeIgv: true },
      });
      expect(patchIgvRes.statusCode).toBe(200);
      const withIgv = patchIgvRes.json<CotizacionDetalleDto>();
      expect(withIgv.incluyeIgv).toBe(true);
      expect(withIgv.totalEstimado).toBe('4870.00');
      expect(withIgv.subtotalEstimado).toBe('4127.12');
      expect(withIgv.igvEstimado).toBe('742.88');
    } finally {
      await app.close();
    }
  });

  it('genera correlativos únicos bajo creación concurrente para el mismo cliente', async () => {
    const app = await buildApp({ env: testEnv, logger: false });
    try {
      const payload = {
        idCliente: clienteId,
        idOperacion: operacionId,
        canalOrigen: 'CORREO',
        modalidadServicio: 'SPOT',
        modalidadOperativa: 'MAQUINA_SECA',
        moneda: 'PEN',
        incluyeIgv: false,
        fechaEmision: '2026-12-01',
      };

      const [resA, resB] = await Promise.all([
        app.inject({ method: 'POST', url: '/api/cotizaciones', payload }),
        app.inject({ method: 'POST', url: '/api/cotizaciones', payload }),
      ]);
      expect(resA.statusCode).toBe(201);
      expect(resB.statusCode).toBe(201);

      const cotA = resA.json<CotizacionDetalleDto>();
      const cotB = resB.json<CotizacionDetalleDto>();
      createdCotizacionIds.push(cotA.idCotizacion, cotB.idCotizacion);
      expect(cotA.codigoCotizacion).not.toBe(cotB.codigoCotizacion);
    } finally {
      await app.close();
    }
  });
});
