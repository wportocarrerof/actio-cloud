import type {
  ApiErrorResponse,
  ClienteDetalleDto,
  ClienteDisponibilidadDto,
  ClienteDto,
  ContactoClienteDto,
  CreateClienteInput,
  CreateContactoInput,
  CreateCuentaBancariaInput,
  CreateOperacionInput,
  CreateProveedorInput,
  CuentaBancariaProveedorDto,
  HealthResponse,
  OperacionClienteDto,
  ProveedorDetalleDto,
  ProveedorDisponibilidadDto,
  ProveedorDto,
  UbigeoDepartamentoDto,
  UbigeoDto,
  UbigeoProvinciaDto,
  UpdateClienteInput,
  UpdateContactoInput,
  UpdateCuentaBancariaInput,
  UpdateOperacionInput,
  UpdateProveedorInput,
} from '@actio/shared';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, string[]>;

  constructor(status: number, payload: ApiErrorResponse) {
    super(payload.error);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = payload.code;
    this.details = payload.details;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      if (response.ok) {
        throw new ApiClientError(response.status, {
          error: 'Respuesta inválida del servidor.',
          code: 'INVALID_JSON_RESPONSE',
        });
      }
    }
  }

  if (!response.ok) {
    const errPayload =
      data && typeof data === 'object' && 'error' in data
        ? (data as ApiErrorResponse)
        : { error: `Error HTTP ${response.status}`, code: 'HTTP_ERROR' };
    throw new ApiClientError(response.status, errPayload);
  }

  return data as T;
}

export const api = {
  getHealth(signal?: AbortSignal): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/health', { signal });
  },

  listUbigeos(q?: string, signal?: AbortSignal): Promise<UbigeoDto[]> {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    const qs = params.toString();
    return requestJson<UbigeoDto[]>(`/api/ubigeos${qs ? `?${qs}` : ''}`, { signal });
  },

  listUbigeoDepartamentos(signal?: AbortSignal): Promise<UbigeoDepartamentoDto[]> {
    return requestJson<UbigeoDepartamentoDto[]>('/api/ubigeos/departamentos', { signal });
  },

  listUbigeoProvincias(
    departamento: string,
    signal?: AbortSignal,
  ): Promise<UbigeoProvinciaDto[]> {
    const params = new URLSearchParams({ departamento });
    return requestJson<UbigeoProvinciaDto[]>(`/api/ubigeos/provincias?${params.toString()}`, {
      signal,
    });
  },

  listUbigeoDistritos(provincia: string, signal?: AbortSignal): Promise<UbigeoDto[]> {
    const params = new URLSearchParams({ provincia });
    return requestJson<UbigeoDto[]>(`/api/ubigeos/distritos?${params.toString()}`, { signal });
  },

  checkClienteDisponibilidad(
    params: { codigoPrefijo?: string; rucDni?: string; excludeId?: string },
    signal?: AbortSignal,
  ): Promise<ClienteDisponibilidadDto> {
    const qs = new URLSearchParams();
    if (params.codigoPrefijo) qs.set('codigoPrefijo', params.codigoPrefijo);
    if (params.rucDni) qs.set('rucDni', params.rucDni);
    if (params.excludeId) qs.set('excludeId', params.excludeId);
    return requestJson<ClienteDisponibilidadDto>(
      `/api/clientes/disponibilidad?${qs.toString()}`,
      { signal },
    );
  },

  listClientes(
    filters: { q?: string; activo?: 'all' | 'true' | 'false' } = {},
    signal?: AbortSignal,
  ): Promise<ClienteDto[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.activo && filters.activo !== 'all') params.set('activo', filters.activo);
    const qs = params.toString();
    return requestJson<ClienteDto[]>(`/api/clientes${qs ? `?${qs}` : ''}`, { signal });
  },

  getClienteDetalle(idCliente: string, signal?: AbortSignal): Promise<ClienteDetalleDto> {
    return requestJson<ClienteDetalleDto>(`/api/clientes/${idCliente}`, { signal });
  },

  createCliente(input: CreateClienteInput): Promise<ClienteDto> {
    return requestJson<ClienteDto>('/api/clientes', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCliente(idCliente: string, input: UpdateClienteInput): Promise<ClienteDto> {
    return requestJson<ClienteDto>(`/api/clientes/${idCliente}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteCliente(idCliente: string): Promise<void> {
    return requestJson<void>(`/api/clientes/${idCliente}`, {
      method: 'DELETE',
    });
  },

  createOperacion(idCliente: string, input: CreateOperacionInput): Promise<OperacionClienteDto> {
    return requestJson<OperacionClienteDto>(`/api/clientes/${idCliente}/operaciones`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateOperacion(
    idOperacion: string,
    input: UpdateOperacionInput,
  ): Promise<OperacionClienteDto> {
    return requestJson<OperacionClienteDto>(`/api/operaciones/${idOperacion}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteOperacion(idOperacion: string): Promise<void> {
    return requestJson<void>(`/api/operaciones/${idOperacion}`, {
      method: 'DELETE',
    });
  },

  createContacto(idCliente: string, input: CreateContactoInput): Promise<ContactoClienteDto> {
    return requestJson<ContactoClienteDto>(`/api/clientes/${idCliente}/contactos`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateContacto(idContacto: string, input: UpdateContactoInput): Promise<ContactoClienteDto> {
    return requestJson<ContactoClienteDto>(`/api/contactos/${idContacto}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteContacto(idContacto: string): Promise<void> {
    return requestJson<void>(`/api/contactos/${idContacto}`, {
      method: 'DELETE',
    });
  },

  // Submódulo 1.2 — Proveedores y Cuentas Bancarias
  checkProveedorDisponibilidad(
    params: { docProveedor: string; excludeId?: string },
    signal?: AbortSignal,
  ): Promise<ProveedorDisponibilidadDto> {
    const qs = new URLSearchParams({ docProveedor: params.docProveedor });
    if (params.excludeId) qs.set('excludeId', params.excludeId);
    return requestJson<ProveedorDisponibilidadDto>(
      `/api/proveedores/disponibilidad?${qs.toString()}`,
      { signal },
    );
  },

  listProveedores(
    filters: { q?: string; activo?: 'all' | 'true' | 'false' } = {},
    signal?: AbortSignal,
  ): Promise<ProveedorDto[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.activo && filters.activo !== 'all') params.set('activo', filters.activo);
    const qs = params.toString();
    return requestJson<ProveedorDto[]>(`/api/proveedores${qs ? `?${qs}` : ''}`, { signal });
  },

  getProveedorDetalle(idProveedor: string, signal?: AbortSignal): Promise<ProveedorDetalleDto> {
    return requestJson<ProveedorDetalleDto>(`/api/proveedores/${idProveedor}`, { signal });
  },

  createProveedor(input: CreateProveedorInput): Promise<ProveedorDto> {
    return requestJson<ProveedorDto>('/api/proveedores', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateProveedor(idProveedor: string, input: UpdateProveedorInput): Promise<ProveedorDto> {
    return requestJson<ProveedorDto>(`/api/proveedores/${idProveedor}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteProveedor(idProveedor: string): Promise<void> {
    return requestJson<void>(`/api/proveedores/${idProveedor}`, {
      method: 'DELETE',
    });
  },

  createCuentaBancaria(
    idProveedor: string,
    input: CreateCuentaBancariaInput,
  ): Promise<CuentaBancariaProveedorDto> {
    return requestJson<CuentaBancariaProveedorDto>(`/api/proveedores/${idProveedor}/cuentas`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCuentaBancaria(
    idCuentaBancaria: string,
    input: UpdateCuentaBancariaInput,
  ): Promise<CuentaBancariaProveedorDto> {
    return requestJson<CuentaBancariaProveedorDto>(`/api/cuentas-bancarias/${idCuentaBancaria}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteCuentaBancaria(idCuentaBancaria: string): Promise<void> {
    return requestJson<void>(`/api/cuentas-bancarias/${idCuentaBancaria}`, {
      method: 'DELETE',
    });
  },
};
