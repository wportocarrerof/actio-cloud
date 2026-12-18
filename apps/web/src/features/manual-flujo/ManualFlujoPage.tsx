export function ManualFlujoPage() {
  const manualUrl = '/flujos/';

  return (
    <section className="manual-flujo-page" aria-label="Manual del Flujo de Actio Cloud">
      <div className="manual-flujo-toolbar">
        <div>
          <h1>Manual del Flujo</h1>
          <p>
            Mapa interactivo de módulos, estados, responsables y diccionario de términos de Actio
            Cloud.
          </p>
        </div>
        <a
          href={manualUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn--soft btn--sm manual-flujo-ext-link"
        >
          <span>Abrir en pestaña nueva</span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 3h6v6" />
            <path d="M10 14 21 3" />
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          </svg>
        </a>
      </div>

      <div className="manual-flujo-frame-wrap">
        <iframe
          src={manualUrl}
          title="Manual del Flujo — Mapa General de Actio Cloud"
          className="manual-flujo-frame"
          loading="eager"
        />
      </div>
    </section>
  );
}
