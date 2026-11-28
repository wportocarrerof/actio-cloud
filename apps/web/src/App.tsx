import type { HealthResponse } from '@actio/shared';
import { useEffect, useState } from 'react';
import { ClientesPage } from './features/clientes/ClientesPage';
import { api } from './lib/api';

type HealthState =
  | { status: 'loading' }
  | { status: 'ok'; data: HealthResponse }
  | { status: 'error' };

export function App() {
  const [health, setHealth] = useState<HealthState>({ status: 'loading' });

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
            <span className="nav-pill nav-pill--active" aria-current="page">
              1.1 Clientes y Sedes
            </span>
            <span className="nav-pill nav-pill--disabled" aria-disabled="true">
              1.2 Proveedores
            </span>
            <span className="nav-pill nav-pill--disabled" aria-disabled="true">
              1.3 Flota y Unidades
            </span>
            <span className="nav-pill nav-pill--disabled" aria-disabled="true">
              1.4 Tarifarios
            </span>
          </nav>

          <div className="health-badge" aria-live="polite">
            {health.status === 'loading' && (
              <span className="status-dot status-dot--warn">Conectando API...</span>
            )}
            {health.status === 'ok' && (
              <span
                className={`status-dot ${health.data.database.status === 'connected' ? 'status-dot--ok' : 'status-dot--err'}`}
              >
                {health.data.database.name ?? 'actio_dev'} ·{' '}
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
        <ClientesPage />
      </main>
    </div>
  );
}
