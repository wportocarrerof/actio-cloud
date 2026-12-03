import type {
  ApiErrorResponse,
  ClienteDetalleDto,
  ClienteDisponibilidadDto,
  ClienteDto,
  ContactoClienteDto,
  OperacionClienteDto,
  UbigeoDepartamentoDto,
  UbigeoDto,
  UbigeoProvinciaDto,
} from '@actio/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { Env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import * as prismaLib from '../lib/prisma.js';
import { clientesService } from '../services/clientes.service.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 3001,
  TRUST_PROXY: false,
  CORS_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://postgres:test@localhost:5432/actio_dev?schema=public',
};

const CLIENTE_ID = '11111111-1111-4111-8111-111111111111';
const OPERACION_ID = '22222222-2222-4222-8222-222222222222';
const CONTACTO_ID = '33333333-3333-4333-8333-333333333333';

const mockUbigeo: UbigeoDto = {
  ubigeoDistInei: '040101',
  ubigeoDistReniec: '040101',
  ubigeoProvInei: '0401',
  ubigeoDeptInei: '04',
  departamentoRegion: 'AREQUIPA',
  provincia: 'AREQUIPA',
  distrito: 'AREQUIPA',
};

const mockCliente: ClienteDto = {
  idCliente: CLIENTE_ID,
  rucDni: '20100181167',
  codigoPrefijo: 'G4S',
  ubigeoDistInei: '040101',
  razonSocial: 'G4S PERU S.A.C.',
  direccion: 'Av. Ejército 710',
  activo: true,
  creadoEn: '2026-11-27T12:00:00.000Z',
  actualizadoEn: '2026-11-27T12:00:00.000Z',
  ubigeo: mockUbigeo,
  totalOperaciones: 1,
  totalContactos: 1,
};

const mockOperacion: OperacionClienteDto = {
  idOperacion: OPERACION_ID,
  idCliente: CLIENTE_ID,
  ubigeoDistInei: '040101',
  nombreOperacion: 'SEDE AREQUIPA',
  ciudadSede: 'Arequipa',
  diaCorteMensual: 28,
  requiereOc: true,
  requiereHes: true,
  requiereOs: false,
  requiereFirmaVal: false,
  activo: true,
  creadoEn: '2026-11-27T12:00:00.000Z',
  actualizadoEn: '2026-11-27T12:00:00.000Z',
  ubigeo: mockUbigeo,
  totalContactos: 1,
};

const mockContacto: ContactoClienteDto = {
  idContacto: CONTACTO_ID,
  idCliente: CLIENTE_ID,
  idOperacion: OPERACION_ID,
  nombreOperacion: 'SEDE AREQUIPA',
  tipoContacto: 'VAL',
  nombre: 'Coordinación G4S',
  telefono: '+51 999 111 222',
  email: 'val@g4s.local',
  activo: true,
  creadoEn: '2026-11-27T12:00:00.000Z',
  actualizadoEn: '2026-11-27T12:00:00.000Z',
};

describe('Rutas Submódulo 1.1 — Clientes, Operaciones, Contactos y Ubigeos', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function createTestApp() {
    vi.spyOn(prismaLib.rawPrisma, '$disconnect').mockResolvedValue();
    return buildApp({ env: testEnv, logger: false });
  }

  it('GET /api/ubigeos retorna catálogo filtrado', async () => {
    const spy = vi.spyOn(clientesService, 'listUbigeos').mockResolvedValue([mockUbigeo]);
    const app = await createTestApp();

    const res = await app.inject({ method: 'GET', url: '/api/ubigeos?q=arequipa' });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith('arequipa');
    expect(res.json<UbigeoDto[]>()).toEqual([mockUbigeo]);
  });

  it('GET /api/ubigeos/departamentos, provincias y distritos soportan selección en cascada', async () => {
    const depts: UbigeoDepartamentoDto[] = [
      { ubigeoDeptInei: '04', departamentoRegion: 'AREQUIPA' },
    ];
    const provs: UbigeoProvinciaDto[] = [
      { ubigeoProvInei: '0401', ubigeoDeptInei: '04', provincia: 'Arequipa' },
    ];
    vi.spyOn(clientesService, 'listDepartamentos').mockResolvedValue(depts);
    vi.spyOn(clientesService, 'listProvincias').mockResolvedValue(provs);
    vi.spyOn(clientesService, 'listDistritos').mockResolvedValue([mockUbigeo]);

    const app = await createTestApp();
    const resDept = await app.inject({ method: 'GET', url: '/api/ubigeos/departamentos' });
    const resProv = await app.inject({
      method: 'GET',
      url: '/api/ubigeos/provincias?departamento=04',
    });
    const resDist = await app.inject({
      method: 'GET',
      url: '/api/ubigeos/distritos?provincia=0401',
    });
    const resBadProv = await app.inject({
      method: 'GET',
      url: '/api/ubigeos/provincias?departamento=abc',
    });
    await app.close();

    expect(resDept.statusCode).toBe(200);
    expect(resDept.json<UbigeoDepartamentoDto[]>()).toEqual(depts);
    expect(resProv.statusCode).toBe(200);
    expect(resProv.json<UbigeoProvinciaDto[]>()).toEqual(provs);
    expect(resDist.statusCode).toBe(200);
    expect(resDist.json<UbigeoDto[]>()).toEqual([mockUbigeo]);
    expect(resBadProv.statusCode).toBe(400);
  });

  it('GET /api/clientes/disponibilidad valida unicidad de codigoPrefijo en tiempo real', async () => {
    const spy = vi
      .spyOn(clientesService, 'checkClienteDisponibilidad')
      .mockResolvedValue({ codigoPrefijoDisponible: false });
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: `/api/clientes/disponibilidad?codigoPrefijo=g4s&excludeId=${CLIENTE_ID}`,
    });
    const badRes = await app.inject({
      method: 'GET',
      url: '/api/clientes/disponibilidad',
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({
      codigoPrefijo: 'G4S',
      rucDni: undefined,
      excludeId: CLIENTE_ID,
    });
    expect(res.json<ClienteDisponibilidadDto>()).toEqual({ codigoPrefijoDisponible: false });
    expect(badRes.statusCode).toBe(400);
  });

  it('GET /api/clientes aplica filtros de búsqueda y activo', async () => {
    const spy = vi.spyOn(clientesService, 'listClientes').mockResolvedValue([mockCliente]);
    const app = await createTestApp();

    const res = await app.inject({ method: 'GET', url: '/api/clientes?q=G4S&activo=true' });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ q: 'G4S', activo: true });
    expect(res.json<ClienteDto[]>()).toHaveLength(1);
  });

  it('POST /api/clientes normaliza el payload y responde 201', async () => {
    const spy = vi.spyOn(clientesService, 'createCliente').mockResolvedValue(mockCliente);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/clientes',
      payload: {
        rucDni: '20100181167',
        codigoPrefijo: 'g4s',
        ubigeoDistInei: '040101',
        razonSocial: 'G4S PERU S.A.C.',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        rucDni: '20100181167',
        codigoPrefijo: 'G4S',
        activo: true,
      }),
      null,
    );
  });

  it('POST /api/clientes responde 400 cuando el RUC/DNI es inválido', async () => {
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/clientes',
      payload: {
        rucDni: '123',
        codigoPrefijo: 'G4S',
        ubigeoDistInei: '040101',
        razonSocial: 'G4S PERU S.A.C.',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(400);
    const body = res.json<ApiErrorResponse>();
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.details?.rucDni).toBeDefined();
  });

  it('POST /api/clientes propaga 409 cuando el RUC ya existe', async () => {
    vi.spyOn(clientesService, 'createCliente').mockRejectedValue(
      new AppError(409, 'DUPLICATE_RUC_DNI', 'Ya existe un cliente activo con ese RUC/DNI.'),
    );
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/clientes',
      payload: {
        rucDni: '20100181167',
        codigoPrefijo: 'G4S',
        ubigeoDistInei: '040101',
        razonSocial: 'G4S PERU S.A.C.',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(409);
    expect(res.json<ApiErrorResponse>().code).toBe('DUPLICATE_RUC_DNI');
  });

  it('GET /api/clientes/:idCliente retorna detalle completo y valida UUID', async () => {
    const detalle: ClienteDetalleDto = {
      ...mockCliente,
      operaciones: [mockOperacion],
      contactos: [mockContacto],
    };
    vi.spyOn(clientesService, 'getClienteDetalle').mockResolvedValue(detalle);
    const app = await createTestApp();

    const okRes = await app.inject({ method: 'GET', url: `/api/clientes/${CLIENTE_ID}` });
    const badRes = await app.inject({ method: 'GET', url: '/api/clientes/no-uuid' });
    await app.close();

    expect(okRes.statusCode).toBe(200);
    expect(okRes.json<ClienteDetalleDto>().operaciones).toHaveLength(1);
    expect(badRes.statusCode).toBe(400);
  });

  it('DELETE /api/clientes/:idCliente responde 204 al eliminar lógicamente en cascada', async () => {
    const spy = vi.spyOn(clientesService, 'deleteCliente').mockResolvedValue();
    const app = await createTestApp();

    const res = await app.inject({ method: 'DELETE', url: `/api/clientes/${CLIENTE_ID}` });
    await app.close();

    expect(res.statusCode).toBe(204);
    expect(spy).toHaveBeenCalledWith(CLIENTE_ID, null);
  });

  it('DELETE /api/clientes/:idCliente responde 409 si sus operaciones tienen valorizaciones activas', async () => {
    vi.spyOn(clientesService, 'deleteCliente').mockRejectedValue(
      new AppError(
        409,
        'CLIENTE_HAS_VALORIZACIONES',
        'No se puede eliminar el cliente porque una o más de sus operaciones tienen valorizaciones registradas.',
      ),
    );
    const app = await createTestApp();

    const res = await app.inject({ method: 'DELETE', url: `/api/clientes/${CLIENTE_ID}` });
    await app.close();

    expect(res.statusCode).toBe(409);
    expect(res.json<ApiErrorResponse>().code).toBe('CLIENTE_HAS_VALORIZACIONES');
  });

  it('POST /api/clientes/:idCliente/operaciones crea operación y valida día de corte', async () => {
    vi.spyOn(clientesService, 'createOperacion').mockResolvedValue(mockOperacion);
    const app = await createTestApp();

    const okRes = await app.inject({
      method: 'POST',
      url: `/api/clientes/${CLIENTE_ID}/operaciones`,
      payload: {
        ubigeoDistInei: '040101',
        nombreOperacion: 'SEDE AREQUIPA',
        ciudadSede: 'Arequipa',
        diaCorteMensual: 28,
        requiereOc: true,
        requiereHes: true,
      },
    });

    const badRes = await app.inject({
      method: 'POST',
      url: `/api/clientes/${CLIENTE_ID}/operaciones`,
      payload: {
        ubigeoDistInei: '040101',
        nombreOperacion: 'SEDE INVALIDA',
        ciudadSede: 'Arequipa',
        diaCorteMensual: 40,
      },
    });
    await app.close();

    expect(okRes.statusCode).toBe(201);
    expect(okRes.json<OperacionClienteDto>().nombreOperacion).toBe('SEDE AREQUIPA');
    expect(badRes.statusCode).toBe(400);
  });

  it('POST /api/clientes/:idCliente/contactos propaga 409 si la operación pertenece a otro cliente', async () => {
    vi.spyOn(clientesService, 'createContacto').mockRejectedValue(
      new AppError(
        409,
        'OPERACION_CLIENTE_MISMATCH',
        'La operación seleccionada pertenece a otro cliente.',
      ),
    );
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: `/api/clientes/${CLIENTE_ID}/contactos`,
      payload: {
        idOperacion: OPERACION_ID,
        tipoContacto: 'VAL',
        nombre: 'Contacto Test',
        email: 'contacto@test.pe',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(409);
    expect(res.json<ApiErrorResponse>().code).toBe('OPERACION_CLIENTE_MISMATCH');
  });

  it('DELETE /api/contactos/:idContacto responde 204 al eliminar lógicamente', async () => {
    const spy = vi.spyOn(clientesService, 'deleteContacto').mockResolvedValue();
    const app = await createTestApp();

    const res = await app.inject({ method: 'DELETE', url: `/api/contactos/${CONTACTO_ID}` });
    await app.close();

    expect(res.statusCode).toBe(204);
    expect(spy).toHaveBeenCalledWith(CONTACTO_ID, null);
  });

  it('rechaza payloads JSON mayores a 64 KiB con 413 PAYLOAD_TOO_LARGE', async () => {
    const app = await createTestApp();
    const oversizedText = 'A'.repeat(70 * 1024);

    const res = await app.inject({
      method: 'POST',
      url: '/api/clientes',
      payload: {
        rucDni: '20100181167',
        codigoPrefijo: 'BIG',
        ubigeoDistInei: '040101',
        razonSocial: oversizedText,
      },
    });
    await app.close();

    expect(res.statusCode).toBe(413);
    expect(res.json<ApiErrorResponse>().code).toBe('PAYLOAD_TOO_LARGE');
  });
});
