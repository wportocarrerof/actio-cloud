export const TIPOS_CONTACTO = ['COM', 'OP', 'VAL'] as const;
export type TipoContacto = (typeof TIPOS_CONTACTO)[number];

export const TIPO_CONTACTO_LABELS: Record<TipoContacto, string> = {
  COM: 'Comercial',
  OP: 'Operaciones',
  VAL: 'Valorizaciones',
};

export interface ApiErrorResponse {
  error: string;
  code: string;
  details?: Record<string, string[]>;
}

export interface UbigeoDto {
  ubigeoDistInei: string;
  ubigeoDistReniec: string | null;
  ubigeoProvInei: string;
  ubigeoDeptInei: string;
  departamentoRegion: string;
  provincia: string;
  distrito: string;
}

export interface UbigeoDepartamentoDto {
  ubigeoDeptInei: string;
  departamentoRegion: string;
}

export interface UbigeoProvinciaDto {
  ubigeoProvInei: string;
  ubigeoDeptInei: string;
  provincia: string;
}

export interface ClienteDisponibilidadDto {
  codigoPrefijoDisponible?: boolean;
  rucDniDisponible?: boolean;
}

export interface ClienteDto {
  idCliente: string;
  rucDni: string;
  codigoPrefijo: string;
  ubigeoDistInei: string;
  razonSocial: string;
  direccion: string | null;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
  ubigeo: UbigeoDto;
  totalOperaciones: number;
  totalContactos: number;
}

export interface OperacionClienteDto {
  idOperacion: string;
  idCliente: string;
  ubigeoDistInei: string;
  nombreOperacion: string;
  ciudadSede: string;
  diaCorteMensual: number | null;
  requiereOc: boolean;
  requiereHes: boolean;
  requiereOs: boolean;
  requiereFirmaVal: boolean;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
  ubigeo: UbigeoDto;
  totalContactos: number;
}

export interface ContactoClienteDto {
  idContacto: string;
  idCliente: string;
  idOperacion: string | null;
  nombreOperacion: string | null;
  tipoContacto: TipoContacto;
  nombre: string;
  telefono: string | null;
  email: string | null;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ClienteDetalleDto extends ClienteDto {
  operaciones: OperacionClienteDto[];
  contactos: ContactoClienteDto[];
}

export interface CreateClienteInput {
  rucDni: string;
  codigoPrefijo: string;
  ubigeoDistInei: string;
  razonSocial: string;
  direccion?: string | null;
  activo?: boolean;
}

export type UpdateClienteInput = Partial<CreateClienteInput>;

export interface CreateOperacionInput {
  ubigeoDistInei: string;
  nombreOperacion: string;
  ciudadSede: string;
  diaCorteMensual?: number | null;
  requiereOc?: boolean;
  requiereHes?: boolean;
  requiereOs?: boolean;
  requiereFirmaVal?: boolean;
  activo?: boolean;
}

export type UpdateOperacionInput = Partial<CreateOperacionInput>;

export interface CreateContactoInput {
  idOperacion?: string | null;
  tipoContacto: TipoContacto;
  nombre: string;
  telefono?: string | null;
  email?: string | null;
  activo?: boolean;
}

export type UpdateContactoInput = Partial<CreateContactoInput>;

// ============================================================================
// Submódulo 1.2 — Proveedores y Cuentas Bancarias
// ============================================================================

export const TIPOS_CUENTA_BANCARIA = ['CORRIENTE', 'AHORROS', 'DETRACCION_BN'] as const;
export type TipoCuentaBancaria = (typeof TIPOS_CUENTA_BANCARIA)[number];

export const TIPO_CUENTA_BANCARIA_LABELS: Record<TipoCuentaBancaria, string> = {
  CORRIENTE: 'Cuenta Corriente',
  AHORROS: 'Cuenta de Ahorros',
  DETRACCION_BN: 'Detracción Banco de la Nación',
};

export interface ProveedorDisponibilidadDto {
  docProveedorDisponible?: boolean;
}

export interface CuentaBancariaProveedorDto {
  idCuentaBancaria: string;
  idProveedor: string;
  banco: string;
  tipoCuenta: TipoCuentaBancaria;
  moneda: 'PEN' | 'USD';
  numeroCuenta: string;
  cci: string | null;
  titular: string | null;
  esPrincipal: boolean;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ProveedorDto {
  idProveedor: string;
  nomProveedor: string;
  docProveedor: string;
  dirProveedor: string | null;
  nomContacto: string | null;
  telefProveedor: string | null;
  emailProveedor: string | null;
  ubigeoDistInei: string | null;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
  ubigeo: UbigeoDto | null;
  totalCuentas: number;
  totalUnidades: number;
  totalServicios: number;
}

export interface ProveedorDetalleDto extends ProveedorDto {
  cuentasBancarias: CuentaBancariaProveedorDto[];
  servicios: ProveedorServicioDto[];
  unidades: UnidadResumenDto[];
}

export interface CreateProveedorInput {
  nomProveedor: string;
  docProveedor: string;
  dirProveedor?: string | null;
  nomContacto?: string | null;
  telefProveedor?: string | null;
  emailProveedor?: string | null;
  ubigeoDistInei: string;
  activo?: boolean;
}

export type UpdateProveedorInput = Partial<CreateProveedorInput>;

export interface CreateCuentaBancariaInput {
  banco: string;
  tipoCuenta?: TipoCuentaBancaria;
  moneda?: 'PEN' | 'USD';
  numeroCuenta: string;
  cci?: string | null;
  titular?: string | null;
  esPrincipal?: boolean;
  activo?: boolean;
}

export type UpdateCuentaBancariaInput = Partial<CreateCuentaBancariaInput>;

// ============================================================================
// Submódulo 1.3 — Flota, Documentos Vehiculares, Servicios y Puente N:M
// ============================================================================

export const COMBUSTIBLES = [
  'GASOLINA',
  'DIESEL',
  'GNV',
  'GLP',
  'HIBRIDO',
  'ELECTRICO',
] as const;
export type Combustible = (typeof COMBUSTIBLES)[number];

export const COMBUSTIBLE_LABELS: Record<Combustible, string> = {
  GASOLINA: 'Gasolina',
  DIESEL: 'Diésel',
  GNV: 'GNV',
  GLP: 'GLP',
  HIBRIDO: 'Híbrido',
  ELECTRICO: 'Eléctrico',
};

export const ESTADOS_UNIDAD = ['DISPONIBLE', 'EN_SERVICIO', 'EN_MANTENIMIENTO'] as const;
export type EstadoUnidad = (typeof ESTADOS_UNIDAD)[number];

export const ESTADO_UNIDAD_LABELS: Record<EstadoUnidad, string> = {
  DISPONIBLE: 'Disponible',
  EN_SERVICIO: 'En Servicio',
  EN_MANTENIMIENTO: 'En Mantenimiento',
};

export const TIPOS_UNIDAD_SUGERIDOS = [
  'Camioneta Pickup',
  'SUV',
  'Minibús / Bus',
  'Van',
  'Furgón',
  'Sedán',
  'Camión',
] as const;

export const TIPOS_DOCUMENTO_UNIDAD = [
  'SOAT',
  'REVISION_TECNICA',
  'POLIZA',
  'HOMOLOGACION',
  'TARJETA_PROPIEDAD',
  'OTRO',
] as const;
export type TipoDocumentoUnidad = (typeof TIPOS_DOCUMENTO_UNIDAD)[number];

export const TIPO_DOCUMENTO_UNIDAD_LABELS: Record<TipoDocumentoUnidad, string> = {
  SOAT: 'SOAT',
  REVISION_TECNICA: 'Revisión Técnica',
  POLIZA: 'Póliza de Seguro',
  HOMOLOGACION: 'Homologación',
  TARJETA_PROPIEDAD: 'Tarjeta de Propiedad',
  OTRO: 'Otro',
};

export const ESTADOS_VIGENCIA_DOCUMENTO = [
  'VIGENTE',
  'POR_VENCER',
  'VENCIDO',
  'SIN_VENCIMIENTO',
] as const;
export type EstadoVigenciaDocumento = (typeof ESTADOS_VIGENCIA_DOCUMENTO)[number];

export const ESTADO_VIGENCIA_LABELS: Record<EstadoVigenciaDocumento, string> = {
  VIGENTE: 'Vigente',
  POR_VENCER: 'Por vencer',
  VENCIDO: 'Vencido',
  SIN_VENCIMIENTO: 'Sin vencimiento',
};

export const ALERTAS_MANTENIMIENTO = ['OK', 'PROXIMO', 'VENCIDO'] as const;
export type AlertaMantenimiento = (typeof ALERTAS_MANTENIMIENTO)[number];

export const CATEGORIAS_FOTO_UNIDAD = [
  'FRONTAL',
  'POSTERIOR',
  'LATERAL_IZQ',
  'LATERAL_DER',
  'INTERIOR',
  'TABLERO_ODOMETRO',
  'MOTOR',
  'OTRO',
] as const;
export type CategoriaFotoUnidad = (typeof CATEGORIAS_FOTO_UNIDAD)[number];

export const CATEGORIA_FOTO_UNIDAD_LABELS: Record<CategoriaFotoUnidad, string> = {
  FRONTAL: 'Frontal',
  POSTERIOR: 'Posterior',
  LATERAL_IZQ: 'Lateral izquierdo',
  LATERAL_DER: 'Lateral derecho',
  INTERIOR: 'Interior / Cabina',
  TABLERO_ODOMETRO: 'Tablero / Odómetro',
  MOTOR: 'Motor',
  OTRO: 'Detalle / Otro',
};

export const FOTO_UNIDAD_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type FotoUnidadMimeType = (typeof FOTO_UNIDAD_MIME_TYPES)[number];

export const FOTO_UNIDAD_MAX_BYTES = 8 * 1024 * 1024; // 8 MiB
export const MAX_FOTOS_POR_UNIDAD = 30;

export const DOCUMENTO_ADJUNTO_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type DocumentoAdjuntoMimeType = (typeof DOCUMENTO_ADJUNTO_MIME_TYPES)[number];

export const DOCUMENTO_ADJUNTO_MAX_BYTES = 10 * 1024 * 1024; // 10 MiB

export interface ArchivoAdjuntoDto {
  idArchivo: string;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  url: string;
  urlDescarga: string;
  creadoEn: string;
}

export interface UnidadFotoDto {
  idFotoUnidad: string;
  idUnidad: string;
  idArchivo: string;
  categoria: CategoriaFotoUnidad;
  descripcion: string | null;
  fechaToma: string | null;
  orden: number;
  esPortada: boolean;
  archivo: ArchivoAdjuntoDto;
  creadoEn: string;
  actualizadoEn: string;
}

export interface UpdateUnidadFotoInput {
  categoria?: CategoriaFotoUnidad;
  descripcion?: string | null;
  fechaToma?: string | null;
  orden?: number;
  esPortada?: boolean;
}

export const CATEGORIAS_SERVICIO = [
  'FLOTA',
  'PERSONAL',
  'VIATICOS',
  'ADICIONAL',
  'CORRECTIVO',
  'GENERAL',
] as const;
export type CategoriaServicio = (typeof CATEGORIAS_SERVICIO)[number];

export const CATEGORIA_SERVICIO_LABELS: Record<CategoriaServicio, string> = {
  FLOTA: 'Flota / Alquiler',
  PERSONAL: 'Personal / Conductor',
  VIATICOS: 'Viáticos',
  ADICIONAL: 'Adicional Operativo',
  CORRECTIVO: 'Correctivo / Taller',
  GENERAL: 'Servicios Generales',
};

export const UNIDADES_MEDIDA = ['DIA', 'MES', 'KM', 'HORA', 'SERVICIO', 'UNIDAD'] as const;
export type UnidadMedida = (typeof UNIDADES_MEDIDA)[number];

export const UNIDAD_MEDIDA_LABELS: Record<UnidadMedida, string> = {
  DIA: 'Día',
  MES: 'Mes',
  KM: 'Kilómetro',
  HORA: 'Hora',
  SERVICIO: 'Servicio',
  UNIDAD: 'Unidad',
};

export const VINCULOS_UNIDAD = ['OBLIGATORIA', 'OPCIONAL', 'NO_APLICA'] as const;
export type VinculoUnidad = (typeof VINCULOS_UNIDAD)[number];

export const VINCULO_UNIDAD_LABELS: Record<VinculoUnidad, string> = {
  OBLIGATORIA: 'Unidad obligatoria',
  OPCIONAL: 'Unidad opcional',
  NO_APLICA: 'No aplica unidad',
};

export interface UnidadDisponibilidadDto {
  placaDisponible: boolean;
}

export interface UnidadResumenProveedorDto {
  idProveedor: string;
  nomProveedor: string;
  docProveedor: string;
  activo: boolean;
}

export interface UnidadDocumentoDto {
  idDocumentoUnidad: string;
  idUnidad: string;
  idArchivo: string | null;
  archivo: ArchivoAdjuntoDto | null;
  tipoDocumento: TipoDocumentoUnidad;
  numeroDocumento: string | null;
  entidadEmisora: string | null;
  fechaEmision: string | null;
  fechaVencimiento: string | null;
  observaciones: string | null;
  activo: boolean;
  estadoVigencia: EstadoVigenciaDocumento;
  diasParaVencer: number | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface UnidadDto {
  idUnidad: string;
  idProveedor: string | null;
  proveedor: UnidadResumenProveedorDto | null;
  esPropia: boolean;
  placa: string;
  marca: string;
  modelo: string;
  tipoUnidad: string;
  combustible: Combustible;
  color: string | null;
  anio: number | null;
  kilometraje: number;
  intervaloMantKm: number;
  kmProximoMantenimiento: number;
  kmRestantesMantenimiento: number;
  alertaMantenimiento: AlertaMantenimiento;
  estado: EstadoUnidad;
  fotosUrls: string[];
  totalFotos: number;
  fotoPortadaUrl: string | null;
  activo: boolean;
  totalDocumentos: number;
  documentosPorVencer: number;
  documentosVencidos: number;
  creadoEn: string;
  actualizadoEn: string;
}

export interface UnidadDetalleDto extends UnidadDto {
  documentos: UnidadDocumentoDto[];
  fotos: UnidadFotoDto[];
}

export interface UnidadResumenDto {
  idUnidad: string;
  placa: string;
  marca: string;
  modelo: string;
  tipoUnidad: string;
  anio: number | null;
  estado: EstadoUnidad;
  kilometraje: number;
  activo: boolean;
  fotoPortadaUrl: string | null;
}

export interface CreateUnidadInput {
  idProveedor?: string | null;
  placa: string;
  marca: string;
  modelo: string;
  tipoUnidad: string;
  combustible: Combustible;
  color?: string | null;
  anio?: number | null;
  kilometraje?: number;
  intervaloMantKm?: number;
  estado?: EstadoUnidad;
  fotosUrls?: string[];
  activo?: boolean;
}

export type UpdateUnidadInput = Partial<CreateUnidadInput>;

export interface CreateUnidadDocumentoInput {
  tipoDocumento: TipoDocumentoUnidad;
  numeroDocumento?: string | null;
  entidadEmisora?: string | null;
  fechaEmision?: string | null;
  fechaVencimiento?: string | null;
  observaciones?: string | null;
  activo?: boolean;
}

export type UpdateUnidadDocumentoInput = Partial<CreateUnidadDocumentoInput>;

export interface ServicioDto {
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
  totalProveedores?: number;
  totalTarifas?: number;
  creadoEn?: string;
  actualizadoEn?: string;
}

export interface ProveedorServicioDto {
  idProveedorServicio: string;
  idProveedor: string;
  idServicio: string;
  servicio: ServicioDto;
  descripcionTarifa: string;
  moneda: 'PEN' | 'USD' | null;
  costoReferencial: string | null;
  unidadMedida: UnidadMedida | null;
  unidadMedidaEfectiva: UnidadMedida;
  observaciones: string | null;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ProveedorServicioListadoDto extends ProveedorServicioDto {
  proveedor: UnidadResumenProveedorDto;
}

export interface CreateProveedorServicioInput {
  idServicio: string;
  descripcionTarifa: string;
  moneda?: 'PEN' | 'USD' | null;
  costoReferencial?: number | string | null;
  unidadMedida?: UnidadMedida | null;
  observaciones?: string | null;
  activo?: boolean;
}

export interface UpdateProveedorServicioInput {
  descripcionTarifa?: string;
  moneda?: 'PEN' | 'USD' | null;
  costoReferencial?: number | string | null;
  unidadMedida?: UnidadMedida | null;
  observaciones?: string | null;
  activo?: boolean;
}

// ============================================================================
// Submódulo 1.4 — Catálogo Maestro de Servicios y Tarifarios Comerciales
// ============================================================================

export const MODALIDADES_SERVICIO = [
  'REGULAR',
  'SPOT',
  'IMPLEMENTACION',
  'CORRECTIVO',
] as const;
export type ModalidadServicio = (typeof MODALIDADES_SERVICIO)[number];

export const MODALIDAD_SERVICIO_LABELS: Record<ModalidadServicio, string> = {
  REGULAR: 'Alquiler Regular',
  SPOT: 'Spot / Traslado',
  IMPLEMENTACION: 'Implementación / Proyecto',
  CORRECTIVO: 'Correctivo / Reparación',
};

export const MODALIDADES_OPERATIVA = ['MAQUINA_SECA', 'TODO_COSTO'] as const;
export type ModalidadOperativa = (typeof MODALIDADES_OPERATIVA)[number];

export const MODALIDAD_OPERATIVA_LABELS: Record<ModalidadOperativa, string> = {
  MAQUINA_SECA: 'Máquina Seca',
  TODO_COSTO: 'Todo Costo',
};

export const UNIDADES_COBRO_TARIFA = ['MENSUAL', 'DIARIO', 'RUTA', 'SERVICIO', 'UNIDAD'] as const;
export type UnidadCobroTarifa = (typeof UNIDADES_COBRO_TARIFA)[number];

export const UNIDAD_COBRO_TARIFA_LABELS: Record<UnidadCobroTarifa, string> = {
  MENSUAL: 'Mensual',
  DIARIO: 'Diario',
  RUTA: 'Por ruta',
  SERVICIO: 'Por servicio',
  UNIDAD: 'Por unidad',
};

export const ESTADOS_VIGENCIA_TARIFA = ['VIGENTE', 'PROGRAMADA', 'VENCIDA'] as const;
export type EstadoVigenciaTarifa = (typeof ESTADOS_VIGENCIA_TARIFA)[number];

export const ESTADO_VIGENCIA_TARIFA_LABELS: Record<EstadoVigenciaTarifa, string> = {
  VIGENTE: 'Vigente',
  PROGRAMADA: 'Programada',
  VENCIDA: 'Vencida',
};

export function servicioUsaCamposFlota(
  servicio: Pick<ServicioDto, 'categoria' | 'vinculoUnidad' | 'requiereKm' | 'aplicaModalidad'>,
): boolean {
  return (
    servicio.categoria === 'FLOTA' ||
    servicio.vinculoUnidad === 'OBLIGATORIA' ||
    servicio.requiereKm ||
    servicio.aplicaModalidad
  );
}

export interface ServicioDisponibilidadDto {
  codigoDisponible: boolean;
  nombreDisponible: boolean;
}

export interface CreateServicioInput {
  codigo?: string | null;
  nombreServicio: string;
  categoria?: CategoriaServicio;
  unidadMedida?: UnidadMedida;
  vinculoUnidad?: VinculoUnidad;
  requiereKm?: boolean;
  aplicaModalidad?: boolean;
  esTercerizable?: boolean;
  descripcion?: string | null;
  activo?: boolean;
}

export type UpdateServicioInput = Partial<CreateServicioInput>;

export interface TarifarioDisponibilidadDto {
  codigoDisponible: boolean;
}

export interface TarifarioServicioResumenServicioDto {
  idServicio: string;
  codigo: string;
  nombreServicio: string;
  categoria: CategoriaServicio;
  unidadMedida: UnidadMedida;
  vinculoUnidad: VinculoUnidad;
  requiereKm: boolean;
  aplicaModalidad: boolean;
}

export interface TarifarioServicioDto {
  idTarifaServicio: string;
  codigo: string;
  idServicio: string;
  servicio: TarifarioServicioResumenServicioDto;
  idProveedor: string | null;
  proveedor: UnidadResumenProveedorDto | null;
  descripcion: string;
  unidadCobro: UnidadCobroTarifa;
  moneda: 'PEN' | 'USD';
  tarifaBase: string;
  monedaCosto: 'PEN' | 'USD' | null;
  costoReferencial: string | null;
  margenMarkupPct: string | null;
  tipoUnidad: string | null;
  modalidadServicio: ModalidadServicio | null;
  modalidadOperativa: ModalidadOperativa | null;
  ciudadRuta: string | null;
  kmIncluido: number | null;
  tarifaKmAdicional: string | null;
  vigenteDesde: string;
  vigenteHasta: string | null;
  observaciones: string | null;
  activo: boolean;
  estadoVigencia: EstadoVigenciaTarifa;
  creadoEn: string;
  actualizadoEn: string;
}

export interface CreateTarifarioServicioInput {
  codigo?: string | null;
  idServicio: string;
  idProveedor?: string | null;
  descripcion: string;
  unidadCobro: UnidadCobroTarifa;
  moneda: 'PEN' | 'USD';
  tarifaBase: number | string;
  monedaCosto?: 'PEN' | 'USD' | null;
  costoReferencial?: number | string | null;
  margenMarkupPct?: number | string | null;
  tipoUnidad?: string | null;
  modalidadServicio?: ModalidadServicio | null;
  modalidadOperativa?: ModalidadOperativa | null;
  ciudadRuta?: string | null;
  kmIncluido?: number | null;
  tarifaKmAdicional?: number | string | null;
  vigenteDesde?: string | null;
  vigenteHasta?: string | null;
  observaciones?: string | null;
  activo?: boolean;
}

export type UpdateTarifarioServicioInput = Partial<CreateTarifarioServicioInput>;
