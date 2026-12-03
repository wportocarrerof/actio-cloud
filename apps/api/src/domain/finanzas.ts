import type { Moneda } from '@actio/shared';
import { Prisma } from '@prisma/client';

const Decimal = Prisma.Decimal;
const IGV_DECIMAL = new Decimal('0.18');
const HUNDRED_DECIMAL = new Decimal(100);

export const IGV_PORCENTAJE = 0.18;

function toMoneyDecimal(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Redondeo monetario controlado a 2 decimales (half-up) usando aritmética decimal exacta
 * para evitar deriva binaria flotante (IEEE-754).
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error('El monto debe ser un número finito');
  }
  const rounded = toMoneyDecimal(new Decimal(value)).toNumber();
  return Object.is(rounded, -0) ? 0 : rounded;
}

export interface ItemValorizacionCalculo {
  cantidad: number;
  precioUnit: number;
  adicional?: number;
  esCobrado: boolean;
}

export interface TotalesValorizacion {
  moneda: Moneda;
  subtotal: number;
  igv: number;
  total: number;
}

/**
 * Calcula subtotal, IGV (18%) y total de una valorización respetando una única moneda
 * y excluyendo ítems sin cobro al cliente (ej. unidad retén asumida por Actio).
 */
export function calcularTotalesValorizacion(params: {
  moneda: Moneda;
  items: readonly ItemValorizacionCalculo[];
  afectoIgv?: boolean;
}): TotalesValorizacion {
  const { moneda, items, afectoIgv = true } = params;

  let subtotalDec = new Decimal(0);
  for (const item of items) {
    if (!item.esCobrado) {
      continue;
    }
    const adicional = item.adicional ?? 0;
    if (
      !Number.isFinite(item.cantidad) ||
      !Number.isFinite(item.precioUnit) ||
      !Number.isFinite(adicional)
    ) {
      throw new Error('El monto debe ser un número finito');
    }
    if (item.cantidad < 0 || item.precioUnit < 0 || adicional < 0) {
      throw new Error('Los montos y cantidades de un ítem no pueden ser negativos');
    }
    const linea = toMoneyDecimal(
      new Decimal(item.cantidad).mul(new Decimal(item.precioUnit)).plus(new Decimal(adicional)),
    );
    subtotalDec = subtotalDec.plus(linea);
  }

  subtotalDec = toMoneyDecimal(subtotalDec);
  const igvDec = afectoIgv ? toMoneyDecimal(subtotalDec.mul(IGV_DECIMAL)) : new Decimal(0);
  const totalDec = toMoneyDecimal(subtotalDec.plus(igvDec));

  return {
    moneda,
    subtotal: subtotalDec.toNumber(),
    igv: igvDec.toNumber(),
    total: totalDec.toNumber(),
  };
}

/**
 * Calcula kilómetros excedentes y monto a cobrar sobre el kilometraje libre contratado.
 */
export function calcularExcesoKm(params: {
  kmRecorridos: number;
  kmIncluidos: number;
  tarifaKmAdicional: number;
}): { kmExcedentes: number; montoExceso: number } {
  const { kmRecorridos, kmIncluidos, tarifaKmAdicional } = params;
  if (
    !Number.isFinite(kmRecorridos) ||
    !Number.isFinite(kmIncluidos) ||
    !Number.isFinite(tarifaKmAdicional)
  ) {
    throw new Error('El monto debe ser un número finito');
  }
  if (kmRecorridos < 0 || kmIncluidos < 0 || tarifaKmAdicional < 0) {
    throw new Error('Los valores de kilometraje y tarifa no pueden ser negativos');
  }

  const kmExcedentes = Math.max(0, kmRecorridos - kmIncluidos);
  const montoExceso = toMoneyDecimal(
    new Decimal(kmExcedentes).mul(new Decimal(tarifaKmAdicional)),
  ).toNumber();
  return { kmExcedentes, montoExceso };
}

/**
 * Calcula el monto a trasladar al cliente en una incidencia/reparación aplicando
 * tipo de cambio y margen comercial (markup, ej. 125% = factor 1.25).
 */
export function calcularMontoIncidencia(params: {
  costoBase: number;
  tipoCambio?: number;
  markupPorcentaje: number;
}): number {
  const { costoBase, tipoCambio = 1, markupPorcentaje } = params;
  if (
    !Number.isFinite(costoBase) ||
    !Number.isFinite(tipoCambio) ||
    !Number.isFinite(markupPorcentaje)
  ) {
    throw new Error('El monto debe ser un número finito');
  }
  if (costoBase < 0 || tipoCambio <= 0 || markupPorcentaje < 0) {
    throw new Error('Parámetros inválidos para el cálculo de incidencia');
  }

  return toMoneyDecimal(
    new Decimal(costoBase)
      .mul(new Decimal(tipoCambio))
      .mul(new Decimal(markupPorcentaje))
      .div(HUNDRED_DECIMAL),
  ).toNumber();
}

/**
 * Calcula la fecha límite de validación SLA para valorizaciones de proveedores (default 48 h).
 */
export function calcularFechaLimiteValidacion(params: {
  fechaRecepcion: Date;
  plazoHoras?: number;
}): Date {
  const plazoHoras = params.plazoHoras ?? 48;
  if (plazoHoras <= 0) {
    throw new Error('El plazo SLA en horas debe ser mayor a cero');
  }

  return new Date(params.fechaRecepcion.getTime() + plazoHoras * 60 * 60 * 1000);
}
