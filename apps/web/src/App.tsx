import { ESTADOS_VALORIZACION, MONEDAS, ROLES_USUARIO, type HealthResponse } from '@actio/shared';
import { useEffect, useState } from 'react';

type ApiState =
  | { status: 'loading' }
  | { status: 'ok'; data: HealthResponse }
  | { status: 'error'; message: string };

export function App() {
  const [apiState, setApiState] = useState<ApiState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/health', { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as HealthResponse;
        setApiState({ status: 'ok', data });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        const message = error instanceof Error ? error.message : 'Error desconocido';
        setApiState({ status: 'error', message });
      });

    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Actio Cloud — Entorno Local</h1>
      <p>
        Base del monorepo + PostgreSQL 19 (Etapa 2). Fase 1: Gestión Operativa y Valorizaciones.
      </p>

      <section>
        <h2>Estado de API y Base de Datos</h2>
        {apiState.status === 'loading' && (
          <p>
            Consultando <code>/api/health</code>...
          </p>
        )}
        {apiState.status === 'ok' && (
          <ul className="status-list">
            <li>
              <strong>API:</strong> <code>{apiState.data.service}</code> (
              {apiState.data.environment}) — estado <code>{apiState.data.status}</code>
            </li>
            <li>
              <strong>PostgreSQL:</strong> <code>{apiState.data.database.status}</code>
              {apiState.data.database.name ? (
                <>
                  {' '}
                  en <code>{apiState.data.database.name}</code>
                </>
              ) : null}
              {apiState.data.database.latencyMs !== undefined
                ? ` (${apiState.data.database.latencyMs} ms)`
                : ''}
            </li>
          </ul>
        )}
        {apiState.status === 'error' && (
          <p>
            API no disponible ({apiState.message}). Ejecuta <code>pnpm dev</code>.
          </p>
        )}
      </section>

      <section>
        <h2>Contratos compartidos (@actio/shared)</h2>
        <p>Monedas: {MONEDAS.join(', ')}</p>
        <p>Roles: {ROLES_USUARIO.join(', ')}</p>
        <p>Estados valorización: {ESTADOS_VALORIZACION.join(' → ')}</p>
      </section>
    </main>
  );
}
