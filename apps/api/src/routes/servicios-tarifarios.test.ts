import type {
  ApiErrorResponse,
  ServicioDisponibilidadDto,
  ServicioDto,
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
const SERVICIO_ALIM_ID = '77777777-7777-4777-8777-777777777777';
const TARIFA_SERVICIO_ID = '99999999-9999-4999-8999-999999999999';
const PROVEEDOR_ID = '66666666-6666-4666-8666-666666666666';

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
    categoria: 'FLOTA',
    unidadMedida: 'MES',
    vinculoUnidad: 'OBLIGATORIA',
    requiereKm: true,
    aplicaModalidad: true,
  },
  idProveedor: PROVEEDOR_ID,
  proveedor: {
    idProveedor: PROVEEDOR_ID,
    nomProveedor: 'RENTA CAR DEL SUR S.A.C.',
    docProveedor: '20558123456',
    activo: true,
  },
  descripcion: 'Camioneta Pickup 4x4 — Máquina Seca (Arequipa)',
  unidadCobro: 'MENSUAL',
  moneda: 'USD',
  tarifaBase: '2200.00',
  monedaCosto: null,
  costoReferencial: null,
  margenMarkupPct: null,
  tipoUnidad: 'Camioneta Pickup',
  modalidadServicio: 'REGULAR',
  modalidadOperativa: 'MAQUINA_SECA',
  ciudadRuta: 'Arequipa Metropolitana',
  kmIncluido: 4500,
  tarifaKmAdicional: '0.4500',
  vigenteDesde: '2026-01-01',
  vigenteHasta: null,
  observaciones: 'Tarifa base mensual.',
  activo: true,
  estadoVigencia: 'VIGENTE',
  creadoEn: '2026-11-30T10:00:00.000Z',
  actualizadoEn: '2026-11-30T10:00:00.000Z',
};

const mockTarifaNoFlota: TarifarioServicioDto = {
  idTarifaServicio: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  codigo: 'IMP-BOT-01',
  idServicio: SERVICIO_ALIM_ID,
  servicio: {
    idServicio: SERVICIO_ALIM_ID,
    codigo: 'IMPL',
    nombreServicio: 'Implementos y Equipamiento',
    categoria: 'ADICIONAL',
    unidadMedida: 'UNIDAD',
    vinculoUnidad: 'OPCIONAL',
    requiereKm: false,
    aplicaModalidad: false,
  },
  idProveedor: null,
  proveedor: null,
  descripcion: 'Botiquín de primeros auxilios normado MTC',
  unidadCobro: 'UNIDAD',
  moneda: 'PEN',
  tarifaBase: '81.25',
  monedaCosto: 'PEN',
  costoReferencial: '65.00',
  margenMarkupPct: '125.00',
  tipoUnidad: null,
  modalidadServicio: null,
  modalidadOperativa: null,
  ciudadRuta: null,
  kmIncluido: null,
  tarifaKmAdicional: null,
  vigenteDesde: '2026-01-01',
  vigenteHasta: null,
  observaciones: null,
  activo: true,
  estadoVigencia: 'VIGENTE',
  creadoEn: '2026-11-30T10:00:00.000Z',
  actualizadoEn: '2026-11-30T10:00:00.000Z',
};

describe('Rutas Submódulo 1.4 — Servicios y Tarifario Único de Venta', () => {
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

  it('POST /api/servicios permite crear un servicio sin enviar código (autogenerado)', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'createServicio')
      .mockResolvedValue({ ...mockServicio, codigo: 'SRV-001' });
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/servicios',
      payload: {
        nombreServicio: 'Cochera Temporal',
        categoria: 'ADICIONAL',
        unidadMedida: 'DIA',
        vinculoUnidad: 'OPCIONAL',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]?.codigo).toBeUndefined();
    expect(spy.mock.calls[0]?.[0]?.nombreServicio).toBe('Cochera Temporal');
    expect(res.json<ServicioDto>().codigo).toBe('SRV-001');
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

  it('GET /api/tarifarios/servicios aplica filtros (incluyendo proveedor) y retorna tarifas', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'listTarifarioServicios')
      .mockResolvedValue([mockTarifaServicio]);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: `/api/tarifarios/servicios?q=Arequipa&categoria=FLOTA&idProveedor=${PROVEEDOR_ID}&moneda=USD&activo=true`,
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({
      q: 'Arequipa',
      categoria: 'FLOTA',
      idServicio: undefined,
      idProveedor: PROVEEDOR_ID,
      modalidadServicio: undefined,
      modalidadOperativa: undefined,
      moneda: 'USD',
      activo: true,
      limit: 100,
      offset: 0,
    });
    expect(res.json<TarifarioServicioDto[]>()).toHaveLength(1);
  });

  it('POST /api/tarifarios/servicios permite crear tarifa unificada con proveedor y sin fechas de vigencia', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'createTarifarioServicio')
      .mockResolvedValue(mockTarifaServicio);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/tarifarios/servicios',
      payload: {
        idServicio: SERVICIO_ID,
        idProveedor: PROVEEDOR_ID,
        descripcion: 'Alquiler Camioneta 4x4 mensual',
        unidadCobro: 'MENSUAL',
        moneda: 'USD',
        costoReferencial: 1750,
        tarifaBase: 2200,
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]?.idProveedor).toBe(PROVEEDOR_ID);
    expect(spy.mock.calls[0]?.[0]?.costoReferencial).toBe(1750);
    expect(spy.mock.calls[0]?.[0]?.tarifaBase).toBe(2200);
    expect(spy.mock.calls[0]?.[0]?.vigenteDesde).toBeUndefined();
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

  it('POST /api/tarifarios/servicios permite crear tarifa sin enviar código (autogenerado)', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'createTarifarioServicio')
      .mockResolvedValue({ ...mockTarifaNoFlota, codigo: 'TAR-001' });
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/tarifarios/servicios',
      payload: {
        idServicio: SERVICIO_ALIM_ID,
        descripcion: 'Botiquín normado MTC',
        unidadCobro: 'UNIDAD',
        moneda: 'PEN',
        tarifaBase: 81.25,
        vigenteDesde: '2026-01-01',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]?.codigo).toBeUndefined();
    expect(spy.mock.calls[0]?.[0]?.descripcion).toBe('Botiquín normado MTC');
    expect(res.json<TarifarioServicioDto>().codigo).toBe('TAR-001');
  });

  it('POST /api/tarifarios/servicios permite crear tarifa no-flota (implemento/comida) sin campos de vehículo', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'createTarifarioServicio')
      .mockResolvedValue(mockTarifaNoFlota);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/tarifarios/servicios',
      payload: {
        codigo: 'imp bot 01',
        idServicio: SERVICIO_ALIM_ID,
        descripcion: 'Botiquín de primeros auxilios normado MTC',
        unidadCobro: 'UNIDAD',
        moneda: 'PEN',
        tarifaBase: 81.25,
        monedaCosto: 'PEN',
        costoReferencial: 65,
        margenMarkupPct: 125,
        vigenteDesde: '2026-01-01',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(res.json<TarifarioServicioDto>().tipoUnidad).toBeNull();
    expect(res.json<TarifarioServicioDto>().tarifaBase).toBe('81.25');
  });

  it('POST /api/tarifarios/servicios rechaza rango de vigencia inválido con 400', async () => {
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/tarifarios/servicios',
      payload: {
        codigo: 'TAR-INV',
        idServicio: SERVICIO_ID,
        descripcion: 'Tarifa inválida',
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

  it('DELETE /api/tarifarios/servicios/:idTarifaServicio retorna 204 al eliminar', async () => {
    const spy = vi
      .spyOn(serviciosTarifariosService, 'deleteTarifarioServicio')
      .mockResolvedValue();
    const app = await createTestApp();

    const res = await app.inject({
      method: 'DELETE',
      url: `/api/tarifarios/servicios/${TARIFA_SERVICIO_ID}`,
    });
    await app.close();

    expect(res.statusCode).toBe(204);
    expect(spy).toHaveBeenCalledWith(TARIFA_SERVICIO_ID, null);
  });
});
