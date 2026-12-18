export function ManualFlujoPage() {
  const manualUrl = '/flujos/index.html';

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
          className="btn-secondary manual-flujo-ext-link"
        >
          Abrir en pestaña nueva ↗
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
