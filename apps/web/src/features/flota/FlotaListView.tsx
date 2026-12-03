import {
  COMBUSTIBLE_LABELS,
  ESTADO_UNIDAD_LABELS,
  ESTADOS_UNIDAD,
  type EstadoUnidad,
  type UnidadDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';

export type OrigenFiltro = 'all' | 'propia' | 'proveedor';
export type EstadoActivoFiltro = 'all' | 'true' | 'false';
export type EstadoOperativoFiltro = 'all' | EstadoUnidad;

type SortColumn = 'placa' | 'propietario' | 'kilometraje' | 'estado' | 'activo';
type SortDirection = 'ascending' | 'descending';

interface FlotaListViewProps {
  unidades: UnidadDto[];
  loading: boolean;
  search: string;
  origenFiltro: OrigenFiltro;
  estadoOpFiltro: EstadoOperativoFiltro;
  activoFiltro: EstadoActivoFiltro;
  onSearchChange: (value: string) => void;
  onOrigenFiltroChange: (value: OrigenFiltro) => void;
  onEstadoOpFiltroChange: (value: EstadoOperativoFiltro) => void;
  onActivoFiltroChange: (value: EstadoActivoFiltro) => void;
  onSelectUnidad: (idUnidad: string) => void;
  onNewUnidad: () => void;
  onEditUnidad: (unidad: UnidadDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

const textCollator = new Intl.Collator('es', {
  numeric: true,
  sensitivity: 'base',
});

const numberFormatter = new Intl.NumberFormat('es-PE');

const SORT_LABELS: Record<SortColumn, string> = {
  placa: 'Placa',
  propietario: 'Propiedad',
  kilometraje: 'Odómetro',
  estado: 'Estado operativo',
  activo: 'Documentos',
};

export function FlotaListView({
  unidades,
  loading,
  search,
  origenFiltro,
  estadoOpFiltro,
  activoFiltro,
  onSearchChange,
  onOrigenFiltroChange,
  onEstadoOpFiltroChange,
  onActivoFiltroChange,
  onSelectUnidad,
  onNewUnidad,
  onEditUnidad,
}: FlotaListViewProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('placa');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();

  const metrics = useMemo(() => {
    const propias = unidades.filter((u) => u.esPropia).length;
    const terceros = unidades.length - propias;
    const disponibles = unidades.filter((u) => u.activo && u.estado === 'DISPONIBLE').length;
    const enServicio = unidades.filter((u) => u.activo && u.estado === 'EN_SERVICIO').length;
    const enMantenimiento = unidades.filter(
      (u) => u.activo && u.estado === 'EN_MANTENIMIENTO',
    ).length;
    const alertasKm = unidades.filter((u) => u.activo && u.alertaMantenimiento !== 'OK').length;
    const docsVencidos = unidades.reduce((acc, u) => acc + u.documentosVencidos, 0);
    const docsPorVencer = unidades.reduce((acc, u) => acc + u.documentosPorVencer, 0);

    return {
      total: unidades.length,
      propias,
      terceros,
      disponibles,
      enServicio,
      enMantenimiento,
      alertasKm,
      docsVencidos,
      docsPorVencer,
    };
  }, [unidades]);

  const sortedUnidades = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...unidades].sort((a, b) => {
      switch (sortColumn) {
        case 'placa':
          return factor * textCollator.compare(a.placa, b.placa);
        case 'propietario': {
          const propA = a.proveedor ? a.proveedor.nomProveedor : 'ACTIO Flota Propia';
          const propB = b.proveedor ? b.proveedor.nomProveedor : 'ACTIO Flota Propia';
          return factor * textCollator.compare(propA, propB);
        }
        case 'kilometraje':
          return factor * (a.kilometraje - b.kilometraje);
        case 'estado':
          return factor * textCollator.compare(a.estado, b.estado);
        case 'activo':
          return factor * (Number(b.activo) - Number(a.activo));
      }
    });
  }, [unidades, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedUnidades.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedUnidades = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedUnidades.slice(start, start + pageSize);
  }, [sortedUnidades, safePage, pageSize]);

  const rangeStart = sortedUnidades.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, sortedUnidades.length);

  const handleSort = (column: SortColumn) => {
    const nextDirection: SortDirection =
      sortColumn === column && sortDirection === 'ascending' ? 'descending' : 'ascending';
    setSortColumn(column);
    setSortDirection(nextDirection);
    setPage(1);
    const dirLabel = nextDirection === 'ascending' ? 'ascendente' : 'descendente';
    setSortAnnouncement(
      `Ordenado por ${SORT_LABELS[column]}, ${dirLabel}, ${unidades.length} unidades`,
    );
  };

  const getAriaSort = (column: SortColumn): SortDirection | undefined =>
    sortColumn === column ? sortDirection : undefined;

  return (
    <>
      <div className="page-intro">
        <div>
          <h1>Flota y Unidades</h1>
          <p>
            Catálogo vehicular propio y de terceros por placa, estado operativo, control de
            kilometraje preventivo y vigencia de documentos (SOAT, Revisión Técnica, Póliza y
            Homologación).
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={onNewUnidad}>
          + Nueva unidad
        </button>
      </div>

      <section className="kpi-grid" aria-label="Resumen de flota">
        <article className="kpi-card">
          <span className="kpi-label">Flota registrada</span>
          <strong className="kpi-value">{metrics.total}</strong>
          <span className="kpi-meta">
            {metrics.propias} propias · {metrics.terceros} de terceros
          </span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Operatividad</span>
          <strong className="kpi-value">
            {metrics.disponibles} / {metrics.enServicio}
          </strong>
          <span className="kpi-meta">Disponibles / En servicio</span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Mantenimiento</span>
          <strong className="kpi-value">{metrics.enMantenimiento}</strong>
          <span className="kpi-meta">
            En taller · {metrics.alertasKm} con alerta preventiva de KM
          </span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Alertas documentales</span>
          <strong className="kpi-value">{metrics.docsVencidos + metrics.docsPorVencer}</strong>
          <span className="kpi-meta">
            {metrics.docsVencidos} vencidos · {metrics.docsPorVencer} por vencer (30 d)
          </span>
        </article>
      </section>

      <section className="panel" aria-labelledby="flota-panel-title">
        <div className="panel-header">
          <div>
            <h2 id="flota-panel-title">Directorio de unidades</h2>
            <p className="panel-subtitle">
              Haga clic en una unidad o en «Gestionar» para revisar su odómetro y documentos
              vehiculares.
            </p>
          </div>
          <span className="results-counter">
            {loading
              ? 'Cargando...'
              : sortedUnidades.length === 0
                ? '0 unidades'
                : `Mostrando ${rangeStart}–${rangeEnd} de ${sortedUnidades.length}`}
          </span>
        </div>

        <div className="toolbar">
          <label className="search-field">
            <span className="visually-hidden">Buscar unidad</span>
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setPage(1);
                onSearchChange(e.target.value);
              }}
              placeholder="Buscar por placa, marca, modelo o proveedor..."
            />
          </label>
          <label className="filter-select">
            <span className="visually-hidden">Filtrar por propiedad</span>
            <select
              value={origenFiltro}
              onChange={(e) => {
                setPage(1);
                onOrigenFiltroChange(e.target.value as OrigenFiltro);
              }}
            >
              <option value="all">Propia y terceros</option>
              <option value="propia">Solo flota propia</option>
              <option value="proveedor">Solo terceros</option>
            </select>
          </label>
          <label className="filter-select">
            <span className="visually-hidden">Filtrar por estado operativo</span>
            <select
              value={estadoOpFiltro}
              onChange={(e) => {
                setPage(1);
                onEstadoOpFiltroChange(e.target.value as EstadoOperativoFiltro);
              }}
            >
              <option value="all">Todos los estados op.</option>
              {ESTADOS_UNIDAD.map((est) => (
                <option key={est} value={est}>
                  {ESTADO_UNIDAD_LABELS[est]}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-select">
            <span className="visually-hidden">Filtrar por estado del registro</span>
            <select
              value={activoFiltro}
              onChange={(e) => {
                setPage(1);
                onActivoFiltroChange(e.target.value as EstadoActivoFiltro);
              }}
            >
              <option value="all">Activas e inactivas</option>
              <option value="true">Solo activas</option>
              <option value="false">Solo inactivas</option>
            </select>
          </label>
        </div>

        <p role="status" className="visually-hidden">
          {sortAnnouncement}
        </p>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          className="table-wrapper table-wrapper--list"
        >
          <table className="data-table data-table--unidades">
            <caption id={captionId} className="visually-hidden">
              Directorio de unidades vehiculares
            </caption>
            <thead>
              <tr>
                <th scope="col" aria-sort={getAriaSort('placa')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('placa')}
                  >
                    <span>Unidad / Placa</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('propietario')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('propietario')}
                  >
                    <span>Propiedad</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('kilometraje')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('kilometraje')}
                  >
                    <span>Odómetro / Mant.</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('estado')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('estado')}
                  >
                    <span>Estado operativo</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('activo')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('activo')}
                  >
                    <span>Docs / Registro</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr className="empty-row">
                  <td colSpan={6} className="empty-cell">
                    Cargando unidades desde actio_dev...
                  </td>
                </tr>
              ) : paginatedUnidades.length === 0 ? (
                <tr className="empty-row">
                  <td colSpan={6} className="empty-cell">
                    No se encontraron unidades con los filtros actuales.
                  </td>
                </tr>
              ) : (
                paginatedUnidades.map((unidad) => {
                  const specs = [
                    unidad.tipoUnidad,
                    COMBUSTIBLE_LABELS[unidad.combustible],
                    unidad.color,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr key={unidad.idUnidad} onClick={() => onSelectUnidad(unidad.idUnidad)}>
                      <th scope="row">
                        <button
                          type="button"
                          className="row-select-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectUnidad(unidad.idUnidad);
                          }}
                        >
                          {unidad.fotoPortadaUrl ? (
                            <img
                              src={unidad.fotoPortadaUrl}
                              alt={`Foto de ${unidad.placa}`}
                              className="flota-thumb"
                              width={48}
                              height={34}
                              loading="lazy"
                              decoding="async"
                            />
                          ) : null}
                          <span className="prefix-badge">{unidad.placa}</span>
                          <span className="client-name-block">
                            <strong>
                              {unidad.marca} {unidad.modelo}
                              {unidad.anio ? ` (${unidad.anio})` : ''}
                            </strong>
                            <small>{specs}</small>
                          </span>
                        </button>
                      </th>
                      <td>
                        {unidad.esPropia ? (
                          <span className="origen-badge origen-badge--propia">
                            Flota propia ACTIO
                          </span>
                        ) : (
                          <div className="contact-lines">
                            <span className="origen-badge origen-badge--proveedor">Tercero</span>
                            <span className="cell-sub">{unidad.proveedor?.nomProveedor}</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="contact-lines">
                          <span className="mono">{numberFormatter.format(unidad.kilometraje)} km</span>
                          <span
                            className={`cell-sub ${
                              unidad.alertaMantenimiento === 'VENCIDO'
                                ? 'text-danger'
                                : unidad.alertaMantenimiento === 'PROXIMO'
                                  ? 'text-warn'
                                  : ''
                            }`}
                          >
                            {unidad.alertaMantenimiento === 'VENCIDO'
                              ? `Mant. requerido (${numberFormatter.format(unidad.kmProximoMantenimiento)} km)`
                              : `Próx. ${numberFormatter.format(unidad.kmProximoMantenimiento)} km`}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`estado-unidad estado-unidad--${unidad.estado}`}>
                          {ESTADO_UNIDAD_LABELS[unidad.estado]}
                        </span>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <div className="req-list">
                            {unidad.documentosVencidos > 0 ? (
                              <span className="vigencia-badge vigencia-badge--VENCIDO">
                                {unidad.documentosVencidos} venc.
                              </span>
                            ) : null}
                            {unidad.documentosPorVencer > 0 ? (
                              <span className="vigencia-badge vigencia-badge--POR_VENCER">
                                {unidad.documentosPorVencer} x vencer
                              </span>
                            ) : null}
                            {unidad.documentosVencidos === 0 && unidad.documentosPorVencer === 0 ? (
                              <span className="metric-pill">
                                {unidad.totalDocumentos}{' '}
                                {unidad.totalDocumentos === 1 ? 'doc.' : 'docs.'}
                              </span>
                            ) : null}
                            {unidad.totalFotos > 0 ? (
                              <span className="metric-pill">
                                {unidad.totalFotos} {unidad.totalFotos === 1 ? 'foto' : 'fotos'}
                              </span>
                            ) : null}
                          </div>
                          {!unidad.activo ? (
                            <span className="cell-sub text-danger">Registro inactivo</span>
                          ) : null}
                        </div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn--secondary btn--xs"
                            onClick={() => onSelectUnidad(unidad.idUnidad)}
                          >
                            Gestionar →
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => onEditUnidad(unidad)}
                          >
                            Editar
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

        <footer className="table-footer">
          <div className="table-footer-size">
            <label htmlFor={pageSizeId}>Filas por página:</label>
            <select
              id={pageSizeId}
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>

          <nav className="pagination" aria-label="Paginación de unidades">
            <span className="pagination-info">
              Página {safePage} de {totalPages}
            </span>
            <div className="pagination-buttons">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Anterior
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Siguiente →
              </button>
            </div>
          </nav>
        </footer>
      </section>
    </>
  );
}
