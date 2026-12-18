import { useCallback, useEffect, useState } from 'react';
import { AppNavigation, type HealthState, type Submodulo } from './components/AppNavigation';
import { ClientesPage } from './features/clientes/ClientesPage';
import { CotizacionesPage } from './features/cotizaciones/CotizacionesPage';
import { EmpresaPage } from './features/empresa/EmpresaPage';
import { FlotaPage } from './features/flota/FlotaPage';
import { ManualFlujoPage } from './features/manual-flujo/ManualFlujoPage';
import { ProveedoresPage } from './features/proveedores/ProveedoresPage';
import { ServiciosTarifariosPage } from './features/servicios-tarifarios/ServiciosTarifariosPage';
import { ValorizacionesPage } from './features/valorizaciones/ValorizacionesPage';
import { api } from './lib/api';

function readSubmoduloFromLocation(): Submodulo {
  const params = new URLSearchParams(window.location.search);
  const modulo = params.get('modulo');
  if (modulo === 'proveedores') return 'proveedores';
  if (modulo === 'flota') return 'flota';
  if (modulo === 'tarifarios') return 'tarifarios';
  if (modulo === 'cotizaciones') return 'cotizaciones';
  if (modulo === 'valorizaciones') return 'valorizaciones';
  if (modulo === 'empresa') return 'empresa';
  if (modulo === 'manual-flujo') return 'manual-flujo';
  return 'clientes';
}

export function App() {
  const [health, setHealth] = useState<HealthState>({ status: 'loading' });
  const [submodulo, setSubmodulo] = useState<Submodulo>(() => readSubmoduloFromLocation());

  useEffect(() => {
    const onPopState = () => {
      setSubmodulo(readSubmoduloFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((next: Submodulo, extraParams?: Record<string, string>) => {
    const params = new URLSearchParams({ modulo: next, ...extraParams });
    const url = new URL(window.location.href);
    window.history.pushState(null, '', `${url.pathname}?${params.toString()}${url.hash}`);
    setSubmodulo(next);
  }, []);

  const switchSubmodulo = useCallback(
    (next: Submodulo) => {
      if (next === submodulo) return;
      navigateTo(next);
    },
    [navigateTo, submodulo],
  );

  const openClienteInMaestros = useCallback(
    (idCliente: string) => {
      navigateTo('clientes', { cliente: idCliente });
    },
    [navigateTo],
  );

  const openUnidadInFlota = useCallback(
    (idUnidad: string, fromProveedorId?: string) => {
      const extraParams: Record<string, string> = { unidad: idUnidad };
      if (fromProveedorId) {
        extraParams.desdeProveedor = fromProveedorId;
      }
      navigateTo('flota', extraParams);
    },
    [navigateTo],
  );

  const openProveedorInMaestros = useCallback(
    (idProveedor: string, tab?: 'tarifas' | 'flota') => {
      const extraParams: Record<string, string> = { proveedor: idProveedor };
      if (tab) {
        extraParams.tab = tab;
      }
      navigateTo('proveedores', extraParams);
    },
    [navigateTo],
  );

  const openCotizacion = useCallback(
    (idCotizacion: string) => {
      navigateTo('cotizaciones', { cotizacion: idCotizacion });
    },
    [navigateTo],
  );

  const openValorizacionDesdeCotizacion = useCallback(
    (idCotizacion: string) => {
      navigateTo('valorizaciones', { desdeCotizacion: idCotizacion });
    },
    [navigateTo],
  );

  useEffect(() => {
    const controller = new AbortController();
    api
      .getHealth(controller.signal)
      .then((data) => setHealth({ status: 'ok', data }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setHealth({ status: 'error' });
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="app-shell">
      <AppNavigation
        submodulo={submodulo}
        health={health}
        onSelectSubmodulo={switchSubmodulo}
      />

      <main className={`app-main ${submodulo === 'manual-flujo' ? 'app-main--fluid' : ''}`}>
        {submodulo === 'proveedores' ? (
          <ProveedoresPage onOpenUnidad={openUnidadInFlota} />
        ) : submodulo === 'flota' ? (
          <FlotaPage onOpenProveedor={openProveedorInMaestros} />
        ) : submodulo === 'tarifarios' ? (
          <ServiciosTarifariosPage onOpenProveedor={openProveedorInMaestros} />
        ) : submodulo === 'cotizaciones' ? (
          <CotizacionesPage
            onOpenCliente={openClienteInMaestros}
            onOpenProveedor={openProveedorInMaestros}
            onCreateValorizacionFromCotizacion={openValorizacionDesdeCotizacion}
          />
        ) : submodulo === 'valorizaciones' ? (
          <ValorizacionesPage
            onOpenCliente={openClienteInMaestros}
            onOpenCotizacion={openCotizacion}
          />
        ) : submodulo === 'empresa' ? (
          <EmpresaPage />
        ) : submodulo === 'manual-flujo' ? (
          <ManualFlujoPage />
        ) : (
          <ClientesPage />
        )}
      </main>
    </div>
  );
}
