export const MONEDAS = ['PEN', 'USD'] as const;
export type Moneda = (typeof MONEDAS)[number];

export const ROLES_USUARIO = ['COMERCIAL', 'OPERACIONES', 'ADMINISTRACION', 'GERENCIA'] as const;
export type RolUsuario = (typeof ROLES_USUARIO)[number];

export const ESTADOS_VALORIZACION = [
  'BORRADOR',
  'ENVIADA',
  'OBSERVADA',
  'APROBADA',
  'LISTA_PARA_FACTURAR',
  'POSPUESTA',
] as const;
export type EstadoValorizacion = (typeof ESTADOS_VALORIZACION)[number];

export interface HealthResponse {
  status: 'ok';
  service: 'actio-api';
  environment: string;
  timestamp: string;
}
