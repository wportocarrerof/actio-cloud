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
}

export interface ProveedorDetalleDto extends ProveedorDto {
  cuentasBancarias: CuentaBancariaProveedorDto[];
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
