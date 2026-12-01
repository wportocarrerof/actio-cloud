import type { CuentaBancariaEmpresaDto, EmpresaConfiguracionDto } from '@actio/shared';
import { useEffect, useState } from 'react';
import { api } from './api';

export interface DocumentCompanyPreviewData {
  ruc: string;
  razonSocial: string;
  nombreComercial?: string | null;
  coberturaTexto?: string | null;
  correoFacturacion?: string | null;
  telefono?: string | null;
  sitioWeb?: string | null;
  direccion?: string | null;
  ubicacionTexto?: string | null;
  codigoPostal?: string | null;
  cuentaDetraccionBn?: string | null;
  pieDocumento?: string | null;
  logoUrl?: string | null;
  cuentasBancarias?: CuentaBancariaEmpresaDto[];
}

export function formatEmpresaUbicacion(empresa: EmpresaConfiguracionDto): string {
  const { distrito, provincia, departamentoRegion } = empresa.ubigeo;
  const parts = [distrito, provincia, departamentoRegion]
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.join(', ');
}

export function toDocumentCompanyData(
  empresa: EmpresaConfiguracionDto,
): DocumentCompanyPreviewData {
  return {
    ruc: empresa.ruc,
    razonSocial: empresa.razonSocial,
    nombreComercial: empresa.nombreComercial,
    coberturaTexto: empresa.coberturaTexto,
    correoFacturacion: empresa.correoFacturacion,
    telefono: empresa.telefono,
    sitioWeb: empresa.sitioWeb,
    direccion: empresa.direccion,
    ubicacionTexto: formatEmpresaUbicacion(empresa),
    codigoPostal: empresa.codigoPostal,
    cuentaDetraccionBn: empresa.cuentaDetraccionBn,
    pieDocumento: empresa.pieDocumento,
    logoUrl: empresa.logoUrl,
    cuentasBancarias: empresa.cuentasBancarias,
  };
}

let cachedEmpresa: EmpresaConfiguracionDto | null = null;
const listeners = new Set<(empresa: EmpresaConfiguracionDto | null) => void>();

export function setEmpresaCache(empresa: EmpresaConfiguracionDto | null): void {
  cachedEmpresa = empresa;
  for (const listener of listeners) {
    listener(empresa);
  }
}

export function invalidateEmpresaCache(): void {
  cachedEmpresa = null;
}

/**
 * Carga y comparte la configuración activa de la empresa emisora para documentos
 * (Cotizaciones, Valorizaciones y reportes).
 */
export function useEmpresaConfig(enabled = true): {
  empresa: EmpresaConfiguracionDto | null;
  loading: boolean;
  error: string | null;
} {
  const [empresa, setEmpresa] = useState<EmpresaConfiguracionDto | null>(() => cachedEmpresa);
  const [loading, setLoading] = useState<boolean>(() => enabled && !cachedEmpresa);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onUpdate = (next: EmpresaConfiguracionDto | null) => {
      setEmpresa(next);
    };
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (cachedEmpresa) {
      setEmpresa(cachedEmpresa);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    api
      .getEmpresa(controller.signal)
      .then((data) => {
        setEmpresaCache(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'No se pudo cargar los datos de la empresa.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [enabled]);

  return { empresa, loading, error };
}
