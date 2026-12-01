import { useCallback, useEffect, useState } from 'react';
import { AppNavigation, type HealthState, type Submodulo } from './components/AppNavigation';
import { ClientesPage } from './features/clientes/ClientesPage';
import { CotizacionesPage } from './features/cotizaciones/CotizacionesPage';
import { EmpresaPage } from './features/empresa/EmpresaPage';
import { FlotaPage } from './features/flota/FlotaPage';
import { ProveedoresPage } from './features/proveedores/ProveedoresPage';
import { ServiciosTarifariosPage } from './features/servicios-tarifarios/ServiciosTarifariosPage';
import { api } from './lib/api';

function readSubmoduloFromLocation(): Submodulo {
  const params = new URLSearchParams(window.location.search);
  const modulo = params.get('modulo');
  if (modulo === 'proveedores') return 'proveedores';
  if (modulo === 'flota') return 'flota';
  if (modulo === 'tarifarios') return 'tarifarios';
  if (modulo === 'cotizaciones') return 'cotizaciones';
  if (modulo === 'empresa') return 'empresa';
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

  const switchSubmodulo = useCallback(
    (next: Submodulo) => {
      if (next === submodulo) return;
      const url = new URL(window.location.href);
      url.searchParams.set('modulo', next);
      url.searchParams.delete('cliente');
      url.searchParams.delete('proveedor');
      url.searchParams.delete('unidad');
      url.searchParams.delete('cotizacion');
      url.searchParams.delete('tab');
      window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
      setSubmodulo(next);
    },
    [submodulo],
  );

  const openClienteInMaestros = useCallback((idCliente: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('modulo', 'clientes');
    url.searchParams.set('cliente', idCliente);
    url.searchParams.delete('proveedor');
    url.searchParams.delete('unidad');
    url.searchParams.delete('cotizacion');
    url.searchParams.delete('tab');
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setSubmodulo('clientes');
  }, []);

  const openUnidadInFlota = useCallback((idUnidad: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('modulo', 'flota');
    url.searchParams.set('unidad', idUnidad);
    url.searchParams.delete('cliente');
    url.searchParams.delete('proveedor');
    url.searchParams.delete('cotizacion');
    url.searchParams.delete('tab');
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setSubmodulo('flota');
  }, []);

  const openProveedorInMaestros = useCallback((idProveedor: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('modulo', 'proveedores');
    url.searchParams.set('proveedor', idProveedor);
    url.searchParams.delete('cliente');
    url.searchParams.delete('unidad');
    url.searchParams.delete('cotizacion');
    url.searchParams.delete('tab');
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setSubmodulo('proveedores');
  }, []);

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

      <main className="app-main">
        {submodulo === 'proveedores' ? (
          <ProveedoresPage onOpenUnidad={openUnidadInFlota} />
        ) : submodulo === 'flota' ? (
          <FlotaPage onOpenProveedor={openProveedorInMaestros} />
        ) : submodulo === 'tarifarios' ? (
          <ServiciosTarifariosPage />
        ) : submodulo === 'cotizaciones' ? (
          <CotizacionesPage
            onOpenCliente={openClienteInMaestros}
            onOpenProveedor={openProveedorInMaestros}
          />
        ) : submodulo === 'empresa' ? (
          <EmpresaPage />
        ) : (
          <ClientesPage />
        )}
      </main>
    </div>
  );
}
