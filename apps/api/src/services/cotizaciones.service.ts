import {
  modalidadServicioRequiereOperacion,
  modalidadServicioUsaOperacion,
  servicioUsaCamposFlota,
  type CanalOrigenCotizacion,
  type CotizacionDetalleDto,
  type CotizacionDisponibilidadDto,
  type CotizacionDto,
  type CotizacionItemDto,
  type EstadoCotizacion,
  type ModalidadOperativa,
  type ModalidadServicio,
  type Moneda,
  type UnidadCobroTarifa,
} from '@actio/shared';
import type { Prisma } from '@prisma/client';
import {
  calcularCostoProveedorItem,
  calcularSubtotalItemCotizacion,
  calcularTotalesCotizacion,
  esTransicionEstadoCotizacionValida,
  esVigenciaCotizacionVencida,
  formatDateOnlyIso,
  normalizeCodigoCotizacion,
  parseIsoDateUtc,
  type CambiarEstadoCotizacionParsed,
  type CreateCotizacionItemParsed,
  type CreateCotizacionParsed,
  type ListCotizacionesQueryParsed,
  type UpdateCotizacionItemParsed,
  type UpdateCotizacionParsed,
} from '../domain/cotizaciones.js';
import { IGV_PORCENTAJE, roundMoney } from '../domain/finanzas.js';
import { AppError } from '../lib/errors.js';
import { buildSoftDeleteData, escapeLikeQuery, prisma, rawPrisma } from '../lib/prisma.js';

const COTIZACION_ITEM_INCLUDE = {
  tarifaServicio: {
    select: {
      idTarifaServicio: true,
      codigo: true,
      descripcion: true,
      tipoUnidad: true,
      ciudadRuta: true,
    },
  },
  servicio: {
    select: {
      idServicio: true,
      codigo: true,
      nombreServicio: true,
    },
  },
  unidad: {
    select: {
      idUnidad: true,
      placa: true,
      marca: true,
      modelo: true,
      tipoUnidad: true,
    },
  },
  proveedorAsignado: {
    select: {
      idProveedor: true,
      nomProveedor: true,
      docProveedor: true,
    },
  },
} as const;

const COTIZACION_SUMMARY_INCLUDE = {
  cliente: {
    select: {
      idCliente: true,
      codigoPrefijo: true,
      razonSocial: true,
      rucDni: true,
    },
  },
  operacion: {
    select: {
      idOperacion: true,
      nombreOperacion: true,
      ciudadSede: true,
      requiereOc: true,
      requiereHes: true,
      requiereOs: true,
      requiereFirmaVal: true,
    },
  },
  contacto: {
    select: {
      idContacto: true,
      nombre: true,
      tipoContacto: true,
      telefono: true,
      email: true,
    },
  },
  _count: {
    select: {
      valorizaciones: { where: { eliminadoEn: null } },
    },
  },
} as const;

const COTIZACION_DETAIL_INCLUDE = {
  cliente: COTIZACION_SUMMARY_INCLUDE.cliente,
  operacion: COTIZACION_SUMMARY_INCLUDE.operacion,
  contacto: COTIZACION_SUMMARY_INCLUDE.contacto,
  items: {
    where: { eliminadoEn: null },
    include: COTIZACION_ITEM_INCLUDE,
    orderBy: [{ orden: 'asc' }, { creadoEn: 'asc' }],
  },
  _count: COTIZACION_SUMMARY_INCLUDE._count,
} satisfies Prisma.CotizacionInclude;

type CotizacionItemRow = {
  idCotizacionItem: string;
  idCotizacion: string;
  orden: number;
  idTarifaServicio: string | null;
  tarifaServicio: {
    idTarifaServicio: string;
    codigo: string;
    descripcion: string;
    tipoUnidad: string | null;
    ciudadRuta: string | null;
  } | null;
  idServicio: string | null;
  servicio: {
    idServicio: string;
    codigo: string;
    nombreServicio: string;
  } | null;
  idUnidad: string | null;
  unidad: {
    idUnidad: string;
    placa: string;
    marca: string;
    modelo: string;
    tipoUnidad: string;
  } | null;
  idProveedorAsignado: string | null;
  proveedorAsignado: {
    idProveedor: string;
    nomProveedor: string;
    docProveedor: string;
  } | null;
  tipoUnidad: string | null;
  descripcion: string;
  cantidadUnidades: number;
  cantidadPeriodos: Prisma.Decimal;
  unidadCobro: UnidadCobroTarifa;
  tarifaPactada: Prisma.Decimal;
  kmLibreIncluido: number | null;
  tarifaKmExcedente: Prisma.Decimal | null;
  tarifaProveedorPactada: Prisma.Decimal | null;
  rutaOSede: string | null;
  esOpcional: boolean;
  subtotalLinea: Prisma.Decimal;
  observaciones: string | null;
  creadoEn: Date;
  actualizadoEn: Date;
};

type CotizacionHeaderRow = {
  idCotizacion: string;
  codigoCotizacion: string;
  idCliente: string;
  cliente: {
    idCliente: string;
    codigoPrefijo: string;
    razonSocial: string;
    rucDni: string;
  };
  idOperacion: string | null;
  operacion: {
    idOperacion: string;
    nombreOperacion: string;
    ciudadSede: string;
    requiereOc: boolean;
    requiereHes: boolean;
    requiereOs: boolean;
    requiereFirmaVal: boolean;
  } | null;
  idContacto: string | null;
  contacto: {
    idContacto: string;
    nombre: string;
    tipoContacto: string;
    telefono: string | null;
    email: string | null;
  } | null;
  atencionNombre: string | null;
  canalOrigen: CanalOrigenCotizacion;
  modalidadServicio: ModalidadServicio;
  modalidadOperativa: ModalidadOperativa | null;
  moneda: Moneda;
  incluyeIgv: boolean;
  estado: EstadoCotizacion;
  fechaEmision: Date;
  fechaVigencia: Date | null;
  fechaAprobacion: Date | null;
  periodoServicio: string | null;
  condicionesPago: string | null;
  diasCredito: number | null;
  subtotalEstimado: Prisma.Decimal;
  igvEstimado: Prisma.Decimal;
  totalEstimado: Prisma.Decimal;
  motivoRechazo: string | null;
  observaciones: string | null;
  _count: {
    valorizaciones: number;
  };
  creadoEn: Date;
  actualizadoEn: Date;
};

function resolveModalidadOperativa(
  modalidadServicio: ModalidadServicio,
  modalidadOperativa: ModalidadOperativa | null | undefined,
): ModalidadOperativa | null {
  if (!modalidadServicioUsaOperacion(modalidadServicio)) {
    return null;
  }
  if (modalidadServicioRequiereOperacion(modalidadServicio) && !modalidadOperativa) {
    throw new AppError(
      400,
      'MODALIDAD_OPERATIVA_REQUIRED',
      'Seleccione la operación (Máquina Seca o Todo Costo) para Alquiler Regular.',
    );
  }
  return modalidadOperativa ?? null;
}

function mapCotizacionItem(row: CotizacionItemRow, incluyeIgv: boolean): CotizacionItemDto {
  const periodosNum = Number(row.cantidadPeriodos.toString());
  const tarifaProvNum = row.tarifaProveedorPactada
    ? Number(row.tarifaProveedorPactada.toString())
    : null;
  const subtotalNum = Number(row.subtotalLinea.toString());
  const ventaNetaNum = incluyeIgv ? roundMoney(subtotalNum / (1 + IGV_PORCENTAJE)) : subtotalNum;
  const costoProv = calcularCostoProveedorItem({
    cantidadUnidades: row.cantidadUnidades,
    cantidadPeriodos: periodosNum,
    tarifaProveedorPactada: tarifaProvNum,
  });
  const margenLinea = costoProv !== null ? roundMoney(ventaNetaNum - costoProv) : null;

  return {
    idCotizacionItem: row.idCotizacionItem,
    idCotizacion: row.idCotizacion,
    orden: row.orden,
    idTarifaServicio: row.idTarifaServicio,
    tarifaServicio: row.tarifaServicio,
    idServicio: row.idServicio,
    servicio: row.servicio,
    idUnidad: row.idUnidad,
    unidad: row.unidad,
    idProveedorAsignado: row.idProveedorAsignado,
    proveedorAsignado: row.proveedorAsignado,
    tipoUnidad: row.tipoUnidad,
    descripcion: row.descripcion,
    cantidadUnidades: row.cantidadUnidades,
    cantidadPeriodos: row.cantidadPeriodos.toFixed(2),
    unidadCobro: row.unidadCobro,
    tarifaPactada: row.tarifaPactada.toFixed(2),
    kmLibreIncluido: row.kmLibreIncluido,
    tarifaKmExcedente: row.tarifaKmExcedente ? row.tarifaKmExcedente.toFixed(4) : null,
    tarifaProveedorPactada: row.tarifaProveedorPactada
      ? row.tarifaProveedorPactada.toFixed(2)
      : null,
    rutaOSede: row.rutaOSede,
    esOpcional: row.esOpcional,
    subtotalLinea: row.subtotalLinea.toFixed(2),
    costoProveedorLinea: costoProv !== null ? costoProv.toFixed(2) : null,
    margenLinea: margenLinea !== null ? margenLinea.toFixed(2) : null,
    observaciones: row.observaciones,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

function mapCotizacionBase(
  row: CotizacionHeaderRow,
  stats: {
    totalItems: number;
    totalItemsOpcionales: number;
    totalUnidadesSolicitadas: number;
  },
): CotizacionDto {
  return {
    idCotizacion: row.idCotizacion,
    codigoCotizacion: row.codigoCotizacion,
    idCliente: row.idCliente,
    cliente: row.cliente,
    idOperacion: row.idOperacion,
    operacion: row.operacion,
    idContacto: row.idContacto,
    contacto: row.contacto,
    atencionNombre: row.atencionNombre,
    canalOrigen: row.canalOrigen,
    modalidadServicio: row.modalidadServicio,
    modalidadOperativa: row.modalidadOperativa,
    moneda: row.moneda,
    incluyeIgv: row.incluyeIgv,
    estado: row.estado,
    fechaEmision: formatDateOnlyIso(row.fechaEmision) ?? '',
    fechaVigencia: formatDateOnlyIso(row.fechaVigencia),
    fechaAprobacion: formatDateOnlyIso(row.fechaAprobacion),
    vigenciaVencida: esVigenciaCotizacionVencida(row.estado, row.fechaVigencia),
    periodoServicio: row.periodoServicio,
    condicionesPago: row.condicionesPago,
    diasCredito: row.diasCredito,
    subtotalEstimado: row.subtotalEstimado.toFixed(2),
    igvEstimado: row.igvEstimado.toFixed(2),
    totalEstimado: row.totalEstimado.toFixed(2),
    motivoRechazo: row.motivoRechazo,
    observaciones: row.observaciones,
    totalItems: stats.totalItems,
    totalItemsOpcionales: stats.totalItemsOpcionales,
    totalUnidadesSolicitadas: stats.totalUnidadesSolicitadas,
    totalValorizacionesVinculadas: row._count.valorizaciones,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

function mapCotizacionDetalle(
  row: CotizacionHeaderRow & { items: CotizacionItemRow[] },
): CotizacionDetalleDto {
  let totalItemsOpcionales = 0;
  let totalUnidadesSolicitadas = 0;
  for (const item of row.items) {
    if (item.esOpcional) {
      totalItemsOpcionales += 1;
    } else {
      totalUnidadesSolicitadas += item.cantidadUnidades;
    }
  }

  const base = mapCotizacionBase(row, {
    totalItems: row.items.length,
    totalItemsOpcionales,
    totalUnidadesSolicitadas,
  });
  const itemsDto = row.items.map((item) => mapCotizacionItem(item, row.incluyeIgv));
  const totales = calcularTotalesCotizacion({
    moneda: row.moneda,
    incluyeIgv: row.incluyeIgv,
    items: row.items.map((item) => ({
      cantidadUnidades: item.cantidadUnidades,
      cantidadPeriodos: Number(item.cantidadPeriodos.toString()),
      tarifaPactada: Number(item.tarifaPactada.toString()),
      tarifaProveedorPactada: item.tarifaProveedorPactada
        ? Number(item.tarifaProveedorPactada.toString())
        : null,
      esOpcional: item.esOpcional,
    })),
  });

  return {
    ...base,
    items: itemsDto,
    resumenInterno: {
      costoProveedorEstimado: totales.costoProveedorEstimado.toFixed(2),
      margenBrutoEstimado: totales.margenBrutoEstimado.toFixed(2),
      margenPorcentaje:
        totales.margenPorcentaje !== null ? totales.margenPorcentaje.toFixed(2) : null,
      itemsConProveedor: totales.itemsConProveedor,
    },
  };
}

async function generateCodigoCotizacion(
  tx: Prisma.TransactionClient,
  codigoPrefijo: string,
  fechaEmision: Date,
): Promise<string> {
  const year = fechaEmision.getUTCFullYear();
  const safePrefijo = codigoPrefijo
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  const prefix = `${year}-${safePrefijo || 'ACT'}-COT-`;

  // Serializa concurrentemente solo las cotizaciones del mismo año y prefijo
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`;

  const rows = await tx.$queryRaw<Array<{ max_seq: number | null }>>`
    SELECT MAX(
      CASE
        WHEN substring(codigo_cotizacion FROM char_length(${prefix}) + 1) ~ '^[0-9]+$'
        THEN substring(codigo_cotizacion FROM char_length(${prefix}) + 1)::integer
        ELSE 0
      END
    ) AS max_seq
    FROM public.cotizaciones
    WHERE codigo_cotizacion LIKE ${prefix + '%'}
  `;

  const nextSeq = (rows[0]?.max_seq ?? 0) + 1;
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

async function validateHeaderReferences(
  tx: Prisma.TransactionClient,
  params: {
    idCliente: string;
    idOperacion: string | null;
    idContacto: string | null;
  },
): Promise<{ codigoPrefijo: string }> {
  const cliente = await tx.cliente.findFirst({
    where: { idCliente: params.idCliente, eliminadoEn: null },
    select: { idCliente: true, codigoPrefijo: true },
  });
  if (!cliente) {
    throw new AppError(400, 'CLIENTE_NOT_FOUND', 'El cliente seleccionado no existe o fue eliminado.');
  }

  if (params.idOperacion) {
    const operacion = await tx.operacionCliente.findFirst({
      where: {
        idOperacion: params.idOperacion,
        idCliente: params.idCliente,
        eliminadoEn: null,
      },
      select: { idOperacion: true },
    });
    if (!operacion) {
      throw new AppError(
        400,
        'OPERACION_CLIENTE_MISMATCH',
        'La operación/sede seleccionada no pertenece al cliente indicado.',
      );
    }
  }

  if (params.idContacto) {
    const contacto = await tx.contactoCliente.findFirst({
      where: {
        idContacto: params.idContacto,
        idCliente: params.idCliente,
        eliminadoEn: null,
      },
      select: { idContacto: true },
    });
    if (!contacto) {
      throw new AppError(
        400,
        'CONTACTO_CLIENTE_MISMATCH',
        'El contacto seleccionado no pertenece al cliente indicado.',
      );
    }
  }

  return { codigoPrefijo: cliente.codigoPrefijo };
}

async function validateItemReferences(
  tx: Prisma.TransactionClient,
  params: {
    idTarifaServicio: string | null;
    idServicio: string | null;
    idUnidad: string | null;
    idProveedorAsignado: string | null;
  },
): Promise<{ resolvedIdServicio: string | null; permiteCamposVehiculo: boolean }> {
  let resolvedIdServicio = params.idServicio;

  if (params.idTarifaServicio) {
    const tarifa = await tx.tarifarioServicio.findFirst({
      where: { idTarifaServicio: params.idTarifaServicio, eliminadoEn: null },
      select: { idTarifaServicio: true, idServicio: true },
    });
    if (!tarifa) {
      throw new AppError(
        400,
        'TARIFA_SERVICIO_NOT_FOUND',
        'La tarifa referenciada no existe o fue eliminada.',
      );
    }
    if (resolvedIdServicio && resolvedIdServicio !== tarifa.idServicio) {
      throw new AppError(
        400,
        'TARIFA_SERVICIO_MISMATCH',
        'La tarifa seleccionada no corresponde al servicio elegido.',
      );
    }
    resolvedIdServicio = tarifa.idServicio;
  }

  let permiteCamposVehiculo = true;
  if (resolvedIdServicio) {
    const servicio = await tx.servicio.findFirst({
      where: { idServicio: resolvedIdServicio, eliminadoEn: null },
      select: {
        idServicio: true,
        categoria: true,
        vinculoUnidad: true,
        requiereKm: true,
        aplicaModalidad: true,
      },
    });
    if (!servicio) {
      throw new AppError(
        400,
        'SERVICIO_NOT_FOUND',
        'El servicio del catálogo seleccionado no existe o fue eliminado.',
      );
    }
    permiteCamposVehiculo = servicioUsaCamposFlota(servicio);
  }

  if (params.idUnidad && permiteCamposVehiculo) {
    const unidad = await tx.unidad.findFirst({
      where: { idUnidad: params.idUnidad, eliminadoEn: null },
      select: { idUnidad: true },
    });
    if (!unidad) {
      throw new AppError(
        400,
        'UNIDAD_NOT_FOUND',
        'La unidad vehicular (placa) seleccionada no existe o fue eliminada.',
      );
    }
  }

  if (params.idProveedorAsignado) {
    const proveedor = await tx.proveedor.findFirst({
      where: { idProveedor: params.idProveedorAsignado, eliminadoEn: null },
      select: { idProveedor: true },
    });
    if (!proveedor) {
      throw new AppError(
        400,
        'PROVEEDOR_NOT_FOUND',
        'El proveedor asignado no existe o fue eliminado.',
      );
    }
  }

  return { resolvedIdServicio, permiteCamposVehiculo };
}

async function recalculateCotizacionTotalsTx(
  tx: Prisma.TransactionClient,
  idCotizacion: string,
  moneda: Moneda,
  incluyeIgv: boolean,
  actorId: string | null,
): Promise<void> {
  const activeItems = await tx.cotizacionItem.findMany({
    where: { idCotizacion, eliminadoEn: null },
    select: {
      cantidadUnidades: true,
      cantidadPeriodos: true,
      tarifaPactada: true,
      tarifaProveedorPactada: true,
      esOpcional: true,
    },
  });

  const totales = calcularTotalesCotizacion({
    moneda,
    incluyeIgv,
    items: activeItems.map((i) => ({
      cantidadUnidades: i.cantidadUnidades,
      cantidadPeriodos: Number(i.cantidadPeriodos.toString()),
      tarifaPactada: Number(i.tarifaPactada.toString()),
      tarifaProveedorPactada: i.tarifaProveedorPactada
        ? Number(i.tarifaProveedorPactada.toString())
        : null,
      esOpcional: i.esOpcional,
    })),
  });

  await tx.cotizacion.update({
    where: { idCotizacion },
    data: {
      subtotalEstimado: totales.subtotalEstimado.toFixed(2),
      igvEstimado: totales.igvEstimado.toFixed(2),
      totalEstimado: totales.totalEstimado.toFixed(2),
      idActualizadoPor: actorId,
    },
  });
}

function assertCotizacionEditable(estado: EstadoCotizacion): void {
  if (estado === 'APROBADA') {
    throw new AppError(
      409,
      'COTIZACION_APROBADA_LOCKED',
      'Una cotización aprobada no puede modificarse. Duplíquela si necesita emitir una nueva versión.',
    );
  }
}

export const cotizacionesService = {
  async list(query: ListCotizacionesQueryParsed): Promise<CotizacionDto[]> {
    const escaped = query.q ? escapeLikeQuery(query.q) : undefined;
    const where: Prisma.CotizacionWhereInput = {
      ...(query.estado ? { estado: query.estado } : {}),
      ...(query.canalOrigen ? { canalOrigen: query.canalOrigen } : {}),
      ...(query.modalidadServicio ? { modalidadServicio: query.modalidadServicio } : {}),
      ...(query.modalidadOperativa ? { modalidadOperativa: query.modalidadOperativa } : {}),
      ...(query.moneda ? { moneda: query.moneda } : {}),
      ...(query.idCliente ? { idCliente: query.idCliente } : {}),
      ...(escaped
        ? {
            OR: [
              { codigoCotizacion: { contains: escaped, mode: 'insensitive' } },
              { periodoServicio: { contains: escaped, mode: 'insensitive' } },
              { atencionNombre: { contains: escaped, mode: 'insensitive' } },
              { cliente: { razonSocial: { contains: escaped, mode: 'insensitive' } } },
              { cliente: { codigoPrefijo: { contains: escaped, mode: 'insensitive' } } },
              { operacion: { nombreOperacion: { contains: escaped, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const rows = await prisma.cotizacion.findMany({
      where,
      include: COTIZACION_SUMMARY_INCLUDE,
      orderBy: [{ fechaEmision: 'desc' }, { creadoEn: 'desc' }],
      ...(query.limit !== undefined ? { take: query.limit } : {}),
      ...(query.offset !== undefined ? { skip: query.offset } : {}),
    });

    if (rows.length === 0) {
      return [];
    }

    const grouped = await prisma.cotizacionItem.groupBy({
      by: ['idCotizacion', 'esOpcional'],
      where: {
        idCotizacion: { in: rows.map((r) => r.idCotizacion) },
        eliminadoEn: null,
      },
      _count: { _all: true },
      _sum: { cantidadUnidades: true },
    });

    const statsById = new Map<
      string,
      { totalItems: number; totalItemsOpcionales: number; totalUnidadesSolicitadas: number }
    >();
    for (const g of grouped) {
      const current = statsById.get(g.idCotizacion) ?? {
        totalItems: 0,
        totalItemsOpcionales: 0,
        totalUnidadesSolicitadas: 0,
      };
      current.totalItems += g._count._all;
      if (g.esOpcional) {
        current.totalItemsOpcionales += g._count._all;
      } else {
        current.totalUnidadesSolicitadas += g._sum.cantidadUnidades ?? 0;
      }
      statsById.set(g.idCotizacion, current);
    }

    return rows.map((row) =>
      mapCotizacionBase(
        row,
        statsById.get(row.idCotizacion) ?? {
          totalItems: 0,
          totalItemsOpcionales: 0,
          totalUnidadesSolicitadas: 0,
        },
      ),
    );
  },

  async checkDisponibilidad(params: {
    codigoCotizacion: string;
    excludeId?: string;
  }): Promise<CotizacionDisponibilidadDto> {
    const normalized = normalizeCodigoCotizacion(params.codigoCotizacion);
    const existing = await prisma.cotizacion.findFirst({
      where: {
        codigoCotizacion: normalized,
        ...(params.excludeId ? { idCotizacion: { not: params.excludeId } } : {}),
      },
      select: { idCotizacion: true },
    });

    return {
      codigoCotizacion: {
        valor: normalized,
        disponible: existing === null,
      },
    };
  },

  async getById(idCotizacion: string): Promise<CotizacionDetalleDto> {
    const row = await prisma.cotizacion.findUnique({
      where: { idCotizacion },
      include: COTIZACION_DETAIL_INCLUDE,
    });

    if (!row) {
      throw new AppError(404, 'COTIZACION_NOT_FOUND', 'La cotización solicitada no existe.');
    }

    return mapCotizacionDetalle(row);
  },

  async create(
    input: CreateCotizacionParsed,
    actorId: string | null,
  ): Promise<CotizacionDetalleDto> {
    const fechaEmision = parseIsoDateUtc(input.fechaEmision);
    const fechaVigencia = input.fechaVigencia ? parseIsoDateUtc(input.fechaVigencia) : null;
    if (!fechaEmision) {
      throw new AppError(400, 'INVALID_DATE', 'Fecha de emisión inválida.');
    }

    const createdId = await rawPrisma.$transaction(async (tx) => {
      const { codigoPrefijo } = await validateHeaderReferences(tx, {
        idCliente: input.idCliente,
        idOperacion: input.idOperacion ?? null,
        idContacto: input.idContacto ?? null,
      });

      const modalidadOperativaResuelta = resolveModalidadOperativa(
        input.modalidadServicio,
        input.modalidadOperativa,
      );

      const itemsInput = input.items ?? [];
      const validatedRefs: Array<{ resolvedIdServicio: string | null; permiteCamposVehiculo: boolean }> =
        [];
      for (const item of itemsInput) {
        const ref = await validateItemReferences(tx, {
          idTarifaServicio: item.idTarifaServicio ?? null,
          idServicio: item.idServicio ?? null,
          idUnidad: item.idUnidad ?? null,
          idProveedorAsignado: item.idProveedorAsignado ?? null,
        });
        validatedRefs.push(ref);
      }

      const codigoCotizacion =
        input.codigoCotizacion ??
        (await generateCodigoCotizacion(tx, codigoPrefijo, fechaEmision));

      const preparedItems = itemsInput.map((item, idx) => {
        const ref = validatedRefs[idx]!;
        const subtotalLinea = calcularSubtotalItemCotizacion({
          cantidadUnidades: item.cantidadUnidades,
          cantidadPeriodos: item.cantidadPeriodos,
          tarifaPactada: item.tarifaPactada,
        });

        return {
          orden: item.orden ?? idx + 1,
          idTarifaServicio: item.idTarifaServicio ?? null,
          idServicio: ref.resolvedIdServicio,
          idUnidad: ref.permiteCamposVehiculo ? (item.idUnidad ?? null) : null,
          idProveedorAsignado: item.idProveedorAsignado ?? null,
          tipoUnidad: ref.permiteCamposVehiculo ? (item.tipoUnidad ?? null) : null,
          descripcion: item.descripcion,
          cantidadUnidades: item.cantidadUnidades,
          cantidadPeriodos: item.cantidadPeriodos.toFixed(2),
          unidadCobro: item.unidadCobro,
          tarifaPactada: item.tarifaPactada.toFixed(2),
          kmLibreIncluido: ref.permiteCamposVehiculo ? (item.kmLibreIncluido ?? null) : null,
          tarifaKmExcedente:
            ref.permiteCamposVehiculo &&
            item.tarifaKmExcedente !== undefined &&
            item.tarifaKmExcedente !== null
              ? item.tarifaKmExcedente.toFixed(4)
              : null,
          tarifaProveedorPactada:
            item.tarifaProveedorPactada !== undefined && item.tarifaProveedorPactada !== null
              ? item.tarifaProveedorPactada.toFixed(2)
              : null,
          rutaOSede: item.rutaOSede ?? null,
          esOpcional: item.esOpcional ?? false,
          subtotalLinea: subtotalLinea.toFixed(2),
          observaciones: item.observaciones ?? null,
          idCreadoPor: actorId,
          idActualizadoPor: actorId,
        };
      });

      const totales = calcularTotalesCotizacion({
        moneda: input.moneda,
        incluyeIgv: input.incluyeIgv,
        items: itemsInput.map((i) => ({
          cantidadUnidades: i.cantidadUnidades,
          cantidadPeriodos: i.cantidadPeriodos,
          tarifaPactada: i.tarifaPactada,
          tarifaProveedorPactada: i.tarifaProveedorPactada ?? null,
          esOpcional: i.esOpcional ?? false,
        })),
      });

      const created = await tx.cotizacion.create({
        data: {
          codigoCotizacion,
          idCliente: input.idCliente,
          idOperacion: input.idOperacion ?? null,
          idContacto: input.idContacto ?? null,
          atencionNombre: input.atencionNombre ?? null,
          canalOrigen: input.canalOrigen,
          modalidadServicio: input.modalidadServicio,
          modalidadOperativa: modalidadOperativaResuelta,
          moneda: input.moneda,
          incluyeIgv: input.incluyeIgv,
          estado: 'BORRADOR',
          fechaEmision,
          fechaVigencia,
          periodoServicio: input.periodoServicio ?? null,
          condicionesPago: input.condicionesPago ?? null,
          diasCredito: input.diasCredito ?? null,
          subtotalEstimado: totales.subtotalEstimado.toFixed(2),
          igvEstimado: totales.igvEstimado.toFixed(2),
          totalEstimado: totales.totalEstimado.toFixed(2),
          observaciones: input.observaciones ?? null,
          idCreadoPor: actorId,
          idActualizadoPor: actorId,
          ...(preparedItems.length > 0 ? { items: { create: preparedItems } } : {}),
        },
        select: { idCotizacion: true },
      });

      return created.idCotizacion;
    });

    return this.getById(createdId);
  },

  async update(
    idCotizacion: string,
    input: UpdateCotizacionParsed,
    actorId: string | null,
  ): Promise<CotizacionDetalleDto> {
    await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.cotizacion.findFirst({
        where: { idCotizacion, eliminadoEn: null },
      });

      if (!existing) {
        throw new AppError(404, 'COTIZACION_NOT_FOUND', 'La cotización solicitada no existe.');
      }

      assertCotizacionEditable(existing.estado);

      const nextClienteId = input.idCliente ?? existing.idCliente;
      const clienteChanged = nextClienteId !== existing.idCliente;
      const nextOperacionId =
        input.idOperacion !== undefined
          ? input.idOperacion
          : clienteChanged
            ? null
            : existing.idOperacion;
      const nextContactoId =
        input.idContacto !== undefined
          ? input.idContacto
          : clienteChanged
            ? null
            : existing.idContacto;

      await validateHeaderReferences(tx, {
        idCliente: nextClienteId,
        idOperacion: nextOperacionId,
        idContacto: nextContactoId,
      });

      const nextModalidadServicio = input.modalidadServicio ?? existing.modalidadServicio;
      const rawNextModalidadOperativa =
        input.modalidadOperativa !== undefined
          ? input.modalidadOperativa
          : existing.modalidadOperativa;
      const nextModalidadOperativa = resolveModalidadOperativa(
        nextModalidadServicio,
        rawNextModalidadOperativa,
      );

      const nextMoneda = input.moneda ?? existing.moneda;
      const nextIncluyeIgv = input.incluyeIgv ?? existing.incluyeIgv;

      const nextFechaEmision =
        input.fechaEmision !== undefined
          ? (parseIsoDateUtc(input.fechaEmision) ?? existing.fechaEmision)
          : existing.fechaEmision;
      const nextFechaVigencia =
        input.fechaVigencia !== undefined
          ? input.fechaVigencia
            ? parseIsoDateUtc(input.fechaVigencia)
            : null
          : existing.fechaVigencia;

      if (nextFechaVigencia && nextFechaVigencia < nextFechaEmision) {
        throw new AppError(
          400,
          'INVALID_VIGENCIA_RANGE',
          'La fecha de vigencia no puede ser anterior a la fecha de emisión.',
        );
      }

      await tx.cotizacion.update({
        where: { idCotizacion },
        data: {
          ...(input.codigoCotizacion !== undefined
            ? { codigoCotizacion: input.codigoCotizacion }
            : {}),
          idCliente: nextClienteId,
          idOperacion: nextOperacionId,
          idContacto: nextContactoId,
          ...(input.atencionNombre !== undefined ? { atencionNombre: input.atencionNombre } : {}),
          ...(input.canalOrigen !== undefined ? { canalOrigen: input.canalOrigen } : {}),
          modalidadServicio: nextModalidadServicio,
          modalidadOperativa: nextModalidadOperativa,
          moneda: nextMoneda,
          incluyeIgv: nextIncluyeIgv,
          fechaEmision: nextFechaEmision,
          fechaVigencia: nextFechaVigencia,
          ...(input.periodoServicio !== undefined ? { periodoServicio: input.periodoServicio } : {}),
          ...(input.condicionesPago !== undefined ? { condicionesPago: input.condicionesPago } : {}),
          ...(input.diasCredito !== undefined ? { diasCredito: input.diasCredito } : {}),
          ...(input.observaciones !== undefined ? { observaciones: input.observaciones } : {}),
          idActualizadoPor: actorId,
        },
      });

      if (nextIncluyeIgv !== existing.incluyeIgv || nextMoneda !== existing.moneda) {
        await recalculateCotizacionTotalsTx(tx, idCotizacion, nextMoneda, nextIncluyeIgv, actorId);
      }
    });

    return this.getById(idCotizacion);
  },

  async cambiarEstado(
    idCotizacion: string,
    input: CambiarEstadoCotizacionParsed,
    actorId: string | null,
  ): Promise<CotizacionDetalleDto> {
    await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.cotizacion.findFirst({
        where: { idCotizacion, eliminadoEn: null },
        include: {
          _count: {
            select: {
              items: { where: { eliminadoEn: null } },
            },
          },
        },
      });

      if (!existing) {
        throw new AppError(404, 'COTIZACION_NOT_FOUND', 'La cotización solicitada no existe.');
      }

      if (existing.estado === input.estado) {
        return;
      }

      if (!esTransicionEstadoCotizacionValida(existing.estado, input.estado)) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          `No es posible cambiar la cotización del estado ${existing.estado} a ${input.estado}.`,
        );
      }

      if (
        (input.estado === 'ENVIADA' || input.estado === 'APROBADA') &&
        existing._count.items === 0
      ) {
        throw new AppError(
          400,
          'COTIZACION_SIN_ITEMS',
          'Debe registrar al menos un ítem antes de enviar o aprobar la cotización.',
        );
      }

      let fechaAprobacion: Date | null = existing.fechaAprobacion;
      let motivoRechazo: string | null = existing.motivoRechazo;

      if (input.estado === 'APROBADA') {
        const parsedAprob = input.fechaAprobacion ? parseIsoDateUtc(input.fechaAprobacion) : null;
        const hoy = new Date();
        fechaAprobacion =
          parsedAprob ?? new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()));
        if (fechaAprobacion < existing.fechaEmision) {
          throw new AppError(
            400,
            'INVALID_APPROVAL_DATE',
            'La fecha de aprobación no puede ser anterior a la fecha de emisión.',
          );
        }
        motivoRechazo = null;
      } else if (input.estado === 'RECHAZADA') {
        motivoRechazo = input.motivoRechazo ?? null;
        fechaAprobacion = null;
      } else if (input.estado === 'BORRADOR') {
        motivoRechazo = null;
        fechaAprobacion = null;
      }

      await tx.cotizacion.update({
        where: { idCotizacion },
        data: {
          estado: input.estado,
          fechaAprobacion,
          motivoRechazo,
          idActualizadoPor: actorId,
        },
      });
    });

    return this.getById(idCotizacion);
  },

  async duplicar(idCotizacion: string, actorId: string | null): Promise<CotizacionDetalleDto> {
    const clonedId = await rawPrisma.$transaction(async (tx) => {
      const source = await tx.cotizacion.findFirst({
        where: { idCotizacion, eliminadoEn: null },
        include: {
          cliente: { select: { codigoPrefijo: true } },
          items: {
            where: { eliminadoEn: null },
            orderBy: [{ orden: 'asc' }, { creadoEn: 'asc' }],
          },
        },
      });

      if (!source) {
        throw new AppError(404, 'COTIZACION_NOT_FOUND', 'La cotización origen no existe.');
      }

      const hoy = new Date();
      const fechaEmision = new Date(
        Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()),
      );
      const fechaVigencia = new Date(
        Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + 15),
      );
      const nuevoCodigo = await generateCodigoCotizacion(
        tx,
        source.cliente.codigoPrefijo,
        fechaEmision,
      );

      const created = await tx.cotizacion.create({
        data: {
          codigoCotizacion: nuevoCodigo,
          idCliente: source.idCliente,
          idOperacion: source.idOperacion,
          idContacto: source.idContacto,
          atencionNombre: source.atencionNombre,
          canalOrigen: source.canalOrigen,
          modalidadServicio: source.modalidadServicio,
          modalidadOperativa: source.modalidadOperativa,
          moneda: source.moneda,
          incluyeIgv: source.incluyeIgv,
          estado: 'BORRADOR',
          fechaEmision,
          fechaVigencia,
          fechaAprobacion: null,
          periodoServicio: source.periodoServicio,
          condicionesPago: source.condicionesPago,
          diasCredito: source.diasCredito,
          subtotalEstimado: source.subtotalEstimado,
          igvEstimado: source.igvEstimado,
          totalEstimado: source.totalEstimado,
          observaciones: source.observaciones,
          idCreadoPor: actorId,
          idActualizadoPor: actorId,
          ...(source.items.length > 0
            ? {
                items: {
                  create: source.items.map((item) => ({
                    orden: item.orden,
                    idTarifaServicio: item.idTarifaServicio,
                    idServicio: item.idServicio,
                    idUnidad: item.idUnidad,
                    idProveedorAsignado: item.idProveedorAsignado,
                    tipoUnidad: item.tipoUnidad,
                    descripcion: item.descripcion,
                    cantidadUnidades: item.cantidadUnidades,
                    cantidadPeriodos: item.cantidadPeriodos,
                    unidadCobro: item.unidadCobro,
                    tarifaPactada: item.tarifaPactada,
                    kmLibreIncluido: item.kmLibreIncluido,
                    tarifaKmExcedente: item.tarifaKmExcedente,
                    tarifaProveedorPactada: item.tarifaProveedorPactada,
                    rutaOSede: item.rutaOSede,
                    esOpcional: item.esOpcional,
                    subtotalLinea: item.subtotalLinea,
                    observaciones: item.observaciones,
                    idCreadoPor: actorId,
                    idActualizadoPor: actorId,
                  })),
                },
              }
            : {}),
        },
        select: { idCotizacion: true },
      });

      return created.idCotizacion;
    });

    return this.getById(clonedId);
  },

  async remove(idCotizacion: string, actorId: string | null): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.cotizacion.findFirst({
        where: { idCotizacion, eliminadoEn: null },
        include: {
          _count: {
            select: {
              valorizaciones: { where: { eliminadoEn: null } },
            },
          },
        },
      });

      if (!existing) {
        throw new AppError(404, 'COTIZACION_NOT_FOUND', 'La cotización solicitada no existe.');
      }

      if (existing.estado === 'APROBADA') {
        throw new AppError(
          409,
          'COTIZACION_APROBADA_LOCKED',
          'No se puede eliminar una cotización aprobada porque respalda un acuerdo comercial.',
        );
      }

      if (existing._count.valorizaciones > 0) {
        throw new AppError(
          409,
          'COTIZACION_HAS_VALORIZACIONES',
          'No se puede eliminar la cotización porque tiene valorizaciones vinculadas.',
        );
      }

      const softDeletePayload = buildSoftDeleteData(actorId, false);

      await tx.cotizacionItem.updateMany({
        where: { idCotizacion, eliminadoEn: null },
        data: softDeletePayload,
      });

      await tx.cotizacion.update({
        where: { idCotizacion },
        data: softDeletePayload,
      });
    });
  },

  // ============================================================================
  // ÍTEMS DE COTIZACIÓN
  // ============================================================================

  async createItem(
    idCotizacion: string,
    input: CreateCotizacionItemParsed,
    actorId: string | null,
  ): Promise<CotizacionDetalleDto> {
    await rawPrisma.$transaction(async (tx) => {
      const cotizacion = await tx.cotizacion.findFirst({
        where: { idCotizacion, eliminadoEn: null },
        select: { idCotizacion: true, estado: true, moneda: true, incluyeIgv: true },
      });

      if (!cotizacion) {
        throw new AppError(404, 'COTIZACION_NOT_FOUND', 'La cotización solicitada no existe.');
      }

      assertCotizacionEditable(cotizacion.estado);

      const ref = await validateItemReferences(tx, {
        idTarifaServicio: input.idTarifaServicio ?? null,
        idServicio: input.idServicio ?? null,
        idUnidad: input.idUnidad ?? null,
        idProveedorAsignado: input.idProveedorAsignado ?? null,
      });

      let nextOrden = input.orden;
      if (nextOrden === undefined) {
        const lastItem = await tx.cotizacionItem.findFirst({
          where: { idCotizacion, eliminadoEn: null },
          orderBy: { orden: 'desc' },
          select: { orden: true },
        });
        nextOrden = (lastItem?.orden ?? 0) + 1;
      }

      const subtotalLinea = calcularSubtotalItemCotizacion({
        cantidadUnidades: input.cantidadUnidades,
        cantidadPeriodos: input.cantidadPeriodos,
        tarifaPactada: input.tarifaPactada,
      });

      await tx.cotizacionItem.create({
        data: {
          idCotizacion,
          orden: nextOrden,
          idTarifaServicio: input.idTarifaServicio ?? null,
          idServicio: ref.resolvedIdServicio,
          idUnidad: ref.permiteCamposVehiculo ? (input.idUnidad ?? null) : null,
          idProveedorAsignado: input.idProveedorAsignado ?? null,
          tipoUnidad: ref.permiteCamposVehiculo ? (input.tipoUnidad ?? null) : null,
          descripcion: input.descripcion,
          cantidadUnidades: input.cantidadUnidades,
          cantidadPeriodos: input.cantidadPeriodos.toFixed(2),
          unidadCobro: input.unidadCobro,
          tarifaPactada: input.tarifaPactada.toFixed(2),
          kmLibreIncluido: ref.permiteCamposVehiculo ? (input.kmLibreIncluido ?? null) : null,
          tarifaKmExcedente:
            ref.permiteCamposVehiculo &&
            input.tarifaKmExcedente !== undefined &&
            input.tarifaKmExcedente !== null
              ? input.tarifaKmExcedente.toFixed(4)
              : null,
          tarifaProveedorPactada:
            input.tarifaProveedorPactada !== undefined && input.tarifaProveedorPactada !== null
              ? input.tarifaProveedorPactada.toFixed(2)
              : null,
          rutaOSede: input.rutaOSede ?? null,
          esOpcional: input.esOpcional ?? false,
          subtotalLinea: subtotalLinea.toFixed(2),
          observaciones: input.observaciones ?? null,
          idCreadoPor: actorId,
          idActualizadoPor: actorId,
        },
      });

      await recalculateCotizacionTotalsTx(
        tx,
        idCotizacion,
        cotizacion.moneda,
        cotizacion.incluyeIgv,
        actorId,
      );
    });

    return this.getById(idCotizacion);
  },

  async updateItem(
    idCotizacionItem: string,
    input: UpdateCotizacionItemParsed,
    actorId: string | null,
  ): Promise<CotizacionDetalleDto> {
    const parentId = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.cotizacionItem.findFirst({
        where: { idCotizacionItem, eliminadoEn: null },
        include: {
          cotizacion: {
            select: {
              idCotizacion: true,
              estado: true,
              moneda: true,
              incluyeIgv: true,
              eliminadoEn: true,
            },
          },
        },
      });

      if (!existing || existing.cotizacion.eliminadoEn !== null) {
        throw new AppError(404, 'COTIZACION_ITEM_NOT_FOUND', 'El ítem de cotización no existe.');
      }

      assertCotizacionEditable(existing.cotizacion.estado);

      const ref = await validateItemReferences(tx, {
        idTarifaServicio:
          input.idTarifaServicio !== undefined ? input.idTarifaServicio : existing.idTarifaServicio,
        idServicio: input.idServicio !== undefined ? input.idServicio : existing.idServicio,
        idUnidad: input.idUnidad !== undefined ? input.idUnidad : existing.idUnidad,
        idProveedorAsignado:
          input.idProveedorAsignado !== undefined
            ? input.idProveedorAsignado
            : existing.idProveedorAsignado,
      });

      const nextCantidadUnidades = input.cantidadUnidades ?? existing.cantidadUnidades;
      const nextCantidadPeriodos =
        input.cantidadPeriodos ?? Number(existing.cantidadPeriodos.toString());
      const nextTarifaPactada = input.tarifaPactada ?? Number(existing.tarifaPactada.toString());

      const subtotalLinea = calcularSubtotalItemCotizacion({
        cantidadUnidades: nextCantidadUnidades,
        cantidadPeriodos: nextCantidadPeriodos,
        tarifaPactada: nextTarifaPactada,
      });

      await tx.cotizacionItem.update({
        where: { idCotizacionItem },
        data: {
          ...(input.orden !== undefined ? { orden: input.orden } : {}),
          ...(input.idTarifaServicio !== undefined
            ? { idTarifaServicio: input.idTarifaServicio }
            : {}),
          idServicio: ref.resolvedIdServicio,
          ...(ref.permiteCamposVehiculo
            ? {
                ...(input.idUnidad !== undefined ? { idUnidad: input.idUnidad } : {}),
                ...(input.tipoUnidad !== undefined ? { tipoUnidad: input.tipoUnidad } : {}),
                ...(input.kmLibreIncluido !== undefined
                  ? { kmLibreIncluido: input.kmLibreIncluido }
                  : {}),
                ...(input.tarifaKmExcedente !== undefined
                  ? {
                      tarifaKmExcedente:
                        input.tarifaKmExcedente !== null
                          ? input.tarifaKmExcedente.toFixed(4)
                          : null,
                    }
                  : {}),
              }
            : {
                idUnidad: null,
                tipoUnidad: null,
                kmLibreIncluido: null,
                tarifaKmExcedente: null,
              }),
          ...(input.idProveedorAsignado !== undefined
            ? { idProveedorAsignado: input.idProveedorAsignado }
            : {}),
          ...(input.descripcion !== undefined ? { descripcion: input.descripcion } : {}),
          cantidadUnidades: nextCantidadUnidades,
          cantidadPeriodos: nextCantidadPeriodos.toFixed(2),
          ...(input.unidadCobro !== undefined ? { unidadCobro: input.unidadCobro } : {}),
          tarifaPactada: nextTarifaPactada.toFixed(2),
          ...(input.tarifaProveedorPactada !== undefined
            ? {
                tarifaProveedorPactada:
                  input.tarifaProveedorPactada !== null
                    ? input.tarifaProveedorPactada.toFixed(2)
                    : null,
              }
            : {}),
          ...(input.rutaOSede !== undefined ? { rutaOSede: input.rutaOSede } : {}),
          ...(input.esOpcional !== undefined ? { esOpcional: input.esOpcional } : {}),
          subtotalLinea: subtotalLinea.toFixed(2),
          ...(input.observaciones !== undefined ? { observaciones: input.observaciones } : {}),
          idActualizadoPor: actorId,
        },
      });

      await recalculateCotizacionTotalsTx(
        tx,
        existing.idCotizacion,
        existing.cotizacion.moneda,
        existing.cotizacion.incluyeIgv,
        actorId,
      );

      return existing.idCotizacion;
    });

    return this.getById(parentId);
  },

  async removeItem(idCotizacionItem: string, actorId: string | null): Promise<CotizacionDetalleDto> {
    const parentId = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.cotizacionItem.findFirst({
        where: { idCotizacionItem, eliminadoEn: null },
        include: {
          cotizacion: {
            select: {
              idCotizacion: true,
              estado: true,
              moneda: true,
              incluyeIgv: true,
              eliminadoEn: true,
            },
          },
        },
      });

      if (!existing || existing.cotizacion.eliminadoEn !== null) {
        throw new AppError(404, 'COTIZACION_ITEM_NOT_FOUND', 'El ítem de cotización no existe.');
      }

      assertCotizacionEditable(existing.cotizacion.estado);

      await tx.cotizacionItem.update({
        where: { idCotizacionItem },
        data: buildSoftDeleteData(actorId, false),
      });

      await recalculateCotizacionTotalsTx(
        tx,
        existing.idCotizacion,
        existing.cotizacion.moneda,
        existing.cotizacion.incluyeIgv,
        actorId,
      );

      return existing.idCotizacion;
    });

    return this.getById(parentId);
  },
};
