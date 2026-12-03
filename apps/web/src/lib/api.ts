import type {
  ApiErrorResponse,
  CambiarEstadoCotizacionInput,
  CambiarEstadoValorizacionInput,
  CanalOrigenCotizacion,
  CategoriaServicio,
  ClienteDetalleDto,
  ClienteDisponibilidadDto,
  ClienteDto,
  Combustible,
  ContactoClienteDto,
  CotizacionDetalleDto,
  CotizacionDisponibilidadDto,
  CotizacionDto,
  CreateClienteInput,
  CreateContactoInput,
  CreateCotizacionInput,
  CreateCotizacionItemInput,
  CreateCuentaBancariaEmpresaInput,
  CreateCuentaBancariaInput,
  CreateOperacionInput,
  CreateProveedorInput,
  CreateProveedorServicioInput,
  CreateServicioInput,
  CreateTarifarioServicioInput,
  CreateUnidadDocumentoInput,
  CreateUnidadInput,
  CreateValorizacionInput,
  CreateValorizacionItemInput,
  CuentaBancariaEmpresaDto,
  CuentaBancariaProveedorDto,
  EmpresaConfiguracionDto,
  EstadoCotizacion,
  EstadoUnidad,
  EstadoValorizacion,
  HealthResponse,
  ModalidadOperativa,
  ModalidadServicio,
  Moneda,
  OperacionClienteDto,
  ProveedorDetalleDto,
  ProveedorDisponibilidadDto,
  ProveedorDto,
  ProveedorServicioDto,
  ProveedorServicioListadoDto,
  ServicioDisponibilidadDto,
  ServicioDto,
  TarifarioDisponibilidadDto,
  TarifarioServicioDto,
  TipoValorizacion,
  UbigeoDepartamentoDto,
  UbigeoDto,
  UbigeoProvinciaDto,
  UnidadDetalleDto,
  UnidadDisponibilidadDto,
  UnidadDocumentoDto,
  UnidadDto,
  UnidadFotoDto,
  UpdateClienteInput,
  UpdateContactoInput,
  UpdateCotizacionInput,
  UpdateCotizacionItemInput,
  UpdateCuentaBancariaEmpresaInput,
  UpdateCuentaBancariaInput,
  UpdateEmpresaConfiguracionInput,
  UpdateOperacionInput,
  UpdateProveedorInput,
  UpdateProveedorServicioInput,
  UpdateServicioInput,
  UpdateTarifarioServicioInput,
  UpdateUnidadDocumentoInput,
  UpdateUnidadFotoInput,
  UpdateUnidadInput,
  UpdateValorizacionInput,
  UpdateValorizacionItemInput,
  UploadEmpresaLogoInput,
  ValorizacionDetalleDto,
  ValorizacionDisponibilidadDto,
  ValorizacionDto,
  ValorizacionExcelImportResponseDto,
  ValorizacionExcelPreviewResponseDto,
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

const DEFAULT_HTTP_TIMEOUT_MS = 20_000;
const UPLOAD_HTTP_TIMEOUT_MS = 60_000;

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const externalSignal = init?.signal;
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const timeoutMs = isFormData ? UPLOAD_HTTP_TIMEOUT_MS : DEFAULT_HTTP_TIMEOUT_MS;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        ...(init?.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiClientError(408, {
        error: 'La solicitud tardó demasiado en responder. Verifique su conexión e intente nuevamente.',
        code: 'REQUEST_TIMEOUT',
      });
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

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

  listCuentasBancarias(
    idProveedor: string,
    signal?: AbortSignal,
  ): Promise<CuentaBancariaProveedorDto[]> {
    return requestJson<CuentaBancariaProveedorDto[]>(`/api/proveedores/${idProveedor}/cuentas`, {
      signal,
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

  // Servicios y puente N:M Proveedor-Servicios
  listServicios(
    filters: {
      q?: string;
      activo?: 'all' | 'true' | 'false';
      esTercerizable?: 'all' | 'true' | 'false';
      categoria?: 'all' | CategoriaServicio;
    } = {},
    signal?: AbortSignal,
  ): Promise<ServicioDto[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.activo && filters.activo !== 'true') params.set('activo', filters.activo);
    if (filters.esTercerizable && filters.esTercerizable !== 'all') {
      params.set('esTercerizable', filters.esTercerizable);
    }
    if (filters.categoria && filters.categoria !== 'all') {
      params.set('categoria', filters.categoria);
    }
    const qs = params.toString();
    return requestJson<ServicioDto[]>(`/api/servicios${qs ? `?${qs}` : ''}`, { signal });
  },

  checkServicioDisponibilidad(
    params: { codigo?: string; nombreServicio?: string; excludeId?: string },
    signal?: AbortSignal,
  ): Promise<ServicioDisponibilidadDto> {
    const qs = new URLSearchParams();
    if (params.codigo) qs.set('codigo', params.codigo);
    if (params.nombreServicio) qs.set('nombreServicio', params.nombreServicio);
    if (params.excludeId) qs.set('excludeId', params.excludeId);
    return requestJson<ServicioDisponibilidadDto>(
      `/api/servicios/disponibilidad?${qs.toString()}`,
      { signal },
    );
  },

  createServicio(input: CreateServicioInput): Promise<ServicioDto> {
    return requestJson<ServicioDto>('/api/servicios', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateServicio(idServicio: string, input: UpdateServicioInput): Promise<ServicioDto> {
    return requestJson<ServicioDto>(`/api/servicios/${idServicio}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteServicio(idServicio: string): Promise<void> {
    return requestJson<void>(`/api/servicios/${idServicio}`, {
      method: 'DELETE',
    });
  },

  listAllServiciosProveedores(
    filters: {
      q?: string;
      idProveedor?: string;
      idServicio?: string;
      categoria?: 'all' | CategoriaServicio;
      moneda?: 'all' | Moneda;
      activo?: 'all' | 'true' | 'false';
    } = {},
    signal?: AbortSignal,
  ): Promise<ProveedorServicioListadoDto[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.idProveedor) params.set('idProveedor', filters.idProveedor);
    if (filters.idServicio) params.set('idServicio', filters.idServicio);
    if (filters.categoria && filters.categoria !== 'all') {
      params.set('categoria', filters.categoria);
    }
    if (filters.moneda && filters.moneda !== 'all') {
      params.set('moneda', filters.moneda);
    }
    if (filters.activo && filters.activo !== 'all') {
      params.set('activo', filters.activo);
    }
    const qs = params.toString();
    return requestJson<ProveedorServicioListadoDto[]>(
      `/api/proveedor-servicios${qs ? `?${qs}` : ''}`,
      { signal },
    );
  },

  listServiciosProveedor(
    idProveedor: string,
    signal?: AbortSignal,
  ): Promise<ProveedorServicioDto[]> {
    return requestJson<ProveedorServicioDto[]>(`/api/proveedores/${idProveedor}/servicios`, {
      signal,
    });
  },

  createProveedorServicio(
    idProveedor: string,
    input: CreateProveedorServicioInput,
  ): Promise<ProveedorServicioDto> {
    return requestJson<ProveedorServicioDto>(`/api/proveedores/${idProveedor}/servicios`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateProveedorServicio(
    idProveedorServicio: string,
    input: UpdateProveedorServicioInput,
  ): Promise<ProveedorServicioDto> {
    return requestJson<ProveedorServicioDto>(`/api/proveedor-servicios/${idProveedorServicio}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteProveedorServicio(idProveedorServicio: string): Promise<void> {
    return requestJson<void>(`/api/proveedor-servicios/${idProveedorServicio}`, {
      method: 'DELETE',
    });
  },

  // Submódulo 1.3 — Flota, Unidades y Documentos Vehiculares
  checkUnidadDisponibilidad(
    params: { placa: string; excludeId?: string },
    signal?: AbortSignal,
  ): Promise<UnidadDisponibilidadDto> {
    const qs = new URLSearchParams({ placa: params.placa });
    if (params.excludeId) qs.set('excludeId', params.excludeId);
    return requestJson<UnidadDisponibilidadDto>(
      `/api/unidades/disponibilidad?${qs.toString()}`,
      { signal },
    );
  },

  listUnidades(
    filters: {
      q?: string;
      origen?: 'all' | 'propia' | 'proveedor';
      idProveedor?: string;
      estado?: 'all' | EstadoUnidad;
      combustible?: 'all' | Combustible;
      activo?: 'all' | 'true' | 'false';
    } = {},
    signal?: AbortSignal,
  ): Promise<UnidadDto[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.origen && filters.origen !== 'all') params.set('origen', filters.origen);
    if (filters.idProveedor) params.set('idProveedor', filters.idProveedor);
    if (filters.estado && filters.estado !== 'all') params.set('estado', filters.estado);
    if (filters.combustible && filters.combustible !== 'all') {
      params.set('combustible', filters.combustible);
    }
    if (filters.activo && filters.activo !== 'all') params.set('activo', filters.activo);
    const qs = params.toString();
    return requestJson<UnidadDto[]>(`/api/unidades${qs ? `?${qs}` : ''}`, { signal });
  },

  getUnidadDetalle(idUnidad: string, signal?: AbortSignal): Promise<UnidadDetalleDto> {
    return requestJson<UnidadDetalleDto>(`/api/unidades/${idUnidad}`, { signal });
  },

  createUnidad(input: CreateUnidadInput): Promise<UnidadDto> {
    return requestJson<UnidadDto>('/api/unidades', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateUnidad(idUnidad: string, input: UpdateUnidadInput): Promise<UnidadDto> {
    return requestJson<UnidadDto>(`/api/unidades/${idUnidad}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteUnidad(idUnidad: string): Promise<void> {
    return requestJson<void>(`/api/unidades/${idUnidad}`, {
      method: 'DELETE',
    });
  },

  createUnidadDocumento(
    idUnidad: string,
    input: CreateUnidadDocumentoInput,
  ): Promise<UnidadDocumentoDto> {
    return requestJson<UnidadDocumentoDto>(`/api/unidades/${idUnidad}/documentos`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateUnidadDocumento(
    idDocumentoUnidad: string,
    input: UpdateUnidadDocumentoInput,
  ): Promise<UnidadDocumentoDto> {
    return requestJson<UnidadDocumentoDto>(`/api/unidad-documentos/${idDocumentoUnidad}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteUnidadDocumento(idDocumentoUnidad: string): Promise<void> {
    return requestJson<void>(`/api/unidad-documentos/${idDocumentoUnidad}`, {
      method: 'DELETE',
    });
  },

  uploadUnidadDocumentoArchivo(
    idDocumentoUnidad: string,
    file: File,
  ): Promise<UnidadDocumentoDto> {
    const formData = new FormData();
    formData.append('file', file);
    return requestJson<UnidadDocumentoDto>(`/api/unidad-documentos/${idDocumentoUnidad}/archivo`, {
      method: 'PUT',
      body: formData,
    });
  },

  deleteUnidadDocumentoArchivo(idDocumentoUnidad: string): Promise<UnidadDocumentoDto> {
    return requestJson<UnidadDocumentoDto>(`/api/unidad-documentos/${idDocumentoUnidad}/archivo`, {
      method: 'DELETE',
    });
  },

  listUnidadFotos(idUnidad: string, signal?: AbortSignal): Promise<UnidadFotoDto[]> {
    return requestJson<UnidadFotoDto[]>(`/api/unidades/${idUnidad}/fotos`, { signal });
  },

  uploadUnidadFoto(idUnidad: string, formData: FormData): Promise<UnidadFotoDto> {
    return requestJson<UnidadFotoDto>(`/api/unidades/${idUnidad}/fotos`, {
      method: 'POST',
      body: formData,
    });
  },

  updateUnidadFoto(idFotoUnidad: string, input: UpdateUnidadFotoInput): Promise<UnidadFotoDto> {
    return requestJson<UnidadFotoDto>(`/api/unidad-fotos/${idFotoUnidad}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteUnidadFoto(idFotoUnidad: string): Promise<void> {
    return requestJson<void>(`/api/unidad-fotos/${idFotoUnidad}`, {
      method: 'DELETE',
    });
  },

  // Submódulo 1.4 — Tarifarios Comerciales
  checkTarifarioServicioDisponibilidad(
    params: { codigo: string; excludeId?: string },
    signal?: AbortSignal,
  ): Promise<TarifarioDisponibilidadDto> {
    const qs = new URLSearchParams({ codigo: params.codigo });
    if (params.excludeId) qs.set('excludeId', params.excludeId);
    return requestJson<TarifarioDisponibilidadDto>(
      `/api/tarifarios/servicios/disponibilidad?${qs.toString()}`,
      { signal },
    );
  },

  listTarifarioServicios(
    filters: {
      q?: string;
      categoria?: 'all' | CategoriaServicio;
      idServicio?: string;
      idProveedor?: string;
      modalidadServicio?: 'all' | ModalidadServicio;
      modalidadOperativa?: 'all' | ModalidadOperativa;
      moneda?: 'all' | Moneda;
      activo?: 'all' | 'true' | 'false';
    } = {},
    signal?: AbortSignal,
  ): Promise<TarifarioServicioDto[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.categoria && filters.categoria !== 'all') {
      params.set('categoria', filters.categoria);
    }
    if (filters.idServicio) params.set('idServicio', filters.idServicio);
    if (filters.idProveedor) params.set('idProveedor', filters.idProveedor);
    if (filters.modalidadServicio && filters.modalidadServicio !== 'all') {
      params.set('modalidadServicio', filters.modalidadServicio);
    }
    if (filters.modalidadOperativa && filters.modalidadOperativa !== 'all') {
      params.set('modalidadOperativa', filters.modalidadOperativa);
    }
    if (filters.moneda && filters.moneda !== 'all') {
      params.set('moneda', filters.moneda);
    }
    if (filters.activo && filters.activo !== 'all') {
      params.set('activo', filters.activo);
    }
    const qs = params.toString();
    return requestJson<TarifarioServicioDto[]>(`/api/tarifarios/servicios${qs ? `?${qs}` : ''}`, {
      signal,
    });
  },

  createTarifarioServicio(input: CreateTarifarioServicioInput): Promise<TarifarioServicioDto> {
    return requestJson<TarifarioServicioDto>('/api/tarifarios/servicios', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateTarifarioServicio(
    idTarifaServicio: string,
    input: UpdateTarifarioServicioInput,
  ): Promise<TarifarioServicioDto> {
    return requestJson<TarifarioServicioDto>(`/api/tarifarios/servicios/${idTarifaServicio}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteTarifarioServicio(idTarifaServicio: string): Promise<void> {
    return requestJson<void>(`/api/tarifarios/servicios/${idTarifaServicio}`, {
      method: 'DELETE',
    });
  },

  // Módulo 2 — Gestión de Cotizaciones (Planes Regulares y Spot)
  checkCotizacionDisponibilidad(
    params: { codigoCotizacion: string; excludeId?: string },
    signal?: AbortSignal,
  ): Promise<CotizacionDisponibilidadDto> {
    const qs = new URLSearchParams({ codigoCotizacion: params.codigoCotizacion });
    if (params.excludeId) qs.set('excludeId', params.excludeId);
    return requestJson<CotizacionDisponibilidadDto>(
      `/api/cotizaciones/disponibilidad?${qs.toString()}`,
      { signal },
    );
  },

  listCotizaciones(
    filters: {
      q?: string;
      estado?: 'all' | EstadoCotizacion;
      canalOrigen?: 'all' | CanalOrigenCotizacion;
      modalidadServicio?: 'all' | ModalidadServicio;
      modalidadOperativa?: 'all' | ModalidadOperativa;
      moneda?: 'all' | Moneda;
      idCliente?: string;
    } = {},
    signal?: AbortSignal,
  ): Promise<CotizacionDto[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.estado && filters.estado !== 'all') params.set('estado', filters.estado);
    if (filters.canalOrigen && filters.canalOrigen !== 'all') {
      params.set('canalOrigen', filters.canalOrigen);
    }
    if (filters.modalidadServicio && filters.modalidadServicio !== 'all') {
      params.set('modalidadServicio', filters.modalidadServicio);
    }
    if (filters.modalidadOperativa && filters.modalidadOperativa !== 'all') {
      params.set('modalidadOperativa', filters.modalidadOperativa);
    }
    if (filters.moneda && filters.moneda !== 'all') params.set('moneda', filters.moneda);
    if (filters.idCliente) params.set('idCliente', filters.idCliente);
    const qs = params.toString();
    return requestJson<CotizacionDto[]>(`/api/cotizaciones${qs ? `?${qs}` : ''}`, { signal });
  },

  getCotizacionDetalle(idCotizacion: string, signal?: AbortSignal): Promise<CotizacionDetalleDto> {
    return requestJson<CotizacionDetalleDto>(`/api/cotizaciones/${idCotizacion}`, { signal });
  },

  createCotizacion(input: CreateCotizacionInput): Promise<CotizacionDetalleDto> {
    return requestJson<CotizacionDetalleDto>('/api/cotizaciones', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCotizacion(
    idCotizacion: string,
    input: UpdateCotizacionInput,
  ): Promise<CotizacionDetalleDto> {
    return requestJson<CotizacionDetalleDto>(`/api/cotizaciones/${idCotizacion}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  cambiarEstadoCotizacion(
    idCotizacion: string,
    input: CambiarEstadoCotizacionInput,
  ): Promise<CotizacionDetalleDto> {
    return requestJson<CotizacionDetalleDto>(`/api/cotizaciones/${idCotizacion}/estado`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  duplicarCotizacion(idCotizacion: string): Promise<CotizacionDetalleDto> {
    return requestJson<CotizacionDetalleDto>(`/api/cotizaciones/${idCotizacion}/duplicar`, {
      method: 'POST',
    });
  },

  deleteCotizacion(idCotizacion: string): Promise<void> {
    return requestJson<void>(`/api/cotizaciones/${idCotizacion}`, {
      method: 'DELETE',
    });
  },

  createCotizacionItem(
    idCotizacion: string,
    input: CreateCotizacionItemInput,
  ): Promise<CotizacionDetalleDto> {
    return requestJson<CotizacionDetalleDto>(`/api/cotizaciones/${idCotizacion}/items`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCotizacionItem(
    idCotizacionItem: string,
    input: UpdateCotizacionItemInput,
  ): Promise<CotizacionDetalleDto> {
    return requestJson<CotizacionDetalleDto>(`/api/cotizacion-items/${idCotizacionItem}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteCotizacionItem(idCotizacionItem: string): Promise<CotizacionDetalleDto> {
    return requestJson<CotizacionDetalleDto>(`/api/cotizacion-items/${idCotizacionItem}`, {
      method: 'DELETE',
    });
  },

  // Módulo 4 — Valorizaciones a Clientes
  checkValorizacionDisponibilidad(
    params: { codigoValorizacion: string; excludeId?: string },
    signal?: AbortSignal,
  ): Promise<ValorizacionDisponibilidadDto> {
    const qs = new URLSearchParams({ codigoValorizacion: params.codigoValorizacion });
    if (params.excludeId) qs.set('excludeId', params.excludeId);
    return requestJson<ValorizacionDisponibilidadDto>(
      `/api/valorizaciones/disponibilidad?${qs.toString()}`,
      { signal },
    );
  },

  listValorizaciones(
    filters: {
      q?: string;
      estado?: 'all' | EstadoValorizacion;
      tipoValorizacion?: 'all' | TipoValorizacion;
      moneda?: 'all' | Moneda;
      idCliente?: string;
      idCotizacion?: string;
    } = {},
    signal?: AbortSignal,
  ): Promise<ValorizacionDto[]> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.estado && filters.estado !== 'all') params.set('estado', filters.estado);
    if (filters.tipoValorizacion && filters.tipoValorizacion !== 'all') {
      params.set('tipoValorizacion', filters.tipoValorizacion);
    }
    if (filters.moneda && filters.moneda !== 'all') params.set('moneda', filters.moneda);
    if (filters.idCliente) params.set('idCliente', filters.idCliente);
    if (filters.idCotizacion) params.set('idCotizacion', filters.idCotizacion);
    const qs = params.toString();
    return requestJson<ValorizacionDto[]>(`/api/valorizaciones${qs ? `?${qs}` : ''}`, { signal });
  },

  getValorizacionDetalle(
    idValorizacion: string,
    signal?: AbortSignal,
  ): Promise<ValorizacionDetalleDto> {
    return requestJson<ValorizacionDetalleDto>(`/api/valorizaciones/${idValorizacion}`, { signal });
  },

  createValorizacion(input: CreateValorizacionInput): Promise<ValorizacionDetalleDto> {
    return requestJson<ValorizacionDetalleDto>('/api/valorizaciones', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateValorizacion(
    idValorizacion: string,
    input: UpdateValorizacionInput,
  ): Promise<ValorizacionDetalleDto> {
    return requestJson<ValorizacionDetalleDto>(`/api/valorizaciones/${idValorizacion}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  cambiarEstadoValorizacion(
    idValorizacion: string,
    input: CambiarEstadoValorizacionInput,
  ): Promise<ValorizacionDetalleDto> {
    return requestJson<ValorizacionDetalleDto>(`/api/valorizaciones/${idValorizacion}/estado`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  duplicarValorizacion(idValorizacion: string): Promise<ValorizacionDetalleDto> {
    return requestJson<ValorizacionDetalleDto>(`/api/valorizaciones/${idValorizacion}/duplicar`, {
      method: 'POST',
    });
  },

  deleteValorizacion(idValorizacion: string): Promise<void> {
    return requestJson<void>(`/api/valorizaciones/${idValorizacion}`, {
      method: 'DELETE',
    });
  },

  createValorizacionItem(
    idValorizacion: string,
    input: CreateValorizacionItemInput,
  ): Promise<ValorizacionDetalleDto> {
    return requestJson<ValorizacionDetalleDto>(`/api/valorizaciones/${idValorizacion}/items`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateValorizacionItem(
    idValorizacionItem: string,
    input: UpdateValorizacionItemInput,
  ): Promise<ValorizacionDetalleDto> {
    return requestJson<ValorizacionDetalleDto>(`/api/valorizacion-items/${idValorizacionItem}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteValorizacionItem(idValorizacionItem: string): Promise<ValorizacionDetalleDto> {
    return requestJson<ValorizacionDetalleDto>(`/api/valorizacion-items/${idValorizacionItem}`, {
      method: 'DELETE',
    });
  },

  getValorizacionExcelTemplateUrl(idValorizacion: string): string {
    return `/api/valorizaciones/${idValorizacion}/items/plantilla-excel`;
  },

  previewValorizacionExcel(
    idValorizacion: string,
    file: File,
    idUnidadDefault?: string,
  ): Promise<ValorizacionExcelPreviewResponseDto> {
    const formData = new FormData();
    if (idUnidadDefault) {
      formData.append('idUnidadDefault', idUnidadDefault);
    }
    formData.append('file', file);
    return requestJson<ValorizacionExcelPreviewResponseDto>(
      `/api/valorizaciones/${idValorizacion}/items/importar-excel?preview=1`,
      {
        method: 'POST',
        body: formData,
      },
    );
  },

  importValorizacionExcel(
    idValorizacion: string,
    file: File,
    idUnidadDefault?: string,
  ): Promise<ValorizacionExcelImportResponseDto> {
    const formData = new FormData();
    if (idUnidadDefault) {
      formData.append('idUnidadDefault', idUnidadDefault);
    }
    formData.append('file', file);
    return requestJson<ValorizacionExcelImportResponseDto>(
      `/api/valorizaciones/${idValorizacion}/items/importar-excel`,
      {
        method: 'POST',
        body: formData,
      },
    );
  },

  // Empresa Emisora (Configuración de documentos, logo y cuentas)
  getEmpresa(signal?: AbortSignal): Promise<EmpresaConfiguracionDto> {
    return requestJson<EmpresaConfiguracionDto>('/api/empresa', { signal });
  },

  updateEmpresa(input: UpdateEmpresaConfiguracionInput): Promise<EmpresaConfiguracionDto> {
    return requestJson<EmpresaConfiguracionDto>('/api/empresa', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  uploadEmpresaLogo(input: UploadEmpresaLogoInput): Promise<EmpresaConfiguracionDto> {
    return requestJson<EmpresaConfiguracionDto>('/api/empresa/logo', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deleteEmpresaLogo(): Promise<EmpresaConfiguracionDto> {
    return requestJson<EmpresaConfiguracionDto>('/api/empresa/logo', {
      method: 'DELETE',
    });
  },

  listCuentasEmpresa(signal?: AbortSignal): Promise<CuentaBancariaEmpresaDto[]> {
    return requestJson<CuentaBancariaEmpresaDto[]>('/api/empresa/cuentas', { signal });
  },

  createCuentaEmpresa(
    input: CreateCuentaBancariaEmpresaInput,
  ): Promise<CuentaBancariaEmpresaDto> {
    return requestJson<CuentaBancariaEmpresaDto>('/api/empresa/cuentas', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCuentaEmpresa(
    idCuentaBancariaEmpresa: string,
    input: UpdateCuentaBancariaEmpresaInput,
  ): Promise<CuentaBancariaEmpresaDto> {
    return requestJson<CuentaBancariaEmpresaDto>(
      `/api/empresa/cuentas/${idCuentaBancariaEmpresa}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
  },

  deleteCuentaEmpresa(idCuentaBancariaEmpresa: string): Promise<void> {
    return requestJson<void>(`/api/empresa/cuentas/${idCuentaBancariaEmpresa}`, {
      method: 'DELETE',
    });
  },
};
