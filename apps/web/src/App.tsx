import type { HealthResponse } from '@actio/shared';
import { useCallback, useEffect, useState } from 'react';
import { ClientesPage } from './features/clientes/ClientesPage';
import { FlotaPage } from './features/flota/FlotaPage';
import { ProveedoresPage } from './features/proveedores/ProveedoresPage';
import { ServiciosTarifariosPage } from './features/servicios-tarifarios/ServiciosTarifariosPage';
import { api } from './lib/api';

type HealthState =
  | { status: 'loading' }
  | { status: 'ok'; data: HealthResponse }
  | { status: 'error' };

type Submodulo = 'clientes' | 'proveedores' | 'flota' | 'tarifarios';

function readSubmoduloFromLocation(): Submodulo {
  const params = new URLSearchParams(window.location.search);
  const modulo = params.get('modulo');
  if (modulo === 'proveedores') return 'proveedores';
  if (modulo === 'flota') return 'flota';
  if (modulo === 'tarifarios') return 'tarifarios';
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
      url.searchParams.delete('tab');
      window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
      setSubmodulo(next);
    },
    [submodulo],
  );

  const openUnidadInFlota = useCallback((idUnidad: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('modulo', 'flota');
    url.searchParams.set('unidad', idUnidad);
    url.searchParams.delete('cliente');
    url.searchParams.delete('proveedor');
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
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              AC
            </span>
            <div>
              <strong className="brand-name">Actio Cloud</strong>
              <span className="brand-sub">Módulo 1 · Maestros de Negocio</span>
            </div>
          </div>

          <nav className="module-nav" aria-label="Submódulos de Maestros">
            <button
              type="button"
              className={`nav-pill ${submodulo === 'clientes' ? 'nav-pill--active' : ''}`}
              aria-current={submodulo === 'clientes' ? 'page' : undefined}
              onClick={() => switchSubmodulo('clientes')}
            >
              1.1 Clientes y Sedes
            </button>
            <button
              type="button"
              className={`nav-pill ${submodulo === 'proveedores' ? 'nav-pill--active' : ''}`}
              aria-current={submodulo === 'proveedores' ? 'page' : undefined}
              onClick={() => switchSubmodulo('proveedores')}
            >
              1.2 Proveedores
            </button>
            <button
              type="button"
              className={`nav-pill ${submodulo === 'flota' ? 'nav-pill--active' : ''}`}
              aria-current={submodulo === 'flota' ? 'page' : undefined}
              onClick={() => switchSubmodulo('flota')}
            >
              1.3 Flota y Unidades
            </button>
            <button
              type="button"
              className={`nav-pill ${submodulo === 'tarifarios' ? 'nav-pill--active' : ''}`}
              aria-current={submodulo === 'tarifarios' ? 'page' : undefined}
              onClick={() => switchSubmodulo('tarifarios')}
            >
              1.4 Servicios y Tarifarios
            </button>
          </nav>

          <div className="health-badge" aria-live="polite">
            {health.status === 'loading' && (
              <span className="status-dot status-dot--warn">Conectando API...</span>
            )}
            {health.status === 'ok' && (
              <span
                className={`status-dot ${health.data.database.status === 'connected' ? 'status-dot--ok' : 'status-dot--err'}`}
              >
                {health.data.database.name ?? 'BD'} ·{' '}
                {health.data.database.status === 'connected' ? 'Conectado' : 'Sin BD'}
              </span>
            )}
            {health.status === 'error' && (
              <span className="status-dot status-dot--err">API sin conexión</span>
            )}
          </div>
        </div>
      </header>

      <main className="app-main">
        {submodulo === 'proveedores' ? (
          <ProveedoresPage onOpenUnidad={openUnidadInFlota} />
        ) : submodulo === 'flota' ? (
          <FlotaPage onOpenProveedor={openProveedorInMaestros} />
        ) : submodulo === 'tarifarios' ? (
          <ServiciosTarifariosPage />
        ) : (
          <ClientesPage />
        )}
      </main>
    </div>
  );
}
