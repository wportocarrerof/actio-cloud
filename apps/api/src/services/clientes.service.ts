import type {
  ClienteDetalleDto,
  ClienteDisponibilidadDto,
  ClienteDto,
  ContactoClienteDto,
  OperacionClienteDto,
  UbigeoDepartamentoDto,
  UbigeoDto,
  UbigeoProvinciaDto,
} from '@actio/shared';
import type { Prisma } from '@prisma/client';
import type {
  CreateClienteParsed,
  CreateContactoParsed,
  CreateOperacionParsed,
  UpdateClienteParsed,
  UpdateContactoParsed,
  UpdateOperacionParsed,
} from '../domain/clientes.js';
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

function mapOperacion(op: {
  idOperacion: string;
  idCliente: string;
  ubigeoDistInei: string;
  nombreOperacion: string;
  ciudadSede: string;
  diaCorteMensual: number | null;
  requiereOc: boolean;
  requiereHes: boolean;
  requiereOs: boolean;
  requiereFirmaVal: boolean;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
  ubigeo: Parameters<typeof mapUbigeo>[0];
  _count?: { contactos: number };
}): OperacionClienteDto {
  return {
    idOperacion: op.idOperacion,
    idCliente: op.idCliente,
    ubigeoDistInei: op.ubigeoDistInei,
    nombreOperacion: op.nombreOperacion,
    ciudadSede: op.ciudadSede,
    diaCorteMensual: op.diaCorteMensual,
    requiereOc: op.requiereOc,
    requiereHes: op.requiereHes,
    requiereOs: op.requiereOs,
    requiereFirmaVal: op.requiereFirmaVal,
    activo: op.activo,
    creadoEn: op.creadoEn.toISOString(),
    actualizadoEn: op.actualizadoEn.toISOString(),
    ubigeo: mapUbigeo(op.ubigeo),
    totalContactos: op._count?.contactos ?? 0,
  };
}

function mapContacto(c: {
  idContacto: string;
  idCliente: string;
  idOperacion: string | null;
  tipoContacto: ContactoClienteDto['tipoContacto'];
  nombre: string;
  telefono: string | null;
  email: string | null;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
  operacion?: { nombreOperacion: string } | null;
}): ContactoClienteDto {
  return {
    idContacto: c.idContacto,
    idCliente: c.idCliente,
    idOperacion: c.idOperacion,
    nombreOperacion: c.operacion?.nombreOperacion ?? null,
    tipoContacto: c.tipoContacto,
    nombre: c.nombre,
    telefono: c.telefono,
    email: c.email,
    activo: c.activo,
    creadoEn: c.creadoEn.toISOString(),
    actualizadoEn: c.actualizadoEn.toISOString(),
  };
}

function mapCliente(c: {
  idCliente: string;
  rucDni: string;
  codigoPrefijo: string;
  ubigeoDistInei: string;
  razonSocial: string;
  direccion: string | null;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
  ubigeo: Parameters<typeof mapUbigeo>[0];
  _count?: { operaciones: number; contactos: number };
}): ClienteDto {
  return {
    idCliente: c.idCliente,
    rucDni: c.rucDni,
    codigoPrefijo: c.codigoPrefijo,
    ubigeoDistInei: c.ubigeoDistInei,
    razonSocial: c.razonSocial,
    direccion: c.direccion,
    activo: c.activo,
    creadoEn: c.creadoEn.toISOString(),
    actualizadoEn: c.actualizadoEn.toISOString(),
    ubigeo: mapUbigeo(c.ubigeo),
    totalOperaciones: c._count?.operaciones ?? 0,
    totalContactos: c._count?.contactos ?? 0,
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

async function ensureClienteExists(idCliente: string): Promise<void> {
  const cliente = await prisma.cliente.findFirst({
    where: { idCliente },
    select: { idCliente: true },
  });
  if (!cliente) {
    throw new AppError(404, 'CLIENTE_NOT_FOUND', 'El cliente solicitado no existe.');
  }
}

export const clientesService = {
  async listUbigeos(q?: string): Promise<UbigeoDto[]> {
    const escapedQ = q ? escapeLikeQuery(q) : undefined;
    const where: Prisma.UbigeoWhereInput = escapedQ
      ? {
          OR: [
            { ubigeoDistInei: { contains: escapedQ, mode: 'insensitive' } },
            { departamentoRegion: { contains: escapedQ, mode: 'insensitive' } },
            { provincia: { contains: escapedQ, mode: 'insensitive' } },
            { distrito: { contains: escapedQ, mode: 'insensitive' } },
          ],
        }
      : {};

    const rows = await prisma.ubigeo.findMany({
      where,
      orderBy: [{ departamentoRegion: 'asc' }, { provincia: 'asc' }, { distrito: 'asc' }],
      take: 50,
    });

    return rows.map(mapUbigeo);
  },

  async listDepartamentos(): Promise<UbigeoDepartamentoDto[]> {
    const rows = await prisma.ubigeo.findMany({
      distinct: ['ubigeoDeptInei'],
      select: {
        ubigeoDeptInei: true,
        departamentoRegion: true,
      },
      orderBy: [{ departamentoRegion: 'asc' }],
    });
    return rows;
  },

  async listProvincias(ubigeoDeptInei: string): Promise<UbigeoProvinciaDto[]> {
    const rows = await prisma.ubigeo.findMany({
      where: { ubigeoDeptInei },
      distinct: ['ubigeoProvInei'],
      select: {
        ubigeoProvInei: true,
        ubigeoDeptInei: true,
        provincia: true,
      },
      orderBy: [{ provincia: 'asc' }],
    });
    return rows;
  },

  async listDistritos(ubigeoProvInei: string): Promise<UbigeoDto[]> {
    const rows = await prisma.ubigeo.findMany({
      where: { ubigeoProvInei },
      orderBy: [{ distrito: 'asc' }],
    });
    return rows.map(mapUbigeo);
  },

  async checkClienteDisponibilidad(params: {
    codigoPrefijo?: string;
    rucDni?: string;
    excludeId?: string;
  }): Promise<ClienteDisponibilidadDto> {
    const result: ClienteDisponibilidadDto = {};

    if (params.codigoPrefijo) {
      const existing = await prisma.cliente.findFirst({
        where: {
          codigoPrefijo: { equals: params.codigoPrefijo, mode: 'insensitive' },
          ...(params.excludeId ? { NOT: { idCliente: params.excludeId } } : {}),
        },
        select: { idCliente: true },
      });
      result.codigoPrefijoDisponible = !existing;
    }

    if (params.rucDni) {
      const existing = await prisma.cliente.findFirst({
        where: {
          rucDni: params.rucDni,
          ...(params.excludeId ? { NOT: { idCliente: params.excludeId } } : {}),
        },
        select: { idCliente: true },
      });
      result.rucDniDisponible = !existing;
    }

    return result;
  },

  async listClientes(filters: { q?: string; activo?: boolean }): Promise<ClienteDto[]> {
    const where: Prisma.ClienteWhereInput = {};
    if (filters.activo !== undefined) {
      where.activo = filters.activo;
    }
    if (filters.q) {
      const escapedQ = escapeLikeQuery(filters.q);
      where.OR = [
        { razonSocial: { contains: escapedQ, mode: 'insensitive' } },
        { rucDni: { contains: escapedQ, mode: 'insensitive' } },
        { codigoPrefijo: { contains: escapedQ, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.cliente.findMany({
      where,
      include: {
        ubigeo: true,
        _count: {
          select: {
            operaciones: { where: { eliminadoEn: null } },
            contactos: { where: { eliminadoEn: null } },
          },
        },
      },
      orderBy: [{ activo: 'desc' }, { razonSocial: 'asc' }],
    });

    return rows.map(mapCliente);
  },

  async getClienteDetalle(idCliente: string): Promise<ClienteDetalleDto> {
    const cliente = await prisma.cliente.findFirst({
      where: { idCliente },
      include: {
        ubigeo: true,
        operaciones: {
          where: { eliminadoEn: null },
          include: {
            ubigeo: true,
            _count: {
              select: {
                contactos: { where: { eliminadoEn: null } },
              },
            },
          },
          orderBy: [{ activo: 'desc' }, { nombreOperacion: 'asc' }],
        },
        contactos: {
          where: { eliminadoEn: null },
          include: {
            operacion: {
              select: { nombreOperacion: true },
            },
          },
          orderBy: [{ activo: 'desc' }, { tipoContacto: 'asc' }, { nombre: 'asc' }],
        },
      },
    });

    if (!cliente) {
      throw new AppError(404, 'CLIENTE_NOT_FOUND', 'El cliente solicitado no existe.');
    }

    const operaciones = cliente.operaciones.map(mapOperacion);
    const contactos = cliente.contactos.map(mapContacto);

    return {
      ...mapCliente({
        ...cliente,
        _count: {
          operaciones: operaciones.length,
          contactos: contactos.length,
        },
      }),
      operaciones,
      contactos,
    };
  },

  async createCliente(
    input: CreateClienteParsed,
    actorId: string | null,
  ): Promise<ClienteDto> {
    await ensureUbigeoExists(input.ubigeoDistInei);

    const dupRuc = await prisma.cliente.findFirst({
      where: { rucDni: input.rucDni },
      select: { idCliente: true },
    });
    if (dupRuc) {
      throw new AppError(409, 'DUPLICATE_RUC_DNI', 'Ya existe un cliente activo con ese RUC/DNI.');
    }

    const dupPrefijo = await prisma.cliente.findFirst({
      where: { codigoPrefijo: { equals: input.codigoPrefijo, mode: 'insensitive' } },
      select: { idCliente: true },
    });
    if (dupPrefijo) {
      throw new AppError(
        409,
        'DUPLICATE_CODIGO_PREFIJO',
        'Ya existe un cliente activo con ese código prefijo.',
      );
    }

    const created = await prisma.cliente.create({
      data: {
        rucDni: input.rucDni,
        codigoPrefijo: input.codigoPrefijo,
        ubigeoDistInei: input.ubigeoDistInei,
        razonSocial: input.razonSocial,
        direccion: input.direccion ?? null,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
      include: {
        ubigeo: true,
      },
    });

    return mapCliente({ ...created, _count: { operaciones: 0, contactos: 0 } });
  },

  async updateCliente(
    idCliente: string,
    input: UpdateClienteParsed,
    actorId: string | null,
  ): Promise<ClienteDto> {
    const existing = await prisma.cliente.findFirst({
      where: { idCliente },
      select: { idCliente: true, rucDni: true, codigoPrefijo: true },
    });
    if (!existing) {
      throw new AppError(404, 'CLIENTE_NOT_FOUND', 'El cliente solicitado no existe.');
    }

    if (input.ubigeoDistInei) {
      await ensureUbigeoExists(input.ubigeoDistInei);
    }

    if (input.rucDni && input.rucDni !== existing.rucDni) {
      const dupRuc = await prisma.cliente.findFirst({
        where: { rucDni: input.rucDni, NOT: { idCliente } },
        select: { idCliente: true },
      });
      if (dupRuc) {
        throw new AppError(
          409,
          'DUPLICATE_RUC_DNI',
          'Ya existe un cliente activo con ese RUC/DNI.',
        );
      }
    }

    if (
      input.codigoPrefijo &&
      input.codigoPrefijo.toUpperCase() !== existing.codigoPrefijo.toUpperCase()
    ) {
      const dupPrefijo = await prisma.cliente.findFirst({
        where: {
          codigoPrefijo: { equals: input.codigoPrefijo, mode: 'insensitive' },
          NOT: { idCliente },
        },
        select: { idCliente: true },
      });
      if (dupPrefijo) {
        throw new AppError(
          409,
          'DUPLICATE_CODIGO_PREFIJO',
          'Ya existe un cliente activo con ese código prefijo.',
        );
      }
    }

    const updated = await prisma.cliente.update({
      where: { idCliente, eliminadoEn: null },
      data: {
        ...(input.rucDni !== undefined ? { rucDni: input.rucDni } : {}),
        ...(input.codigoPrefijo !== undefined ? { codigoPrefijo: input.codigoPrefijo } : {}),
        ...(input.ubigeoDistInei !== undefined ? { ubigeoDistInei: input.ubigeoDistInei } : {}),
        ...(input.razonSocial !== undefined ? { razonSocial: input.razonSocial } : {}),
        ...(input.direccion !== undefined ? { direccion: input.direccion } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
      include: {
        ubigeo: true,
        _count: {
          select: {
            operaciones: { where: { eliminadoEn: null } },
            contactos: { where: { eliminadoEn: null } },
          },
        },
      },
    });

    return mapCliente(updated);
  },

  async deleteCliente(idCliente: string, actorId: string | null): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id_cliente: string }>>`
        SELECT id_cliente
        FROM public.clientes
        WHERE id_cliente = ${idCliente}::uuid AND eliminado_en IS NULL
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new AppError(404, 'CLIENTE_NOT_FOUND', 'El cliente solicitado no existe.');
      }

      const [valorizacionesCount, cotizacionesCount] = await Promise.all([
        tx.valorizacion.count({
          where: {
            eliminadoEn: null,
            operacion: { idCliente },
          },
        }),
        tx.cotizacion.count({
          where: {
            idCliente,
            eliminadoEn: null,
          },
        }),
      ]);

      if (valorizacionesCount > 0) {
        throw new AppError(
          409,
          'CLIENTE_HAS_VALORIZACIONES',
          'No se puede eliminar el cliente porque una o más de sus operaciones tienen valorizaciones registradas. Puede desactivar el cliente en su lugar.',
        );
      }

      if (cotizacionesCount > 0) {
        throw new AppError(
          409,
          'CLIENTE_HAS_COTIZACIONES',
          'No se puede eliminar el cliente porque registra cotizaciones activas. Puede desactivar el cliente en su lugar.',
        );
      }

      const softDeleteData = buildSoftDeleteData(actorId, true);

      await tx.contactoCliente.updateMany({
        where: { idCliente, eliminadoEn: null },
        data: softDeleteData,
      });

      await tx.operacionCliente.updateMany({
        where: { idCliente, eliminadoEn: null },
        data: softDeleteData,
      });

      await tx.cliente.update({
        where: { idCliente },
        data: softDeleteData,
      });
    });
  },

  async listOperaciones(idCliente: string): Promise<OperacionClienteDto[]> {
    await ensureClienteExists(idCliente);

    const rows = await prisma.operacionCliente.findMany({
      where: { idCliente },
      include: {
        ubigeo: true,
        _count: {
          select: {
            contactos: { where: { eliminadoEn: null } },
          },
        },
      },
      orderBy: [{ activo: 'desc' }, { nombreOperacion: 'asc' }],
    });

    return rows.map(mapOperacion);
  },

  async createOperacion(
    idCliente: string,
    input: CreateOperacionParsed,
    actorId: string | null,
  ): Promise<OperacionClienteDto> {
    await ensureClienteExists(idCliente);
    await ensureUbigeoExists(input.ubigeoDistInei);

    const duplicate = await prisma.operacionCliente.findFirst({
      where: {
        idCliente,
        nombreOperacion: { equals: input.nombreOperacion, mode: 'insensitive' },
      },
      select: { idOperacion: true },
    });
    if (duplicate) {
      throw new AppError(
        409,
        'DUPLICATE_OPERACION',
        `Ya existe una operación llamada "${input.nombreOperacion}" para este cliente.`,
      );
    }

    const created = await prisma.operacionCliente.create({
      data: {
        idCliente,
        ubigeoDistInei: input.ubigeoDistInei,
        nombreOperacion: input.nombreOperacion,
        ciudadSede: input.ciudadSede,
        diaCorteMensual: input.diaCorteMensual ?? null,
        requiereOc: input.requiereOc,
        requiereHes: input.requiereHes,
        requiereOs: input.requiereOs,
        requiereFirmaVal: input.requiereFirmaVal,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
      include: {
        ubigeo: true,
      },
    });

    return mapOperacion({ ...created, _count: { contactos: 0 } });
  },

  async updateOperacion(
    idOperacion: string,
    input: UpdateOperacionParsed,
    actorId: string | null,
  ): Promise<OperacionClienteDto> {
    const existing = await prisma.operacionCliente.findFirst({
      where: { idOperacion },
      select: { idOperacion: true, idCliente: true, nombreOperacion: true },
    });
    if (!existing) {
      throw new AppError(404, 'OPERACION_NOT_FOUND', 'La operación solicitada no existe.');
    }

    if (input.ubigeoDistInei) {
      await ensureUbigeoExists(input.ubigeoDistInei);
    }

    if (
      input.nombreOperacion &&
      input.nombreOperacion.toLowerCase() !== existing.nombreOperacion.toLowerCase()
    ) {
      const duplicate = await prisma.operacionCliente.findFirst({
        where: {
          idCliente: existing.idCliente,
          nombreOperacion: { equals: input.nombreOperacion, mode: 'insensitive' },
          NOT: { idOperacion },
        },
        select: { idOperacion: true },
      });
      if (duplicate) {
        throw new AppError(
          409,
          'DUPLICATE_OPERACION',
          `Ya existe una operación llamada "${input.nombreOperacion}" para este cliente.`,
        );
      }
    }

    const updated = await prisma.operacionCliente.update({
      where: { idOperacion, eliminadoEn: null },
      data: {
        ...(input.ubigeoDistInei !== undefined ? { ubigeoDistInei: input.ubigeoDistInei } : {}),
        ...(input.nombreOperacion !== undefined ? { nombreOperacion: input.nombreOperacion } : {}),
        ...(input.ciudadSede !== undefined ? { ciudadSede: input.ciudadSede } : {}),
        ...(input.diaCorteMensual !== undefined ? { diaCorteMensual: input.diaCorteMensual } : {}),
        ...(input.requiereOc !== undefined ? { requiereOc: input.requiereOc } : {}),
        ...(input.requiereHes !== undefined ? { requiereHes: input.requiereHes } : {}),
        ...(input.requiereOs !== undefined ? { requiereOs: input.requiereOs } : {}),
        ...(input.requiereFirmaVal !== undefined
          ? { requiereFirmaVal: input.requiereFirmaVal }
          : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
      include: {
        ubigeo: true,
        _count: {
          select: {
            contactos: { where: { eliminadoEn: null } },
          },
        },
      },
    });

    return mapOperacion(updated);
  },

  async deleteOperacion(idOperacion: string, actorId: string | null): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id_operacion: string }>>`
        SELECT id_operacion
        FROM public.operaciones_cliente
        WHERE id_operacion = ${idOperacion}::uuid AND eliminado_en IS NULL
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new AppError(404, 'OPERACION_NOT_FOUND', 'La operación solicitada no existe.');
      }

      const [contactosCount, valorizacionesCount, cotizacionesCount] = await Promise.all([
        tx.contactoCliente.count({ where: { idOperacion, eliminadoEn: null } }),
        tx.valorizacion.count({ where: { idOperacion, eliminadoEn: null } }),
        tx.cotizacion.count({ where: { idOperacion, eliminadoEn: null } }),
      ]);

      if (valorizacionesCount > 0) {
        throw new AppError(
          409,
          'OPERACION_HAS_VALORIZACIONES',
          'No se puede eliminar la operación porque tiene valorizaciones registradas. Puede desactivarla en su lugar.',
        );
      }

      if (cotizacionesCount > 0) {
        throw new AppError(
          409,
          'OPERACION_HAS_COTIZACIONES',
          'No se puede eliminar la operación porque tiene cotizaciones activas asociadas. Puede desactivarla en su lugar.',
        );
      }

      if (contactosCount > 0) {
        throw new AppError(
          409,
          'OPERACION_HAS_CONTACTOS',
          'No se puede eliminar la operación porque tiene contactos asociados. Reasigne o elimine esos contactos primero.',
        );
      }

      await tx.operacionCliente.update({
        where: { idOperacion },
        data: buildSoftDeleteData(actorId, true),
      });
    });
  },

  async listContactos(idCliente: string): Promise<ContactoClienteDto[]> {
    await ensureClienteExists(idCliente);

    const rows = await prisma.contactoCliente.findMany({
      where: { idCliente },
      include: {
        operacion: {
          select: { nombreOperacion: true },
        },
      },
      orderBy: [{ activo: 'desc' }, { tipoContacto: 'asc' }, { nombre: 'asc' }],
    });

    return rows.map(mapContacto);
  },

  async createContacto(
    idCliente: string,
    input: CreateContactoParsed,
    actorId: string | null,
  ): Promise<ContactoClienteDto> {
    await ensureClienteExists(idCliente);

    if (input.idOperacion) {
      const operacion = await prisma.operacionCliente.findFirst({
        where: { idOperacion: input.idOperacion },
        select: { idOperacion: true, idCliente: true },
      });
      if (!operacion) {
        throw new AppError(404, 'OPERACION_NOT_FOUND', 'La operación indicada no existe.');
      }
      if (operacion.idCliente !== idCliente) {
        throw new AppError(
          409,
          'OPERACION_CLIENTE_MISMATCH',
          'La operación seleccionada pertenece a otro cliente.',
        );
      }
    }

    const created = await prisma.contactoCliente.create({
      data: {
        idCliente,
        idOperacion: input.idOperacion ?? null,
        tipoContacto: input.tipoContacto,
        nombre: input.nombre,
        telefono: input.telefono ?? null,
        email: input.email ?? null,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
      include: {
        operacion: {
          select: { nombreOperacion: true },
        },
      },
    });

    return mapContacto(created);
  },

  async updateContacto(
    idContacto: string,
    input: UpdateContactoParsed,
    actorId: string | null,
  ): Promise<ContactoClienteDto> {
    const existing = await prisma.contactoCliente.findFirst({
      where: { idContacto },
      select: { idContacto: true, idCliente: true },
    });
    if (!existing) {
      throw new AppError(404, 'CONTACTO_NOT_FOUND', 'El contacto solicitado no existe.');
    }

    if (input.idOperacion) {
      const operacion = await prisma.operacionCliente.findFirst({
        where: { idOperacion: input.idOperacion },
        select: { idOperacion: true, idCliente: true },
      });
      if (!operacion) {
        throw new AppError(404, 'OPERACION_NOT_FOUND', 'La operación indicada no existe.');
      }
      if (operacion.idCliente !== existing.idCliente) {
        throw new AppError(
          409,
          'OPERACION_CLIENTE_MISMATCH',
          'La operación seleccionada pertenece a otro cliente.',
        );
      }
    }

    const updated = await prisma.contactoCliente.update({
      where: { idContacto, eliminadoEn: null },
      data: {
        ...(input.idOperacion !== undefined ? { idOperacion: input.idOperacion } : {}),
        ...(input.tipoContacto !== undefined ? { tipoContacto: input.tipoContacto } : {}),
        ...(input.nombre !== undefined ? { nombre: input.nombre } : {}),
        ...(input.telefono !== undefined ? { telefono: input.telefono } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
      include: {
        operacion: {
          select: { nombreOperacion: true },
        },
      },
    });

    return mapContacto(updated);
  },

  async deleteContacto(idContacto: string, actorId: string | null): Promise<void> {
    const existing = await prisma.contactoCliente.findFirst({
      where: { idContacto },
      select: { idContacto: true },
    });
    if (!existing) {
      throw new AppError(404, 'CONTACTO_NOT_FOUND', 'El contacto solicitado no existe.');
    }

    await prisma.contactoCliente.update({
      where: { idContacto, eliminadoEn: null },
      data: buildSoftDeleteData(actorId, true),
    });
  },
};
