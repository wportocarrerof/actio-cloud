import {
  DOCUMENTO_ADJUNTO_MAX_BYTES,
  DOCUMENTO_ADJUNTO_MIME_TYPES,
  FOTO_UNIDAD_MAX_BYTES,
  FOTO_UNIDAD_MIME_TYPES,
  MAX_FOTOS_POR_UNIDAD,
  type CategoriaFotoUnidad,
  type CategoriaServicio,
  type Combustible,
  type EstadoUnidad,
  type ServicioDto,
  type TipoDocumentoUnidad,
  type UnidadDetalleDto,
  type UnidadDisponibilidadDto,
  type UnidadDocumentoDto,
  type UnidadDto,
  type UnidadFotoDto,
  type UnidadMedida,
  type VinculoUnidad,
} from '@actio/shared';
import type { Prisma } from '@prisma/client';
import type { CreateUnidadFotoMetaParsed, UpdateUnidadFotoParsed } from '../domain/archivos.js';
import { buildArchivoUrl } from '../domain/archivos.js';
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
import type { StorageAdapter } from '../lib/storage.js';
import {
  ARCHIVO_SUMMARY_SELECT,
  archivosService,
  serializeArchivo,
  type ArchivoSummaryRow,
} from './archivos.service.js';

async function softDeleteUnreferencedArchivosTx(
  tx: Prisma.TransactionClient,
  archivoIds: readonly string[],
  actorId: string | null,
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(archivoIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const [stillReferencedByFotos, stillReferencedByDocs] = await Promise.all([
    tx.unidadFoto.findMany({
      where: { idArchivo: { in: uniqueIds }, eliminadoEn: null },
      select: { idArchivo: true },
    }),
    tx.unidadDocumento.findMany({
      where: { idArchivo: { in: uniqueIds }, eliminadoEn: null },
      select: { idArchivo: true },
    }),
  ]);

  const referenced = new Set<string>([
    ...stillReferencedByFotos.map((r) => r.idArchivo),
    ...stillReferencedByDocs
      .map((r) => r.idArchivo)
      .filter((id): id is string => typeof id === 'string'),
  ]);

  const deletableIds = uniqueIds.filter((id) => !referenced.has(id));
  if (deletableIds.length === 0) return [];

  const archivos = await tx.archivo.findMany({
    where: { idArchivo: { in: deletableIds }, eliminadoEn: null },
    select: { idArchivo: true, storageKey: true },
  });
  if (archivos.length === 0) return [];

  await tx.archivo.updateMany({
    where: {
      idArchivo: { in: archivos.map((a) => a.idArchivo) },
      eliminadoEn: null,
    },
    data: buildSoftDeleteData(actorId, false),
  });

  return archivos.map((a) => a.storageKey);
}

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
  idArchivo: string | null;
  archivo: ArchivoSummaryRow | null;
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
    idArchivo: d.archivo ? d.idArchivo : null,
    archivo: d.archivo ? serializeArchivo(d.archivo) : null,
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

function mapFoto(f: {
  idFotoUnidad: string;
  idUnidad: string;
  idArchivo: string;
  categoria: CategoriaFotoUnidad;
  descripcion: string | null;
  fechaToma: Date | null;
  orden: number;
  esPortada: boolean;
  archivo: ArchivoSummaryRow;
  creadoEn: Date;
  actualizadoEn: Date;
}): UnidadFotoDto {
  return {
    idFotoUnidad: f.idFotoUnidad,
    idUnidad: f.idUnidad,
    idArchivo: f.idArchivo,
    categoria: f.categoria,
    descripcion: f.descripcion,
    fechaToma: formatDateOnlyIso(f.fechaToma),
    orden: f.orden,
    esPortada: f.esPortada,
    archivo: serializeArchivo(f.archivo),
    creadoEn: f.creadoEn.toISOString(),
    actualizadoEn: f.actualizadoEn.toISOString(),
  };
}

type UnidadFotoResumenRow = {
  esPortada: boolean;
  archivo: {
    idArchivo: string;
    sha256: string;
  };
};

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
  fotos: UnidadFotoResumenRow[];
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

  const portada = u.fotos.find((f) => f.esPortada) ?? u.fotos[0] ?? null;
  const fotoPortadaUrl = portada
    ? buildArchivoUrl(portada.archivo.idArchivo, portada.archivo.sha256)
    : null;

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
    totalFotos: u.fotos.length,
    fotoPortadaUrl,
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

const FOTO_ORDER_BY: Prisma.UnidadFotoOrderByWithRelationInput[] = [
  { esPortada: 'desc' },
  { orden: 'asc' },
  { creadoEn: 'desc' },
];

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
        fotos: {
          where: { eliminadoEn: null, archivo: { eliminadoEn: null } },
          orderBy: FOTO_ORDER_BY,
          select: {
            esPortada: true,
            archivo: {
              select: {
                idArchivo: true,
                sha256: true,
              },
            },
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
          include: {
            archivo: {
              select: ARCHIVO_SUMMARY_SELECT,
            },
          },
          orderBy: [
            { activo: 'desc' },
            { fechaVencimiento: 'asc' },
            { tipoDocumento: 'asc' },
          ],
        },
        fotos: {
          where: { eliminadoEn: null, archivo: { eliminadoEn: null } },
          include: {
            archivo: {
              select: ARCHIVO_SUMMARY_SELECT,
            },
          },
          orderBy: FOTO_ORDER_BY,
        },
      },
    });

    if (!unidad) {
      throw new AppError(404, 'UNIDAD_NOT_FOUND', 'La unidad solicitada no existe.');
    }

    const documentos = unidad.documentos.map(mapDocumento);
    const fotos = unidad.fotos.map(mapFoto);

    return {
      ...mapUnidad(unidad),
      documentos,
      fotos,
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

    return mapUnidad({ ...created, documentos: [], fotos: [] });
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
        fotos: {
          where: { eliminadoEn: null, archivo: { eliminadoEn: null } },
          orderBy: FOTO_ORDER_BY,
          select: {
            esPortada: true,
            archivo: {
              select: {
                idArchivo: true,
                sha256: true,
              },
            },
          },
        },
      },
    });

    return mapUnidad(updated);
  },

  async deleteUnidad(
    idUnidad: string,
    actorId: string | null,
    storage?: StorageAdapter,
  ): Promise<void> {
    const storageKeysToPurge = await rawPrisma.$transaction(async (tx) => {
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

      const activeFotos = await tx.unidadFoto.findMany({
        where: { idUnidad, eliminadoEn: null },
        select: { idArchivo: true },
      });

      let keysToPurge: string[] = [];
      if (activeFotos.length > 0) {
        const softDeleteMeta = buildSoftDeleteData(actorId, false);
        await tx.unidadFoto.updateMany({
          where: { idUnidad, eliminadoEn: null },
          data: {
            ...softDeleteMeta,
            esPortada: false,
          },
        });
        keysToPurge = await softDeleteUnreferencedArchivosTx(
          tx,
          activeFotos.map((f) => f.idArchivo),
          actorId,
        );
      }

      await tx.unidad.update({
        where: { idUnidad },
        data: buildSoftDeleteData(actorId, true),
      });

      return keysToPurge;
    });

    await archivosService.purgeStorageKeysBestEffort(storage, storageKeysToPurge);
  },

  // ============================================================================
  // Registro fotográfico de la Unidad
  // ============================================================================

  async listFotosUnidad(idUnidad: string): Promise<UnidadFotoDto[]> {
    await ensureUnidadExists(idUnidad);

    const rows = await prisma.unidadFoto.findMany({
      where: { idUnidad, archivo: { eliminadoEn: null } },
      include: {
        archivo: {
          select: ARCHIVO_SUMMARY_SELECT,
        },
      },
      orderBy: FOTO_ORDER_BY,
    });

    return rows.map(mapFoto);
  },

  async uploadFotoUnidad(
    idUnidad: string,
    file: { bytes: Buffer; fileName: string },
    meta: CreateUnidadFotoMetaParsed,
    actorId: string | null,
    storage: StorageAdapter,
  ): Promise<UnidadFotoDto> {
    await ensureUnidadExists(idUnidad);

    const stored = await archivosService.writeToStorage({
      bytes: file.bytes,
      fileName: file.fileName,
      namespace: `unidades/${idUnidad}/fotos`,
      allowedMimeTypes: FOTO_UNIDAD_MIME_TYPES,
      maxBytes: FOTO_UNIDAD_MAX_BYTES,
      label: 'fotografía de la unidad',
      actorId,
      storage,
    });

    try {
      const created = await rawPrisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id_unidad: string }>>`
          SELECT id_unidad
          FROM public.unidades
          WHERE id_unidad = ${idUnidad}::uuid AND eliminado_en IS NULL
          FOR UPDATE
        `;
        if (locked.length === 0) {
          throw new AppError(404, 'UNIDAD_NOT_FOUND', 'La unidad solicitada no existe.');
        }

        const activeCount = await tx.unidadFoto.count({
          where: { idUnidad, eliminadoEn: null },
        });
        if (activeCount >= MAX_FOTOS_POR_UNIDAD) {
          throw new AppError(
            409,
            'MAX_FOTOS_EXCEEDED',
            `La unidad ya alcanzó el límite máximo de ${MAX_FOTOS_POR_UNIDAD} fotografías activas.`,
          );
        }

        const shouldBePortada = meta.esPortada || activeCount === 0;
        if (shouldBePortada) {
          await tx.unidadFoto.updateMany({
            where: { idUnidad, esPortada: true, eliminadoEn: null },
            data: {
              esPortada: false,
              idActualizadoPor: actorId,
            },
          });
        }

        const maxOrdenAgg = await tx.unidadFoto.aggregate({
          where: { idUnidad, eliminadoEn: null },
          _max: { orden: true },
        });
        const nextOrden = (maxOrdenAgg._max.orden ?? -1) + 1;

        const archivo = await tx.archivo.create({
          data: {
            storageDriver: storage.driver,
            storageKey: stored.storageKey,
            nombreOriginal: stored.nombreOriginal,
            mimeType: stored.mimeType,
            tamanoBytes: stored.tamanoBytes,
            sha256: stored.sha256,
            idCreadoPor: actorId,
            idActualizadoPor: actorId,
          },
          select: ARCHIVO_SUMMARY_SELECT,
        });

        const foto = await tx.unidadFoto.create({
          data: {
            idUnidad,
            idArchivo: archivo.idArchivo,
            categoria: meta.categoria,
            descripcion: meta.descripcion ?? null,
            fechaToma: meta.fechaToma ? parseIsoDateUtc(meta.fechaToma) : null,
            orden: nextOrden,
            esPortada: shouldBePortada,
            idCreadoPor: actorId,
            idActualizadoPor: actorId,
          },
          include: {
            archivo: {
              select: ARCHIVO_SUMMARY_SELECT,
            },
          },
        });

        return foto;
      });

      return mapFoto(created);
    } catch (error) {
      await storage.deleteObject(stored.storageKey).catch(() => undefined);
      throw error;
    }
  },

  async updateFotoUnidad(
    idFotoUnidad: string,
    input: UpdateUnidadFotoParsed,
    actorId: string | null,
  ): Promise<UnidadFotoDto> {
    const updated = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.unidadFoto.findFirst({
        where: { idFotoUnidad, eliminadoEn: null },
        select: { idFotoUnidad: true, idUnidad: true, esPortada: true },
      });
      if (!existing) {
        throw new AppError(404, 'FOTO_UNIDAD_NOT_FOUND', 'La fotografía solicitada no existe.');
      }

      if (input.esPortada === true) {
        await tx.$queryRaw`
          SELECT id_unidad
          FROM public.unidades
          WHERE id_unidad = ${existing.idUnidad}::uuid AND eliminado_en IS NULL
          FOR UPDATE
        `;
        await tx.unidadFoto.updateMany({
          where: {
            idUnidad: existing.idUnidad,
            esPortada: true,
            eliminadoEn: null,
            NOT: { idFotoUnidad },
          },
          data: {
            esPortada: false,
            idActualizadoPor: actorId,
          },
        });
      }

      return tx.unidadFoto.update({
        where: { idFotoUnidad, eliminadoEn: null },
        data: {
          ...(input.categoria !== undefined ? { categoria: input.categoria } : {}),
          ...(input.descripcion !== undefined ? { descripcion: input.descripcion } : {}),
          ...(input.fechaToma !== undefined
            ? { fechaToma: input.fechaToma ? parseIsoDateUtc(input.fechaToma) : null }
            : {}),
          ...(input.orden !== undefined ? { orden: input.orden } : {}),
          ...(input.esPortada !== undefined ? { esPortada: input.esPortada } : {}),
          idActualizadoPor: actorId,
        },
        include: {
          archivo: {
            select: ARCHIVO_SUMMARY_SELECT,
          },
        },
      });
    });

    return mapFoto(updated);
  },

  async deleteFotoUnidad(
    idFotoUnidad: string,
    actorId: string | null,
    storage?: StorageAdapter,
  ): Promise<void> {
    const storageKeysToPurge = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.unidadFoto.findFirst({
        where: { idFotoUnidad, eliminadoEn: null },
        select: { idFotoUnidad: true, idUnidad: true, idArchivo: true, esPortada: true },
      });
      if (!existing) {
        throw new AppError(404, 'FOTO_UNIDAD_NOT_FOUND', 'La fotografía solicitada no existe.');
      }

      await tx.$queryRaw`
        SELECT id_unidad
        FROM public.unidades
        WHERE id_unidad = ${existing.idUnidad}::uuid AND eliminado_en IS NULL
        FOR UPDATE
      `;

      const softDeleteMeta = buildSoftDeleteData(actorId, false);
      await tx.unidadFoto.update({
        where: { idFotoUnidad },
        data: {
          ...softDeleteMeta,
          esPortada: false,
        },
      });

      const keysToPurge = await softDeleteUnreferencedArchivosTx(
        tx,
        [existing.idArchivo],
        actorId,
      );

      // Si se eliminó la foto de portada, promover automáticamente la siguiente foto activa
      if (existing.esPortada) {
        const nextFoto = await tx.unidadFoto.findFirst({
          where: { idUnidad: existing.idUnidad, eliminadoEn: null },
          orderBy: [{ orden: 'asc' }, { creadoEn: 'desc' }],
          select: { idFotoUnidad: true },
        });
        if (nextFoto) {
          await tx.unidadFoto.update({
            where: { idFotoUnidad: nextFoto.idFotoUnidad },
            data: {
              esPortada: true,
              idActualizadoPor: actorId,
            },
          });
        }
      }

      return keysToPurge;
    });

    await archivosService.purgeStorageKeysBestEffort(storage, storageKeysToPurge);
  },

  // ============================================================================
  // Documentos vehiculares y adjunto PDF/imagen
  // ============================================================================

  async listDocumentosUnidad(idUnidad: string): Promise<UnidadDocumentoDto[]> {
    await ensureUnidadExists(idUnidad);

    const rows = await prisma.unidadDocumento.findMany({
      where: { idUnidad },
      include: {
        archivo: {
          select: ARCHIVO_SUMMARY_SELECT,
        },
      },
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
      include: {
        archivo: {
          select: ARCHIVO_SUMMARY_SELECT,
        },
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
      include: {
        archivo: {
          select: ARCHIVO_SUMMARY_SELECT,
        },
      },
    });

    return mapDocumento(updated);
  },

  async uploadArchivoDocumentoUnidad(
    idDocumentoUnidad: string,
    file: { bytes: Buffer; fileName: string },
    actorId: string | null,
    storage: StorageAdapter,
  ): Promise<UnidadDocumentoDto> {
    const existing = await prisma.unidadDocumento.findFirst({
      where: { idDocumentoUnidad },
      select: { idDocumentoUnidad: true, idUnidad: true, idArchivo: true },
    });
    if (!existing) {
      throw new AppError(404, 'DOCUMENTO_UNIDAD_NOT_FOUND', 'El documento vehicular no existe.');
    }

    const stored = await archivosService.writeToStorage({
      bytes: file.bytes,
      fileName: file.fileName,
      namespace: `unidades/${existing.idUnidad}/documentos`,
      allowedMimeTypes: DOCUMENTO_ADJUNTO_MIME_TYPES,
      maxBytes: DOCUMENTO_ADJUNTO_MAX_BYTES,
      label: 'documento vehicular',
      actorId,
      storage,
    });

    try {
      const { doc, keysToPurge } = await rawPrisma.$transaction(async (tx) => {
        const currentDoc = await tx.unidadDocumento.findFirst({
          where: { idDocumentoUnidad, eliminadoEn: null },
          select: { idDocumentoUnidad: true, idArchivo: true },
        });
        if (!currentDoc) {
          throw new AppError(404, 'DOCUMENTO_UNIDAD_NOT_FOUND', 'El documento vehicular no existe.');
        }

        const archivo = await tx.archivo.create({
          data: {
            storageDriver: storage.driver,
            storageKey: stored.storageKey,
            nombreOriginal: stored.nombreOriginal,
            mimeType: stored.mimeType,
            tamanoBytes: stored.tamanoBytes,
            sha256: stored.sha256,
            idCreadoPor: actorId,
            idActualizadoPor: actorId,
          },
          select: ARCHIVO_SUMMARY_SELECT,
        });

        const updatedDoc = await tx.unidadDocumento.update({
          where: { idDocumentoUnidad },
          data: {
            idArchivo: archivo.idArchivo,
            idActualizadoPor: actorId,
          },
          include: {
            archivo: {
              select: ARCHIVO_SUMMARY_SELECT,
            },
          },
        });

        const replacedKeys = currentDoc.idArchivo
          ? await softDeleteUnreferencedArchivosTx(tx, [currentDoc.idArchivo], actorId)
          : [];

        return { doc: updatedDoc, keysToPurge: replacedKeys };
      });

      await archivosService.purgeStorageKeysBestEffort(storage, keysToPurge);
      return mapDocumento(doc);
    } catch (error) {
      await storage.deleteObject(stored.storageKey).catch(() => undefined);
      throw error;
    }
  },

  async deleteArchivoDocumentoUnidad(
    idDocumentoUnidad: string,
    actorId: string | null,
    storage?: StorageAdapter,
  ): Promise<UnidadDocumentoDto> {
    const { doc, keysToPurge } = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.unidadDocumento.findFirst({
        where: { idDocumentoUnidad, eliminadoEn: null },
        select: { idDocumentoUnidad: true, idArchivo: true },
      });
      if (!existing) {
        throw new AppError(404, 'DOCUMENTO_UNIDAD_NOT_FOUND', 'El documento vehicular no existe.');
      }

      const updatedDoc = await tx.unidadDocumento.update({
        where: { idDocumentoUnidad },
        data: {
          idArchivo: null,
          idActualizadoPor: actorId,
        },
        include: {
          archivo: {
            select: ARCHIVO_SUMMARY_SELECT,
          },
        },
      });

      const removedKeys = existing.idArchivo
        ? await softDeleteUnreferencedArchivosTx(tx, [existing.idArchivo], actorId)
        : [];

      return { doc: updatedDoc, keysToPurge: removedKeys };
    });

    await archivosService.purgeStorageKeysBestEffort(storage, keysToPurge);
    return mapDocumento(doc);
  },

  async deleteDocumentoUnidad(
    idDocumentoUnidad: string,
    actorId: string | null,
    storage?: StorageAdapter,
  ): Promise<void> {
    const keysToPurge = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.unidadDocumento.findFirst({
        where: { idDocumentoUnidad, eliminadoEn: null },
        select: { idDocumentoUnidad: true, idArchivo: true },
      });
      if (!existing) {
        throw new AppError(404, 'DOCUMENTO_UNIDAD_NOT_FOUND', 'El documento vehicular no existe.');
      }

      await tx.unidadDocumento.update({
        where: { idDocumentoUnidad },
        data: buildSoftDeleteData(actorId, true),
      });

      if (existing.idArchivo) {
        return softDeleteUnreferencedArchivosTx(tx, [existing.idArchivo], actorId);
      }
      return [];
    });

    await archivosService.purgeStorageKeysBestEffort(storage, keysToPurge);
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
