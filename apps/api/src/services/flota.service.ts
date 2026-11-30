import type {
  CategoriaServicio,
  Combustible,
  EstadoUnidad,
  ServicioDto,
  TipoDocumentoUnidad,
  UnidadDetalleDto,
  UnidadDisponibilidadDto,
  UnidadDocumentoDto,
  UnidadDto,
  UnidadMedida,
  VinculoUnidad,
} from '@actio/shared';
import type { Prisma } from '@prisma/client';
import {
  calcularMantenimientoPreventivo,
  calcularVigenciaDocumento,
  formatDateOnlyIso,
  parseIsoDateUtc,
  type CreateUnidadDocumentoParsed,
  type CreateUnidadParsed,
  type UpdateUnidadDocumentoParsed,
  type UpdateUnidadParsed,
} from '../domain/flota.js';
import { AppError } from '../lib/errors.js';
import { buildSoftDeleteData, escapeLikeQuery, prisma, rawPrisma } from '../lib/prisma.js';

export function mapServicio(s: {
  idServicio: string;
  codigo: string;
  nombreServicio: string;
  categoria: CategoriaServicio;
  unidadMedida: UnidadMedida;
  vinculoUnidad: VinculoUnidad;
  requiereKm: boolean;
  aplicaModalidad: boolean;
  esTercerizable: boolean;
  descripcion: string | null;
  activo: boolean;
  creadoEn?: Date;
  actualizadoEn?: Date;
  _count?: {
    proveedores?: number;
    tarifarios?: number;
  };
}): ServicioDto {
  return {
    idServicio: s.idServicio,
    codigo: s.codigo,
    nombreServicio: s.nombreServicio,
    categoria: s.categoria,
    unidadMedida: s.unidadMedida,
    vinculoUnidad: s.vinculoUnidad,
    requiereKm: s.requiereKm,
    aplicaModalidad: s.aplicaModalidad,
    esTercerizable: s.esTercerizable,
    descripcion: s.descripcion,
    activo: s.activo,
    ...(s._count !== undefined
      ? {
          totalProveedores: s._count.proveedores ?? 0,
          totalTarifas: s._count.tarifarios ?? 0,
        }
      : {}),
    ...(s.creadoEn ? { creadoEn: s.creadoEn.toISOString() } : {}),
    ...(s.actualizadoEn ? { actualizadoEn: s.actualizadoEn.toISOString() } : {}),
  };
}

function mapDocumento(d: {
  idDocumentoUnidad: string;
  idUnidad: string;
  tipoDocumento: TipoDocumentoUnidad;
  numeroDocumento: string | null;
  entidadEmisora: string | null;
  fechaEmision: Date | null;
  fechaVencimiento: Date | null;
  observaciones: string | null;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
}): UnidadDocumentoDto {
  const vigencia = calcularVigenciaDocumento(d.fechaVencimiento);
  return {
    idDocumentoUnidad: d.idDocumentoUnidad,
    idUnidad: d.idUnidad,
    tipoDocumento: d.tipoDocumento,
    numeroDocumento: d.numeroDocumento,
    entidadEmisora: d.entidadEmisora,
    fechaEmision: formatDateOnlyIso(d.fechaEmision),
    fechaVencimiento: formatDateOnlyIso(d.fechaVencimiento),
    observaciones: d.observaciones,
    activo: d.activo,
    estadoVigencia: vigencia.estadoVigencia,
    diasParaVencer: vigencia.diasParaVencer,
    creadoEn: d.creadoEn.toISOString(),
    actualizadoEn: d.actualizadoEn.toISOString(),
  };
}

function mapUnidad(u: {
  idUnidad: string;
  idProveedor: string | null;
  placa: string;
  marca: string;
  modelo: string;
  tipoUnidad: string;
  combustible: Combustible;
  color: string | null;
  anio: number | null;
  kilometraje: number;
  intervaloMantKm: number;
  estado: EstadoUnidad;
  fotosUrls: string[];
  activo: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
  proveedor: {
    idProveedor: string;
    nomProveedor: string;
    docProveedor: string;
    activo: boolean;
  } | null;
  documentos: Array<{ fechaVencimiento: Date | null; activo: boolean }>;
}): UnidadDto {
  const mant = calcularMantenimientoPreventivo(u.kilometraje, u.intervaloMantKm);

  let documentosPorVencer = 0;
  let documentosVencidos = 0;
  for (const doc of u.documentos) {
    if (!doc.activo) continue;
    const vigencia = calcularVigenciaDocumento(doc.fechaVencimiento);
    if (vigencia.estadoVigencia === 'POR_VENCER') {
      documentosPorVencer += 1;
    } else if (vigencia.estadoVigencia === 'VENCIDO') {
      documentosVencidos += 1;
    }
  }

  return {
    idUnidad: u.idUnidad,
    idProveedor: u.idProveedor,
    proveedor: u.proveedor,
    esPropia: u.idProveedor === null,
    placa: u.placa,
    marca: u.marca,
    modelo: u.modelo,
    tipoUnidad: u.tipoUnidad,
    combustible: u.combustible,
    color: u.color,
    anio: u.anio,
    kilometraje: u.kilometraje,
    intervaloMantKm: u.intervaloMantKm,
    kmProximoMantenimiento: mant.kmProximoMantenimiento,
    kmRestantesMantenimiento: mant.kmRestantesMantenimiento,
    alertaMantenimiento: mant.alertaMantenimiento,
    estado: u.estado,
    fotosUrls: u.fotosUrls,
    activo: u.activo,
    totalDocumentos: u.documentos.length,
    documentosPorVencer,
    documentosVencidos,
    creadoEn: u.creadoEn.toISOString(),
    actualizadoEn: u.actualizadoEn.toISOString(),
  };
}

async function ensureProveedorExists(idProveedor: string): Promise<void> {
  const proveedor = await prisma.proveedor.findFirst({
    where: { idProveedor },
    select: { idProveedor: true },
  });
  if (!proveedor) {
    throw new AppError(
      400,
      'PROVEEDOR_NOT_FOUND',
      'El proveedor seleccionado para la unidad no existe.',
    );
  }
}

async function ensureUnidadExists(idUnidad: string): Promise<void> {
  const unidad = await prisma.unidad.findFirst({
    where: { idUnidad },
    select: { idUnidad: true },
  });
  if (!unidad) {
    throw new AppError(404, 'UNIDAD_NOT_FOUND', 'La unidad solicitada no existe.');
  }
}

export const flotaService = {
  async checkPlacaDisponibilidad(params: {
    placa: string;
    excludeId?: string;
  }): Promise<UnidadDisponibilidadDto> {
    const existing = await prisma.unidad.findFirst({
      where: {
        placa: params.placa,
        ...(params.excludeId ? { NOT: { idUnidad: params.excludeId } } : {}),
      },
      select: { idUnidad: true },
    });

    return { placaDisponible: !existing };
  },

  async listUnidades(filters: {
    q?: string;
    origen?: 'all' | 'propia' | 'proveedor';
    idProveedor?: string;
    estado?: EstadoUnidad;
    combustible?: Combustible;
    activo?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<UnidadDto[]> {
    const where: Prisma.UnidadWhereInput = {};

    if (filters.activo !== undefined) {
      where.activo = filters.activo;
    }
    if (filters.estado) {
      where.estado = filters.estado;
    }
    if (filters.combustible) {
      where.combustible = filters.combustible;
    }
    if (filters.idProveedor) {
      where.idProveedor = filters.idProveedor;
    } else if (filters.origen === 'propia') {
      where.idProveedor = null;
    } else if (filters.origen === 'proveedor') {
      where.idProveedor = { not: null };
    }

    if (filters.q) {
      const escapedQ = escapeLikeQuery(filters.q);
      where.OR = [
        { placa: { contains: escapedQ, mode: 'insensitive' } },
        { marca: { contains: escapedQ, mode: 'insensitive' } },
        { modelo: { contains: escapedQ, mode: 'insensitive' } },
        { tipoUnidad: { contains: escapedQ, mode: 'insensitive' } },
        { proveedor: { nomProveedor: { contains: escapedQ, mode: 'insensitive' } } },
      ];
    }

    const rows = await prisma.unidad.findMany({
      where,
      include: {
        proveedor: {
          select: {
            idProveedor: true,
            nomProveedor: true,
            docProveedor: true,
            activo: true,
          },
        },
        documentos: {
          where: { eliminadoEn: null },
          select: {
            fechaVencimiento: true,
            activo: true,
          },
        },
      },
      orderBy: [{ activo: 'desc' }, { placa: 'asc' }],
      take: filters.limit ?? 50,
      skip: filters.offset ?? 0,
    });

    return rows.map(mapUnidad);
  },

  async getUnidadDetalle(idUnidad: string): Promise<UnidadDetalleDto> {
    const unidad = await prisma.unidad.findFirst({
      where: { idUnidad },
      include: {
        proveedor: {
          select: {
            idProveedor: true,
            nomProveedor: true,
            docProveedor: true,
            activo: true,
          },
        },
        documentos: {
          where: { eliminadoEn: null },
          orderBy: [
            { activo: 'desc' },
            { fechaVencimiento: 'asc' },
            { tipoDocumento: 'asc' },
          ],
        },
      },
    });

    if (!unidad) {
      throw new AppError(404, 'UNIDAD_NOT_FOUND', 'La unidad solicitada no existe.');
    }

    const documentos = unidad.documentos.map(mapDocumento);

    return {
      ...mapUnidad(unidad),
      documentos,
    };
  },

  async createUnidad(input: CreateUnidadParsed, actorId: string | null): Promise<UnidadDto> {
    if (input.idProveedor) {
      await ensureProveedorExists(input.idProveedor);
    }

    const dupPlaca = await prisma.unidad.findFirst({
      where: { placa: input.placa },
      select: { idUnidad: true },
    });
    if (dupPlaca) {
      throw new AppError(
        409,
        'DUPLICATE_PLACA',
        `Ya existe una unidad activa registrada con la placa "${input.placa}".`,
      );
    }

    const created = await prisma.unidad.create({
      data: {
        idProveedor: input.idProveedor ?? null,
        placa: input.placa,
        marca: input.marca,
        modelo: input.modelo,
        tipoUnidad: input.tipoUnidad,
        combustible: input.combustible,
        color: input.color ?? null,
        anio: input.anio ?? null,
        kilometraje: input.kilometraje,
        intervaloMantKm: input.intervaloMantKm,
        estado: input.estado,
        fotosUrls: input.fotosUrls,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
      include: {
        proveedor: {
          select: {
            idProveedor: true,
            nomProveedor: true,
            docProveedor: true,
            activo: true,
          },
        },
      },
    });

    return mapUnidad({ ...created, documentos: [] });
  },

  async updateUnidad(
    idUnidad: string,
    input: UpdateUnidadParsed,
    actorId: string | null,
  ): Promise<UnidadDto> {
    const existing = await prisma.unidad.findFirst({
      where: { idUnidad },
      select: { idUnidad: true, placa: true },
    });
    if (!existing) {
      throw new AppError(404, 'UNIDAD_NOT_FOUND', 'La unidad solicitada no existe.');
    }

    if (input.idProveedor) {
      await ensureProveedorExists(input.idProveedor);
    }

    if (input.placa && input.placa !== existing.placa) {
      const dupPlaca = await prisma.unidad.findFirst({
        where: { placa: input.placa, NOT: { idUnidad } },
        select: { idUnidad: true },
      });
      if (dupPlaca) {
        throw new AppError(
          409,
          'DUPLICATE_PLACA',
          `Ya existe una unidad activa registrada con la placa "${input.placa}".`,
        );
      }
    }

    const updated = await prisma.unidad.update({
      where: { idUnidad, eliminadoEn: null },
      data: {
        ...(input.idProveedor !== undefined ? { idProveedor: input.idProveedor } : {}),
        ...(input.placa !== undefined ? { placa: input.placa } : {}),
        ...(input.marca !== undefined ? { marca: input.marca } : {}),
        ...(input.modelo !== undefined ? { modelo: input.modelo } : {}),
        ...(input.tipoUnidad !== undefined ? { tipoUnidad: input.tipoUnidad } : {}),
        ...(input.combustible !== undefined ? { combustible: input.combustible } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.anio !== undefined ? { anio: input.anio } : {}),
        ...(input.kilometraje !== undefined ? { kilometraje: input.kilometraje } : {}),
        ...(input.intervaloMantKm !== undefined
          ? { intervaloMantKm: input.intervaloMantKm }
          : {}),
        ...(input.estado !== undefined ? { estado: input.estado } : {}),
        ...(input.fotosUrls !== undefined ? { fotosUrls: input.fotosUrls } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
      include: {
        proveedor: {
          select: {
            idProveedor: true,
            nomProveedor: true,
            docProveedor: true,
            activo: true,
          },
        },
        documentos: {
          where: { eliminadoEn: null },
          select: {
            fechaVencimiento: true,
            activo: true,
          },
        },
      },
    });

    return mapUnidad(updated);
  },

  async deleteUnidad(idUnidad: string, actorId: string | null): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id_unidad: string }>>`
        SELECT id_unidad
        FROM public.unidades
        WHERE id_unidad = ${idUnidad}::uuid AND eliminado_en IS NULL
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new AppError(404, 'UNIDAD_NOT_FOUND', 'La unidad solicitada no existe.');
      }

      const [itemsCount, docsCount] = await Promise.all([
        tx.valorizacionItem.count({ where: { idUnidad, eliminadoEn: null } }),
        tx.unidadDocumento.count({ where: { idUnidad, eliminadoEn: null } }),
      ]);

      if (itemsCount > 0) {
        throw new AppError(
          409,
          'UNIDAD_HAS_VALORIZACIONES',
          'No se puede eliminar la unidad porque tiene ítems de valorización registrados. Desactívela en su lugar.',
        );
      }

      if (docsCount > 0) {
        throw new AppError(
          409,
          'UNIDAD_HAS_DOCUMENTOS',
          'No se puede eliminar la unidad porque tiene documentos vehiculares registrados. Elimínelos primero o desactive la unidad.',
        );
      }

      await tx.unidad.update({
        where: { idUnidad },
        data: buildSoftDeleteData(actorId, true),
      });
    });
  },

  async listDocumentosUnidad(idUnidad: string): Promise<UnidadDocumentoDto[]> {
    await ensureUnidadExists(idUnidad);

    const rows = await prisma.unidadDocumento.findMany({
      where: { idUnidad },
      orderBy: [{ activo: 'desc' }, { fechaVencimiento: 'asc' }, { tipoDocumento: 'asc' }],
    });

    return rows.map(mapDocumento);
  },

  async createDocumentoUnidad(
    idUnidad: string,
    input: CreateUnidadDocumentoParsed,
    actorId: string | null,
  ): Promise<UnidadDocumentoDto> {
    await ensureUnidadExists(idUnidad);

    const created = await prisma.unidadDocumento.create({
      data: {
        idUnidad,
        tipoDocumento: input.tipoDocumento,
        numeroDocumento: input.numeroDocumento ?? null,
        entidadEmisora: input.entidadEmisora ?? null,
        fechaEmision: input.fechaEmision ? parseIsoDateUtc(input.fechaEmision) : null,
        fechaVencimiento: input.fechaVencimiento ? parseIsoDateUtc(input.fechaVencimiento) : null,
        observaciones: input.observaciones ?? null,
        activo: input.activo,
        idCreadoPor: actorId,
        idActualizadoPor: actorId,
      },
    });

    return mapDocumento(created);
  },

  async updateDocumentoUnidad(
    idDocumentoUnidad: string,
    input: UpdateUnidadDocumentoParsed,
    actorId: string | null,
  ): Promise<UnidadDocumentoDto> {
    const existing = await prisma.unidadDocumento.findFirst({
      where: { idDocumentoUnidad },
      select: {
        idDocumentoUnidad: true,
        fechaEmision: true,
        fechaVencimiento: true,
      },
    });
    if (!existing) {
      throw new AppError(404, 'DOCUMENTO_UNIDAD_NOT_FOUND', 'El documento vehicular no existe.');
    }

    const nextFechaEmision =
      input.fechaEmision !== undefined
        ? input.fechaEmision
          ? parseIsoDateUtc(input.fechaEmision)
          : null
        : existing.fechaEmision;

    const nextFechaVencimiento =
      input.fechaVencimiento !== undefined
        ? input.fechaVencimiento
          ? parseIsoDateUtc(input.fechaVencimiento)
          : null
        : existing.fechaVencimiento;

    if (nextFechaEmision && nextFechaVencimiento && nextFechaVencimiento < nextFechaEmision) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'La fecha de vencimiento no puede ser anterior a la fecha de emisión.',
        {
          fechaVencimiento: [
            'La fecha de vencimiento no puede ser anterior a la fecha de emisión.',
          ],
        },
      );
    }

    const updated = await prisma.unidadDocumento.update({
      where: { idDocumentoUnidad, eliminadoEn: null },
      data: {
        ...(input.tipoDocumento !== undefined ? { tipoDocumento: input.tipoDocumento } : {}),
        ...(input.numeroDocumento !== undefined
          ? { numeroDocumento: input.numeroDocumento }
          : {}),
        ...(input.entidadEmisora !== undefined ? { entidadEmisora: input.entidadEmisora } : {}),
        ...(input.fechaEmision !== undefined ? { fechaEmision: nextFechaEmision } : {}),
        ...(input.fechaVencimiento !== undefined
          ? { fechaVencimiento: nextFechaVencimiento }
          : {}),
        ...(input.observaciones !== undefined ? { observaciones: input.observaciones } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        idActualizadoPor: actorId,
      },
    });

    return mapDocumento(updated);
  },

  async deleteDocumentoUnidad(idDocumentoUnidad: string, actorId: string | null): Promise<void> {
    const existing = await prisma.unidadDocumento.findFirst({
      where: { idDocumentoUnidad },
      select: { idDocumentoUnidad: true },
    });
    if (!existing) {
      throw new AppError(404, 'DOCUMENTO_UNIDAD_NOT_FOUND', 'El documento vehicular no existe.');
    }

    await prisma.unidadDocumento.update({
      where: { idDocumentoUnidad, eliminadoEn: null },
      data: buildSoftDeleteData(actorId, true),
    });
  },

  async listServicios(filters: {
    q?: string;
    activo?: boolean;
    esTercerizable?: boolean;
    categoria?: CategoriaServicio;
  }): Promise<ServicioDto[]> {
    const where: Prisma.ServicioWhereInput = {};
    if (filters.q) {
      const qEscaped = escapeLikeQuery(filters.q);
      where.OR = [
        { codigo: { contains: qEscaped, mode: 'insensitive' } },
        { nombreServicio: { contains: qEscaped, mode: 'insensitive' } },
        { descripcion: { contains: qEscaped, mode: 'insensitive' } },
      ];
    }
    if (filters.activo !== undefined) {
      where.activo = filters.activo;
    }
    if (filters.esTercerizable !== undefined) {
      where.esTercerizable = filters.esTercerizable;
    }
    if (filters.categoria) {
      where.categoria = filters.categoria;
    }

    const rows = await prisma.servicio.findMany({
      where,
      include: {
        _count: {
          select: {
            proveedores: { where: { eliminadoEn: null } },
            tarifarios: { where: { eliminadoEn: null } },
          },
        },
      },
      orderBy: [{ categoria: 'asc' }, { nombreServicio: 'asc' }],
    });

    return rows.map(mapServicio);
  },
};
