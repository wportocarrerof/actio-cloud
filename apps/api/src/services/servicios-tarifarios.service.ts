import {
  servicioUsaCamposFlota,
  type CategoriaServicio,
  type ModalidadOperativa,
  type ModalidadServicio,
  type Moneda,
  type ServicioDisponibilidadDto,
  type ServicioDto,
  type TarifarioDisponibilidadDto,
  type TarifarioServicioDto,
  type UnidadMedida,
  type VinculoUnidad,
} from '@actio/shared';
import type { Prisma } from '@prisma/client';
import {
  calcularEstadoVigenciaTarifa,
  formatDateOnlyIso,
  parseIsoDateUtc,
  type CreateServicioParsed,
  type CreateTarifarioServicioParsed,
  type UpdateServicioParsed,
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
      categoria: true,
      unidadMedida: true,
      vinculoUnidad: true,
      requiereKm: true,
      aplicaModalidad: true,
    },
  },
  proveedor: {
    select: {
      idProveedor: true,
      nomProveedor: true,
      docProveedor: true,
      activo: true,
    },
  },
} as const;

function todayUtcDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function mapTarifarioServicio(row: {
  idTarifaServicio: string;
  codigo: string;
  idServicio: string;
  servicio: {
    idServicio: string;
    codigo: string;
    nombreServicio: string;
    categoria: CategoriaServicio;
    unidadMedida: UnidadMedida;
    vinculoUnidad: VinculoUnidad;
    requiereKm: boolean;
    aplicaModalidad: boolean;
  };
  idProveedor: string | null;
  proveedor: {
    idProveedor: string;
    nomProveedor: string;
    docProveedor: string;
    activo: boolean;
  } | null;
  descripcion: string;
  unidadCobro: TarifarioServicioDto['unidadCobro'];
  moneda: Moneda;
  tarifaBase: Prisma.Decimal;
  monedaCosto: Moneda | null;
  costoReferencial: Prisma.Decimal | null;
  margenMarkupPct: Prisma.Decimal | null;
  tipoUnidad: string | null;
  modalidadServicio: ModalidadServicio | null;
  modalidadOperativa: ModalidadOperativa | null;
  ciudadRuta: string | null;
  kmIncluido: number | null;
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
    idProveedor: row.idProveedor,
    proveedor: row.proveedor,
    descripcion: row.descripcion,
    unidadCobro: row.unidadCobro,
    moneda: row.moneda,
    tarifaBase: row.tarifaBase.toFixed(2),
    monedaCosto: row.monedaCosto,
    costoReferencial: row.costoReferencial ? row.costoReferencial.toFixed(2) : null,
    margenMarkupPct: row.margenMarkupPct ? row.margenMarkupPct.toFixed(2) : null,
    tipoUnidad: row.tipoUnidad,
    modalidadServicio: row.modalidadServicio,
    modalidadOperativa: row.modalidadOperativa,
    ciudadRuta: row.ciudadRuta,
    kmIncluido: row.kmIncluido,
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

async function generateCodigoServicio(tx: Prisma.TransactionClient): Promise<string> {
  const prefix = 'SRV-';
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('servicios:SRV-'))`;

  const rows = await tx.$queryRaw<Array<{ max_seq: number | null }>>`
    SELECT MAX(
      CASE
        WHEN substring(codigo FROM char_length(${prefix}) + 1) ~ '^[0-9]+$'
        THEN substring(codigo FROM char_length(${prefix}) + 1)::integer
        ELSE 0
      END
    ) AS max_seq
    FROM public.servicios
    WHERE codigo LIKE ${prefix + '%'}
  `;

  const nextSeq = (rows[0]?.max_seq ?? 0) + 1;
  return `${prefix}${String(nextSeq).padStart(3, '0')}`;
}

async function generateCodigoTarifarioServicio(tx: Prisma.TransactionClient): Promise<string> {
  const prefix = 'TAR-';
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('tarifario_servicios:TAR-'))`;

  const rows = await tx.$queryRaw<Array<{ max_seq: number | null }>>`
    SELECT MAX(
      CASE
        WHEN substring(codigo FROM char_length(${prefix}) + 1) ~ '^[0-9]+$'
        THEN substring(codigo FROM char_length(${prefix}) + 1)::integer
        ELSE 0
      END
    ) AS max_seq
    FROM public.tarifario_servicios
    WHERE codigo LIKE ${prefix + '%'}
  `;

  const nextSeq = (rows[0]?.max_seq ?? 0) + 1;
  return `${prefix}${String(nextSeq).padStart(3, '0')}`;
}

async function getServicioOrThrow(idServicio: string) {
  const existing = await prisma.servicio.findFirst({
    where: { idServicio },
    select: {
      idServicio: true,
      categoria: true,
      vinculoUnidad: true,
      requiereKm: true,
      aplicaModalidad: true,
    },
  });
  if (!existing) {
    throw new AppError(404, 'SERVICIO_NOT_FOUND', 'El servicio especificado no existe.');
  }
  return existing;
}

async function ensureProveedorExistsOptional(idProveedor?: string | null): Promise<void> {
  if (!idProveedor) return;
  const existing = await prisma.proveedor.findFirst({
    where: { idProveedor },
    select: { idProveedor: true },
  });
  if (!existing) {
    throw new AppError(404, 'PROVEEDOR_NOT_FOUND', 'El proveedor seleccionado no existe.');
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
      `Ya existe una tarifa de venta activa con el código ${codigo}.`,
      { codigo: ['Este código de tarifa ya está registrado.'] },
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
    const created = await rawPrisma.$transaction(async (tx) => {
      const codigo = input.codigo ?? (await generateCodigoServicio(tx));

      const dupCodigo = await tx.servicio.findFirst({
        where: { codigo: { equals: codigo, mode: 'insensitive' }, eliminadoEn: null },
        select: { idServicio: true },
      });
      if (dupCodigo) {
        throw new AppError(
          409,
          'DUPLICATE_SERVICIO_CODIGO',
          `Ya existe un servicio activo con el código ${codigo}.`,
          { codigo: ['Este código de servicio ya está en uso.'] },
        );
      }

      const dupNombre = await tx.servicio.findFirst({
        where: {
          nombreServicio: { equals: input.nombreServicio, mode: 'insensitive' },
          eliminadoEn: null,
        },
        select: { idServicio: true },
      });
      if (dupNombre) {
        throw new AppError(
          409,
          'DUPLICATE_SERVICIO_NOMBRE',
          `Ya existe un servicio activo con el nombre "${input.nombreServicio}".`,
          { nombreServicio: ['Ya existe otro servicio con este nombre.'] },
        );
      }

      return tx.servicio.create({
        data: {
          codigo,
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
    });

    return mapServicio(created);
  },

  async updateServicio(
    idServicio: string,
    input: UpdateServicioParsed,
    actorId: string | null,
  ): Promise<ServicioDto> {
    await getServicioOrThrow(idServicio);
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

      const [proveedoresCount, tarifariosCount, cotItemsCount, valItemsCount] = await Promise.all([
        tx.proveedorServicio.count({ where: { idServicio, eliminadoEn: null } }),
        tx.tarifarioServicio.count({ where: { idServicio, eliminadoEn: null } }),
        tx.cotizacionItem.count({ where: { idServicio, eliminadoEn: null } }),
        tx.valorizacionItem.count({ where: { idServicio, eliminadoEn: null } }),
      ]);

      if (
        proveedoresCount > 0 ||
        tarifariosCount > 0 ||
        cotItemsCount > 0 ||
        valItemsCount > 0
      ) {
        throw new AppError(
          409,
          'SERVICIO_IN_USE',
          'No se puede eliminar el servicio porque está vinculado a proveedores, tarifarios, cotizaciones o valorizaciones. Desactívelo en su lugar.',
        );
      }

      await tx.servicio.update({
        where: { idServicio },
        data: buildSoftDeleteData(actorId, true),
      });
    });
  },

  // ==========================================================================
  // Tarifario Único de Venta (tarifario_servicios)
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
    categoria?: CategoriaServicio;
    idServicio?: string;
    idProveedor?: string;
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
        { descripcion: { contains: qEscaped, mode: 'insensitive' } },
        { tipoUnidad: { contains: qEscaped, mode: 'insensitive' } },
        { ciudadRuta: { contains: qEscaped, mode: 'insensitive' } },
        { observaciones: { contains: qEscaped, mode: 'insensitive' } },
        { servicio: { nombreServicio: { contains: qEscaped, mode: 'insensitive' } } },
        { servicio: { codigo: { contains: qEscaped, mode: 'insensitive' } } },
        { proveedor: { nomProveedor: { contains: qEscaped, mode: 'insensitive' } } },
      ];
    }
    if (filters.categoria) {
      where.servicio = { categoria: filters.categoria };
    }
    if (filters.idServicio) {
      where.idServicio = filters.idServicio;
    }
    if (filters.idProveedor) {
      where.idProveedor = filters.idProveedor === 'PROPIO' ? null : filters.idProveedor;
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
      orderBy: [
        { activo: 'desc' },
        { servicio: { nombreServicio: 'asc' } },
        { descripcion: 'asc' },
      ],
      take: filters.limit,
      skip: filters.offset,
    });

    return rows.map(mapTarifarioServicio);
  },

  async createTarifarioServicio(
    input: CreateTarifarioServicioParsed,
    actorId: string | null,
  ): Promise<TarifarioServicioDto> {
    const servicio = await getServicioOrThrow(input.idServicio);
    await ensureProveedorExistsOptional(input.idProveedor);

    const usaFlota = servicioUsaCamposFlota(servicio);

    const vigenteDesde = input.vigenteDesde ? parseIsoDateUtc(input.vigenteDesde) : todayUtcDate();
    if (!vigenteDesde) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Fecha de inicio de vigencia inválida.');
    }
    const vigenteHasta = input.vigenteHasta ? parseIsoDateUtc(input.vigenteHasta) : null;
    if (vigenteHasta && vigenteHasta < vigenteDesde) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'La fecha fin de vigencia no puede ser anterior a la fecha de inicio.',
      );
    }

    const hasCosto = input.costoReferencial !== undefined && input.costoReferencial !== null;
    const resolvedMonedaCosto = hasCosto ? (input.monedaCosto ?? input.moneda) : null;

    const created = await rawPrisma.$transaction(async (tx) => {
      const codigo = input.codigo ?? (await generateCodigoTarifarioServicio(tx));

      const dup = await tx.tarifarioServicio.findFirst({
        where: { codigo: { equals: codigo, mode: 'insensitive' }, eliminadoEn: null },
        select: { idTarifaServicio: true },
      });
      if (dup) {
        throw new AppError(
          409,
          'DUPLICATE_TARIFARIO_SERVICIO',
          `Ya existe una tarifa activa con el código ${codigo}.`,
          { codigo: ['Este código de tarifa ya está registrado.'] },
        );
      }

      return tx.tarifarioServicio.create({
        data: {
          codigo,
          idServicio: input.idServicio,
          idProveedor: input.idProveedor ?? null,
          descripcion: input.descripcion,
          unidadCobro: input.unidadCobro,
          moneda: input.moneda,
          tarifaBase: input.tarifaBase.toFixed(2),
          monedaCosto: resolvedMonedaCosto,
          costoReferencial: hasCosto ? input.costoReferencial!.toFixed(2) : null,
          margenMarkupPct:
            input.margenMarkupPct !== undefined && input.margenMarkupPct !== null
              ? input.margenMarkupPct.toFixed(2)
              : null,
          tipoUnidad: usaFlota ? (input.tipoUnidad ?? null) : null,
          modalidadServicio: usaFlota ? (input.modalidadServicio ?? null) : null,
          modalidadOperativa: usaFlota ? (input.modalidadOperativa ?? null) : null,
          ciudadRuta: input.ciudadRuta ?? null,
          kmIncluido: usaFlota ? (input.kmIncluido ?? null) : null,
          tarifaKmAdicional:
            usaFlota && input.tarifaKmAdicional !== undefined && input.tarifaKmAdicional !== null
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
        idServicio: true,
        idProveedor: true,
        moneda: true,
        tipoUnidad: true,
        monedaCosto: true,
        costoReferencial: true,
        vigenteDesde: true,
        vigenteHasta: true,
      },
    });
    if (!existing) {
      throw new AppError(
        404,
        'TARIFARIO_SERVICIO_NOT_FOUND',
        'La tarifa solicitada no existe.',
      );
    }

    if (input.codigo !== undefined) {
      await ensureTarifarioServicioCodigoUnique(input.codigo, idTarifaServicio);
    }

    if (input.idProveedor !== undefined) {
      await ensureProveedorExistsOptional(input.idProveedor);
    }

    const nextIdServicio = input.idServicio ?? existing.idServicio;
    const servicio = await getServicioOrThrow(nextIdServicio);
    const usaFlota = servicioUsaCamposFlota(servicio);

    const nextMoneda = input.moneda ?? existing.moneda;
    const nextCostoRef =
      input.costoReferencial !== undefined
        ? input.costoReferencial !== null
          ? input.costoReferencial.toFixed(2)
          : null
        : existing.costoReferencial
          ? existing.costoReferencial.toFixed(2)
          : null;

    const nextMonedaCosto =
      nextCostoRef === null
        ? null
        : input.monedaCosto !== undefined
          ? (input.monedaCosto ?? nextMoneda)
          : (existing.monedaCosto ?? nextMoneda);

    const nextVigenteDesde =
      input.vigenteDesde !== undefined && input.vigenteDesde !== null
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
        ...(input.idProveedor !== undefined ? { idProveedor: input.idProveedor } : {}),
        ...(input.descripcion !== undefined ? { descripcion: input.descripcion } : {}),
        ...(input.unidadCobro !== undefined ? { unidadCobro: input.unidadCobro } : {}),
        ...(input.moneda !== undefined ? { moneda: input.moneda } : {}),
        ...(input.tarifaBase !== undefined ? { tarifaBase: input.tarifaBase.toFixed(2) } : {}),
        monedaCosto: nextMonedaCosto,
        ...(input.costoReferencial !== undefined
          ? {
              costoReferencial:
                input.costoReferencial !== null ? input.costoReferencial.toFixed(2) : null,
            }
          : {}),
        ...(input.margenMarkupPct !== undefined
          ? {
              margenMarkupPct:
                input.margenMarkupPct !== null ? input.margenMarkupPct.toFixed(2) : null,
            }
          : {}),
        ...(usaFlota
          ? {
              ...(input.tipoUnidad !== undefined ? { tipoUnidad: input.tipoUnidad } : {}),
              ...(input.modalidadServicio !== undefined
                ? { modalidadServicio: input.modalidadServicio }
                : {}),
              ...(input.modalidadOperativa !== undefined
                ? { modalidadOperativa: input.modalidadOperativa }
                : {}),
              ...(input.kmIncluido !== undefined ? { kmIncluido: input.kmIncluido } : {}),
              ...(input.tarifaKmAdicional !== undefined
                ? {
                    tarifaKmAdicional:
                      input.tarifaKmAdicional !== null ? input.tarifaKmAdicional.toFixed(4) : null,
                  }
                : {}),
            }
          : {
              tipoUnidad: null,
              modalidadServicio: null,
              modalidadOperativa: null,
              kmIncluido: null,
              tarifaKmAdicional: null,
            }),
        ...(input.ciudadRuta !== undefined ? { ciudadRuta: input.ciudadRuta } : {}),
        ...(input.vigenteDesde !== undefined && input.vigenteDesde !== null
          ? { vigenteDesde: nextVigenteDesde }
          : {}),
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
          'La tarifa de venta solicitada no existe.',
        );
      }

      const [valItemsCount, cotItemsCount] = await Promise.all([
        tx.valorizacionItem.count({ where: { idTarifaServicio, eliminadoEn: null } }),
        tx.cotizacionItem.count({ where: { idTarifaServicio, eliminadoEn: null } }),
      ]);
      if (valItemsCount > 0 || cotItemsCount > 0) {
        throw new AppError(
          409,
          'TARIFARIO_SERVICIO_IN_USE',
          'No se puede eliminar la tarifa porque está referenciada en cotizaciones o valorizaciones. Desactívela en su lugar.',
        );
      }

      await tx.tarifarioServicio.update({
        where: { idTarifaServicio },
        data: buildSoftDeleteData(actorId, true),
      });
    });
  },
};
