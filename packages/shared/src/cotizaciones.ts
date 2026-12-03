import type { Moneda } from './domain.js';
import type {
  ModalidadOperativa,
  ModalidadServicio,
  UnidadCobroTarifa,
} from './maestros.js';

export const CANALES_ORIGEN_COTIZACION = ['WEB', 'WHATSAPP', 'CORREO'] as const;
export type CanalOrigenCotizacion = (typeof CANALES_ORIGEN_COTIZACION)[number];

export const CANAL_ORIGEN_COTIZACION_LABELS: Record<CanalOrigenCotizacion, string> = {
  WEB: 'Portal Web',
  WHATSAPP: 'WhatsApp',
  CORREO: 'Correo',
};

export const ESTADOS_COTIZACION = [
  'BORRADOR',
  'ENVIADA',
  'APROBADA',
  'RECHAZADA',
  'VENCIDA',
] as const;
export type EstadoCotizacion = (typeof ESTADOS_COTIZACION)[number];

export const ESTADO_COTIZACION_LABELS: Record<EstadoCotizacion, string> = {
  BORRADOR: 'Borrador',
  ENVIADA: 'Enviada',
  APROBADA: 'Aprobada',
  RECHAZADA: 'Rechazada',
  VENCIDA: 'Vencida',
};

export const TRANSICIONES_ESTADO_COTIZACION: Record<EstadoCotizacion, readonly EstadoCotizacion[]> =
  {
    BORRADOR: ['ENVIADA', 'RECHAZADA'],
    ENVIADA: ['APROBADA', 'RECHAZADA', 'VENCIDA', 'BORRADOR'],
    APROBADA: [],
    RECHAZADA: ['BORRADOR'],
    VENCIDA: ['BORRADOR'],
  };

export interface CotizacionClienteResumenDto {
  idCliente: string;
  codigoPrefijo: string;
  razonSocial: string;
  rucDni: string;
}

export interface CotizacionOperacionResumenDto {
  idOperacion: string;
  nombreOperacion: string;
  ciudadSede: string;
  requiereOc: boolean;
  requiereHes: boolean;
  requiereOs: boolean;
  requiereFirmaVal: boolean;
}

export interface CotizacionContactoResumenDto {
  idContacto: string;
  nombre: string;
  tipoContacto: string;
  telefono: string | null;
  email: string | null;
}

export function modalidadServicioUsaOperacion(modalidad: ModalidadServicio): boolean {
  return modalidad === 'REGULAR' || modalidad === 'SPOT';
}

export function modalidadServicioRequiereOperacion(modalidad: ModalidadServicio): boolean {
  return modalidad === 'REGULAR';
}

export interface CotizacionItemDto {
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
  cantidadPeriodos: string;
  unidadCobro: UnidadCobroTarifa;
  tarifaPactada: string;
  kmLibreIncluido: number | null;
  tarifaKmExcedente: string | null;
  tarifaProveedorPactada: string | null;
  rutaOSede: string | null;
  esOpcional: boolean;
  subtotalLinea: string;
  costoProveedorLinea: string | null;
  margenLinea: string | null;
  observaciones: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface CotizacionDto {
  idCotizacion: string;
  codigoCotizacion: string;
  idCliente: string;
  cliente: CotizacionClienteResumenDto;
  idOperacion: string | null;
  operacion: CotizacionOperacionResumenDto | null;
  idContacto: string | null;
  contacto: CotizacionContactoResumenDto | null;
  atencionNombre: string | null;
  canalOrigen: CanalOrigenCotizacion;
  modalidadServicio: ModalidadServicio;
  modalidadOperativa: ModalidadOperativa | null;
  moneda: Moneda;
  incluyeIgv: boolean;
  estado: EstadoCotizacion;
  fechaEmision: string;
  fechaVigencia: string | null;
  fechaAprobacion: string | null;
  vigenciaVencida: boolean;
  periodoServicio: string | null;
  condicionesPago: string | null;
  diasCredito: number | null;
  subtotalEstimado: string;
  igvEstimado: string;
  totalEstimado: string;
  motivoRechazo: string | null;
  observaciones: string | null;
  totalItems: number;
  totalItemsOpcionales: number;
  totalUnidadesSolicitadas: number;
  totalValorizacionesVinculadas: number;
  creadoEn: string;
  actualizadoEn: string;
}

export interface CotizacionResumenInternoDto {
  costoProveedorEstimado: string;
  margenBrutoEstimado: string;
  margenPorcentaje: string | null;
  itemsConProveedor: number;
}

export interface CotizacionDetalleDto extends CotizacionDto {
  items: CotizacionItemDto[];
  resumenInterno: CotizacionResumenInternoDto;
}

export interface CotizacionDisponibilidadDto {
  codigoCotizacion: { valor: string; disponible: boolean };
}

export interface CreateCotizacionItemInput {
  idTarifaServicio?: string | null;
  idServicio?: string | null;
  idUnidad?: string | null;
  idProveedorAsignado?: string | null;
  orden?: number;
  tipoUnidad?: string | null;
  descripcion: string;
  cantidadUnidades?: number;
  cantidadPeriodos?: number;
  unidadCobro: UnidadCobroTarifa;
  tarifaPactada: number;
  kmLibreIncluido?: number | null;
  tarifaKmExcedente?: number | null;
  tarifaProveedorPactada?: number | null;
  rutaOSede?: string | null;
  esOpcional?: boolean;
  observaciones?: string | null;
}

export type UpdateCotizacionItemInput = Partial<CreateCotizacionItemInput>;

export interface CreateCotizacionInput {
  codigoCotizacion?: string | null;
  idCliente: string;
  idOperacion?: string | null;
  idContacto?: string | null;
  atencionNombre?: string | null;
  canalOrigen: CanalOrigenCotizacion;
  modalidadServicio: ModalidadServicio;
  modalidadOperativa?: ModalidadOperativa | null;
  moneda: Moneda;
  incluyeIgv?: boolean;
  fechaEmision: string;
  fechaVigencia?: string | null;
  periodoServicio?: string | null;
  condicionesPago?: string | null;
  diasCredito?: number | null;
  observaciones?: string | null;
  items?: CreateCotizacionItemInput[];
}

export interface UpdateCotizacionInput {
  codigoCotizacion?: string;
  idCliente?: string;
  idOperacion?: string | null;
  idContacto?: string | null;
  atencionNombre?: string | null;
  canalOrigen?: CanalOrigenCotizacion;
  modalidadServicio?: ModalidadServicio;
  modalidadOperativa?: ModalidadOperativa | null;
  moneda?: Moneda;
  incluyeIgv?: boolean;
  fechaEmision?: string;
  fechaVigencia?: string | null;
  periodoServicio?: string | null;
  condicionesPago?: string | null;
  diasCredito?: number | null;
  observaciones?: string | null;
}

export interface CambiarEstadoCotizacionInput {
  estado: EstadoCotizacion;
  fechaAprobacion?: string | null;
  motivoRechazo?: string | null;
}
