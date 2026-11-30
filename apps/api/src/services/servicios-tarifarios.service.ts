import type {
  CategoriaCorrectivo,
  ModalidadOperativa,
  ModalidadServicio,
  Moneda,
  ServicioDisponibilidadDto,
  ServicioDto,
  TarifarioCorrectivoDto,
  TarifarioDisponibilidadDto,
  TarifarioServicioDto,
} from '@actio/shared';
import type { Prisma } from '@prisma/client';
import {
  calcularEstadoVigenciaTarifa,
  calcularPrecioReferencialVenta,
  formatDateOnlyIso,
  parseIsoDateUtc,
  type CreateServicioParsed,
  type CreateTarifarioCorrectivoParsed,
  type CreateTarifarioServicioParsed,
  type UpdateServicioParsed,
  type UpdateTarifarioCorrectivoParsed,
  type UpdateTarifarioServicioParsed,
} from '../domain/servicios-tarifarios.js';
import { AppError } from '../lib/errors.js';
import { buildSoftDeleteData, escapeLikeQuery, prisma, rawPrisma } from '../lib/prisma.js';
import { mapServicio } from './flota.service.js';

const SERVICIO_COUNTERS_INCLUDE = {
  _count: {
    select: {
      proveedores: { where: { eliminadoEn: null } },
      tarifarios: { where: { eliminadoEn: null } },
    },
  },
} as const;

const TARIFARIO_SERVICIO_INCLUDE = {
  servicio: {
    select: {
      idServicio: true,
      codigo: true,
      nombreServicio: true,
    },
  },
} as const;

function mapTarifarioServicio(row: {
  idTarifaServicio: string;
  codigo: string;
  idServicio: string | null;
  servicio: { idServicio: string; codigo: string; nombreServicio: string } | null;
  tipoUnidad: string;
  modalidadServicio: ModalidadServicio;
  modalidadOperativa: ModalidadOperativa;
  unidadCobro: TarifarioServicioDto['unidadCobro'];
  ciudadRuta: string;
  kmIncluido: number | null;
  moneda: Moneda;
  tarifaBase: Prisma.Decimal;
  tarifaKmAdicional: Prisma.Decimal | null;
  vigenteDesde: Date;
  vigenteHasta: Date | null;
  observaciones: string | null;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
}): TarifarioServicioDto {
  return {
    idTarifaServicio: row.idTarifaServicio,
    codigo: row.codigo,
    idServicio: row.idServicio,
    servicio: row.servicio,
    tipoUnidad: row.tipoUnidad,
    modalidadServicio: row.modalidadServicio,
    modalidadOperativa: row.modalidadOperativa,
    unidadCobro: row.unidadCobro,
    ciudadRuta: row.ciudadRuta,
    kmIncluido: row.kmIncluido,
    moneda: row.moneda,
    tarifaBase: row.tarifaBase.toFixed(2),
    tarifaKmAdicional: row.tarifaKmAdicional ? row.tarifaKmAdicional.toFixed(4) : null,
    vigenteDesde: formatDateOnlyIso(row.vigenteDesde) ?? '',
    vigenteHasta: formatDateOnlyIso(row.vigenteHasta),
    observaciones: row.observaciones,
    activo: row.activo,
    estadoVigencia: calcularEstadoVigenciaTarifa(row.vigenteDesde, row.vigenteHasta),
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

function mapTarifarioCorrectivo(row: {
  idTarifaCorrectivo: string;
  codigo: string;
  categoria: CategoriaCorrectivo;
  descripcion: string;
  monedaCosto: Moneda;
  costoReferencial: Prisma.Decimal;
  margenMarkupPct: Prisma.Decimal;
  observaciones: string | null;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
}): TarifarioCorrectivoDto {
  const costoNum = Number(row.costoReferencial.toString());
  const markupNum = Number(row.margenMarkupPct.toString());
  const precioVenta = calcularPrecioReferencialVenta(costoNum, markupNum);

  return {
    idTarifaCorrectivo: row.idTarifaCorrectivo,
    codigo: row.codigo,
    categoria: row.categoria,
    descripcion: row.descripcion,
    monedaCosto: row.monedaCosto,
    costoReferencial: row.costoReferencial.toFixed(2),
    margenMarkupPct: row.margenMarkupPct.toFixed(2),
    precioReferencialVenta: precioVenta.toFixed(2),
    observaciones: row.observaciones,
    activo: row.activo,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

async function ensureServicioExists(idServicio: string): Promise<void> {
  const existing = await prisma.servicio.findFirst({
    where: { idServicio },
    select: { idServicio: true },
  });
  if (!existing) {
    throw new AppError(404, 'SERVICIO_NOT_FOUND', 'El servicio especificado no existe.');
  }
}

async function ensureServicioUniqueness(
  params: { codigo?: string; nombreServicio?: string },
  excludeId?: string,
): Promise<void> {
  if (params.codigo !== undefined) {
    const dupCodigo = await prisma.servicio.findFirst({
      where: {
        codigo: { equals: params.codigo, mode: 'insensitive' },
        ...(excludeId ? { idServicio: { not: excludeId } } : {}),
      },
      select: { idServicio: true },
    });
    if (dupCodigo) {
      throw new AppError(
        409,
        'DUPLICATE_SERVICIO_CODIGO',
        `Ya existe un servicio activo con el código ${params.codigo}.`,
        { codigo: ['Este código de servicio ya está en uso.'] },
      );
    }
  }

  if (params.nombreServicio !== undefined) {
    const dupNombre = await prisma.servicio.findFirst({
      where: {
        nombreServicio: { equals: params.nombreServicio, mode: 'insensitive' },
        ...(excludeId ? { idServicio: { not: excludeId } } : {}),
      },
      select: { idServicio: true },
    });
    if (dupNombre) {
      throw new AppError(
        409,
        'DUPLICATE_SERVICIO_NOMBRE',
        `Ya existe un servicio activo con el nombre "${params.nombreServicio}".`,
        { nombreServicio: ['Ya existe otro servicio con este nombre.'] },
      );
    }
  }
}

async function ensureTarifarioServicioCodigoUnique(
  codigo: string,
  excludeId?: string,
): Promise<void> {
  const dup = await prisma.tarifarioServicio.findFirst({
    where: {
      codigo: { equals: codigo, mode: 'insensitive' },
      ...(excludeId ? { idTarifaServicio: { not: excludeId } } : {}),
    },
    select: { idTarifaServicio: true },
  });
  if (dup) {
    throw new AppError(
      409,
      'DUPLICATE_TARIFARIO_SERVICIO',
      `Ya existe una tarifa de servicio activa con el código ${codigo}.`,
      { codigo: ['Este código de tarifa ya está registrado.'] },
    );
  }
}

async function ensureTarifarioCorrectivoCodigoUnique(
  codigo: string,
  excludeId?: string,
): Promise<void> {
  const dup = await prisma.tarifarioCorrectivo.findFirst({
    where: {
      codigo: { equals: codigo, mode: 'insensitive' },
      ...(excludeId ? { idTarifaCorrectivo: { not: excludeId } } : {}),
    },
    select: { idTarifaCorrectivo: true },
  });
  if (dup) {
    throw new AppError(
      409,
      'DUPLICATE_TARIFARIO_CORRECTIVO',
      `Ya existe un ítem correctivo activo con el código ${codigo}.`,
      { codigo: ['Este código de ítem ya está registrado.'] },
    );
  }
}

export const serviciosTarifariosService = {
  // ==========================================================================
  // Catálogo Maestro de Servicios
  // ==========================================================================

  async checkServicioDisponibilidad(params: {
    codigo?: string;
    nombreServicio?: string;
    excludeId?: string;
  }): Promise<ServicioDisponibilidadDto> {
    const [dupCodigo, dupNombre] = await Promise.all([
      params.codigo
        ? prisma.servicio.findFirst({
            where: {
              codigo: { equals: params.codigo, mode: 'insensitive' },
              ...(params.excludeId ? { idServicio: { not: params.excludeId } } : {}),
            },
            select: { idServicio: true },
          })
        : Promise.resolve(null),
      params.nombreServicio
        ? prisma.servicio.findFirst({
            where: {
              nombreServicio: { equals: params.nombreServicio, mode: 'insensitive' },
              ...(params.excludeId ? { idServicio: { not: params.excludeId } } : {}),
            },
            select: { idServicio: true },
          })
        : Promise.resolve(null),
    ]);

    return {
      codigoDisponible: dupCodigo === null,
      nombreDisponible: dupNombre === null,
    };
  },

  async createServicio(input: CreateServicioParsed, actorId: string | null): Promise<ServicioDto> {
    await ensureServicioUniqueness({
      codigo: input.codigo,
      nombreServicio: input.nombreServicio,
    });

    const created = await prisma.servicio.create({
      data: {
        codigo: input.codigo,
        nombreServicio: input.nombreServicio,
        categoria: input.categoria,
        unidadMedida: input.unidadMedida,
        vinculoUnidad: input.vinculoUnidad,
        requiereKm: input.requiereKm,
        aplicaModalidad: input.aplicaModalidad,
        esTercerizable: input.esTercerizable,
        descripcion: input.descripcion ?? null,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
      include: SERVICIO_COUNTERS_INCLUDE,
    });

    return mapServicio(created);
  },

  async updateServicio(
    idServicio: string,
    input: UpdateServicioParsed,
    actorId: string | null,
  ): Promise<ServicioDto> {
    await ensureServicioExists(idServicio);
    await ensureServicioUniqueness(
      {
        ...(input.codigo !== undefined ? { codigo: input.codigo } : {}),
        ...(input.nombreServicio !== undefined ? { nombreServicio: input.nombreServicio } : {}),
      },
      idServicio,
    );

    const updated = await prisma.servicio.update({
      where: { idServicio, eliminadoEn: null },
      data: {
        ...(input.codigo !== undefined ? { codigo: input.codigo } : {}),
        ...(input.nombreServicio !== undefined ? { nombreServicio: input.nombreServicio } : {}),
        ...(input.categoria !== undefined ? { categoria: input.categoria } : {}),
        ...(input.unidadMedida !== undefined ? { unidadMedida: input.unidadMedida } : {}),
        ...(input.vinculoUnidad !== undefined ? { vinculoUnidad: input.vinculoUnidad } : {}),
        ...(input.requiereKm !== undefined ? { requiereKm: input.requiereKm } : {}),
        ...(input.aplicaModalidad !== undefined
          ? { aplicaModalidad: input.aplicaModalidad }
          : {}),
        ...(input.esTercerizable !== undefined ? { esTercerizable: input.esTercerizable } : {}),
        ...(input.descripcion !== undefined ? { descripcion: input.descripcion } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
      include: SERVICIO_COUNTERS_INCLUDE,
    });

    return mapServicio(updated);
  },

  async deleteServicio(idServicio: string, actorId: string | null): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id_servicio: string }>>`
        SELECT id_servicio
        FROM public.servicios
        WHERE id_servicio = ${idServicio}::uuid AND eliminado_en IS NULL
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new AppError(404, 'SERVICIO_NOT_FOUND', 'El servicio solicitado no existe.');
      }

      const [proveedoresCount, tarifariosCount, valItemsCount] = await Promise.all([
        tx.proveedorServicio.count({ where: { idServicio, eliminadoEn: null } }),
        tx.tarifarioServicio.count({ where: { idServicio, eliminadoEn: null } }),
        tx.valorizacionItem.count({ where: { idServicio, eliminadoEn: null } }),
      ]);

      if (proveedoresCount > 0 || tarifariosCount > 0 || valItemsCount > 0) {
        throw new AppError(
          409,
          'SERVICIO_IN_USE',
          'No se puede eliminar el servicio porque está vinculado a proveedores, tarifarios o valorizaciones. Desactívelo en su lugar.',
        );
      }

      await tx.servicio.update({
        where: { idServicio },
        data: buildSoftDeleteData(actorId, true),
      });
    });
  },

  // ==========================================================================
  // Tarifario de Servicios (Precios Comerciales)
  // ==========================================================================

  async checkTarifarioServicioDisponibilidad(params: {
    codigo: string;
    excludeId?: string;
  }): Promise<TarifarioDisponibilidadDto> {
    const dup = await prisma.tarifarioServicio.findFirst({
      where: {
        codigo: { equals: params.codigo, mode: 'insensitive' },
        ...(params.excludeId ? { idTarifaServicio: { not: params.excludeId } } : {}),
      },
      select: { idTarifaServicio: true },
    });
    return { codigoDisponible: dup === null };
  },

  async listTarifarioServicios(filters: {
    q?: string;
    modalidadServicio?: ModalidadServicio;
    modalidadOperativa?: ModalidadOperativa;
    moneda?: Moneda;
    activo?: boolean;
    limit: number;
    offset: number;
  }): Promise<TarifarioServicioDto[]> {
    const where: Prisma.TarifarioServicioWhereInput = {};
    if (filters.q) {
      const qEscaped = escapeLikeQuery(filters.q);
      where.OR = [
        { codigo: { contains: qEscaped, mode: 'insensitive' } },
        { tipoUnidad: { contains: qEscaped, mode: 'insensitive' } },
        { ciudadRuta: { contains: qEscaped, mode: 'insensitive' } },
        { observaciones: { contains: qEscaped, mode: 'insensitive' } },
        { servicio: { nombreServicio: { contains: qEscaped, mode: 'insensitive' } } },
      ];
    }
    if (filters.modalidadServicio) {
      where.modalidadServicio = filters.modalidadServicio;
    }
    if (filters.modalidadOperativa) {
      where.modalidadOperativa = filters.modalidadOperativa;
    }
    if (filters.moneda) {
      where.moneda = filters.moneda;
    }
    if (filters.activo !== undefined) {
      where.activo = filters.activo;
    }

    const rows = await prisma.tarifarioServicio.findMany({
      where,
      include: TARIFARIO_SERVICIO_INCLUDE,
      orderBy: [{ activo: 'desc' }, { codigo: 'asc' }],
      take: filters.limit,
      skip: filters.offset,
    });

    return rows.map(mapTarifarioServicio);
  },

  async createTarifarioServicio(
    input: CreateTarifarioServicioParsed,
    actorId: string | null,
  ): Promise<TarifarioServicioDto> {
    await ensureTarifarioServicioCodigoUnique(input.codigo);
    if (input.idServicio) {
      await ensureServicioExists(input.idServicio);
    }

    const vigenteDesde = parseIsoDateUtc(input.vigenteDesde);
    if (!vigenteDesde) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Fecha de inicio de vigencia inválida.');
    }
    const vigenteHasta = input.vigenteHasta ? parseIsoDateUtc(input.vigenteHasta) : null;

    const created = await prisma.tarifarioServicio.create({
      data: {
        codigo: input.codigo,
        idServicio: input.idServicio ?? null,
        tipoUnidad: input.tipoUnidad,
        modalidadServicio: input.modalidadServicio,
        modalidadOperativa: input.modalidadOperativa,
        unidadCobro: input.unidadCobro,
        ciudadRuta: input.ciudadRuta,
        kmIncluido: input.kmIncluido ?? null,
        moneda: input.moneda,
        tarifaBase: input.tarifaBase.toFixed(2),
        tarifaKmAdicional:
          input.tarifaKmAdicional !== undefined && input.tarifaKmAdicional !== null
            ? input.tarifaKmAdicional.toFixed(4)
            : null,
        vigenteDesde,
        vigenteHasta,
        observaciones: input.observaciones ?? null,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
      include: TARIFARIO_SERVICIO_INCLUDE,
    });

    return mapTarifarioServicio(created);
  },

  async updateTarifarioServicio(
    idTarifaServicio: string,
    input: UpdateTarifarioServicioParsed,
    actorId: string | null,
  ): Promise<TarifarioServicioDto> {
    const existing = await prisma.tarifarioServicio.findFirst({
      where: { idTarifaServicio },
      select: {
        idTarifaServicio: true,
        vigenteDesde: true,
        vigenteHasta: true,
      },
    });
    if (!existing) {
      throw new AppError(
        404,
        'TARIFARIO_SERVICIO_NOT_FOUND',
        'La tarifa de servicio solicitada no existe.',
      );
    }

    if (input.codigo !== undefined) {
      await ensureTarifarioServicioCodigoUnique(input.codigo, idTarifaServicio);
    }
    if (input.idServicio) {
      await ensureServicioExists(input.idServicio);
    }

    const nextVigenteDesde =
      input.vigenteDesde !== undefined
        ? (parseIsoDateUtc(input.vigenteDesde) ?? existing.vigenteDesde)
        : existing.vigenteDesde;

    const nextVigenteHasta =
      input.vigenteHasta !== undefined
        ? input.vigenteHasta
          ? parseIsoDateUtc(input.vigenteHasta)
          : null
        : existing.vigenteHasta;

    if (nextVigenteHasta && nextVigenteHasta < nextVigenteDesde) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'La fecha fin de vigencia no puede ser anterior a la fecha de inicio.',
        {
          vigenteHasta: ['La fecha fin de vigencia no puede ser anterior a la fecha de inicio.'],
        },
      );
    }

    const updated = await prisma.tarifarioServicio.update({
      where: { idTarifaServicio, eliminadoEn: null },
      data: {
        ...(input.codigo !== undefined ? { codigo: input.codigo } : {}),
        ...(input.idServicio !== undefined ? { idServicio: input.idServicio } : {}),
        ...(input.tipoUnidad !== undefined ? { tipoUnidad: input.tipoUnidad } : {}),
        ...(input.modalidadServicio !== undefined
          ? { modalidadServicio: input.modalidadServicio }
          : {}),
        ...(input.modalidadOperativa !== undefined
          ? { modalidadOperativa: input.modalidadOperativa }
          : {}),
        ...(input.unidadCobro !== undefined ? { unidadCobro: input.unidadCobro } : {}),
        ...(input.ciudadRuta !== undefined ? { ciudadRuta: input.ciudadRuta } : {}),
        ...(input.kmIncluido !== undefined ? { kmIncluido: input.kmIncluido } : {}),
        ...(input.moneda !== undefined ? { moneda: input.moneda } : {}),
        ...(input.tarifaBase !== undefined ? { tarifaBase: input.tarifaBase.toFixed(2) } : {}),
        ...(input.tarifaKmAdicional !== undefined
          ? {
              tarifaKmAdicional:
                input.tarifaKmAdicional !== null ? input.tarifaKmAdicional.toFixed(4) : null,
            }
          : {}),
        ...(input.vigenteDesde !== undefined ? { vigenteDesde: nextVigenteDesde } : {}),
        ...(input.vigenteHasta !== undefined ? { vigenteHasta: nextVigenteHasta } : {}),
        ...(input.observaciones !== undefined ? { observaciones: input.observaciones } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
      include: TARIFARIO_SERVICIO_INCLUDE,
    });

    return mapTarifarioServicio(updated);
  },

  async deleteTarifarioServicio(idTarifaServicio: string, actorId: string | null): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id_tarifa_servicio: string }>>`
        SELECT id_tarifa_servicio
        FROM public.tarifario_servicios
        WHERE id_tarifa_servicio = ${idTarifaServicio}::uuid AND eliminado_en IS NULL
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new AppError(
          404,
          'TARIFARIO_SERVICIO_NOT_FOUND',
          'La tarifa de servicio solicitada no existe.',
        );
      }

      const itemsCount = await tx.valorizacionItem.count({
        where: { idTarifaServicio, eliminadoEn: null },
      });
      if (itemsCount > 0) {
        throw new AppError(
          409,
          'TARIFARIO_SERVICIO_IN_USE',
          'No se puede eliminar la tarifa porque está referenciada en valorizaciones. Desactívela en su lugar.',
        );
      }

      await tx.tarifarioServicio.update({
        where: { idTarifaServicio },
        data: buildSoftDeleteData(actorId, true),
      });
    });
  },

  // ==========================================================================
  // Tarifario de Implementos y Correctivos
  // ==========================================================================

  async checkTarifarioCorrectivoDisponibilidad(params: {
    codigo: string;
    excludeId?: string;
  }): Promise<TarifarioDisponibilidadDto> {
    const dup = await prisma.tarifarioCorrectivo.findFirst({
      where: {
        codigo: { equals: params.codigo, mode: 'insensitive' },
        ...(params.excludeId ? { idTarifaCorrectivo: { not: params.excludeId } } : {}),
      },
      select: { idTarifaCorrectivo: true },
    });
    return { codigoDisponible: dup === null };
  },

  async listTarifarioCorrectivos(filters: {
    q?: string;
    categoria?: CategoriaCorrectivo;
    monedaCosto?: Moneda;
    activo?: boolean;
    limit: number;
    offset: number;
  }): Promise<TarifarioCorrectivoDto[]> {
    const where: Prisma.TarifarioCorrectivoWhereInput = {};
    if (filters.q) {
      const qEscaped = escapeLikeQuery(filters.q);
      where.OR = [
        { codigo: { contains: qEscaped, mode: 'insensitive' } },
        { descripcion: { contains: qEscaped, mode: 'insensitive' } },
        { observaciones: { contains: qEscaped, mode: 'insensitive' } },
      ];
    }
    if (filters.categoria) {
      where.categoria = filters.categoria;
    }
    if (filters.monedaCosto) {
      where.monedaCosto = filters.monedaCosto;
    }
    if (filters.activo !== undefined) {
      where.activo = filters.activo;
    }

    const rows = await prisma.tarifarioCorrectivo.findMany({
      where,
      orderBy: [{ activo: 'desc' }, { categoria: 'asc' }, { codigo: 'asc' }],
      take: filters.limit,
      skip: filters.offset,
    });

    return rows.map(mapTarifarioCorrectivo);
  },

  async createTarifarioCorrectivo(
    input: CreateTarifarioCorrectivoParsed,
    actorId: string | null,
  ): Promise<TarifarioCorrectivoDto> {
    await ensureTarifarioCorrectivoCodigoUnique(input.codigo);

    const created = await prisma.tarifarioCorrectivo.create({
      data: {
        codigo: input.codigo,
        categoria: input.categoria,
        descripcion: input.descripcion,
        monedaCosto: input.monedaCosto,
        costoReferencial: input.costoReferencial.toFixed(2),
        margenMarkupPct: input.margenMarkupPct.toFixed(2),
        observaciones: input.observaciones ?? null,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
    });

    return mapTarifarioCorrectivo(created);
  },

  async updateTarifarioCorrectivo(
    idTarifaCorrectivo: string,
    input: UpdateTarifarioCorrectivoParsed,
    actorId: string | null,
  ): Promise<TarifarioCorrectivoDto> {
    const existing = await prisma.tarifarioCorrectivo.findFirst({
      where: { idTarifaCorrectivo },
      select: { idTarifaCorrectivo: true },
    });
    if (!existing) {
      throw new AppError(
        404,
        'TARIFARIO_CORRECTIVO_NOT_FOUND',
        'El ítem de tarifario correctivo solicitado no existe.',
      );
    }

    if (input.codigo !== undefined) {
      await ensureTarifarioCorrectivoCodigoUnique(input.codigo, idTarifaCorrectivo);
    }

    const updated = await prisma.tarifarioCorrectivo.update({
      where: { idTarifaCorrectivo, eliminadoEn: null },
      data: {
        ...(input.codigo !== undefined ? { codigo: input.codigo } : {}),
        ...(input.categoria !== undefined ? { categoria: input.categoria } : {}),
        ...(input.descripcion !== undefined ? { descripcion: input.descripcion } : {}),
        ...(input.monedaCosto !== undefined ? { monedaCosto: input.monedaCosto } : {}),
        ...(input.costoReferencial !== undefined
          ? { costoReferencial: input.costoReferencial.toFixed(2) }
          : {}),
        ...(input.margenMarkupPct !== undefined
          ? { margenMarkupPct: input.margenMarkupPct.toFixed(2) }
          : {}),
        ...(input.observaciones !== undefined ? { observaciones: input.observaciones } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
    });

    return mapTarifarioCorrectivo(updated);
  },

  async deleteTarifarioCorrectivo(
    idTarifaCorrectivo: string,
    actorId: string | null,
  ): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id_tarifa_correctivo: string }>>`
        SELECT id_tarifa_correctivo
        FROM public.tarifario_correctivos
        WHERE id_tarifa_correctivo = ${idTarifaCorrectivo}::uuid AND eliminado_en IS NULL
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new AppError(
          404,
          'TARIFARIO_CORRECTIVO_NOT_FOUND',
          'El ítem de tarifario correctivo solicitado no existe.',
        );
      }

      await tx.tarifarioCorrectivo.update({
        where: { idTarifaCorrectivo },
        data: buildSoftDeleteData(actorId, true),
      });
    });
  },
};
