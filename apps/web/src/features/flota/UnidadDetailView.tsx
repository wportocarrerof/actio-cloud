import {
  CATEGORIA_FOTO_UNIDAD_LABELS,
  CATEGORIAS_FOTO_UNIDAD,
  COMBUSTIBLE_LABELS,
  ESTADO_UNIDAD_LABELS,
  ESTADO_VIGENCIA_LABELS,
  TIPO_DOCUMENTO_UNIDAD_LABELS,
  type CategoriaFotoUnidad,
  type EstadoVigenciaDocumento,
  type UnidadDetalleDto,
  type UnidadDocumentoDto,
  type UnidadFotoDto,
} from '@actio/shared';
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { formatDateDisplay } from '../../lib/dates';

type VigenciaFiltro = 'ALL' | 'VENCIDO' | 'POR_VENCER' | 'VIGENTE';
export type UnidadDetailTab = 'documentos' | 'fotos';

interface UnidadDetailViewProps {
  detalle: UnidadDetalleDto | null;
  loading: boolean;
  activeTab: UnidadDetailTab;
  onTabChange: (tab: UnidadDetailTab) => void;
  onBack: () => void;
  onEditUnidad: (unidad: UnidadDetalleDto) => void;
  onToggleUnidadActivo: (unidad: UnidadDetalleDto) => void;
  onDeleteUnidad: (unidad: UnidadDetalleDto) => void;
  onOpenProveedor?: (idProveedor: string) => void;
  onNewDocumento: () => void;
  onEditDocumento: (doc: UnidadDocumentoDto) => void;
  onDeleteDocumento: (doc: UnidadDocumentoDto) => void;
  onOpenUploadFotos: () => void;
  onOpenLightbox: (fotoIndex: number) => void;
  onSetFotoPortada: (foto: UnidadFotoDto) => void;
  onEditFoto: (foto: UnidadFotoDto) => void;
  onDeleteFoto: (foto: UnidadFotoDto) => void;
}

const numberFormatter = new Intl.NumberFormat('es-PE');

function formatDiasTexto(estado: EstadoVigenciaDocumento, dias: number | null): string | null {
  if (dias === null) return null;
  if (estado === 'VENCIDO') {
    const abs = Math.abs(dias);
    return abs === 1 ? 'Venció hace 1 día' : `Venció hace ${abs} días`;
  }
  if (dias === 0) return 'Vence hoy';
  if (dias === 1) return 'Vence en 1 día';
  return `En ${dias} días`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UnidadDetailView({
  detalle,
  loading,
  activeTab,
  onTabChange,
  onBack,
  onEditUnidad,
  onToggleUnidadActivo,
  onDeleteUnidad,
  onOpenProveedor,
  onNewDocumento,
  onEditDocumento,
  onDeleteDocumento,
  onOpenUploadFotos,
  onOpenLightbox,
  onSetFotoPortada,
  onEditFoto,
  onDeleteFoto,
}: UnidadDetailViewProps) {
  const [vigenciaFiltro, setVigenciaFiltro] = useState<VigenciaFiltro>('ALL');
  const [categoriaFotoFiltro, setCategoriaFotoFiltro] = useState<CategoriaFotoUnidad | 'ALL'>('ALL');
  const captionDocsId = useId();
  const tabDocsRef = useRef<HTMLButtonElement>(null);
  const tabFotosRef = useRef<HTMLButtonElement>(null);

  const filteredDocs = useMemo(() => {
    if (!detalle) return [];
    if (vigenciaFiltro === 'ALL') return detalle.documentos;
    return detalle.documentos.filter((d) => d.estadoVigencia === vigenciaFiltro);
  }, [detalle, vigenciaFiltro]);

  const filteredFotos = useMemo(() => {
    if (!detalle) return [];
    if (categoriaFotoFiltro === 'ALL') return detalle.fotos;
    return detalle.fotos.filter((f) => f.categoria === categoriaFotoFiltro);
  }, [detalle, categoriaFotoFiltro]);

  const categoriasConFotos = useMemo(() => {
    if (!detalle) return [] as Array<{ cat: CategoriaFotoUnidad; count: number }>;
    const counts = new Map<CategoriaFotoUnidad, number>();
    for (const foto of detalle.fotos) {
      counts.set(foto.categoria, (counts.get(foto.categoria) ?? 0) + 1);
    }
    return CATEGORIAS_FOTO_UNIDAD.filter((cat) => (counts.get(cat) ?? 0) > 0).map((cat) => ({
      cat,
      count: counts.get(cat) ?? 0,
    }));
  }, [detalle]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next: UnidadDetailTab = activeTab === 'documentos' ? 'fotos' : 'documentos';
    onTabChange(next);
    if (next === 'documentos') tabDocsRef.current?.focus();
    else tabFotosRef.current?.focus();
  };

  return (
    <div className="detail-page">
      <nav className="breadcrumb-bar" aria-label="Ruta de navegación">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
          ← Volver a flota
        </button>
        {detalle ? (
          <ol className="breadcrumb-list">
            <li>
              <button type="button" className="breadcrumb-link" onClick={onBack}>
                Flota y Unidades
              </button>
            </li>
            <li aria-current="page">
              <span className="breadcrumb-current">
                {detalle.placa} · {detalle.marca} {detalle.modelo}
              </span>
            </li>
          </ol>
        ) : null}
      </nav>

      <section className="panel panel--detail" aria-label="Ficha de la unidad">
        {loading && !detalle ? (
          <div className="empty-state">Cargando ficha de la unidad...</div>
        ) : !detalle ? (
          <div className="empty-state">
            <h2>Unidad no encontrada</h2>
            <p>La unidad solicitada no existe o fue eliminada.</p>
            <button type="button" className="btn btn--primary btn--sm" onClick={onBack}>
              Volver al directorio
            </button>
          </div>
        ) : (
          <>
            <header className="detail-header detail-header--unidad">
              <div className="unidad-header-main">
                <div className="unidad-header-cover">
                  {detalle.fotoPortadaUrl ? (
                    <button
                      type="button"
                      className="unidad-cover-btn"
                      onClick={() => onOpenLightbox(0)}
                      aria-label={`Ampliar fotografía principal de ${detalle.placa}`}
                    >
                      <img
                        src={detalle.fotoPortadaUrl}
                        alt={`Fotografía principal de ${detalle.placa} ${detalle.marca} ${detalle.modelo}`}
                        width={168}
                        height={118}
                        fetchPriority="high"
                      />
                      <span className="unidad-cover-count">
                        {detalle.totalFotos} {detalle.totalFotos === 1 ? 'foto' : 'fotos'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="unidad-cover-empty"
                      onClick={() => {
                        onTabChange('fotos');
                        onOpenUploadFotos();
                      }}
                    >
                      <span className="unidad-cover-empty-icon" aria-hidden="true">
                        📷
                      </span>
                      <strong>Sin fotografía</strong>
                      <span>+ Subir registro</span>
                    </button>
                  )}
                </div>

                <div className="detail-title-group">
                  <div className="detail-badges">
                    <span className="prefix-badge prefix-badge--lg">{detalle.placa}</span>
                    <span className={`estado-unidad estado-unidad--${detalle.estado}`}>
                      {ESTADO_UNIDAD_LABELS[detalle.estado]}
                    </span>
                    <span
                      className={`status-pill ${detalle.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                    >
                      {detalle.activo ? 'Activa' : 'Inactiva'}
                    </span>
                    {detalle.esPropia ? (
                      <span className="origen-badge origen-badge--propia">Flota propia ACTIO</span>
                    ) : (
                      <span className="origen-badge origen-badge--proveedor">
                        Unidad de tercero
                      </span>
                    )}
                  </div>

                  <h1>
                    {detalle.marca} {detalle.modelo}
                    {detalle.anio ? ` (${detalle.anio})` : ''}
                  </h1>

                  <p className="detail-meta">
                    <span>{detalle.tipoUnidad}</span>
                    <span aria-hidden="true">·</span>
                    <span>{COMBUSTIBLE_LABELS[detalle.combustible]}</span>
                    {detalle.color ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Color {detalle.color}</span>
                      </>
                    ) : null}
                    <span aria-hidden="true">·</span>
                    <span className="mono">
                      Odómetro: {numberFormatter.format(detalle.kilometraje)} km
                    </span>
                  </p>

                  <div className="detail-subcards">
                    <div className="detail-mini-box">
                      <span className="detail-mini-label">Propietario</span>
                      {detalle.esPropia || !detalle.proveedor ? (
                        <strong>ACTIO Perú (Flota propia)</strong>
                      ) : (
                        <div className="detail-mini-row">
                          <strong>
                            {detalle.proveedor.nomProveedor} ({detalle.proveedor.docProveedor})
                          </strong>
                          {onOpenProveedor ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => onOpenProveedor(detalle.proveedor!.idProveedor)}
                            >
                              Ver proveedor →
                            </button>
                          ) : null}
                        </div>
                      )}
                    </div>

                    <div className="detail-mini-box">
                      <span className="detail-mini-label">
                        Mantenimiento preventivo (cada{' '}
                        {numberFormatter.format(detalle.intervaloMantKm)} km)
                      </span>
                      <div className="detail-mini-row">
                        <strong className="mono">
                          Próximo: {numberFormatter.format(detalle.kmProximoMantenimiento)} km
                        </strong>
                        <span
                          className={`mant-badge mant-badge--${detalle.alertaMantenimiento}`}
                        >
                          {detalle.alertaMantenimiento === 'VENCIDO'
                            ? 'Mantenimiento requerido'
                            : `Faltan ${numberFormatter.format(detalle.kmRestantesMantenimiento)} km`}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="detail-actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => onEditUnidad(detalle)}
                >
                  Editar unidad
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onToggleUnidadActivo(detalle)}
                >
                  {detalle.activo ? 'Desactivar' : 'Activar'}
                </button>
                <button
                  type="button"
                  className="btn btn--danger-outline btn--sm"
                  onClick={() => onDeleteUnidad(detalle)}
                >
                  Eliminar
                </button>
              </div>
            </header>

            <div
              className="tablist"
              role="tablist"
              aria-label="Secciones de la unidad"
              onKeyDown={handleTabKeyDown}
            >
              <button
                ref={tabDocsRef}
                type="button"
                role="tab"
                id="tab-unidad-docs"
                aria-selected={activeTab === 'documentos'}
                aria-controls="panel-unidad-docs"
                tabIndex={activeTab === 'documentos' ? 0 : -1}
                className="tab-btn"
                onClick={() => onTabChange('documentos')}
              >
                Documentos ({detalle.documentos.length})
              </button>
              <button
                ref={tabFotosRef}
                type="button"
                role="tab"
                id="tab-unidad-fotos"
                aria-selected={activeTab === 'fotos'}
                aria-controls="panel-unidad-fotos"
                tabIndex={activeTab === 'fotos' ? 0 : -1}
                className="tab-btn"
                onClick={() => onTabChange('fotos')}
              >
                Registro fotográfico ({detalle.fotos.length})
              </button>
            </div>

            {activeTab === 'documentos' ? (
              <div
                id="panel-unidad-docs"
                role="tabpanel"
                aria-labelledby="tab-unidad-docs"
                className="tabpanel-inner"
              >
                <div className="subpanel-bar">
                  <div
                    className="chip-group"
                    role="group"
                    aria-label="Filtrar documentos por vigencia"
                  >
                    <button
                      type="button"
                      className={`chip ${vigenciaFiltro === 'ALL' ? 'chip--active' : ''}`}
                      onClick={() => setVigenciaFiltro('ALL')}
                    >
                      Todos ({detalle.documentos.length})
                    </button>
                    <button
                      type="button"
                      className={`chip ${vigenciaFiltro === 'VENCIDO' ? 'chip--active' : ''}`}
                      onClick={() => setVigenciaFiltro('VENCIDO')}
                    >
                      Vencidos (
                      {detalle.documentos.filter((d) => d.estadoVigencia === 'VENCIDO').length})
                    </button>
                    <button
                      type="button"
                      className={`chip ${vigenciaFiltro === 'POR_VENCER' ? 'chip--active' : ''}`}
                      onClick={() => setVigenciaFiltro('POR_VENCER')}
                    >
                      Por vencer (
                      {detalle.documentos.filter((d) => d.estadoVigencia === 'POR_VENCER').length})
                    </button>
                    <button
                      type="button"
                      className={`chip ${vigenciaFiltro === 'VIGENTE' ? 'chip--active' : ''}`}
                      onClick={() => setVigenciaFiltro('VIGENTE')}
                    >
                      Vigentes (
                      {detalle.documentos.filter((d) => d.estadoVigencia === 'VIGENTE').length})
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={onNewDocumento}
                  >
                    + Nuevo documento
                  </button>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby={captionDocsId}
                  className="table-wrapper"
                >
                  <table className="data-table data-table--documentos">
                    <caption id={captionDocsId} className="visually-hidden">
                      Documentos vehiculares registrados para la unidad
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Documento</th>
                        <th scope="col">N.º / Emisor</th>
                        <th scope="col">Emisión / Vencimiento</th>
                        <th scope="col">Vigencia</th>
                        <th scope="col">Observaciones</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocs.length === 0 ? (
                        <tr className="empty-row">
                          <td colSpan={7} className="empty-cell">
                            No hay documentos vehiculares registrados para este filtro.
                          </td>
                        </tr>
                      ) : (
                        filteredDocs.map((doc) => {
                          const diasTxt = formatDiasTexto(doc.estadoVigencia, doc.diasParaVencer);
                          return (
                            <tr key={doc.idDocumentoUnidad}>
                              <th scope="row">
                                <div className="contact-lines">
                                  <strong>{TIPO_DOCUMENTO_UNIDAD_LABELS[doc.tipoDocumento]}</strong>
                                  {doc.archivo ? (
                                    <div className="doc-archivo-links">
                                      <a
                                        href={doc.archivo.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="doc-archivo-pill"
                                        title={doc.archivo.nombreOriginal}
                                      >
                                        {doc.archivo.mimeType === 'application/pdf'
                                          ? 'Ver PDF'
                                          : 'Ver adjunto'}
                                      </a>
                                      <a
                                        href={doc.archivo.urlDescarga}
                                        download={doc.archivo.nombreOriginal}
                                        className="doc-archivo-dl"
                                        aria-label={`Descargar ${doc.archivo.nombreOriginal}`}
                                        title={`Descargar ${doc.archivo.nombreOriginal}`}
                                      >
                                        ↓
                                      </a>
                                    </div>
                                  ) : (
                                    <span className="cell-sub">Sin archivo adjunto</span>
                                  )}
                                </div>
                              </th>
                              <td>
                                <div className="contact-lines">
                                  <span className="mono">{doc.numeroDocumento ?? '—'}</span>
                                  {doc.entidadEmisora ? (
                                    <span className="cell-sub">{doc.entidadEmisora}</span>
                                  ) : null}
                                </div>
                              </td>
                              <td>
                                <div className="contact-lines">
                                  <span>Vence: {formatDateDisplay(doc.fechaVencimiento)}</span>
                                  {doc.fechaEmision ? (
                                    <span className="cell-sub">
                                      Emisión: {formatDateDisplay(doc.fechaEmision)}
                                    </span>
                                  ) : null}
                                </div>
                              </td>
                              <td>
                                <div className="contact-lines">
                                  <span
                                    className={`vigencia-badge vigencia-badge--${doc.estadoVigencia}`}
                                  >
                                    {ESTADO_VIGENCIA_LABELS[doc.estadoVigencia]}
                                  </span>
                                  {diasTxt ? <span className="cell-sub">{diasTxt}</span> : null}
                                </div>
                              </td>
                              <td>
                                {doc.observaciones ? (
                                  <span>{doc.observaciones}</span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td>
                                <span
                                  className={`status-pill ${doc.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                                >
                                  {doc.activo ? 'Activo' : 'Inactivo'}
                                </span>
                              </td>
                              <td>
                                <div className="row-actions">
                                  <button
                                    type="button"
                                    className="btn btn--ghost btn--xs"
                                    onClick={() => onEditDocumento(doc)}
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn--danger-text btn--xs"
                                    onClick={() => onDeleteDocumento(doc)}
                                  >
                                    Eliminar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div
                id="panel-unidad-fotos"
                role="tabpanel"
                aria-labelledby="tab-unidad-fotos"
                className="tabpanel-inner"
              >
                <div className="subpanel-bar">
                  <div
                    className="chip-group"
                    role="group"
                    aria-label="Filtrar fotografías por vista"
                  >
                    <button
                      type="button"
                      className={`chip ${categoriaFotoFiltro === 'ALL' ? 'chip--active' : ''}`}
                      onClick={() => setCategoriaFotoFiltro('ALL')}
                    >
                      Todas ({detalle.fotos.length})
                    </button>
                    {categoriasConFotos.map(({ cat, count }) => (
                      <button
                        key={cat}
                        type="button"
                        className={`chip ${categoriaFotoFiltro === cat ? 'chip--active' : ''}`}
                        onClick={() => setCategoriaFotoFiltro(cat)}
                      >
                        {CATEGORIA_FOTO_UNIDAD_LABELS[cat]} ({count})
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={onOpenUploadFotos}
                  >
                    + Subir fotografías
                  </button>
                </div>

                {detalle.fotos.length === 0 ? (
                  <div className="empty-state">
                    <h3>Aún no hay fotografías registradas</h3>
                    <p>
                      Guarde vistas exteriores, interior, tablero y estado físico de la unidad{' '}
                      <strong>{detalle.placa}</strong> como respaldo operativo.
                    </p>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={onOpenUploadFotos}
                    >
                      + Subir primera fotografía
                    </button>
                  </div>
                ) : filteredFotos.length === 0 ? (
                  <div className="empty-state">
                    <p>No hay fotografías registradas para esta categoría.</p>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => setCategoriaFotoFiltro('ALL')}
                    >
                      Ver todas las fotografías
                    </button>
                  </div>
                ) : (
                  <div className="unidad-fotos-grid">
                    {filteredFotos.map((foto) => {
                      const globalIndex = detalle.fotos.findIndex(
                        (f) => f.idFotoUnidad === foto.idFotoUnidad,
                      );
                      return (
                        <article key={foto.idFotoUnidad} className="unidad-foto-card">
                          <button
                            type="button"
                            className="unidad-foto-media"
                            onClick={() => onOpenLightbox(globalIndex >= 0 ? globalIndex : 0)}
                            aria-label={`Ampliar foto ${CATEGORIA_FOTO_UNIDAD_LABELS[foto.categoria]}`}
                          >
                            <img
                              src={foto.archivo.url}
                              alt={
                                foto.descripcion ||
                                `${CATEGORIA_FOTO_UNIDAD_LABELS[foto.categoria]} · ${detalle.placa}`
                              }
                              width={320}
                              height={240}
                              loading="lazy"
                              decoding="async"
                            />
                            <div className="unidad-foto-badges">
                              <span className="foto-cat-badge">
                                {CATEGORIA_FOTO_UNIDAD_LABELS[foto.categoria]}
                              </span>
                              {foto.esPortada ? (
                                <span className="foto-portada-badge">Portada</span>
                              ) : null}
                            </div>
                          </button>

                          <div className="unidad-foto-body">
                            {foto.descripcion ? (
                              <p className="unidad-foto-desc">{foto.descripcion}</p>
                            ) : (
                              <p className="unidad-foto-desc unidad-foto-desc--muted">
                                {foto.archivo.nombreOriginal}
                              </p>
                            )}
                            <div className="unidad-foto-meta">
                              <span>
                                {foto.fechaToma
                                  ? formatDateDisplay(foto.fechaToma)
                                  : formatDateDisplay(foto.creadoEn.slice(0, 10))}
                              </span>
                              <span>{formatFileSize(foto.archivo.tamanoBytes)}</span>
                            </div>

                            <div className="unidad-foto-actions">
                              {!foto.esPortada ? (
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--xs"
                                  onClick={() => onSetFotoPortada(foto)}
                                >
                                  Portada
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="btn btn--ghost btn--xs"
                                onClick={() => onEditFoto(foto)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="btn btn--danger-text btn--xs"
                                onClick={() => onDeleteFoto(foto)}
                              >
                                Eliminar
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
