import 'dotenv/config';
import type { CuentaBancariaEmpresaDto, EmpresaConfiguracionDto } from '@actio/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { loadEnv } from '../config/env.js';
import { detectImageMimeType, validateDecodedLogo } from '../domain/empresa.js';
import { rawPrisma } from '../lib/prisma.js';

// PNG 1x1 transparente válido
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('empresa — configuración de empresa emisora, logo y cuentas', () => {
  let app: FastifyInstance;
  let snapshot: {
    idEmpresa: string;
    ruc: string;
    razonSocial: string;
    nombreComercial: string | null;
    coberturaTexto: string | null;
    correoFacturacion: string | null;
    telefono: string | null;
    sitioWeb: string | null;
    direccion: string | null;
    ubigeoDistInei: string;
    codigoPostal: string | null;
    cuentaDetraccionBn: string | null;
    condicionesCotizacion: string | null;
    pieDocumento: string | null;
    logoBytes: Uint8Array<ArrayBuffer> | null;
    logoMimeType: string | null;
    logoNombreArchivo: string | null;
    logoTamanoBytes: number | null;
    logoActualizadoEn: Date | null;
  } | null = null;
  const createdCuentaIds: string[] = [];

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    app = await buildApp({ env, logger: false });
    await app.ready();

    const current = await rawPrisma.empresaConfiguracion.findFirst({
      where: { eliminadoEn: null },
    });
    if (current) {
      snapshot = {
        idEmpresa: current.idEmpresa,
        ruc: current.ruc,
        razonSocial: current.razonSocial,
        nombreComercial: current.nombreComercial,
        coberturaTexto: current.coberturaTexto,
        correoFacturacion: current.correoFacturacion,
        telefono: current.telefono,
        sitioWeb: current.sitioWeb,
        direccion: current.direccion,
        ubigeoDistInei: current.ubigeoDistInei,
        codigoPostal: current.codigoPostal,
        cuentaDetraccionBn: current.cuentaDetraccionBn,
        condicionesCotizacion: current.condicionesCotizacion,
        pieDocumento: current.pieDocumento,
        logoBytes: current.logoBytes ? Uint8Array.from(current.logoBytes) : null,
        logoMimeType: current.logoMimeType,
        logoNombreArchivo: current.logoNombreArchivo,
        logoTamanoBytes: current.logoTamanoBytes,
        logoActualizadoEn: current.logoActualizadoEn,
      };
    }
  });

  afterAll(async () => {
    if (createdCuentaIds.length > 0) {
      await rawPrisma.cuentaBancariaEmpresa.deleteMany({
        where: { idCuentaBancariaEmpresa: { in: createdCuentaIds } },
      });
    }
    if (snapshot) {
      await rawPrisma.empresaConfiguracion.update({
        where: { idEmpresa: snapshot.idEmpresa },
        data: {
          ruc: snapshot.ruc,
          razonSocial: snapshot.razonSocial,
          nombreComercial: snapshot.nombreComercial,
          coberturaTexto: snapshot.coberturaTexto,
          correoFacturacion: snapshot.correoFacturacion,
          telefono: snapshot.telefono,
          sitioWeb: snapshot.sitioWeb,
          direccion: snapshot.direccion,
          ubigeoDistInei: snapshot.ubigeoDistInei,
          codigoPostal: snapshot.codigoPostal,
          cuentaDetraccionBn: snapshot.cuentaDetraccionBn,
          condicionesCotizacion: snapshot.condicionesCotizacion,
          pieDocumento: snapshot.pieDocumento,
          logoBytes: snapshot.logoBytes,
          logoMimeType: snapshot.logoMimeType,
          logoNombreArchivo: snapshot.logoNombreArchivo,
          logoTamanoBytes: snapshot.logoTamanoBytes,
          logoActualizadoEn: snapshot.logoActualizadoEn,
        },
      });
    }
    await app.close();
  });

  it('valida magic bytes reales de PNG/JPEG/WebP y rechaza archivos falsificados o > 2MB', () => {
    const pngBytes = Buffer.from(TINY_PNG_BASE64, 'base64');
    expect(detectImageMimeType(pngBytes)).toBe('image/png');
    expect(validateDecodedLogo(pngBytes, 'image/png')).toEqual({ ok: true, mimeType: 'image/png' });
    expect(validateDecodedLogo(pngBytes, 'image/jpeg').ok).toBe(false);

    const fakeText = Buffer.from('not-really-an-image-file-content');
    expect(detectImageMimeType(fakeText)).toBeNull();
    expect(validateDecodedLogo(fakeText, 'image/png').ok).toBe(false);

    const oversized = Buffer.alloc(2 * 1024 * 1024 + 10);
    pngBytes.copy(oversized, 0);
    const overRes = validateDecodedLogo(oversized, 'image/png');
    expect(overRes.ok).toBe(false);
  });

  it('GET /api/empresa devuelve configuración inicial con ubigeo y cuentas', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/empresa' });
    expect(res.statusCode).toBe(200);
    const body = res.json<EmpresaConfiguracionDto>();
    expect(body.ruc).toMatch(/^\d{11}$/);
    expect(body.razonSocial.length).toBeGreaterThan(2);
    expect(body.ubigeo.ubigeoDistInei).toBe(body.ubigeoDistInei);
    expect(Array.isArray(body.cuentasBancarias)).toBe(true);
  });

  it('PUT /api/empresa actualiza datos y normaliza sitio web y correo', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/empresa',
      payload: {
        ruc: '20609398974',
        razonSocial: 'ACTIO PERÚ C&M E.I.R.L.',
        nombreComercial: 'ACTIO PERÚ',
        coberturaTexto: 'Arequipa, Lima y sur del Perú',
        correoFacturacion: 'Facturacion@ActioPeru.com',
        telefono: '(+51) 993 403 610',
        sitioWeb: 'actioperu.com',
        direccion: 'Juan Manuel Polar 513 M.M.',
        ubigeoDistInei: '040109',
        codigoPostal: '04002',
        cuentaDetraccionBn: 'BN-00-111-222333',
        condicionesCotizacion: 'Condiciones de prueba.',
        pieDocumento: 'Área Comercial — Test',
      },
    });

    expect(res.statusCode).toBe(200);
    const updated = res.json<EmpresaConfiguracionDto>();
    expect(updated.correoFacturacion).toBe('facturacion@actioperu.com');
    expect(updated.sitioWeb).toBe('https://actioperu.com');
    expect(updated.cuentaDetraccionBn).toBe('BN-00-111-222333');
    expect(updated.ubigeo.distrito).toBe('Mariano Melgar');

    const withWww = await app.inject({
      method: 'PUT',
      url: '/api/empresa',
      payload: {
        ruc: '20609398974',
        razonSocial: 'ACTIO PERÚ C&M E.I.R.L.',
        sitioWeb: 'www.actioperu.com',
        ubigeoDistInei: '040109',
      },
    });
    expect(withWww.statusCode).toBe(200);
    expect(withWww.json<EmpresaConfiguracionDto>().sitioWeb).toBe('https://www.actioperu.com');

    const badWeb = await app.inject({
      method: 'PUT',
      url: '/api/empresa',
      payload: {
        ruc: '20609398974',
        razonSocial: 'ACTIO PERÚ C&M E.I.R.L.',
        sitioWeb: 'www.',
        ubigeoDistInei: '040109',
      },
    });
    expect(badWeb.statusCode).toBe(400);
  });

  it('PUT /api/empresa rechaza RUC inválido o ubigeo inexistente', async () => {
    const badRuc = await app.inject({
      method: 'PUT',
      url: '/api/empresa',
      payload: {
        ruc: '12345',
        razonSocial: 'ACTIO PERÚ C&M E.I.R.L.',
        ubigeoDistInei: '040109',
      },
    });
    expect(badRuc.statusCode).toBe(400);

    const badUbigeo = await app.inject({
      method: 'PUT',
      url: '/api/empresa',
      payload: {
        ruc: '20609398974',
        razonSocial: 'ACTIO PERÚ C&M E.I.R.L.',
        ubigeoDistInei: '999999',
      },
    });
    expect(badUbigeo.statusCode).toBe(400);
  });

  it('PUT/GET/DELETE /api/empresa/logo gestiona imagen PNG válida y rechaza contenido falsificado', async () => {
    const spoofed = await app.inject({
      method: 'PUT',
      url: '/api/empresa/logo',
      payload: {
        fileName: 'fake.png',
        mimeType: 'image/png',
        dataBase64: Buffer.from('plain text masquerading as png').toString('base64'),
      },
    });
    expect(spoofed.statusCode).toBe(400);

    const upload = await app.inject({
      method: 'PUT',
      url: '/api/empresa/logo',
      payload: {
        fileName: 'logo-actio.png',
        mimeType: 'image/png',
        dataBase64: TINY_PNG_BASE64,
      },
    });
    expect(upload.statusCode).toBe(200);
    const withLogo = upload.json<EmpresaConfiguracionDto>();
    expect(withLogo.tieneLogo).toBe(true);
    expect(withLogo.logoMimeType).toBe('image/png');
    expect(withLogo.logoUrl).toMatch(/^\/api\/empresa\/logo\?v=\d+$/);

    const binaryRes = await app.inject({ method: 'GET', url: withLogo.logoUrl! });
    expect(binaryRes.statusCode).toBe(200);
    expect(binaryRes.headers['content-type']).toBe('image/png');
    expect(binaryRes.headers['x-content-type-options']).toBe('nosniff');
    expect(binaryRes.rawPayload.equals(Buffer.from(TINY_PNG_BASE64, 'base64'))).toBe(true);

    const etag = binaryRes.headers.etag;
    if (typeof etag === 'string') {
      const cached = await app.inject({
        method: 'GET',
        url: withLogo.logoUrl!,
        headers: { 'if-none-match': etag },
      });
      expect(cached.statusCode).toBe(304);
    }

    const del = await app.inject({ method: 'DELETE', url: '/api/empresa/logo' });
    expect(del.statusCode).toBe(200);
    const withoutLogo = del.json<EmpresaConfiguracionDto>();
    expect(withoutLogo.tieneLogo).toBe(false);
    expect(withoutLogo.logoUrl).toBeNull();

    const notFound = await app.inject({ method: 'GET', url: '/api/empresa/logo' });
    expect(notFound.statusCode).toBe(404);
  });

  it('CRUD de cuentas bancarias de la empresa con validación de detracción PEN y duplicados', async () => {
    const badDetr = await app.inject({
      method: 'POST',
      url: '/api/empresa/cuentas',
      payload: {
        banco: 'Banco de la Nación',
        tipoCuenta: 'DETRACCION_BN',
        moneda: 'USD',
        numeroCuenta: '00-101-999888',
      },
    });
    expect(badDetr.statusCode).toBe(400);

    const stamp = Date.now().toString().slice(-6);
    const create1 = await app.inject({
      method: 'POST',
      url: '/api/empresa/cuentas',
      payload: {
        banco: 'BCP',
        tipoCuenta: 'CORRIENTE',
        moneda: 'PEN',
        numeroCuenta: `215-TEST-${stamp}-0-01`,
        cci: `0022150000${stamp}0199`,
        esPrincipal: true,
        mostrarEnDocumentos: true,
      },
    });
    expect(create1.statusCode).toBe(201);
    const c1 = create1.json<CuentaBancariaEmpresaDto>();
    createdCuentaIds.push(c1.idCuentaBancariaEmpresa);
    expect(c1.esPrincipal).toBe(true);

    const dup = await app.inject({
      method: 'POST',
      url: '/api/empresa/cuentas',
      payload: {
        banco: 'BCP',
        tipoCuenta: 'CORRIENTE',
        moneda: 'PEN',
        numeroCuenta: `215-TEST-${stamp}-0-01`,
      },
    });
    expect(dup.statusCode).toBe(409);

    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/empresa/cuentas/${c1.idCuentaBancariaEmpresa}`,
      payload: {
        banco: 'Banco de Crédito del Perú (BCP)',
        mostrarEnDocumentos: false,
      },
    });
    expect(patch.statusCode).toBe(200);
    expect(patch.json<CuentaBancariaEmpresaDto>().mostrarEnDocumentos).toBe(false);

    const del = await app.inject({
      method: 'DELETE',
      url: `/api/empresa/cuentas/${c1.idCuentaBancariaEmpresa}`,
    });
    expect(del.statusCode).toBe(204);
  });
});
