export const MONEDAS = ['PEN', 'USD'] as const;
export type Moneda = (typeof MONEDAS)[number];

export const ROLES_USUARIO = ['COMERCIAL', 'OPERACIONES', 'ADMINISTRACION', 'GERENCIA'] as const;
export type RolUsuario = (typeof ROLES_USUARIO)[number];

export const ESTADOS_VALORIZACION = ['BORR', 'ENV', 'OBS', 'APROB', 'LISTA', 'POSP'] as const;
export type EstadoValorizacion = (typeof ESTADOS_VALORIZACION)[number];

export const ESTADO_VALORIZACION_LABELS: Record<EstadoValorizacion, string> = {
  BORR: 'Borrador',
  ENV: 'Enviada',
  OBS: 'Observada',
  APROB: 'Aprobada',
  LISTA: 'Lista para Facturar',
  POSP: 'Pospuesta / No Cobrable',
};

export interface DatabaseHealth {
  status: 'connected' | 'disconnected';
  name?: string;
  latencyMs?: number;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: 'actio-api';
  environment?: string;
  timestamp: string;
  database: DatabaseHealth;
}
