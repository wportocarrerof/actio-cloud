import {
  COMBUSTIBLE_LABELS,
  ESTADO_UNIDAD_LABELS,
  ESTADO_VIGENCIA_LABELS,
  TIPO_DOCUMENTO_UNIDAD_LABELS,
  type EstadoVigenciaDocumento,
  type UnidadDetalleDto,
  type UnidadDocumentoDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';

type VigenciaFiltro = 'ALL' | 'VENCIDO' | 'POR_VENCER' | 'VIGENTE';

interface UnidadDetailViewProps {
  detalle: UnidadDetalleDto | null;
  loading: boolean;
  onBack: () => void;
  onEditUnidad: (unidad: UnidadDetalleDto) => void;
  onToggleUnidadActivo: (unidad: UnidadDetalleDto) => void;
  onDeleteUnidad: (unidad: UnidadDetalleDto) => void;
  onOpenProveedor?: (idProveedor: string) => void;
  onNewDocumento: () => void;
  onEditDocumento: (doc: UnidadDocumentoDto) => void;
  onDeleteDocumento: (doc: UnidadDocumentoDto) => void;
}

const numberFormatter = new Intl.NumberFormat('es-PE');

function formatFechaDisplay(isoDate: string | null): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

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

export function UnidadDetailView({
  detalle,
  loading,
  onBack,
  onEditUnidad,
  onToggleUnidadActivo,
  onDeleteUnidad,
  onOpenProveedor,
  onNewDocumento,
  onEditDocumento,
  onDeleteDocumento,
}: UnidadDetailViewProps) {
  const [vigenciaFiltro, setVigenciaFiltro] = useState<VigenciaFiltro>('ALL');
  const captionDocsId = useId();

  const filteredDocs = useMemo(() => {
    if (!detalle) return [];
    if (vigenciaFiltro === 'ALL') return detalle.documentos;
    return detalle.documentos.filter((d) => d.estadoVigencia === vigenciaFiltro);
  }, [detalle, vigenciaFiltro]);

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
            <header className="detail-header">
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
                    <span className="origen-badge origen-badge--proveedor">Unidad de tercero</span>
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
                      Mantenimiento preventivo (cada {numberFormatter.format(detalle.intervaloMantKm)}{' '}
                      km)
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
                          : detalle.alertaMantenimiento === 'PROXIMO'
                            ? `Faltan ${numberFormatter.format(detalle.kmRestantesMantenimiento)} km`
                            : `Faltan ${numberFormatter.format(detalle.kmRestantesMantenimiento)} km`}
                      </span>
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

            <div className="tabpanel-inner">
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

                <button type="button" className="btn btn--primary btn--sm" onClick={onNewDocumento}>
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
                              <strong>{TIPO_DOCUMENTO_UNIDAD_LABELS[doc.tipoDocumento]}</strong>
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
                                <span>Vence: {formatFechaDisplay(doc.fechaVencimiento)}</span>
                                {doc.fechaEmision ? (
                                  <span className="cell-sub">
                                    Emisión: {formatFechaDisplay(doc.fechaEmision)}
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
          </>
        )}
      </section>
    </div>
  );
}
