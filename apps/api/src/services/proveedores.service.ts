import type {
  CuentaBancariaProveedorDto,
  ProveedorDetalleDto,
  ProveedorDisponibilidadDto,
  ProveedorDto,
  UbigeoDto,
} from '@actio/shared';
import type { Prisma } from '@prisma/client';
import type {
  CreateCuentaBancariaParsed,
  CreateProveedorParsed,
  UpdateCuentaBancariaParsed,
  UpdateProveedorParsed,
} from '../domain/proveedores.js';
import { AppError } from '../lib/errors.js';
import { buildSoftDeleteData, escapeLikeQuery, prisma, rawPrisma } from '../lib/prisma.js';

function mapUbigeo(u: {
  ubigeoDistInei: string;
  ubigeoDistReniec: string | null;
  ubigeoProvInei: string;
  ubigeoDeptInei: string;
  departamentoRegion: string;
  provincia: string;
  distrito: string;
}): UbigeoDto {
  return {
    ubigeoDistInei: u.ubigeoDistInei,
    ubigeoDistReniec: u.ubigeoDistReniec,
    ubigeoProvInei: u.ubigeoProvInei,
    ubigeoDeptInei: u.ubigeoDeptInei,
    departamentoRegion: u.departamentoRegion,
    provincia: u.provincia,
    distrito: u.distrito,
  };
}

function mapCuenta(c: {
  idCuentaBancaria: string;
  idProveedor: string;
  banco: string;
  tipoCuenta: CuentaBancariaProveedorDto['tipoCuenta'];
  moneda: CuentaBancariaProveedorDto['moneda'];
  numeroCuenta: string;
  cci: string | null;
  titular: string | null;
  esPrincipal: boolean;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
}): CuentaBancariaProveedorDto {
  return {
    idCuentaBancaria: c.idCuentaBancaria,
    idProveedor: c.idProveedor,
    banco: c.banco,
    tipoCuenta: c.tipoCuenta,
    moneda: c.moneda,
    numeroCuenta: c.numeroCuenta,
    cci: c.cci,
    titular: c.titular,
    esPrincipal: c.esPrincipal,
    activo: c.activo,
    creadoEn: c.creadoEn.toISOString(),
    actualizadoEn: c.actualizadoEn.toISOString(),
  };
}

function mapProveedor(p: {
  idProveedor: string;
  nomProveedor: string;
  docProveedor: string;
  dirProveedor: string | null;
  nomContacto: string | null;
  telefProveedor: string | null;
  emailProveedor: string | null;
  ubigeoDistInei: string | null;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
  ubigeo: Parameters<typeof mapUbigeo>[0] | null;
  _count?: { cuentasBancarias: number; unidades: number };
}): ProveedorDto {
  return {
    idProveedor: p.idProveedor,
    nomProveedor: p.nomProveedor,
    docProveedor: p.docProveedor,
    dirProveedor: p.dirProveedor,
    nomContacto: p.nomContacto,
    telefProveedor: p.telefProveedor,
    emailProveedor: p.emailProveedor,
    ubigeoDistInei: p.ubigeoDistInei,
    activo: p.activo,
    creadoEn: p.creadoEn.toISOString(),
    actualizadoEn: p.actualizadoEn.toISOString(),
    ubigeo: p.ubigeo ? mapUbigeo(p.ubigeo) : null,
    totalCuentas: p._count?.cuentasBancarias ?? 0,
    totalUnidades: p._count?.unidades ?? 0,
  };
}

async function ensureUbigeoExists(ubigeoDistInei: string): Promise<void> {
  const ubigeo = await prisma.ubigeo.findUnique({
    where: { ubigeoDistInei },
    select: { ubigeoDistInei: true },
  });
  if (!ubigeo) {
    throw new AppError(
      400,
      'UBIGEO_NOT_FOUND',
      `El código de Ubigeo INEI "${ubigeoDistInei}" no existe en el catálogo.`,
    );
  }
}

async function ensureProveedorExists(idProveedor: string): Promise<void> {
  const proveedor = await prisma.proveedor.findFirst({
    where: { idProveedor },
    select: { idProveedor: true },
  });
  if (!proveedor) {
    throw new AppError(404, 'PROVEEDOR_NOT_FOUND', 'El proveedor solicitado no existe.');
  }
}

export const proveedoresService = {
  async checkProveedorDisponibilidad(params: {
    docProveedor: string;
    excludeId?: string;
  }): Promise<ProveedorDisponibilidadDto> {
    const existing = await prisma.proveedor.findFirst({
      where: {
        docProveedor: params.docProveedor,
        ...(params.excludeId ? { NOT: { idProveedor: params.excludeId } } : {}),
      },
      select: { idProveedor: true },
    });

    return { docProveedorDisponible: !existing };
  },

  async listProveedores(filters: {
    q?: string;
    activo?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<ProveedorDto[]> {
    const where: Prisma.ProveedorWhereInput = {};
    if (filters.activo !== undefined) {
      where.activo = filters.activo;
    }
    if (filters.q) {
      const escapedQ = escapeLikeQuery(filters.q);
      where.OR = [
        { nomProveedor: { contains: escapedQ, mode: 'insensitive' } },
        { docProveedor: { contains: escapedQ, mode: 'insensitive' } },
        { nomContacto: { contains: escapedQ, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.proveedor.findMany({
      where,
      include: {
        ubigeo: true,
        _count: {
          select: {
            cuentasBancarias: { where: { eliminadoEn: null } },
            unidades: { where: { eliminadoEn: null } },
          },
        },
      },
      orderBy: [{ activo: 'desc' }, { nomProveedor: 'asc' }],
      take: filters.limit ?? 50,
      skip: filters.offset ?? 0,
    });

    return rows.map(mapProveedor);
  },

  async getProveedorDetalle(idProveedor: string): Promise<ProveedorDetalleDto> {
    const proveedor = await prisma.proveedor.findFirst({
      where: { idProveedor },
      include: {
        ubigeo: true,
        cuentasBancarias: {
          where: { eliminadoEn: null },
          orderBy: [{ activo: 'desc' }, { esPrincipal: 'desc' }, { moneda: 'asc' }, { banco: 'asc' }],
        },
        _count: {
          select: {
            unidades: { where: { eliminadoEn: null } },
          },
        },
      },
    });

    if (!proveedor) {
      throw new AppError(404, 'PROVEEDOR_NOT_FOUND', 'El proveedor solicitado no existe.');
    }

    const cuentasBancarias = proveedor.cuentasBancarias.map(mapCuenta);

    return {
      ...mapProveedor({
        ...proveedor,
        _count: {
          cuentasBancarias: cuentasBancarias.length,
          unidades: proveedor._count.unidades,
        },
      }),
      cuentasBancarias,
    };
  },

  async createProveedor(
    input: CreateProveedorParsed,
    actorId: string | null,
  ): Promise<ProveedorDto> {
    await ensureUbigeoExists(input.ubigeoDistInei);

    const dupDoc = await prisma.proveedor.findFirst({
      where: { docProveedor: input.docProveedor },
      select: { idProveedor: true },
    });
    if (dupDoc) {
      throw new AppError(
        409,
        'DUPLICATE_DOC_PROVEEDOR',
        'Ya existe un proveedor activo con ese RUC/DNI.',
      );
    }

    const created = await prisma.proveedor.create({
      data: {
        nomProveedor: input.nomProveedor,
        docProveedor: input.docProveedor,
        dirProveedor: input.dirProveedor ?? null,
        nomContacto: input.nomContacto ?? null,
        telefProveedor: input.telefProveedor ?? null,
        emailProveedor: input.emailProveedor ?? null,
        ubigeoDistInei: input.ubigeoDistInei,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
      include: {
        ubigeo: true,
      },
    });

    return mapProveedor({ ...created, _count: { cuentasBancarias: 0, unidades: 0 } });
  },

  async updateProveedor(
    idProveedor: string,
    input: UpdateProveedorParsed,
    actorId: string | null,
  ): Promise<ProveedorDto> {
    const existing = await prisma.proveedor.findFirst({
      where: { idProveedor },
      select: { idProveedor: true, docProveedor: true },
    });
    if (!existing) {
      throw new AppError(404, 'PROVEEDOR_NOT_FOUND', 'El proveedor solicitado no existe.');
    }

    if (input.ubigeoDistInei) {
      await ensureUbigeoExists(input.ubigeoDistInei);
    }

    if (input.docProveedor && input.docProveedor !== existing.docProveedor) {
      const dupDoc = await prisma.proveedor.findFirst({
        where: { docProveedor: input.docProveedor, NOT: { idProveedor } },
        select: { idProveedor: true },
      });
      if (dupDoc) {
        throw new AppError(
          409,
          'DUPLICATE_DOC_PROVEEDOR',
          'Ya existe un proveedor activo con ese RUC/DNI.',
        );
      }
    }

    const updated = await prisma.proveedor.update({
      where: { idProveedor, eliminadoEn: null },
      data: {
        ...(input.nomProveedor !== undefined ? { nomProveedor: input.nomProveedor } : {}),
        ...(input.docProveedor !== undefined ? { docProveedor: input.docProveedor } : {}),
        ...(input.dirProveedor !== undefined ? { dirProveedor: input.dirProveedor } : {}),
        ...(input.nomContacto !== undefined ? { nomContacto: input.nomContacto } : {}),
        ...(input.telefProveedor !== undefined ? { telefProveedor: input.telefProveedor } : {}),
        ...(input.emailProveedor !== undefined ? { emailProveedor: input.emailProveedor } : {}),
        ...(input.ubigeoDistInei !== undefined ? { ubigeoDistInei: input.ubigeoDistInei } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
      include: {
        ubigeo: true,
        _count: {
          select: {
            cuentasBancarias: { where: { eliminadoEn: null } },
            unidades: { where: { eliminadoEn: null } },
          },
        },
      },
    });

    return mapProveedor(updated);
  },

  async deleteProveedor(idProveedor: string, actorId: string | null): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id_proveedor: string }>>`
        SELECT id_proveedor
        FROM public.proveedores
        WHERE id_proveedor = ${idProveedor}::uuid AND eliminado_en IS NULL
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new AppError(404, 'PROVEEDOR_NOT_FOUND', 'El proveedor solicitado no existe.');
      }

      const [cuentasCount, unidadesCount, itemsCount] = await Promise.all([
        tx.cuentaBancariaProveedor.count({ where: { idProveedor, eliminadoEn: null } }),
        tx.unidad.count({ where: { idProveedor, eliminadoEn: null } }),
        tx.valorizacionItem.count({ where: { idProveedor, eliminadoEn: null } }),
      ]);

      if (unidadesCount > 0) {
        throw new AppError(
          409,
          'PROVEEDOR_HAS_UNIDADES',
          'No se puede eliminar el proveedor porque tiene unidades de flota asociadas. Desactívelo en su lugar.',
        );
      }

      if (itemsCount > 0) {
        throw new AppError(
          409,
          'PROVEEDOR_HAS_VALORIZACIONES',
          'No se puede eliminar el proveedor porque tiene ítems de valorización registrados.',
        );
      }

      if (cuentasCount > 0) {
        throw new AppError(
          409,
          'PROVEEDOR_HAS_CUENTAS',
          'No se puede eliminar el proveedor porque tiene cuentas bancarias registradas. Elimínelas primero o desactive el proveedor.',
        );
      }

      await tx.proveedor.update({
        where: { idProveedor },
        data: buildSoftDeleteData(actorId, true),
      });
    });
  },

  async listCuentasBancarias(idProveedor: string): Promise<CuentaBancariaProveedorDto[]> {
    await ensureProveedorExists(idProveedor);

    const rows = await prisma.cuentaBancariaProveedor.findMany({
      where: { idProveedor },
      orderBy: [{ activo: 'desc' }, { esPrincipal: 'desc' }, { moneda: 'asc' }, { banco: 'asc' }],
    });

    return rows.map(mapCuenta);
  },

  async createCuentaBancaria(
    idProveedor: string,
    input: CreateCuentaBancariaParsed,
    actorId: string | null,
  ): Promise<CuentaBancariaProveedorDto> {
    await ensureProveedorExists(idProveedor);

    const duplicate = await prisma.cuentaBancariaProveedor.findFirst({
      where: {
        idProveedor,
        numeroCuenta: input.numeroCuenta,
      },
      select: { idCuentaBancaria: true },
    });
    if (duplicate) {
      throw new AppError(
        409,
        'DUPLICATE_NUMERO_CUENTA',
        `Ya existe una cuenta bancaria con el número "${input.numeroCuenta}" para este proveedor.`,
      );
    }

    const created = await rawPrisma.$transaction(async (tx) => {
      if (input.esPrincipal) {
        await tx.cuentaBancariaProveedor.updateMany({
          where: {
            idProveedor,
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

      return tx.cuentaBancariaProveedor.create({
        data: {
          idProveedor,
          banco: input.banco,
          tipoCuenta: input.tipoCuenta,
          moneda: input.moneda,
          numeroCuenta: input.numeroCuenta,
          cci: input.cci ?? null,
          titular: input.titular ?? null,
          esPrincipal: input.esPrincipal,
          activo: input.activo,
          idCreadoPor: actorId,
          idActualizadoPor: actorId,
        },
      });
    });

    return mapCuenta(created);
  },

  async updateCuentaBancaria(
    idCuentaBancaria: string,
    input: UpdateCuentaBancariaParsed,
    actorId: string | null,
  ): Promise<CuentaBancariaProveedorDto> {
    const existing = await prisma.cuentaBancariaProveedor.findFirst({
      where: { idCuentaBancaria },
      select: {
        idCuentaBancaria: true,
        idProveedor: true,
        numeroCuenta: true,
        tipoCuenta: true,
        moneda: true,
      },
    });
    if (!existing) {
      throw new AppError(404, 'CUENTA_NOT_FOUND', 'La cuenta bancaria solicitada no existe.');
    }

    const nextTipo = input.tipoCuenta ?? existing.tipoCuenta;
    const nextMoneda = input.moneda ?? existing.moneda;
    if (nextTipo === 'DETRACCION_BN' && nextMoneda !== 'PEN') {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Las cuentas de detracción del Banco de la Nación deben estar en moneda PEN.',
      );
    }

    if (input.numeroCuenta && input.numeroCuenta !== existing.numeroCuenta) {
      const duplicate = await prisma.cuentaBancariaProveedor.findFirst({
        where: {
          idProveedor: existing.idProveedor,
          numeroCuenta: input.numeroCuenta,
          NOT: { idCuentaBancaria },
        },
        select: { idCuentaBancaria: true },
      });
      if (duplicate) {
        throw new AppError(
          409,
          'DUPLICATE_NUMERO_CUENTA',
          `Ya existe una cuenta bancaria con el número "${input.numeroCuenta}" para este proveedor.`,
        );
      }
    }

    const updated = await rawPrisma.$transaction(async (tx) => {
      if (input.esPrincipal === true) {
        await tx.cuentaBancariaProveedor.updateMany({
          where: {
            idProveedor: existing.idProveedor,
            moneda: nextMoneda,
            esPrincipal: true,
            eliminadoEn: null,
            NOT: { idCuentaBancaria },
          },
          data: {
            esPrincipal: false,
            idActualizadoPor: actorId,
          },
        });
      }

      return tx.cuentaBancariaProveedor.update({
        where: { idCuentaBancaria, eliminadoEn: null },
        data: {
          ...(input.banco !== undefined ? { banco: input.banco } : {}),
          ...(input.tipoCuenta !== undefined ? { tipoCuenta: input.tipoCuenta } : {}),
          ...(input.moneda !== undefined ? { moneda: input.moneda } : {}),
          ...(input.numeroCuenta !== undefined ? { numeroCuenta: input.numeroCuenta } : {}),
          ...(input.cci !== undefined ? { cci: input.cci } : {}),
          ...(input.titular !== undefined ? { titular: input.titular } : {}),
          ...(input.esPrincipal !== undefined ? { esPrincipal: input.esPrincipal } : {}),
          ...(input.activo !== undefined ? { activo: input.activo } : {}),
          idActualizadoPor: actorId,
        },
      });
    });

    return mapCuenta(updated);
  },

  async deleteCuentaBancaria(idCuentaBancaria: string, actorId: string | null): Promise<void> {
    const existing = await prisma.cuentaBancariaProveedor.findFirst({
      where: { idCuentaBancaria },
      select: { idCuentaBancaria: true },
    });
    if (!existing) {
      throw new AppError(404, 'CUENTA_NOT_FOUND', 'La cuenta bancaria solicitada no existe.');
    }

    await prisma.cuentaBancariaProveedor.update({
      where: { idCuentaBancaria, eliminadoEn: null },
      data: buildSoftDeleteData(actorId, true),
    });
  },
};
