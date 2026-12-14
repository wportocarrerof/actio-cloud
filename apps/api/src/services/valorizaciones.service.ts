import type {
  EstadoValorizacion,
  Moneda,
  TipoConceptoValorizacion,
  TipoValorizacion,
  ValorizacionDetalleDto,
  ValorizacionDisponibilidadDto,
  ValorizacionDto,
  ValorizacionExcelImportResponseDto,
  ValorizacionExcelPreviewItemDto,
  ValorizacionExcelPreviewResponseDto,
  ValorizacionExcelRowIssueDto,
  ValorizacionItemDto,
} from '@actio/shared';
import type { Prisma } from '@prisma/client';
import { IGV_PORCENTAJE, roundMoney } from '../domain/finanzas.js';
import {
  buildValorizacionCorrectivosTemplate,
  parseValorizacionExcelBuffer,
} from '../domain/valorizaciones-excel.js';
import {
  buildDefaultCondicionesValorizacion,
  calcularDiasPeriodo,
  calcularRequisitosPendientes,
  calcularTotalesValorizacion,
  calcularTotalLineaValorizacion,
  esTransicionEstadoValorizacionValida,
  formatDateOnlyIso,
  normalizeCodigoValorizacion,
  parseIsoDateUtc,
  type CambiarEstadoValorizacionParsed,
  type CreateValorizacionItemParsed,
  type CreateValorizacionParsed,
  type ListValorizacionesQueryParsed,
  type UpdateValorizacionItemParsed,
  type UpdateValorizacionParsed,
} from '../domain/valorizaciones.js';
import { AppError } from '../lib/errors.js';
import { buildSoftDeleteData, escapeLikeQuery, prisma, rawPrisma } from '../lib/prisma.js';

const VALORIZACION_ITEM_INCLUDE = {
  unidad: {
    select: {
      idUnidad: true,
      placa: true,
      marca: true,
      modelo: true,
      tipoUnidad: true,
    },
  },
  tarifaServicio: {
    select: {
      idTarifaServicio: true,
      codigo: true,
      descripcion: true,
    },
  },
  proveedor: {
    select: {
      idProveedor: true,
      nomProveedor: true,
      docProveedor: true,
    },
  },
  servicio: {
    select: {
      idServicio: true,
      codigo: true,
      nombreServicio: true,
    },
  },
} as const;

const VALORIZACION_SUMMARY_INCLUDE = {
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
      diaCorteMensual: true,
      requiereOc: true,
      requiereHes: true,
      requiereOs: true,
      requiereFirmaVal: true,
    },
  },
  cotizacion: {
    select: {
      idCotizacion: true,
      codigoCotizacion: true,
      modalidadServicio: true,
      moneda: true,
      diasCredito: true,
    },
  },
} as const;

const VALORIZACION_DETAIL_INCLUDE = {
  cliente: VALORIZACION_SUMMARY_INCLUDE.cliente,
  operacion: VALORIZACION_SUMMARY_INCLUDE.operacion,
  cotizacion: VALORIZACION_SUMMARY_INCLUDE.cotizacion,
  items: {
    where: { eliminadoEn: null },
    include: VALORIZACION_ITEM_INCLUDE,
    orderBy: [{ orden: 'asc' }, { creadoEn: 'asc' }],
  },
} satisfies Prisma.ValorizacionInclude;

type ValorizacionItemRow = Prisma.ValorizacionItemGetPayload<{
  include: typeof VALORIZACION_ITEM_INCLUDE;
}>;

type ValorizacionSummaryRow = Prisma.ValorizacionGetPayload<{
  include: typeof VALORIZACION_SUMMARY_INCLUDE;
}>;

type ValorizacionDetailRow = Prisma.ValorizacionGetPayload<{
  include: typeof VALORIZACION_DETAIL_INCLUDE;
}>;

function mapItemDto(row: ValorizacionItemRow): ValorizacionItemDto {
  const fechaInicio = formatDateOnlyIso(row.fechaInicio);
  const fechaFin = formatDateOnlyIso(row.fechaFin);

  return {
    idValorizacionItem: row.idValorizacionItem,
    idValorizacion: row.idValorizacion,
    orden: row.orden,
    idCotizacionItem: row.idCotizacionItem,
    idUnidad: row.idUnidad,
    unidad: row.unidad,
    idTarifaServicio: row.idTarifaServicio,
    tarifaServicio: row.tarifaServicio,
    idProveedor: row.idProveedor,
    proveedor: row.proveedor,
    idServicio: row.idServicio,
    servicio: row.servicio,
    tipoConcepto: row.tipoConcepto as TipoConceptoValorizacion,
    descripcion: row.descripcion,
    fechaInicio,
    fechaFin,
    diasPeriodo: calcularDiasPeriodo(fechaInicio, fechaFin),
    cantidad: row.cantidad.toFixed(2),
    precioUnit: row.precioUnit.toFixed(2),
    descripcionAdicional: row.descripcionAdicional,
    adicional: row.adicional.toFixed(2),
    totalLinea: row.totalLinea.toFixed(2),
    esCobrado: row.esCobrado,
    observaciones: row.observaciones,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

function mapValorizacionBase(
  row: Pick<
    ValorizacionSummaryRow,
    | 'idValorizacion'
    | 'codigoValorizacion'
    | 'idCliente'
    | 'cliente'
    | 'idOperacion'
    | 'operacion'
    | 'idCotizacion'
    | 'cotizacion'
    | 'fechaEmision'
    | 'periodoInicio'
    | 'periodoFin'
    | 'tipoValorizacion'
    | 'moneda'
    | 'subtotal'
    | 'igv'
    | 'total'
    | 'numOc'
    | 'numHes'
    | 'numOs'
    | 'firma'
    | 'estado'
    | 'condiciones'
    | 'observaciones'
    | 'motivoObservacion'
    | 'creadoEn'
    | 'actualizadoEn'
  >,
  stats: { totalItems: number; totalItemsSinCobro: number },
): ValorizacionDto {
  return {
    idValorizacion: row.idValorizacion,
    codigoValorizacion: row.codigoValorizacion,
    idCliente: row.idCliente,
    cliente: row.cliente,
    idOperacion: row.idOperacion,
    operacion: row.operacion,
    idCotizacion: row.idCotizacion,
    cotizacion: row.cotizacion,
    fechaEmision: formatDateOnlyIso(row.fechaEmision) ?? '',
    periodoInicio: formatDateOnlyIso(row.periodoInicio) ?? '',
    periodoFin: formatDateOnlyIso(row.periodoFin) ?? '',
    tipoValorizacion: row.tipoValorizacion as TipoValorizacion,
    moneda: row.moneda as Moneda,
    subtotal: row.subtotal.toFixed(2),
    igv: row.igv.toFixed(2),
    total: row.total.toFixed(2),
    numOc: row.numOc,
    numHes: row.numHes,
    numOs: row.numOs,
    firma: row.firma,
    estado: row.estado as EstadoValorizacion,
    condiciones: row.condiciones,
    observaciones: row.observaciones,
    motivoObservacion: row.motivoObservacion,
    totalItems: stats.totalItems,
    totalItemsSinCobro: stats.totalItemsSinCobro,
    requisitosPendientes: calcularRequisitosPendientes(row.operacion, {
      numOc: row.numOc,
      numHes: row.numHes,
      numOs: row.numOs,
      firma: row.firma,
    }),
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

function mapValorizacionDetail(row: ValorizacionDetailRow): ValorizacionDetalleDto {
  let totalItemsSinCobro = 0;
  for (const item of row.items) {
    if (!item.esCobrado) totalItemsSinCobro += 1;
  }

  return {
    ...mapValorizacionBase(row, {
      totalItems: row.items.length,
      totalItemsSinCobro,
    }),
    items: row.items.map(mapItemDto),
  };
}

function isUniqueCodigoViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const prismaErr = error as { code?: string; meta?: { target?: unknown } };
  if (prismaErr.code !== 'P2002') return false;
  const target = Array.isArray(prismaErr.meta?.target)
    ? prismaErr.meta.target.join(', ')
    : String(prismaErr.meta?.target ?? '');
  return target.includes('codigo_valorizacion') || target.includes('valorizaciones');
}

function esEditableCompleto(estado: EstadoValorizacion): boolean {
  return estado === 'BORR' || estado === 'OBS';
}

function esEditableSeguimiento(estado: EstadoValorizacion): boolean {
  return estado !== 'LISTA';
}

function mapTipoValorizacionATipoConcepto(tipo: TipoValorizacion): TipoConceptoValorizacion {
  return tipo;
}

async function generateCorrelativeCodigo(
  tx: Prisma.TransactionClient,
  fechaEmision: Date,
  codigoPrefijo: string,
): Promise<string> {
  const year = fechaEmision.getUTCFullYear();
  const prefijo = normalizeCodigoValorizacion(codigoPrefijo);
  const lockKey = `${year}-VAL-${prefijo}`;

  // Serializa concurrentemente solo las valorizaciones del mismo año y prefijo
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

  const escapedRegexPrefijo = prefijo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regexPattern = `^${year}-VAL([0-9]{1,9})-${escapedRegexPrefijo}$`;
  const likePattern = `${year}-VAL%-${escapeLikeQuery(prefijo)}`;

  const rows = await tx.$queryRaw<Array<{ max_seq: number | null }>>`
    SELECT MAX((regexp_match(codigo_valorizacion, ${regexPattern}))[1]::integer) AS max_seq
    FROM public.valorizaciones
    WHERE codigo_valorizacion LIKE ${likePattern}
  `;

  const nextSeq = (rows[0]?.max_seq ?? 0) + 1;
  const seqFormatted = String(nextSeq).padStart(2, '0');
  return `${year}-VAL${seqFormatted}-${prefijo}`;
}

async function recalculateHeaderTotalsTx(
  tx: Prisma.TransactionClient,
  idValorizacion: string,
  moneda: Moneda,
  actorId?: string | null,
): Promise<void> {
  const activeItems = await tx.valorizacionItem.findMany({
    where: { idValorizacion, eliminadoEn: null },
    select: {
      cantidad: true,
      precioUnit: true,
      adicional: true,
      esCobrado: true,
    },
  });

  const totales = calcularTotalesValorizacion({
    moneda,
    items: activeItems.map((it) => ({
      cantidad: Number(it.cantidad.toString()),
      precioUnit: Number(it.precioUnit.toString()),
      adicional: Number(it.adicional.toString()),
      esCobrado: it.esCobrado,
    })),
    afectoIgv: true,
  });

  await tx.valorizacion.update({
    where: { idValorizacion },
    data: {
      subtotal: totales.subtotal,
      igv: totales.igv,
      total: totales.total,
      idActualizadoPor: actorId ?? null,
    },
  });
}

async function validateItemReferences(
  tx: Prisma.TransactionClient,
  refs: {
    idUnidad?: string | null;
    idTarifaServicio?: string | null;
    idProveedor?: string | null;
    idServicio?: string | null;
  },
): Promise<void> {
  if (refs.idUnidad) {
    const unidad = await tx.unidad.findFirst({
      where: { idUnidad: refs.idUnidad, eliminadoEn: null },
      select: { idUnidad: true },
    });
    if (!unidad) {
      throw new AppError(404, 'UNIDAD_NOT_FOUND', 'La unidad seleccionada no existe.');
    }
  }

  if (refs.idTarifaServicio) {
    const tarifa = await tx.tarifarioServicio.findFirst({
      where: { idTarifaServicio: refs.idTarifaServicio, eliminadoEn: null },
      select: { idTarifaServicio: true },
    });
    if (!tarifa) {
      throw new AppError(404, 'TARIFA_NOT_FOUND', 'La tarifa de servicio seleccionada no existe.');
    }
  }

  if (refs.idProveedor) {
    const proveedor = await tx.proveedor.findFirst({
      where: { idProveedor: refs.idProveedor, eliminadoEn: null },
      select: { idProveedor: true },
    });
    if (!proveedor) {
      throw new AppError(404, 'PROVEEDOR_NOT_FOUND', 'El proveedor seleccionado no existe.');
    }
  }

  if (refs.idServicio) {
    const servicio = await tx.servicio.findFirst({
      where: { idServicio: refs.idServicio, eliminadoEn: null },
      select: { idServicio: true },
    });
    if (!servicio) {
      throw new AppError(404, 'SERVICIO_NOT_FOUND', 'El servicio seleccionado no existe.');
    }
  }
}

export const valorizacionesService = {
  async list(query: ListValorizacionesQueryParsed): Promise<ValorizacionDto[]> {
    const where: Prisma.ValorizacionWhereInput = {};

    if (query.estado) where.estado = query.estado;
    if (query.tipoValorizacion) where.tipoValorizacion = query.tipoValorizacion;
    if (query.moneda) where.moneda = query.moneda;
    if (query.idCliente) where.idCliente = query.idCliente;
    if (query.idCotizacion) where.idCotizacion = query.idCotizacion;

    if (query.q) {
      const escaped = escapeLikeQuery(query.q);
      where.OR = [
        { codigoValorizacion: { contains: escaped, mode: 'insensitive' } },
        { numOc: { contains: escaped, mode: 'insensitive' } },
        { numHes: { contains: escaped, mode: 'insensitive' } },
        { numOs: { contains: escaped, mode: 'insensitive' } },
        { cliente: { razonSocial: { contains: escaped, mode: 'insensitive' } } },
        { cliente: { rucDni: { contains: escaped, mode: 'insensitive' } } },
        { cliente: { codigoPrefijo: { contains: escaped, mode: 'insensitive' } } },
        { operacion: { nombreOperacion: { contains: escaped, mode: 'insensitive' } } },
        { cotizacion: { codigoCotizacion: { contains: escaped, mode: 'insensitive' } } },
      ];
    }

    const rows = await prisma.valorizacion.findMany({
      where,
      include: VALORIZACION_SUMMARY_INCLUDE,
      orderBy: [{ fechaEmision: 'desc' }, { creadoEn: 'desc' }],
      ...(query.limit !== undefined ? { take: query.limit } : {}),
      ...(query.offset !== undefined ? { skip: query.offset } : {}),
    });

    if (rows.length === 0) {
      return [];
    }

    const grouped = await prisma.valorizacionItem.groupBy({
      by: ['idValorizacion', 'esCobrado'],
      where: {
        idValorizacion: { in: rows.map((r) => r.idValorizacion) },
        eliminadoEn: null,
      },
      _count: { _all: true },
    });

    const statsById = new Map<string, { totalItems: number; totalItemsSinCobro: number }>();
    for (const g of grouped) {
      const current = statsById.get(g.idValorizacion) ?? { totalItems: 0, totalItemsSinCobro: 0 };
      current.totalItems += g._count._all;
      if (!g.esCobrado) {
        current.totalItemsSinCobro += g._count._all;
      }
      statsById.set(g.idValorizacion, current);
    }

    return rows.map((row) =>
      mapValorizacionBase(
        row,
        statsById.get(row.idValorizacion) ?? { totalItems: 0, totalItemsSinCobro: 0 },
      ),
    );
  },

  async checkDisponibilidad(
    query: { codigoValorizacion: string; excludeId?: string },
  ): Promise<ValorizacionDisponibilidadDto> {
    const normalized = normalizeCodigoValorizacion(query.codigoValorizacion);
    const existing = await prisma.valorizacion.findFirst({
      where: {
        codigoValorizacion: normalized,
        ...(query.excludeId ? { idValorizacion: { not: query.excludeId } } : {}),
      },
      select: { idValorizacion: true },
    });

    return {
      codigoValorizacion: {
        valor: normalized,
        disponible: !existing,
      },
    };
  },

  async getById(idValorizacion: string): Promise<ValorizacionDetalleDto> {
    const row = await prisma.valorizacion.findFirst({
      where: { idValorizacion },
      include: VALORIZACION_DETAIL_INCLUDE,
    });

    if (!row) {
      throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización solicitada no existe.');
    }

    return mapValorizacionDetail(row);
  },

  async create(
    input: CreateValorizacionParsed,
    actorId?: string | null,
  ): Promise<ValorizacionDetalleDto> {
    const fechaEmisionDate = parseIsoDateUtc(input.fechaEmision);
    const periodoInicioDate = parseIsoDateUtc(input.periodoInicio);
    const periodoFinDate = parseIsoDateUtc(input.periodoFin);

    if (!fechaEmisionDate || !periodoInicioDate || !periodoFinDate) {
      throw new AppError(400, 'INVALID_DATE', 'Fechas inválidas para la valorización.');
    }

    try {
      const createdId = await rawPrisma.$transaction(async (tx) => {
        const cliente = await tx.cliente.findFirst({
          where: { idCliente: input.idCliente, eliminadoEn: null },
          select: { idCliente: true, codigoPrefijo: true },
        });
        if (!cliente) {
          throw new AppError(404, 'CLIENTE_NOT_FOUND', 'El cliente seleccionado no existe.');
        }

        if (input.idOperacion) {
          const operacion = await tx.operacionCliente.findFirst({
            where: {
              idOperacion: input.idOperacion,
              idCliente: input.idCliente,
              eliminadoEn: null,
            },
            select: { idOperacion: true },
          });
          if (!operacion) {
            throw new AppError(
              400,
              'OPERACION_CLIENTE_MISMATCH',
              'La sede/operación seleccionada no pertenece al cliente indicado.',
            );
          }
        }

        let cotizacionOrigen: {
          idCotizacion: string;
          idCliente: string;
          incluyeIgv: boolean;
          diasCredito: number | null;
          items: Array<{
            idCotizacionItem: string;
            idUnidad: string | null;
            idTarifaServicio: string | null;
            idProveedorAsignado: string | null;
            idServicio: string | null;
            orden: number;
            descripcion: string;
            cantidadUnidades: number;
            cantidadPeriodos: Prisma.Decimal;
            unidadCobro: string;
            tarifaPactada: Prisma.Decimal;
            esOpcional: boolean;
            observaciones: string | null;
          }>;
        } | null = null;

        if (input.idCotizacion) {
          const cot = await tx.cotizacion.findFirst({
            where: { idCotizacion: input.idCotizacion, eliminadoEn: null },
            select: {
              idCotizacion: true,
              idCliente: true,
              incluyeIgv: true,
              diasCredito: true,
              items: {
                where: { eliminadoEn: null },
                orderBy: [{ orden: 'asc' }, { creadoEn: 'asc' }],
                select: {
                  idCotizacionItem: true,
                  idUnidad: true,
                  idTarifaServicio: true,
                  idProveedorAsignado: true,
                  idServicio: true,
                  orden: true,
                  descripcion: true,
                  cantidadUnidades: true,
                  cantidadPeriodos: true,
                  unidadCobro: true,
                  tarifaPactada: true,
                  esOpcional: true,
                  observaciones: true,
                },
              },
            },
          });

          if (!cot) {
            throw new AppError(
              404,
              'COTIZACION_NOT_FOUND',
              'La cotización seleccionada no existe.',
            );
          }
          if (cot.idCliente !== input.idCliente) {
            throw new AppError(
              400,
              'COTIZACION_CLIENTE_MISMATCH',
              'La cotización seleccionada pertenece a otro cliente.',
            );
          }
          cotizacionOrigen = cot;
        }

        const codigo =
          input.codigoValorizacion ??
          (await generateCorrelativeCodigo(tx, fechaEmisionDate, cliente.codigoPrefijo));

        const condicionesFinal =
          input.condiciones !== undefined
            ? input.condiciones
            : buildDefaultCondicionesValorizacion(input.moneda, cotizacionOrigen?.diasCredito);

        const val = await tx.valorizacion.create({
          data: {
            codigoValorizacion: codigo,
            idCliente: input.idCliente,
            idOperacion: input.idOperacion ?? null,
            idCotizacion: input.idCotizacion ?? null,
            fechaEmision: fechaEmisionDate,
            periodoInicio: periodoInicioDate,
            periodoFin: periodoFinDate,
            tipoValorizacion: input.tipoValorizacion,
            moneda: input.moneda,
            numOc: input.numOc ?? null,
            numHes: input.numHes ?? null,
            numOs: input.numOs ?? null,
            firma: input.firma ?? null,
            estado: 'BORR',
            condiciones: condicionesFinal,
            observaciones: input.observaciones ?? null,
            idCreadoPor: actorId ?? null,
            idActualizadoPor: actorId ?? null,
          },
          select: { idValorizacion: true },
        });

        // Preparar ítems iniciales (manuales o importados automáticamente desde la cotización)
        const itemsToInsert: Array<{
          idValorizacion: string;
          idCotizacionItem: string | null;
          idUnidad: string | null;
          idTarifaServicio: string | null;
          idProveedor: string | null;
          idServicio: string | null;
          orden: number;
          tipoConcepto: TipoConceptoValorizacion;
          descripcion: string;
          fechaInicio: Date | null;
          fechaFin: Date | null;
          cantidad: number;
          precioUnit: number;
          descripcionAdicional: string | null;
          adicional: number;
          totalLinea: number;
          esCobrado: boolean;
          observaciones: string | null;
          idCreadoPor: string | null;
          idActualizadoPor: string | null;
        }> = [];

        if (input.items && input.items.length > 0) {
          for (let i = 0; i < input.items.length; i++) {
            const item = input.items[i]!;
            await validateItemReferences(tx, item);
            const fInicio = item.fechaInicio
              ? parseIsoDateUtc(item.fechaInicio)
              : periodoInicioDate;
            const fFin = item.fechaFin ? parseIsoDateUtc(item.fechaFin) : periodoFinDate;
            const cantidad = item.cantidad ?? 1;
            const adicional = item.adicional ?? 0;
            const esCobrado = item.esCobrado ?? true;
            const totalLinea = calcularTotalLineaValorizacion({
              cantidad,
              precioUnit: item.precioUnit,
              adicional,
              esCobrado,
            });

            itemsToInsert.push({
              idValorizacion: val.idValorizacion,
              idCotizacionItem: item.idCotizacionItem ?? null,
              idUnidad: item.idUnidad ?? null,
              idTarifaServicio: item.idTarifaServicio ?? null,
              idProveedor: item.idProveedor ?? null,
              idServicio: item.idServicio ?? null,
              orden: item.orden ?? i + 1,
              tipoConcepto: item.tipoConcepto,
              descripcion: item.descripcion,
              fechaInicio: fInicio,
              fechaFin: fFin,
              cantidad,
              precioUnit: item.precioUnit,
              descripcionAdicional: item.descripcionAdicional ?? null,
              adicional,
              totalLinea,
              esCobrado,
              observaciones: item.observaciones ?? null,
              idCreadoPor: actorId ?? null,
              idActualizadoPor: actorId ?? null,
            });
          }
        } else if (cotizacionOrigen && input.importarItemsCotizacion !== false) {
          const diasPeriodo = calcularDiasPeriodo(periodoInicioDate, periodoFinDate) ?? 1;
          const nonOptionalItems = cotizacionOrigen.items.filter((it) => !it.esOpcional);
          const tipoConceptoDefault = mapTipoValorizacionATipoConcepto(input.tipoValorizacion);

          for (let i = 0; i < nonOptionalItems.length; i++) {
            const cItem = nonOptionalItems[i]!;
            const tarifaRaw = Number(cItem.tarifaPactada.toString());
            const precioNeto = cotizacionOrigen.incluyeIgv
              ? Math.round((tarifaRaw / (1 + IGV_PORCENTAJE)) * 10000) / 10000
              : tarifaRaw;
            const cantidadBase =
              cItem.unidadCobro === 'DIARIO'
                ? diasPeriodo * cItem.cantidadUnidades
                : roundMoney(Number(cItem.cantidadPeriodos.toString()) * cItem.cantidadUnidades);
            const totalLinea = calcularTotalLineaValorizacion({
              cantidad: cantidadBase,
              precioUnit: precioNeto,
              adicional: 0,
              esCobrado: true,
            });

            itemsToInsert.push({
              idValorizacion: val.idValorizacion,
              idCotizacionItem: cItem.idCotizacionItem,
              idUnidad: cItem.idUnidad,
              idTarifaServicio: cItem.idTarifaServicio,
              idProveedor: cItem.idProveedorAsignado,
              idServicio: cItem.idServicio,
              orden: i + 1,
              tipoConcepto: tipoConceptoDefault,
              descripcion: cItem.descripcion,
              fechaInicio: periodoInicioDate,
              fechaFin: periodoFinDate,
              cantidad: cantidadBase,
              precioUnit: precioNeto,
              descripcionAdicional: null,
              adicional: 0,
              totalLinea,
              esCobrado: true,
              observaciones: cItem.observaciones,
              idCreadoPor: actorId ?? null,
              idActualizadoPor: actorId ?? null,
            });
          }
        }

        if (itemsToInsert.length > 0) {
          await tx.valorizacionItem.createMany({ data: itemsToInsert });
          await recalculateHeaderTotalsTx(tx, val.idValorizacion, input.moneda, actorId);
        }

        return val.idValorizacion;
      });

      return this.getById(createdId);
    } catch (error) {
      if (isUniqueCodigoViolation(error)) {
        throw new AppError(
          409,
          'DUPLICATE_CODIGO_VALORIZACION',
          'El código de valorización indicado ya se encuentra registrado.',
        );
      }
      throw error;
    }
  },

  async update(
    idValorizacion: string,
    input: UpdateValorizacionParsed,
    actorId?: string | null,
  ): Promise<ValorizacionDetalleDto> {
    await rawPrisma.$transaction(async (tx) => {
      const current = await tx.valorizacion.findFirst({
        where: { idValorizacion, eliminadoEn: null },
        select: {
          idValorizacion: true,
          idCliente: true,
          idOperacion: true,
          periodoInicio: true,
          periodoFin: true,
          moneda: true,
          estado: true,
        },
      });

      if (!current) {
        throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización solicitada no existe.');
      }

      const estadoActual = current.estado as EstadoValorizacion;
      if (!esEditableSeguimiento(estadoActual)) {
        throw new AppError(
          409,
          'VALORIZACION_LOCKED',
          'La valorización está Lista para Facturar y ya no puede modificarse.',
        );
      }

      const comercialFieldsTouched =
        input.codigoValorizacion !== undefined ||
        input.idCliente !== undefined ||
        input.idOperacion !== undefined ||
        input.idCotizacion !== undefined ||
        input.fechaEmision !== undefined ||
        input.periodoInicio !== undefined ||
        input.periodoFin !== undefined ||
        input.tipoValorizacion !== undefined ||
        input.moneda !== undefined ||
        input.condiciones !== undefined;

      if (comercialFieldsTouched && !esEditableCompleto(estadoActual)) {
        throw new AppError(
          409,
          'VALORIZACION_COMMERCIAL_LOCKED',
          'En este estado solo puede actualizar los documentos de respaldo (OC, HES, OS, Firma) y las observaciones internas. Para modificar montos o cabecera, devuelva la valorización a Borrador u Observada.',
        );
      }

      const nextClienteId = input.idCliente ?? current.idCliente;
      const nextOperacionId =
        input.idOperacion !== undefined ? input.idOperacion : current.idOperacion;

      if (input.idCliente && input.idCliente !== current.idCliente) {
        const cliente = await tx.cliente.findFirst({
          where: { idCliente: input.idCliente, eliminadoEn: null },
          select: { idCliente: true },
        });
        if (!cliente) {
          throw new AppError(404, 'CLIENTE_NOT_FOUND', 'El cliente seleccionado no existe.');
        }
      }

      if (nextOperacionId) {
        const operacion = await tx.operacionCliente.findFirst({
          where: {
            idOperacion: nextOperacionId,
            idCliente: nextClienteId,
            eliminadoEn: null,
          },
          select: { idOperacion: true },
        });
        if (!operacion) {
          throw new AppError(
            400,
            'OPERACION_CLIENTE_MISMATCH',
            'La sede/operación seleccionada no pertenece al cliente indicado.',
          );
        }
      }

      if (input.idCotizacion) {
        const cot = await tx.cotizacion.findFirst({
          where: { idCotizacion: input.idCotizacion, eliminadoEn: null },
          select: { idCotizacion: true, idCliente: true },
        });
        if (!cot) {
          throw new AppError(404, 'COTIZACION_NOT_FOUND', 'La cotización seleccionada no existe.');
        }
        if (cot.idCliente !== nextClienteId) {
          throw new AppError(
            400,
            'COTIZACION_CLIENTE_MISMATCH',
            'La cotización seleccionada pertenece a otro cliente.',
          );
        }
      }

      const nextPeriodoInicio = input.periodoInicio
        ? parseIsoDateUtc(input.periodoInicio)!
        : current.periodoInicio;
      const nextPeriodoFin = input.periodoFin
        ? parseIsoDateUtc(input.periodoFin)!
        : current.periodoFin;

      if (nextPeriodoFin < nextPeriodoInicio) {
        throw new AppError(
          400,
          'INVALID_PERIODO',
          'La fecha fin del periodo no puede ser anterior a la fecha inicio.',
        );
      }

      const updateData: Prisma.ValorizacionUncheckedUpdateInput = {
        idActualizadoPor: actorId ?? null,
      };

      if (input.codigoValorizacion !== undefined) {
        updateData.codigoValorizacion = input.codigoValorizacion;
      }
      if (input.idCliente !== undefined) updateData.idCliente = input.idCliente;
      if (input.idOperacion !== undefined) updateData.idOperacion = input.idOperacion;
      if (input.idCotizacion !== undefined) updateData.idCotizacion = input.idCotizacion;
      if (input.fechaEmision !== undefined) {
        updateData.fechaEmision = parseIsoDateUtc(input.fechaEmision)!;
      }
      if (input.periodoInicio !== undefined) updateData.periodoInicio = nextPeriodoInicio;
      if (input.periodoFin !== undefined) updateData.periodoFin = nextPeriodoFin;
      if (input.tipoValorizacion !== undefined) {
        updateData.tipoValorizacion = input.tipoValorizacion;
      }
      if (input.moneda !== undefined) updateData.moneda = input.moneda;
      if (input.numOc !== undefined) updateData.numOc = input.numOc;
      if (input.numHes !== undefined) updateData.numHes = input.numHes;
      if (input.numOs !== undefined) updateData.numOs = input.numOs;
      if (input.firma !== undefined) updateData.firma = input.firma;
      if (input.condiciones !== undefined) updateData.condiciones = input.condiciones;
      if (input.observaciones !== undefined) updateData.observaciones = input.observaciones;

      await tx.valorizacion.update({
        where: { idValorizacion },
        data: updateData,
      });

      if (input.moneda && input.moneda !== current.moneda) {
        await recalculateHeaderTotalsTx(tx, idValorizacion, input.moneda, actorId);
      }
    });

    return this.getById(idValorizacion);
  },

  async cambiarEstado(
    idValorizacion: string,
    input: CambiarEstadoValorizacionParsed,
    actorId?: string | null,
  ): Promise<ValorizacionDetalleDto> {
    await rawPrisma.$transaction(async (tx) => {
      const current = await tx.valorizacion.findFirst({
        where: { idValorizacion, eliminadoEn: null },
        include: {
          operacion: {
            select: {
              requiereOc: true,
              requiereHes: true,
              requiereOs: true,
              requiereFirmaVal: true,
            },
          },
          items: {
            where: { eliminadoEn: null },
            select: { idValorizacionItem: true },
          },
        },
      });

      if (!current) {
        throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización solicitada no existe.');
      }

      const actual = current.estado as EstadoValorizacion;
      const siguiente = input.estado;

      if (!esTransicionEstadoValorizacionValida(actual, siguiente)) {
        throw new AppError(
          409,
          'INVALID_ESTADO_TRANSITION',
          `No es posible pasar la valorización de ${actual} a ${siguiente}.`,
        );
      }

      if (
        (siguiente === 'ENV' || siguiente === 'APROB' || siguiente === 'LISTA') &&
        current.items.length === 0
      ) {
        throw new AppError(
          400,
          'VALORIZACION_SIN_ITEMS',
          'Agregue al menos un ítem antes de enviar o aprobar la valorización.',
        );
      }

      const nextNumOc = input.numOc !== undefined ? input.numOc : current.numOc;
      const nextNumHes = input.numHes !== undefined ? input.numHes : current.numHes;
      const nextNumOs = input.numOs !== undefined ? input.numOs : current.numOs;
      const nextFirma = input.firma !== undefined ? input.firma : current.firma;

      if (siguiente === 'LISTA') {
        const faltantes = calcularRequisitosPendientes(current.operacion, {
          numOc: nextNumOc,
          numHes: nextNumHes,
          numOs: nextNumOs,
          firma: nextFirma,
        });
        if (faltantes.length > 0) {
          throw new AppError(
            400,
            'REQUISITOS_PENDIENTES',
            `Faltan requisitos obligatorios de esta sede para pasar a Lista para Facturar: ${faltantes.join(', ')}.`,
          );
        }
      }

      const data: Prisma.ValorizacionUncheckedUpdateInput = {
        estado: siguiente,
        idActualizadoPor: actorId ?? null,
      };

      if (input.numOc !== undefined) data.numOc = input.numOc;
      if (input.numHes !== undefined) data.numHes = input.numHes;
      if (input.numOs !== undefined) data.numOs = input.numOs;
      if (input.firma !== undefined) data.firma = input.firma;

      if (siguiente === 'OBS' || siguiente === 'POSP') {
        data.motivoObservacion = input.motivoObservacion ?? null;
      } else if (siguiente === 'ENV' || siguiente === 'APROB' || siguiente === 'LISTA') {
        data.motivoObservacion = null;
      }

      await tx.valorizacion.update({
        where: { idValorizacion },
        data,
      });
    });

    return this.getById(idValorizacion);
  },

  async duplicar(idValorizacion: string, actorId?: string | null): Promise<ValorizacionDetalleDto> {
    const source = await prisma.valorizacion.findFirst({
      where: { idValorizacion },
      include: {
        cliente: { select: { codigoPrefijo: true } },
        items: {
          where: { eliminadoEn: null },
          orderBy: [{ orden: 'asc' }, { creadoEn: 'asc' }],
        },
      },
    });

    if (!source) {
      throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización a duplicar no existe.');
    }

    const today = new Date();
    const todayDate = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));

    const duplicatedId = await rawPrisma.$transaction(async (tx) => {
      const codigo = await generateCorrelativeCodigo(tx, todayDate, source.cliente.codigoPrefijo);

      const created = await tx.valorizacion.create({
        data: {
          codigoValorizacion: codigo,
          idCliente: source.idCliente,
          idOperacion: source.idOperacion,
          idCotizacion: source.idCotizacion,
          fechaEmision: todayDate,
          periodoInicio: source.periodoInicio,
          periodoFin: source.periodoFin,
          tipoValorizacion: source.tipoValorizacion,
          moneda: source.moneda,
          subtotal: source.subtotal,
          igv: source.igv,
          total: source.total,
          estado: 'BORR',
          condiciones: source.condiciones,
          observaciones: source.observaciones,
          idCreadoPor: actorId ?? null,
          idActualizadoPor: actorId ?? null,
        },
        select: { idValorizacion: true },
      });

      if (source.items.length > 0) {
        await tx.valorizacionItem.createMany({
          data: source.items.map((it, idx) => ({
            idValorizacion: created.idValorizacion,
            idCotizacionItem: it.idCotizacionItem,
            idUnidad: it.idUnidad,
            idTarifaServicio: it.idTarifaServicio,
            idProveedor: it.idProveedor,
            idServicio: it.idServicio,
            orden: idx + 1,
            tipoConcepto: it.tipoConcepto,
            descripcion: it.descripcion,
            fechaInicio: it.fechaInicio,
            fechaFin: it.fechaFin,
            cantidad: it.cantidad,
            precioUnit: it.precioUnit,
            descripcionAdicional: it.descripcionAdicional,
            adicional: it.adicional,
            totalLinea: it.totalLinea,
            esCobrado: it.esCobrado,
            observaciones: it.observaciones,
            idCreadoPor: actorId ?? null,
            idActualizadoPor: actorId ?? null,
          })),
        });
      }

      return created.idValorizacion;
    });

    return this.getById(duplicatedId);
  },

  async remove(idValorizacion: string, actorId?: string | null): Promise<void> {
    await rawPrisma.$transaction(async (tx) => {
      const current = await tx.valorizacion.findFirst({
        where: { idValorizacion, eliminadoEn: null },
        select: { idValorizacion: true, estado: true },
      });

      if (!current) {
        throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización solicitada no existe.');
      }

      if (current.estado === 'LISTA' || current.estado === 'APROB') {
        throw new AppError(
          409,
          'VALORIZACION_LOCKED',
          'No se puede eliminar una valorización Aprobada o Lista para Facturar.',
        );
      }

      const deleteData = buildSoftDeleteData(actorId, false);

      await tx.valorizacionItem.updateMany({
        where: { idValorizacion, eliminadoEn: null },
        data: deleteData,
      });

      await tx.valorizacion.update({
        where: { idValorizacion },
        data: deleteData,
      });
    });
  },

  async createItem(
    idValorizacion: string,
    input: CreateValorizacionItemParsed,
    actorId?: string | null,
  ): Promise<ValorizacionDetalleDto> {
    await rawPrisma.$transaction(async (tx) => {
      const val = await tx.valorizacion.findFirst({
        where: { idValorizacion, eliminadoEn: null },
        select: {
          idValorizacion: true,
          estado: true,
          moneda: true,
          periodoInicio: true,
          periodoFin: true,
        },
      });

      if (!val) {
        throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización solicitada no existe.');
      }

      if (!esEditableCompleto(val.estado as EstadoValorizacion)) {
        throw new AppError(
          409,
          'VALORIZACION_LOCKED',
          'Solo se pueden agregar ítems cuando la valorización está en Borrador u Observada.',
        );
      }

      await validateItemReferences(tx, input);

      const maxOrderRow = await tx.valorizacionItem.aggregate({
        where: { idValorizacion, eliminadoEn: null },
        _max: { orden: true },
      });
      const nextOrden = input.orden ?? (maxOrderRow._max.orden ?? 0) + 1;

      const fInicio =
        input.fechaInicio !== undefined
          ? input.fechaInicio
            ? parseIsoDateUtc(input.fechaInicio)
            : null
          : val.periodoInicio;
      const fFin =
        input.fechaFin !== undefined
          ? input.fechaFin
            ? parseIsoDateUtc(input.fechaFin)
            : null
          : val.periodoFin;

      if (fInicio && fFin && fFin < fInicio) {
        throw new AppError(
          400,
          'INVALID_ITEM_DATES',
          'La fecha fin del ítem no puede ser anterior a la fecha inicio.',
        );
      }

      const cantidad = input.cantidad ?? 1;
      const adicional = input.adicional ?? 0;
      const esCobrado = input.esCobrado ?? true;
      const totalLinea = calcularTotalLineaValorizacion({
        cantidad,
        precioUnit: input.precioUnit,
        adicional,
        esCobrado,
      });

      await tx.valorizacionItem.create({
        data: {
          idValorizacion,
          idCotizacionItem: input.idCotizacionItem ?? null,
          idUnidad: input.idUnidad ?? null,
          idTarifaServicio: input.idTarifaServicio ?? null,
          idProveedor: input.idProveedor ?? null,
          idServicio: input.idServicio ?? null,
          orden: nextOrden,
          tipoConcepto: input.tipoConcepto,
          descripcion: input.descripcion,
          fechaInicio: fInicio,
          fechaFin: fFin,
          cantidad,
          precioUnit: input.precioUnit,
          descripcionAdicional: input.descripcionAdicional ?? null,
          adicional,
          totalLinea,
          esCobrado,
          observaciones: input.observaciones ?? null,
          idCreadoPor: actorId ?? null,
          idActualizadoPor: actorId ?? null,
        },
      });

      await recalculateHeaderTotalsTx(tx, idValorizacion, val.moneda as Moneda, actorId);
    });

    return this.getById(idValorizacion);
  },

  async updateItem(
    idValorizacionItem: string,
    input: UpdateValorizacionItemParsed,
    actorId?: string | null,
  ): Promise<ValorizacionDetalleDto> {
    const idValorizacion = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.valorizacionItem.findFirst({
        where: { idValorizacionItem, eliminadoEn: null },
        include: {
          valorizacion: {
            select: {
              idValorizacion: true,
              estado: true,
              moneda: true,
              eliminadoEn: true,
            },
          },
        },
      });

      if (!existing || existing.valorizacion.eliminadoEn) {
        throw new AppError(404, 'VALORIZACION_ITEM_NOT_FOUND', 'El ítem de valorización no existe.');
      }

      if (!esEditableCompleto(existing.valorizacion.estado as EstadoValorizacion)) {
        throw new AppError(
          409,
          'VALORIZACION_LOCKED',
          'Solo se pueden editar ítems cuando la valorización está en Borrador u Observada.',
        );
      }

      await validateItemReferences(tx, input);

      const nextFechaInicio =
        input.fechaInicio !== undefined
          ? input.fechaInicio
            ? parseIsoDateUtc(input.fechaInicio)
            : null
          : existing.fechaInicio;
      const nextFechaFin =
        input.fechaFin !== undefined
          ? input.fechaFin
            ? parseIsoDateUtc(input.fechaFin)
            : null
          : existing.fechaFin;

      if (nextFechaInicio && nextFechaFin && nextFechaFin < nextFechaInicio) {
        throw new AppError(
          400,
          'INVALID_ITEM_DATES',
          'La fecha fin del ítem no puede ser anterior a la fecha inicio.',
        );
      }

      const nextCantidad =
        input.cantidad !== undefined ? input.cantidad : Number(existing.cantidad.toString());
      const nextPrecioUnit =
        input.precioUnit !== undefined ? input.precioUnit : Number(existing.precioUnit.toString());
      const nextAdicional =
        input.adicional !== undefined ? input.adicional : Number(existing.adicional.toString());
      const nextEsCobrado = input.esCobrado !== undefined ? input.esCobrado : existing.esCobrado;

      const totalLinea = calcularTotalLineaValorizacion({
        cantidad: nextCantidad,
        precioUnit: nextPrecioUnit,
        adicional: nextAdicional,
        esCobrado: nextEsCobrado,
      });

      const updateData: Prisma.ValorizacionItemUncheckedUpdateInput = {
        totalLinea,
        idActualizadoPor: actorId ?? null,
      };

      if (input.idCotizacionItem !== undefined) updateData.idCotizacionItem = input.idCotizacionItem;
      if (input.idUnidad !== undefined) updateData.idUnidad = input.idUnidad;
      if (input.idTarifaServicio !== undefined) updateData.idTarifaServicio = input.idTarifaServicio;
      if (input.idProveedor !== undefined) updateData.idProveedor = input.idProveedor;
      if (input.idServicio !== undefined) updateData.idServicio = input.idServicio;
      if (input.orden !== undefined) updateData.orden = input.orden;
      if (input.tipoConcepto !== undefined) updateData.tipoConcepto = input.tipoConcepto;
      if (input.descripcion !== undefined) updateData.descripcion = input.descripcion;
      if (input.fechaInicio !== undefined) updateData.fechaInicio = nextFechaInicio;
      if (input.fechaFin !== undefined) updateData.fechaFin = nextFechaFin;
      if (input.cantidad !== undefined) updateData.cantidad = input.cantidad;
      if (input.precioUnit !== undefined) updateData.precioUnit = input.precioUnit;
      if (input.descripcionAdicional !== undefined) {
        updateData.descripcionAdicional = input.descripcionAdicional;
      }
      if (input.adicional !== undefined) updateData.adicional = input.adicional;
      if (input.esCobrado !== undefined) updateData.esCobrado = input.esCobrado;
      if (input.observaciones !== undefined) updateData.observaciones = input.observaciones;

      await tx.valorizacionItem.update({
        where: { idValorizacionItem },
        data: updateData,
      });

      await recalculateHeaderTotalsTx(
        tx,
        existing.idValorizacion,
        existing.valorizacion.moneda as Moneda,
        actorId,
      );

      return existing.idValorizacion;
    });

    return this.getById(idValorizacion);
  },

  async removeItem(
    idValorizacionItem: string,
    actorId?: string | null,
  ): Promise<ValorizacionDetalleDto> {
    const idValorizacion = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.valorizacionItem.findFirst({
        where: { idValorizacionItem, eliminadoEn: null },
        include: {
          valorizacion: {
            select: {
              idValorizacion: true,
              estado: true,
              moneda: true,
              eliminadoEn: true,
            },
          },
        },
      });

      if (!existing || existing.valorizacion.eliminadoEn) {
        throw new AppError(404, 'VALORIZACION_ITEM_NOT_FOUND', 'El ítem de valorización no existe.');
      }

      if (!esEditableCompleto(existing.valorizacion.estado as EstadoValorizacion)) {
        throw new AppError(
          409,
          'VALORIZACION_LOCKED',
          'Solo se pueden eliminar ítems cuando la valorización está en Borrador u Observada.',
        );
      }

      await tx.valorizacionItem.update({
        where: { idValorizacionItem },
        data: buildSoftDeleteData(actorId, false),
      });

      await recalculateHeaderTotalsTx(
        tx,
        existing.idValorizacion,
        existing.valorizacion.moneda as Moneda,
        actorId,
      );

      return existing.idValorizacion;
    });

    return this.getById(idValorizacion);
  },

  async generateCorrectivosTemplate(
    idValorizacion: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const val = await prisma.valorizacion.findFirst({
      where: { idValorizacion, eliminadoEn: null },
      select: { codigoValorizacion: true, moneda: true },
    });

    if (!val) {
      throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización solicitada no existe.');
    }

    const buffer = await buildValorizacionCorrectivosTemplate(val.moneda as Moneda);
    const safeCode = val.codigoValorizacion.replace(/[^A-Za-z0-9_-]/g, '_');
    return {
      buffer,
      fileName: `plantilla-correctivos-${safeCode}.xlsx`,
    };
  },

  async previewImportExcel(
    idValorizacion: string,
    buffer: Buffer,
    defaultIdUnidad?: string | null,
  ): Promise<ValorizacionExcelPreviewResponseDto> {
    const val = await prisma.valorizacion.findFirst({
      where: { idValorizacion, eliminadoEn: null },
      select: { idValorizacion: true, estado: true, moneda: true },
    });

    if (!val) {
      throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización solicitada no existe.');
    }

    if (!esEditableCompleto(val.estado as EstadoValorizacion)) {
      throw new AppError(
        409,
        'VALORIZACION_LOCKED',
        'Solo se pueden importar ítems cuando la valorización está en Borrador u Observada.',
      );
    }

    const parsed = await parseValorizacionExcelBuffer(buffer, val.moneda as Moneda);

    const unidades = await prisma.unidad.findMany({
      where: { eliminadoEn: null },
      select: { idUnidad: true, placa: true },
    });

    const unidadByKey = new Map<string, { idUnidad: string; placa: string }>();
    const unidadById = new Map<string, { idUnidad: string; placa: string }>();
    for (const u of unidades) {
      unidadById.set(u.idUnidad, u);
      const key = u.placa.toUpperCase().replace(/[^A-Z0-9]/g, '');
      unidadByKey.set(key, u);
    }

    const defaultUnidad = defaultIdUnidad ? (unidadById.get(defaultIdUnidad) ?? null) : null;
    if (defaultIdUnidad && !defaultUnidad) {
      throw new AppError(404, 'UNIDAD_NOT_FOUND', 'La unidad seleccionada por defecto no existe.');
    }

    const advertencias: ValorizacionExcelRowIssueDto[] = [...parsed.advertencias];
    const items: ValorizacionExcelPreviewItemDto[] = parsed.items.map((row) => {
      let idUnidadResuelta: string | null = defaultUnidad?.idUnidad ?? null;
      let placaResuelta: string | null = defaultUnidad?.placa ?? null;
      let placaNoEncontrada = false;

      if (row.placa) {
        const key = row.placa.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const found = unidadByKey.get(key);
        if (found) {
          idUnidadResuelta = found.idUnidad;
          placaResuelta = found.placa;
        } else {
          idUnidadResuelta = defaultUnidad?.idUnidad ?? null;
          placaResuelta = row.placa;
          placaNoEncontrada = true;
          advertencias.push({
            fila: row.fila,
            mensaje: `La placa "${row.placa}" no existe en Flota; el ítem se importará conservándola en observaciones.`,
          });
        }
      }

      return {
        fila: row.fila,
        descripcion: row.descripcion,
        placa: placaResuelta,
        idUnidadResuelta,
        placaNoEncontrada,
        cantidad: row.cantidad,
        costoPen: row.costoPen,
        costoUsd: row.costoUsd,
        precioUnit: row.precioUnit,
        totalLinea: row.totalLinea,
        observaciones: row.observaciones,
      };
    });

    return {
      hojaUsada: parsed.hojaUsada,
      moneda: parsed.moneda,
      tipoCambio: parsed.tipoCambio,
      markupPorcentaje: parsed.markupPorcentaje,
      items,
      filasOmitidas: parsed.filasOmitidas,
      errores: parsed.errores,
      advertencias,
      totalEstimadoSinIgv: parsed.totalEstimadoSinIgv.toFixed(2),
    };
  },

  async importItemsFromExcel(
    idValorizacion: string,
    buffer: Buffer,
    defaultIdUnidad?: string | null,
    actorId?: string | null,
  ): Promise<ValorizacionExcelImportResponseDto> {
    const preview = await this.previewImportExcel(idValorizacion, buffer, defaultIdUnidad);

    if (preview.errores.length > 0) {
      throw new AppError(
        400,
        'EXCEL_IMPORT_ERRORS',
        preview.errores[0]?.mensaje ?? 'El archivo Excel contiene errores que deben corregirse.',
      );
    }

    if (preview.items.length === 0) {
      throw new AppError(
        400,
        'EXCEL_IMPORT_EMPTY',
        'No se encontraron ítems válidos para importar desde el archivo Excel.',
      );
    }

    await rawPrisma.$transaction(async (tx) => {
      const val = await tx.valorizacion.findFirst({
        where: { idValorizacion, eliminadoEn: null },
        select: {
          idValorizacion: true,
          estado: true,
          moneda: true,
          periodoInicio: true,
          periodoFin: true,
        },
      });

      if (!val) {
        throw new AppError(404, 'VALORIZACION_NOT_FOUND', 'La valorización solicitada no existe.');
      }

      if (!esEditableCompleto(val.estado as EstadoValorizacion)) {
        throw new AppError(
          409,
          'VALORIZACION_LOCKED',
          'Solo se pueden importar ítems cuando la valorización está en Borrador u Observada.',
        );
      }

      const maxOrderRow = await tx.valorizacionItem.aggregate({
        where: { idValorizacion, eliminadoEn: null },
        _max: { orden: true },
      });
      const startOrden = (maxOrderRow._max.orden ?? 0) + 1;

      const itemsToCreate: Prisma.ValorizacionItemCreateManyInput[] = preview.items.map(
        (item, idx) => {
          const obsParts: string[] = [];
          if (item.placaNoEncontrada && item.placa) {
            obsParts.push(`Placa ref.: ${item.placa}`);
          }
          if (item.observaciones) {
            obsParts.push(item.observaciones);
          }
          const obsFinal = obsParts.length > 0 ? obsParts.join(' · ').slice(0, 500) : null;

          const totalLinea = calcularTotalLineaValorizacion({
            cantidad: item.cantidad,
            precioUnit: item.precioUnit,
            adicional: 0,
            esCobrado: true,
          });

          return {
            idValorizacion,
            idCotizacionItem: null,
            idUnidad: item.idUnidadResuelta,
            idTarifaServicio: null,
            idProveedor: null,
            idServicio: null,
            orden: startOrden + idx,
            tipoConcepto: 'CORR',
            descripcion: item.descripcion,
            fechaInicio: val.periodoInicio,
            fechaFin: val.periodoFin,
            cantidad: item.cantidad,
            precioUnit: item.precioUnit,
            descripcionAdicional: null,
            adicional: 0,
            totalLinea,
            esCobrado: true,
            observaciones: obsFinal,
            idCreadoPor: actorId ?? null,
            idActualizadoPor: actorId ?? null,
          };
        },
      );

      await tx.valorizacionItem.createMany({ data: itemsToCreate });

      await recalculateHeaderTotalsTx(tx, idValorizacion, val.moneda as Moneda, actorId);
    });

    const valorizacion = await this.getById(idValorizacion);
    return {
      valorizacion,
      itemsImportados: preview.items.length,
      filasOmitidas: preview.filasOmitidas,
      advertencias: preview.advertencias,
    };
  },
};
