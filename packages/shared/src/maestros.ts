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
