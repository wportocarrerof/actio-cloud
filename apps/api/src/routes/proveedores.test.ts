import type {
  ApiErrorResponse,
  CuentaBancariaProveedorDto,
  ProveedorDetalleDto,
  ProveedorDisponibilidadDto,
  ProveedorDto,
  ProveedorServicioDto,
} from '@actio/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { Env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import * as prismaLib from '../lib/prisma.js';
import { proveedoresService } from '../services/proveedores.service.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 3001,
  TRUST_PROXY: false,
  CORS_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://postgres:test@localhost:5432/actio_dev?schema=public',
};

const PROVEEDOR_ID = '44444444-4444-4444-8444-444444444444';
const CUENTA_ID = '55555555-5555-4555-8555-555555555555';
const PROV_SERVICIO_ID = '99999999-9999-4999-8999-999999999999';
const SERVICIO_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockProveedor: ProveedorDto = {
  idProveedor: PROVEEDOR_ID,
  nomProveedor: 'RENTA CAR DEL SUR S.A.C.',
  docProveedor: '20558123456',
  dirProveedor: 'Av. Aviación 450, Arequipa',
  nomContacto: 'Carlos Paredes',
  telefProveedor: '+51 959 222 333',
  emailProveedor: 'operaciones@rentacarsur.local',
  ubigeoDistInei: '040104',
  activo: true,
  creadoEn: '2026-11-29T12:00:00.000Z',
  actualizadoEn: '2026-11-29T12:00:00.000Z',
  ubigeo: null,
  totalCuentas: 1,
  totalUnidades: 2,
  totalServicios: 1,
};

const mockProveedorServicio: ProveedorServicioDto = {
  idProveedorServicio: PROV_SERVICIO_ID,
  idProveedor: PROVEEDOR_ID,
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
    esTercerizable: true,
    descripcion: null,
    activo: true,
  },
  descripcionTarifa: 'Subarriendo camioneta Pickup 4x4',
  moneda: 'USD',
  costoReferencial: '95.00',
  unidadMedida: 'DIA',
  unidadMedidaEfectiva: 'DIA',
  observaciones: null,
  activo: true,
  creadoEn: '2026-11-29T12:00:00.000Z',
  actualizadoEn: '2026-11-29T12:00:00.000Z',
};

const mockCuenta: CuentaBancariaProveedorDto = {
  idCuentaBancaria: CUENTA_ID,
  idProveedor: PROVEEDOR_ID,
  banco: 'BCP',
  tipoCuenta: 'CORRIENTE',
  moneda: 'USD',
  numeroCuenta: '215-9001234-1-88',
  cci: '002-215-009001234188-21',
  titular: 'RENTA CAR DEL SUR S.A.C.',
  esPrincipal: true,
  activo: true,
  creadoEn: '2026-11-29T12:00:00.000Z',
  actualizadoEn: '2026-11-29T12:00:00.000Z',
};

describe('Rutas Submódulo 1.2 — Proveedores y Cuentas Bancarias', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function createTestApp() {
    vi.spyOn(prismaLib.rawPrisma, '$disconnect').mockResolvedValue();
    return buildApp({ env: testEnv, logger: false });
  }

  it('GET /api/proveedores aplica filtros y paginación por defecto', async () => {
    const spy = vi.spyOn(proveedoresService, 'listProveedores').mockResolvedValue([mockProveedor]);
    const app = await createTestApp();

    const res = await app.inject({ method: 'GET', url: '/api/proveedores?q=SUR&activo=true' });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ q: 'SUR', activo: true, limit: 50, offset: 0 });
    expect(res.json<ProveedorDto[]>()).toHaveLength(1);
  });

  it('GET /api/proveedores/disponibilidad valida unicidad de docProveedor', async () => {
    const spy = vi
      .spyOn(proveedoresService, 'checkProveedorDisponibilidad')
      .mockResolvedValue({ docProveedorDisponible: false });
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: `/api/proveedores/disponibilidad?docProveedor=20558123456&excludeId=${PROVEEDOR_ID}`,
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({
      docProveedor: '20558123456',
      excludeId: PROVEEDOR_ID,
    });
    expect(res.json<ProveedorDisponibilidadDto>()).toEqual({ docProveedorDisponible: false });
  });

  it('POST /api/proveedores crea proveedor y responde 201', async () => {
    vi.spyOn(proveedoresService, 'createProveedor').mockResolvedValue(mockProveedor);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/proveedores',
      payload: {
        nomProveedor: 'RENTA CAR DEL SUR S.A.C.',
        docProveedor: '20558123456',
        ubigeoDistInei: '040104',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(res.json<ProveedorDto>().docProveedor).toBe('20558123456');
  });

  it('GET /api/proveedores/:idProveedor retorna detalle con cuentas bancarias, servicios y unidades', async () => {
    const detalle: ProveedorDetalleDto = {
      ...mockProveedor,
      cuentasBancarias: [mockCuenta],
      servicios: [mockProveedorServicio],
      unidades: [],
    };
    vi.spyOn(proveedoresService, 'getProveedorDetalle').mockResolvedValue(detalle);
    const app = await createTestApp();

    const res = await app.inject({ method: 'GET', url: `/api/proveedores/${PROVEEDOR_ID}` });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(res.json<ProveedorDetalleDto>().cuentasBancarias).toHaveLength(1);
    expect(res.json<ProveedorDetalleDto>().servicios).toHaveLength(1);
  });

  it('DELETE /api/proveedores/:idProveedor responde 409 si tiene cuentas o unidades', async () => {
    vi.spyOn(proveedoresService, 'deleteProveedor').mockRejectedValue(
      new AppError(
        409,
        'PROVEEDOR_HAS_CUENTAS',
        'No se puede eliminar el proveedor porque tiene cuentas bancarias registradas.',
      ),
    );
    const app = await createTestApp();

    const res = await app.inject({ method: 'DELETE', url: `/api/proveedores/${PROVEEDOR_ID}` });
    await app.close();

    expect(res.statusCode).toBe(409);
    expect(res.json<ApiErrorResponse>().code).toBe('PROVEEDOR_HAS_CUENTAS');
  });

  it('POST /api/proveedores/:idProveedor/cuentas rechaza DETRACCION_BN en USD con 400', async () => {
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: `/api/proveedores/${PROVEEDOR_ID}/cuentas`,
      payload: {
        banco: 'Banco de la Nación',
        tipoCuenta: 'DETRACCION_BN',
        moneda: 'USD',
        numeroCuenta: '00-101-998877',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(400);
    expect(res.json<ApiErrorResponse>().code).toBe('VALIDATION_ERROR');
  });

  it('DELETE /api/cuentas-bancarias/:idCuentaBancaria responde 204', async () => {
    const spy = vi.spyOn(proveedoresService, 'deleteCuentaBancaria').mockResolvedValue();
    const app = await createTestApp();

    const res = await app.inject({
      method: 'DELETE',
      url: `/api/cuentas-bancarias/${CUENTA_ID}`,
    });
    await app.close();

    expect(res.statusCode).toBe(204);
    expect(spy).toHaveBeenCalledWith(CUENTA_ID, null);
  });

  it('POST /api/proveedores/:idProveedor/servicios registra tarifa de compra y responde 201', async () => {
    vi.spyOn(proveedoresService, 'createServicioProveedor').mockResolvedValue(mockProveedorServicio);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: `/api/proveedores/${PROVEEDOR_ID}/servicios`,
      payload: {
        idServicio: SERVICIO_ID,
        descripcionTarifa: 'Subarriendo camioneta Pickup 4x4',
        moneda: 'USD',
        costoReferencial: 95,
        unidadMedida: 'DIA',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(res.json<ProveedorServicioDto>().servicio.codigo).toBe('ALQ-REG');
    expect(res.json<ProveedorServicioDto>().descripcionTarifa).toBe(
      'Subarriendo camioneta Pickup 4x4',
    );
  });

  it('POST /api/proveedores/:idProveedor/servicios rechaza costo sin moneda con 400', async () => {
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: `/api/proveedores/${PROVEEDOR_ID}/servicios`,
      payload: {
        idServicio: SERVICIO_ID,
        descripcionTarifa: 'Alquiler diario sedán',
        costoReferencial: 120,
      },
    });
    await app.close();

    expect(res.statusCode).toBe(400);
    expect(res.json<ApiErrorResponse>().code).toBe('VALIDATION_ERROR');
  });

  it('GET /api/proveedor-servicios lista tarifas de compra globales con filtros', async () => {
    const spy = vi
      .spyOn(proveedoresService, 'listAllServiciosProveedores')
      .mockResolvedValue([
        {
          ...mockProveedorServicio,
          proveedor: {
            idProveedor: PROVEEDOR_ID,
            nomProveedor: 'RENTA CAR DEL SUR S.A.C.',
            docProveedor: '20558123456',
            activo: true,
          },
        },
      ]);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/proveedor-servicios?q=Pickup&moneda=USD&activo=true',
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({
      q: 'Pickup',
      idProveedor: undefined,
      idServicio: undefined,
      categoria: undefined,
      moneda: 'USD',
      activo: true,
      limit: 100,
      offset: 0,
    });
    expect(res.json()).toHaveLength(1);
  });

  it('DELETE /api/proveedor-servicios/:idProveedorServicio responde 204', async () => {
    const spy = vi.spyOn(proveedoresService, 'deleteServicioProveedor').mockResolvedValue();
    const app = await createTestApp();

    const res = await app.inject({
      method: 'DELETE',
      url: `/api/proveedor-servicios/${PROV_SERVICIO_ID}`,
    });
    await app.close();

    expect(res.statusCode).toBe(204);
    expect(spy).toHaveBeenCalledWith(PROV_SERVICIO_ID, null);
  });
});
