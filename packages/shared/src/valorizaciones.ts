import type { EstadoValorizacion, Moneda } from './domain.js';
import type { ModalidadServicio } from './maestros.js';

export const TIPOS_VALORIZACION = ['REG', 'SPOT', 'KM', 'CORR'] as const;
export type TipoValorizacion = (typeof TIPOS_VALORIZACION)[number];

export const TIPO_VALORIZACION_LABELS: Record<TipoValorizacion, string> = {
  REG: 'Alquiler Regular',
  SPOT: 'Servicio Spot',
  KM: 'Exceso de Kilometraje',
  CORR: 'Correctivo / Adicional',
};

export const TIPOS_CONCEPTO_VALORIZACION = ['REG', 'SPOT', 'KM', 'CORR', 'RETEN'] as const;
export type TipoConceptoValorizacion = (typeof TIPOS_CONCEPTO_VALORIZACION)[number];

export const TIPO_CONCEPTO_VALORIZACION_LABELS: Record<TipoConceptoValorizacion, string> = {
  REG: 'Alquiler Regular',
  SPOT: 'Servicio Spot',
  KM: 'Exceso de KM',
  CORR: 'Correctivo / Adicional',
  RETEN: 'Unidad Retén',
};

export const TRANSICIONES_ESTADO_VALORIZACION: Record<
  EstadoValorizacion,
  readonly EstadoValorizacion[]
> = {
  BORR: ['ENV', 'POSP'],
  ENV: ['APROB', 'OBS', 'POSP', 'BORR'],
  OBS: ['ENV', 'BORR', 'POSP'],
  APROB: ['LISTA', 'OBS'],
  LISTA: [],
  POSP: ['BORR'],
};

export interface ValorizacionClienteResumenDto {
  idCliente: string;
  codigoPrefijo: string;
  razonSocial: string;
  rucDni: string;
}

export interface ValorizacionOperacionResumenDto {
  idOperacion: string;
  nombreOperacion: string;
  ciudadSede: string;
  diaCorteMensual: number | null;
  requiereOc: boolean;
  requiereHes: boolean;
  requiereOs: boolean;
  requiereFirmaVal: boolean;
}

export interface ValorizacionCotizacionResumenDto {
  idCotizacion: string;
  codigoCotizacion: string;
  modalidadServicio: ModalidadServicio;
  moneda: Moneda;
  diasCredito: number | null;
}

export interface ValorizacionItemDto {
  idValorizacionItem: string;
  idValorizacion: string;
  orden: number;
  idCotizacionItem: string | null;
  idUnidad: string | null;
  unidad: {
    idUnidad: string;
    placa: string;
    marca: string;
    modelo: string;
    tipoUnidad: string;
  } | null;
  idTarifaServicio: string | null;
  tarifaServicio: {
    idTarifaServicio: string;
    codigo: string;
    descripcion: string;
  } | null;
  idProveedor: string | null;
  proveedor: {
    idProveedor: string;
    nomProveedor: string;
    docProveedor: string;
  } | null;
  idServicio: string | null;
  servicio: {
    idServicio: string;
    codigo: string;
    nombreServicio: string;
  } | null;
  tipoConcepto: TipoConceptoValorizacion;
  descripcion: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  diasPeriodo: number | null;
  cantidad: string;
  precioUnit: string;
  descripcionAdicional: string | null;
  adicional: string;
  totalLinea: string;
  esCobrado: boolean;
  observaciones: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ValorizacionDto {
  idValorizacion: string;
  codigoValorizacion: string;
  idCliente: string;
  cliente: ValorizacionClienteResumenDto;
  idOperacion: string | null;
  operacion: ValorizacionOperacionResumenDto | null;
  idCotizacion: string | null;
  cotizacion: ValorizacionCotizacionResumenDto | null;
  fechaEmision: string;
  periodoInicio: string;
  periodoFin: string;
  tipoValorizacion: TipoValorizacion;
  moneda: Moneda;
  subtotal: string;
  igv: string;
  total: string;
  numOc: string | null;
  numHes: string | null;
  numOs: string | null;
  firma: string | null;
  estado: EstadoValorizacion;
  condiciones: string | null;
  observaciones: string | null;
  motivoObservacion: string | null;
  totalItems: number;
  totalItemsSinCobro: number;
  requisitosPendientes: string[];
  creadoEn: string;
  actualizadoEn: string;
}

export interface ValorizacionDetalleDto extends ValorizacionDto {
  items: ValorizacionItemDto[];
}

export interface ValorizacionDisponibilidadDto {
  codigoValorizacion: { valor: string; disponible: boolean };
}

export interface CreateValorizacionItemInput {
  idCotizacionItem?: string | null;
  idUnidad?: string | null;
  idTarifaServicio?: string | null;
  idProveedor?: string | null;
  idServicio?: string | null;
  orden?: number;
  tipoConcepto: TipoConceptoValorizacion;
  descripcion: string;
  fechaInicio?: string | null;
  fechaFin?: string | null;
  cantidad?: number;
  precioUnit: number;
  descripcionAdicional?: string | null;
  adicional?: number;
  esCobrado?: boolean;
  observaciones?: string | null;
}

export type UpdateValorizacionItemInput = Partial<CreateValorizacionItemInput>;

export interface CreateValorizacionInput {
  codigoValorizacion?: string | null;
  idCliente: string;
  idOperacion?: string | null;
  idCotizacion?: string | null;
  fechaEmision: string;
  periodoInicio: string;
  periodoFin: string;
  tipoValorizacion: TipoValorizacion;
  moneda: Moneda;
  numOc?: string | null;
  numHes?: string | null;
  numOs?: string | null;
  firma?: string | null;
  condiciones?: string | null;
  observaciones?: string | null;
  importarItemsCotizacion?: boolean;
  items?: CreateValorizacionItemInput[];
}

export interface UpdateValorizacionInput {
  codigoValorizacion?: string;
  idCliente?: string;
  idOperacion?: string | null;
  idCotizacion?: string | null;
  fechaEmision?: string;
  periodoInicio?: string;
  periodoFin?: string;
  tipoValorizacion?: TipoValorizacion;
  moneda?: Moneda;
  numOc?: string | null;
  numHes?: string | null;
  numOs?: string | null;
  firma?: string | null;
  condiciones?: string | null;
  observaciones?: string | null;
}

export interface CambiarEstadoValorizacionInput {
  estado: EstadoValorizacion;
  motivoObservacion?: string | null;
  numOc?: string | null;
  numHes?: string | null;
  numOs?: string | null;
  firma?: string | null;
}

export interface ValorizacionExcelPreviewItemDto {
  fila: number;
  descripcion: string;
  placa: string | null;
  idUnidadResuelta: string | null;
  placaNoEncontrada: boolean;
  cantidad: number;
  costoPen: number | null;
  costoUsd: number | null;
  precioUnit: number;
  totalLinea: number;
  observaciones: string | null;
}

export interface ValorizacionExcelRowIssueDto {
  fila: number;
  mensaje: string;
}

export interface ValorizacionExcelPreviewResponseDto {
  hojaUsada: string;
  moneda: Moneda;
  tipoCambio: number | null;
  markupPorcentaje: number | null;
  items: ValorizacionExcelPreviewItemDto[];
  filasOmitidas: number;
  errores: ValorizacionExcelRowIssueDto[];
  advertencias: ValorizacionExcelRowIssueDto[];
  totalEstimadoSinIgv: string;
}

export interface ValorizacionExcelImportResponseDto {
  valorizacion: ValorizacionDetalleDto;
  itemsImportados: number;
  filasOmitidas: number;
  advertencias: ValorizacionExcelRowIssueDto[];
}
