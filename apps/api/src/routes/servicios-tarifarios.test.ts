import type {
  ApiErrorResponse,
  ServicioDisponibilidadDto,
  ServicioDto,
  TarifarioCorrectivoDto,
  TarifarioDisponibilidadDto,
  TarifarioServicioDto,
} from '@actio/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { Env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import * as prismaLib from '../lib/prisma.js';
import { serviciosTarifariosService } from '../services/servicios-tarifarios.service.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 3001,
  TRUST_PROXY: false,
  CORS_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://postgres:test@localhost:5432/actio_dev?schema=public',
};

const SERVICIO_ID = '88888888-8888-4888-8888-888888888888';
const TARIFA_SERVICIO_ID = '99999999-9999-4999-8999-999999999999';
const TARIFA_CORRECTIVO_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockServicio: ServicioDto = {
  idServicio: SERVICIO_ID,
  codigo: 'ALQ-REG',
  nombreServicio: 'Alquiler Unidad Regular',
  categoria: 'FLOTA',
  unidadMedida: 'MES',
  vinculoUnidad: 'OBLIGATORIA',
  requiereKm: true,
  aplicaModalidad: true,
  esTercerizable: true,
  descripcion: 'Alquiler mensual regular.',
  activo: true,
  totalProveedores: 2,
  totalTarifas: 1,
};

const mockTarifaServicio: TarifarioServicioDto = {
  idTarifaServicio: TARIFA_SERVICIO_ID,
  codigo: 'TAR-REG-PKP-AQP',
  idServicio: SERVICIO_ID,
  servicio: {
    idServicio: SERVICIO_ID,
    codigo: 'ALQ-REG',
    nombreServicio: 'Alquiler Unidad Regular',
  },
  tipoUnidad: 'Camioneta Pickup',
  modalidadServicio: 'REGULAR',
  modalidadOperativa: 'MAQUINA_SECA',
  unidadCobro: 'MENSUAL',
  ciudadRuta: 'Arequipa Metropolitana',
  kmIncluido: 4500,
  moneda: 'USD',
  tarifaBase: '2200.00',
  tarifaKmAdicional: '0.4500',
  vigenteDesde: '2026-01-01',
  vigenteHasta: null,
  observaciones: 'Tarifa base mensual.',
  activo: true,
  estadoVigencia: 'VIGENTE',
  creadoEn: '2026-11-30T10:00:00.000Z',
  actualizadoEn: '2026-11-30T10:00:00.000Z',
};

const mockTarifaCorrectivo: TarifarioCorrectivoDto = {
  idTarifaCorrectivo: TARIFA_CORRECTIVO_ID,
  codigo: 'IMP-BOT-01',
  categoria: 'IMPLEMENTO',
  descripcion: 'Botiquín de primeros auxilios normado MTC',
  monedaCosto: 'PEN',
  costoReferencial: '65.00',
  margenMarkupPct: '125.00',
  precioReferencialVenta: '81.25',
  observaciones: null,
  activo: true,
  creadoEn: '2026-11-30T10:00:00.000Z',
  actualizadoEn: '2026-11-30T10:00:00.000Z',
};

describe('Rutas Submódulo 1.4 — Servicios y Tarifarios', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function createTestApp() {
    vi.spyOn(prismaLib.rawPrisma, '$disconnect').mockResolvedValue();
    return buildApp({ env: testEnv, logger: false });
  }

  it('GET /api/servicios/disponibilidad verifica disponibilidad de código y nombre', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'checkServicioDisponibilidad')
      .mockResolvedValue({ codigoDisponible: false, nombreDisponible: true });
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/servicios/disponibilidad?codigo=alq%20reg',
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ codigo: 'ALQ-REG' });
    expect(res.json<ServicioDisponibilidadDto>()).toEqual({
      codigoDisponible: false,
      nombreDisponible: true,
    });
  });

  it('POST /api/servicios crea un servicio en el catálogo maestro', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'createServicio')
      .mockResolvedValue(mockServicio);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/servicios',
      payload: {
        codigo: 'alq reg',
        nombreServicio: 'Alquiler Unidad Regular',
        categoria: 'FLOTA',
        unidadMedida: 'MES',
        vinculoUnidad: 'OBLIGATORIA',
        requiereKm: true,
        aplicaModalidad: true,
        esTercerizable: true,
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(res.json<ServicioDto>().codigo).toBe('ALQ-REG');
  });

  it('DELETE /api/servicios/:idServicio retorna 409 si está en uso', async () => {
    vi.spyOn(serviciosTarifariosService, 'deleteServicio').mockRejectedValue(
      new AppError(409, 'SERVICIO_IN_USE', 'El servicio está en uso.'),
    );
    const app = await createTestApp();

    const res = await app.inject({
      method: 'DELETE',
      url: `/api/servicios/${SERVICIO_ID}`,
    });
    await app.close();

    expect(res.statusCode).toBe(409);
    expect(res.json<ApiErrorResponse>().code).toBe('SERVICIO_IN_USE');
  });

  it('GET /api/tarifarios/servicios aplica filtros y retorna tarifas', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'listTarifarioServicios')
      .mockResolvedValue([mockTarifaServicio]);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/tarifarios/servicios?q=Arequipa&modalidadServicio=REGULAR&moneda=USD&activo=true',
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({
      q: 'Arequipa',
      modalidadServicio: 'REGULAR',
      modalidadOperativa: undefined,
      moneda: 'USD',
      activo: true,
      limit: 50,
      offset: 0,
    });
    expect(res.json<TarifarioServicioDto[]>()).toHaveLength(1);
  });

  it('GET /api/tarifarios/servicios/disponibilidad valida código de tarifa', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'checkTarifarioServicioDisponibilidad')
      .mockResolvedValue({ codigoDisponible: true });
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/tarifarios/servicios/disponibilidad?codigo=tar%20new',
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ codigo: 'TAR-NEW' });
    expect(res.json<TarifarioDisponibilidadDto>().codigoDisponible).toBe(true);
  });

  it('POST /api/tarifarios/servicios rechaza rango de vigencia inválido con 400', async () => {
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/tarifarios/servicios',
      payload: {
        codigo: 'TAR-INV',
        tipoUnidad: 'SUV',
        modalidadServicio: 'SPOT',
        modalidadOperativa: 'TODO_COSTO',
        unidadCobro: 'DIARIO',
        ciudadRuta: 'Lima',
        moneda: 'PEN',
        tarifaBase: 400,
        vigenteDesde: '2026-06-01',
        vigenteHasta: '2026-05-01',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(400);
    expect(res.json<ApiErrorResponse>().code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/tarifarios/correctivos crea un ítem correctivo con precio calculado', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'createTarifarioCorrectivo')
      .mockResolvedValue(mockTarifaCorrectivo);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/tarifarios/correctivos',
      payload: {
        codigo: 'imp bot 01',
        categoria: 'IMPLEMENTO',
        descripcion: 'Botiquín de primeros auxilios normado MTC',
        monedaCosto: 'PEN',
        costoReferencial: 65,
        margenMarkupPct: 125,
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(res.json<TarifarioCorrectivoDto>().precioReferencialVenta).toBe('81.25');
  });

  it('DELETE /api/tarifarios/correctivos/:idTarifaCorrectivo retorna 204 al eliminar', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'deleteTarifarioCorrectivo')
      .mockResolvedValue();
    const app = await createTestApp();

    const res = await app.inject({
      method: 'DELETE',
      url: `/api/tarifarios/correctivos/${TARIFA_CORRECTIVO_ID}`,
    });
    await app.close();

    expect(res.statusCode).toBe(204);
    expect(spy).toHaveBeenCalledWith(TARIFA_CORRECTIVO_ID, null);
  });
});
