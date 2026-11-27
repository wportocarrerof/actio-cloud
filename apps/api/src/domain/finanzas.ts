import type { Moneda } from '@actio/shared';

export const IGV_PORCENTAJE = 0.18;

/**
 * Redondeo monetario controlado a 2 decimales (half-up) evitando deriva binaria flotante.
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error('El monto debe ser un número finito');
  }
  const sign = value < 0 ? -1 : 1;
  const scaled = Math.abs(value) * 100;
  return (sign * Math.round(scaled + 1e-9)) / 100;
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

  const subtotalCentavos = items.reduce((acc, item) => {
    if (!item.esCobrado) {
      return acc;
    }
    if (item.cantidad < 0 || item.precioUnit < 0 || (item.adicional ?? 0) < 0) {
      throw new Error('Los montos y cantidades de un ítem no pueden ser negativos');
    }
    const linea = roundMoney(item.cantidad * item.precioUnit + (item.adicional ?? 0));
    return acc + Math.round(linea * 100);
  }, 0);

  const subtotal = subtotalCentavos / 100;
  const igv = afectoIgv ? roundMoney(subtotal * IGV_PORCENTAJE) : 0;
  const total = roundMoney(subtotal + igv);

  return { moneda, subtotal, igv, total };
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
  if (kmRecorridos < 0 || kmIncluidos < 0 || tarifaKmAdicional < 0) {
    throw new Error('Los valores de kilometraje y tarifa no pueden ser negativos');
  }

  const kmExcedentes = Math.max(0, kmRecorridos - kmIncluidos);
  const montoExceso = roundMoney(kmExcedentes * tarifaKmAdicional);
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
  if (costoBase < 0 || tipoCambio <= 0 || markupPorcentaje < 0) {
    throw new Error('Parámetros inválidos para el cálculo de incidencia');
  }

  return roundMoney(costoBase * tipoCambio * (markupPorcentaje / 100));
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
