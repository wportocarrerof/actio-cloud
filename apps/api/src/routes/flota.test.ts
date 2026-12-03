import type {
  ApiErrorResponse,
  ServicioDto,
  UnidadDetalleDto,
  UnidadDisponibilidadDto,
  UnidadDocumentoDto,
  UnidadDto,
} from '@actio/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { Env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import * as prismaLib from '../lib/prisma.js';
import { flotaService } from '../services/flota.service.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: 3001,
  TRUST_PROXY: false,
  CORS_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://postgres:test@localhost:5432/actio_dev?schema=public',
};

const UNIDAD_ID = '66666666-6666-4666-8666-666666666666';
const DOC_ID = '77777777-7777-4777-8777-777777777777';
const SERVICIO_ID = '88888888-8888-4888-8888-888888888888';

const mockUnidad: UnidadDto = {
  idUnidad: UNIDAD_ID,
  idProveedor: null,
  proveedor: null,
  esPropia: true,
  placa: 'VFA-707',
  marca: 'Toyota',
  modelo: 'Hilux 4x4',
  tipoUnidad: 'Camioneta Pickup',
  combustible: 'DIESEL',
  color: 'Blanco',
  anio: 2024,
  kilometraje: 42500,
  intervaloMantKm: 5000,
  kmProximoMantenimiento: 45000,
  kmRestantesMantenimiento: 2500,
  alertaMantenimiento: 'OK',
  estado: 'EN_SERVICIO',
  fotosUrls: [],
  totalFotos: 0,
  fotoPortadaUrl: null,
  activo: true,
  totalDocumentos: 1,
  documentosPorVencer: 0,
  documentosVencidos: 0,
  creadoEn: '2026-11-29T12:00:00.000Z',
  actualizadoEn: '2026-11-29T12:00:00.000Z',
};

const mockDocumento: UnidadDocumentoDto = {
  idDocumentoUnidad: DOC_ID,
  idUnidad: UNIDAD_ID,
  idArchivo: null,
  archivo: null,
  tipoDocumento: 'SOAT',
  numeroDocumento: 'SOAT-2026-VFA707',
  entidadEmisora: 'Rímac Seguros',
  fechaEmision: '2026-07-01',
  fechaVencimiento: '2027-07-01',
  observaciones: null,
  activo: true,
  estadoVigencia: 'VIGENTE',
  diasParaVencer: 214,
  creadoEn: '2026-11-29T12:00:00.000Z',
  actualizadoEn: '2026-11-29T12:00:00.000Z',
};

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
};

describe('Rutas Submódulo 1.3 — Flota, Documentos Vehiculares y Servicios', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function createTestApp() {
    vi.spyOn(prismaLib.rawPrisma, '$disconnect').mockResolvedValue();
    return buildApp({ env: testEnv, logger: false });
  }

  it('GET /api/unidades aplica filtros de origen y estado operativo', async () => {
    const spy = vi.spyOn(flotaService, 'listUnidades').mockResolvedValue([mockUnidad]);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/unidades?q=VFA&origen=propia&estado=EN_SERVICIO&activo=true',
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({
      q: 'VFA',
      origen: 'propia',
      estado: 'EN_SERVICIO',
      activo: true,
      limit: 50,
      offset: 0,
    });
    expect(res.json<UnidadDto[]>()).toHaveLength(1);
  });

  it('GET /api/unidades/disponibilidad normaliza la placa y valida disponibilidad', async () => {
    const spy = vi
      .spyOn(flotaService, 'checkPlacaDisponibilidad')
      .mockResolvedValue({ placaDisponible: false });
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: `/api/unidades/disponibilidad?placa=vfa-707&excludeId=${UNIDAD_ID}`,
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({ placa: 'VFA-707', excludeId: UNIDAD_ID });
    expect(res.json<UnidadDisponibilidadDto>()).toEqual({ placaDisponible: false });
  });

  it('POST /api/unidades crea unidad y responde 201', async () => {
    vi.spyOn(flotaService, 'createUnidad').mockResolvedValue(mockUnidad);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: '/api/unidades',
      payload: {
        placa: 'vfa-707',
        marca: 'Toyota',
        modelo: 'Hilux 4x4',
        tipoUnidad: 'Camioneta Pickup',
        combustible: 'DIESEL',
        anio: 2024,
        kilometraje: 42500,
      },
    });
    await app.close();

    expect(res.statusCode).toBe(201);
    expect(res.json<UnidadDto>().placa).toBe('VFA-707');
  });

  it('GET /api/unidades/:idUnidad retorna detalle con documentos vehiculares', async () => {
    const detalle: UnidadDetalleDto = {
      ...mockUnidad,
      documentos: [mockDocumento],
      fotos: [],
    };
    vi.spyOn(flotaService, 'getUnidadDetalle').mockResolvedValue(detalle);
    const app = await createTestApp();

    const res = await app.inject({ method: 'GET', url: `/api/unidades/${UNIDAD_ID}` });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(res.json<UnidadDetalleDto>().documentos).toHaveLength(1);
  });

  it('DELETE /api/unidades/:idUnidad responde 409 si tiene documentos o valorizaciones', async () => {
    vi.spyOn(flotaService, 'deleteUnidad').mockRejectedValue(
      new AppError(
        409,
        'UNIDAD_HAS_DOCUMENTOS',
        'No se puede eliminar la unidad porque tiene documentos vehiculares registrados.',
      ),
    );
    const app = await createTestApp();

    const res = await app.inject({ method: 'DELETE', url: `/api/unidades/${UNIDAD_ID}` });
    await app.close();

    expect(res.statusCode).toBe(409);
    expect(res.json<ApiErrorResponse>().code).toBe('UNIDAD_HAS_DOCUMENTOS');
  });

  it('POST /api/unidades/:idUnidad/documentos rechaza fechaVencimiento < fechaEmision con 400', async () => {
    const app = await createTestApp();

    const res = await app.inject({
      method: 'POST',
      url: `/api/unidades/${UNIDAD_ID}/documentos`,
      payload: {
        tipoDocumento: 'SOAT',
        fechaEmision: '2026-10-10',
        fechaVencimiento: '2026-09-01',
      },
    });
    await app.close();

    expect(res.statusCode).toBe(400);
    expect(res.json<ApiErrorResponse>().code).toBe('VALIDATION_ERROR');
  });

  it('DELETE /api/unidad-documentos/:idDocumentoUnidad responde 204', async () => {
    const spy = vi.spyOn(flotaService, 'deleteDocumentoUnidad').mockResolvedValue();
    const app = await createTestApp();

    const res = await app.inject({
      method: 'DELETE',
      url: `/api/unidad-documentos/${DOC_ID}`,
    });
    await app.close();

    expect(res.statusCode).toBe(204);
    expect(spy).toHaveBeenCalledWith(DOC_ID, null, expect.anything());
  });

  it('GET /api/servicios retorna catálogo maestro filtrado', async () => {
    const spy = vi.spyOn(flotaService, 'listServicios').mockResolvedValue([mockServicio]);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/servicios?activo=true&esTercerizable=true&categoria=FLOTA',
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({
      activo: true,
      esTercerizable: true,
      categoria: 'FLOTA',
    });
    expect(res.json<ServicioDto[]>()).toHaveLength(1);
  });

  it('GET /api/servicios acepta categoría GENERAL (Servicios Generales)', async () => {
    const mockGeneral: ServicioDto = {
      ...mockServicio,
      codigo: 'SERV-GEN',
      nombreServicio: 'Servicios Generales',
      categoria: 'GENERAL',
      unidadMedida: 'SERVICIO',
      vinculoUnidad: 'NO_APLICA',
      requiereKm: false,
      aplicaModalidad: false,
    };
    const spy = vi.spyOn(flotaService, 'listServicios').mockResolvedValue([mockGeneral]);
    const app = await createTestApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/servicios?activo=true&esTercerizable=true&categoria=GENERAL',
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(spy).toHaveBeenCalledWith({
      activo: true,
      esTercerizable: true,
      categoria: 'GENERAL',
    });
    expect(res.json<ServicioDto[]>()[0]?.codigo).toBe('SERV-GEN');
  });
});
