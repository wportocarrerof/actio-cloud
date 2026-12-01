import type { Moneda } from './domain.js';
import type { TipoCuentaBancaria, UbigeoDto } from './maestros.js';

export const EMPRESA_LOGO_MAX_BYTES = 2 * 1024 * 1024; // 2 MiB

export const EMPRESA_LOGO_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type EmpresaLogoMimeType = (typeof EMPRESA_LOGO_MIME_TYPES)[number];

export interface CuentaBancariaEmpresaDto {
  idCuentaBancariaEmpresa: string;
  idEmpresa: string;
  banco: string;
  tipoCuenta: TipoCuentaBancaria;
  moneda: Moneda;
  numeroCuenta: string;
  cci: string | null;
  titular: string | null;
  esPrincipal: boolean;
  mostrarEnDocumentos: boolean;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export interface EmpresaConfiguracionDto {
  idEmpresa: string;
  ruc: string;
  razonSocial: string;
  nombreComercial: string | null;
  coberturaTexto: string | null;
  correoFacturacion: string | null;
  telefono: string | null;
  sitioWeb: string | null;
  direccion: string | null;
  ubigeoDistInei: string;
  ubigeo: UbigeoDto;
  codigoPostal: string | null;
  cuentaDetraccionBn: string | null;
  condicionesCotizacion: string | null;
  pieDocumento: string | null;
  tieneLogo: boolean;
  logoUrl: string | null;
  logoMimeType: string | null;
  logoNombreArchivo: string | null;
  logoTamanoBytes: number | null;
  logoActualizadoEn: string | null;
  cuentasBancarias: CuentaBancariaEmpresaDto[];
  creadoEn: string;
  actualizadoEn: string;
}

export interface UpdateEmpresaConfiguracionInput {
  ruc: string;
  razonSocial: string;
  nombreComercial?: string | null;
  coberturaTexto?: string | null;
  correoFacturacion?: string | null;
  telefono?: string | null;
  sitioWeb?: string | null;
  direccion?: string | null;
  ubigeoDistInei: string;
  codigoPostal?: string | null;
  cuentaDetraccionBn?: string | null;
  condicionesCotizacion?: string | null;
  pieDocumento?: string | null;
}

export interface UploadEmpresaLogoInput {
  fileName: string;
  mimeType: EmpresaLogoMimeType;
  dataBase64: string;
}

export interface CreateCuentaBancariaEmpresaInput {
  banco: string;
  tipoCuenta?: TipoCuentaBancaria;
  moneda?: Moneda;
  numeroCuenta: string;
  cci?: string | null;
  titular?: string | null;
  esPrincipal?: boolean;
  mostrarEnDocumentos?: boolean;
  activo?: boolean;
}

export type UpdateCuentaBancariaEmpresaInput = Partial<CreateCuentaBancariaEmpresaInput>;
