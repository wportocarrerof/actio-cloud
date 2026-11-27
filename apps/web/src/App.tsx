import { MONEDAS, ROLES_USUARIO, type HealthResponse } from '@actio/shared';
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
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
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
      <p>Base del monorepo lista (Etapa 1). Fase 1: Gestión Operativa y Valorizaciones.</p>

      <section>
        <h2>Estado de la API</h2>
        {apiState.status === 'loading' && (
          <p>
            Consultando <code>/api/health</code>...
          </p>
        )}
        {apiState.status === 'ok' && (
          <p>
            Conectada a <code>{apiState.data.service}</code> ({apiState.data.environment})
          </p>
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
      </section>
    </main>
  );
}
