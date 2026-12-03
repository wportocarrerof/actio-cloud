import type { CuentaBancariaEmpresaDto, EmpresaConfiguracionDto } from '@actio/shared';
import { Prisma, type CuentaBancariaEmpresa, type EmpresaConfiguracion, type Ubigeo } from '@prisma/client';
import {
  validateDecodedLogo,
  type CreateCuentaBancariaEmpresaDto,
  type UpdateCuentaBancariaEmpresaDto,
  type UpdateEmpresaConfiguracionDto,
  type UploadEmpresaLogoDto,
} from '../domain/empresa.js';
import { AppError } from '../lib/errors.js';
import { buildSoftDeleteData, prisma, rawPrisma } from '../lib/prisma.js';

type EmpresaMetadataRow = Omit<EmpresaConfiguracion, 'logoBytes'> & {
  ubigeo: Ubigeo;
  cuentasBancarias: CuentaBancariaEmpresa[];
};

const EMPRESA_METADATA_SELECT = {
  idEmpresa: true,
  ruc: true,
  razonSocial: true,
  nombreComercial: true,
  coberturaTexto: true,
  correoFacturacion: true,
  telefono: true,
  sitioWeb: true,
  direccion: true,
  ubigeoDistInei: true,
  codigoPostal: true,
  cuentaDetraccionBn: true,
  condicionesCotizacion: true,
  pieDocumento: true,
  logoMimeType: true,
  logoNombreArchivo: true,
  logoTamanoBytes: true,
  logoActualizadoEn: true,
  activo: true,
  idCreadoPor: true,
  creadoEn: true,
  idActualizadoPor: true,
  actualizadoEn: true,
  idEliminadoPor: true,
  eliminadoEn: true,
  ubigeo: true,
  cuentasBancarias: {
    where: { eliminadoEn: null },
    orderBy: [{ esPrincipal: 'desc' }, { moneda: 'asc' }, { banco: 'asc' }],
  },
} satisfies Prisma.EmpresaConfiguracionSelect;

const DEFAULT_EMPRESA_SEED = {
  ruc: '20609398974',
  razonSocial: 'ACTIO PERÚ C&M E.I.R.L.',
  nombreComercial: 'ACTIO PERÚ',
  coberturaTexto: 'Arequipa, Lima y operaciones a nivel nacional',
  correoFacturacion: 'informes@actioperu.com',
  telefono: '(+51) 993 403 610',
  sitioWeb: 'https://actioperu.com/',
  direccion: 'Juan Manuel Polar 513 M.M.',
  ubigeoDistInei: '040109',
  codigoPostal: '04002',
  cuentaDetraccionBn: null,
  condicionesCotizacion:
    'Incluye monitoreo GPS, SOAT vigente, póliza de seguro y mantenimiento preventivo cada 5,000 km. No incluye correctivos, siniestros ni desgastes prematuros imputables a la operación.',
  pieDocumento: 'Área Comercial — Documento emitido desde Actio Cloud',
};

function serializeCuenta(row: CuentaBancariaEmpresa): CuentaBancariaEmpresaDto {
  return {
    idCuentaBancariaEmpresa: row.idCuentaBancariaEmpresa,
    idEmpresa: row.idEmpresa,
    banco: row.banco,
    tipoCuenta: row.tipoCuenta,
    moneda: row.moneda,
    numeroCuenta: row.numeroCuenta,
    cci: row.cci,
    titular: row.titular,
    esPrincipal: row.esPrincipal,
    mostrarEnDocumentos: row.mostrarEnDocumentos,
    activo: row.activo,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

function serializeEmpresa(row: EmpresaMetadataRow): EmpresaConfiguracionDto {
  const tieneLogo = Boolean(row.logoMimeType && row.logoTamanoBytes && row.logoTamanoBytes > 0);
  const logoVersion = row.logoActualizadoEn
    ? String(row.logoActualizadoEn.getTime())
    : String(row.actualizadoEn.getTime());

  return {
    idEmpresa: row.idEmpresa,
    ruc: row.ruc,
    razonSocial: row.razonSocial,
    nombreComercial: row.nombreComercial,
    coberturaTexto: row.coberturaTexto,
    correoFacturacion: row.correoFacturacion,
    telefono: row.telefono,
    sitioWeb: row.sitioWeb,
    direccion: row.direccion,
    ubigeoDistInei: row.ubigeoDistInei,
    ubigeo: row.ubigeo,
    codigoPostal: row.codigoPostal,
    cuentaDetraccionBn: row.cuentaDetraccionBn,
    condicionesCotizacion: row.condicionesCotizacion,
    pieDocumento: row.pieDocumento,
    tieneLogo,
    logoUrl: tieneLogo ? `/api/empresa/logo?v=${logoVersion}` : null,
    logoMimeType: row.logoMimeType,
    logoNombreArchivo: row.logoNombreArchivo,
    logoTamanoBytes: row.logoTamanoBytes,
    logoActualizadoEn: row.logoActualizadoEn ? row.logoActualizadoEn.toISOString() : null,
    cuentasBancarias: row.cuentasBancarias.map(serializeCuenta),
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

async function assertUbigeoExists(ubigeoDistInei: string): Promise<void> {
  const found = await prisma.ubigeo.findUnique({
    where: { ubigeoDistInei },
    select: { ubigeoDistInei: true },
  });
  if (!found) {
    throw new AppError(400, 'INVALID_UBIGEO', `El código de ubicación ${ubigeoDistInei} no existe.`);
  }
}

async function ensureEmpresaRecord(actorId: string | null): Promise<EmpresaMetadataRow> {
  const existing = await prisma.empresaConfiguracion.findFirst({
    select: EMPRESA_METADATA_SELECT,
  });
  if (existing) {
    return existing;
  }

  // Asegurar un ubigeo válido incluso en BD mínimas de test
  const fallbackUbigeo =
    (await prisma.ubigeo.findUnique({
      where: { ubigeoDistInei: DEFAULT_EMPRESA_SEED.ubigeoDistInei },
      select: { ubigeoDistInei: true },
    })) ??
    (await prisma.ubigeo.findFirst({
      select: { ubigeoDistInei: true },
      orderBy: { ubigeoDistInei: 'asc' },
    }));

  if (!fallbackUbigeo) {
    throw new AppError(
      500,
      'UBIGEO_CATALOG_EMPTY',
      'El catálogo de ubicaciones está vacío; ejecute el seed antes de configurar la empresa.',
    );
  }

  try {
    return await prisma.empresaConfiguracion.create({
      data: {
        ...DEFAULT_EMPRESA_SEED,
        ubigeoDistInei: fallbackUbigeo.ubigeoDistInei,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
      select: EMPRESA_METADATA_SELECT,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const retry = await prisma.empresaConfiguracion.findFirst({
        select: EMPRESA_METADATA_SELECT,
      });
      if (retry) {
        return retry;
      }
    }
    throw err;
  }
}

export const empresaService = {
  async getEmpresa(): Promise<EmpresaConfiguracionDto> {
    const row = await ensureEmpresaRecord(null);
    return serializeEmpresa(row);
  },

  async updateEmpresa(
    input: UpdateEmpresaConfiguracionDto,
    actorId: string | null,
  ): Promise<EmpresaConfiguracionDto> {
    await assertUbigeoExists(input.ubigeoDistInei);
    const current = await ensureEmpresaRecord(actorId);

    const updated = await prisma.empresaConfiguracion.update({
      where: { idEmpresa: current.idEmpresa, eliminadoEn: null },
      data: {
        ruc: input.ruc,
        razonSocial: input.razonSocial,
        ...(input.nombreComercial !== undefined ? { nombreComercial: input.nombreComercial } : {}),
        ...(input.coberturaTexto !== undefined ? { coberturaTexto: input.coberturaTexto } : {}),
        ...(input.correoFacturacion !== undefined
          ? { correoFacturacion: input.correoFacturacion }
          : {}),
        ...(input.telefono !== undefined ? { telefono: input.telefono } : {}),
        ...(input.sitioWeb !== undefined ? { sitioWeb: input.sitioWeb } : {}),
        ...(input.direccion !== undefined ? { direccion: input.direccion } : {}),
        ubigeoDistInei: input.ubigeoDistInei,
        ...(input.codigoPostal !== undefined ? { codigoPostal: input.codigoPostal } : {}),
        ...(input.cuentaDetraccionBn !== undefined
          ? { cuentaDetraccionBn: input.cuentaDetraccionBn }
          : {}),
        ...(input.condicionesCotizacion !== undefined
          ? { condicionesCotizacion: input.condicionesCotizacion }
          : {}),
        ...(input.pieDocumento !== undefined ? { pieDocumento: input.pieDocumento } : {}),
        idActualizadoPor: actorId,
      },
      select: EMPRESA_METADATA_SELECT,
    });

    return serializeEmpresa(updated);
  },

  async getLogoMeta(): Promise<{
    mimeType: string;
    etag: string;
  } | null> {
    const row = await prisma.empresaConfiguracion.findFirst({
      select: {
        idEmpresa: true,
        logoMimeType: true,
        logoTamanoBytes: true,
        logoActualizadoEn: true,
        actualizadoEn: true,
      },
    });

    if (!row || !row.logoMimeType || !row.logoTamanoBytes) {
      return null;
    }

    const version = (row.logoActualizadoEn ?? row.actualizadoEn).getTime();
    return {
      mimeType: row.logoMimeType,
      etag: `"empresa-logo-${row.idEmpresa}-${version}-${row.logoTamanoBytes}"`,
    };
  },

  async getLogoBinary(): Promise<{
    bytes: Buffer;
    mimeType: string;
    etag: string;
    fileName: string;
  } | null> {
    const row = await prisma.empresaConfiguracion.findFirst({
      select: {
        idEmpresa: true,
        logoBytes: true,
        logoMimeType: true,
        logoNombreArchivo: true,
        logoActualizadoEn: true,
        actualizadoEn: true,
      },
    });

    if (!row || !row.logoBytes || !row.logoMimeType) {
      return null;
    }

    const bytes = Buffer.from(row.logoBytes);
    const version = row.logoActualizadoEn
      ? row.logoActualizadoEn.getTime()
      : row.actualizadoEn.getTime();
    return {
      bytes,
      mimeType: row.logoMimeType,
      etag: `"empresa-logo-${row.idEmpresa}-${version}-${bytes.length}"`,
      fileName: row.logoNombreArchivo ?? 'logo-empresa',
    };
  },

  async uploadLogo(
    input: UploadEmpresaLogoDto,
    actorId: string | null,
  ): Promise<EmpresaConfiguracionDto> {
    const decoded = Buffer.from(input.dataBase64, 'base64');
    const validation = validateDecodedLogo(decoded, input.mimeType);
    if (!validation.ok) {
      throw new AppError(400, 'INVALID_LOGO_IMAGE', validation.message);
    }

    const current = await ensureEmpresaRecord(actorId);
    const sanitizedName = input.fileName.replace(/[/\\]/g, '_').slice(0, 180);

    const updated = await prisma.empresaConfiguracion.update({
      where: { idEmpresa: current.idEmpresa, eliminadoEn: null },
      data: {
        logoBytes: Uint8Array.from(decoded),
        logoMimeType: validation.mimeType,
        logoNombreArchivo: sanitizedName,
        logoTamanoBytes: decoded.length,
        logoActualizadoEn: new Date(),
        idActualizadoPor: actorId,
      },
      select: EMPRESA_METADATA_SELECT,
    });

    return serializeEmpresa(updated);
  },

  async deleteLogo(actorId: string | null): Promise<EmpresaConfiguracionDto> {
    const current = await ensureEmpresaRecord(actorId);

    const updated = await prisma.empresaConfiguracion.update({
      where: { idEmpresa: current.idEmpresa, eliminadoEn: null },
      data: {
        logoBytes: null,
        logoMimeType: null,
        logoNombreArchivo: null,
        logoTamanoBytes: null,
        logoActualizadoEn: new Date(),
        idActualizadoPor: actorId,
      },
      select: EMPRESA_METADATA_SELECT,
    });

    return serializeEmpresa(updated);
  },

  async listCuentasBancarias(): Promise<CuentaBancariaEmpresaDto[]> {
    const empresa = await ensureEmpresaRecord(null);
    return empresa.cuentasBancarias.map(serializeCuenta);
  },

  async createCuentaBancaria(
    input: CreateCuentaBancariaEmpresaDto,
    actorId: string | null,
  ): Promise<CuentaBancariaEmpresaDto> {
    const empresa = await ensureEmpresaRecord(actorId);

    const created = await rawPrisma.$transaction(async (tx) => {
      if (input.esPrincipal) {
        await tx.$queryRaw`
          SELECT id_empresa
          FROM public.empresa_configuracion
          WHERE id_empresa = ${empresa.idEmpresa}::uuid AND eliminado_en IS NULL
          FOR UPDATE
        `;
        await tx.cuentaBancariaEmpresa.updateMany({
          where: {
            idEmpresa: empresa.idEmpresa,
            moneda: input.moneda,
            esPrincipal: true,
            eliminadoEn: null,
          },
          data: {
            esPrincipal: false,
            idActualizadoPor: actorId,
          },
        });
      }

      return tx.cuentaBancariaEmpresa.create({
        data: {
          idEmpresa: empresa.idEmpresa,
          banco: input.banco,
          tipoCuenta: input.tipoCuenta,
          moneda: input.moneda,
          numeroCuenta: input.numeroCuenta,
          cci: input.cci ?? null,
          titular: input.titular ?? empresa.razonSocial,
          esPrincipal: input.esPrincipal,
          mostrarEnDocumentos: input.mostrarEnDocumentos,
          activo: input.activo,
          idCreadoPor: actorId,
          idActualizadoPor: actorId,
        },
      });
    });

    return serializeCuenta(created);
  },

  async updateCuentaBancaria(
    idCuentaBancariaEmpresa: string,
    input: UpdateCuentaBancariaEmpresaDto,
    actorId: string | null,
  ): Promise<CuentaBancariaEmpresaDto> {
    const updated = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.cuentaBancariaEmpresa.findFirst({
        where: { idCuentaBancariaEmpresa, eliminadoEn: null },
      });
      if (!existing) {
        throw new AppError(
          404,
          'CUENTA_EMPRESA_NOT_FOUND',
          'Cuenta bancaria de la empresa no encontrada.',
        );
      }

      const nextTipo = input.tipoCuenta ?? existing.tipoCuenta;
      const nextMoneda = input.moneda ?? existing.moneda;
      if (nextTipo === 'DETRACCION_BN' && nextMoneda !== 'PEN') {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Una cuenta de Detracción (Banco de la Nación) debe estar expresada en Soles (PEN).',
        );
      }

      if (input.esPrincipal === true) {
        await tx.$queryRaw`
          SELECT id_empresa
          FROM public.empresa_configuracion
          WHERE id_empresa = ${existing.idEmpresa}::uuid AND eliminado_en IS NULL
          FOR UPDATE
        `;
        await tx.cuentaBancariaEmpresa.updateMany({
          where: {
            idEmpresa: existing.idEmpresa,
            moneda: nextMoneda,
            esPrincipal: true,
            eliminadoEn: null,
            NOT: { idCuentaBancariaEmpresa },
          },
          data: {
            esPrincipal: false,
            idActualizadoPor: actorId,
          },
        });
      }

      return tx.cuentaBancariaEmpresa.update({
        where: { idCuentaBancariaEmpresa, eliminadoEn: null },
        data: {
          ...(input.banco !== undefined ? { banco: input.banco } : {}),
          ...(input.tipoCuenta !== undefined ? { tipoCuenta: input.tipoCuenta } : {}),
          ...(input.moneda !== undefined ? { moneda: input.moneda } : {}),
          ...(input.numeroCuenta !== undefined ? { numeroCuenta: input.numeroCuenta } : {}),
          ...(input.cci !== undefined ? { cci: input.cci } : {}),
          ...(input.titular !== undefined ? { titular: input.titular } : {}),
          ...(input.esPrincipal !== undefined ? { esPrincipal: input.esPrincipal } : {}),
          ...(input.mostrarEnDocumentos !== undefined
            ? { mostrarEnDocumentos: input.mostrarEnDocumentos }
            : {}),
          ...(input.activo !== undefined ? { activo: input.activo } : {}),
          idActualizadoPor: actorId,
        },
      });
    });

    return serializeCuenta(updated);
  },

  async deleteCuentaBancaria(
    idCuentaBancariaEmpresa: string,
    actorId: string | null,
  ): Promise<void> {
    const existing = await prisma.cuentaBancariaEmpresa.findFirst({
      where: { idCuentaBancariaEmpresa },
      select: { idCuentaBancariaEmpresa: true },
    });
    if (!existing) {
      throw new AppError(404, 'CUENTA_EMPRESA_NOT_FOUND', 'Cuenta bancaria de la empresa no encontrada.');
    }

    await prisma.cuentaBancariaEmpresa.update({
      where: { idCuentaBancariaEmpresa, eliminadoEn: null },
      data: {
        ...buildSoftDeleteData(actorId),
        esPrincipal: false,
        mostrarEnDocumentos: false,
      },
    });
  },
};
