import {
  ESTADO_VALORIZACION_LABELS,
  ESTADOS_VALORIZACION,
  MONEDAS,
  TIPO_VALORIZACION_LABELS,
  TIPOS_VALORIZACION,
  type EstadoValorizacion,
  type Moneda,
  type TipoValorizacion,
  type ValorizacionDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';
import { formatDateDisplay } from '../../lib/dates';

type SortColumn = 'codigo' | 'cliente' | 'periodo' | 'emision' | 'total' | 'estado';
type SortDirection = 'ascending' | 'descending';

export type EstadoValorizacionFiltro = 'all' | EstadoValorizacion;
export type TipoValorizacionFiltro = 'all' | TipoValorizacion;
export type MonedaValorizacionFiltro = 'all' | Moneda;

interface ValorizacionesListViewProps {
  valorizaciones: ValorizacionDto[];
  loading: boolean;
  search: string;
  estadoFiltro: EstadoValorizacionFiltro;
  tipoFiltro: TipoValorizacionFiltro;
  monedaFiltro: MonedaValorizacionFiltro;
  onSearchChange: (value: string) => void;
  onEstadoFiltroChange: (value: EstadoValorizacionFiltro) => void;
  onTipoFiltroChange: (value: TipoValorizacionFiltro) => void;
  onMonedaFiltroChange: (value: MonedaValorizacionFiltro) => void;
  onCreateValorizacion: () => void;
  onSelectValorizacion: (valorizacion: ValorizacionDto) => void;
  onEditValorizacion: (valorizacion: ValorizacionDto) => void;
  onDuplicateValorizacion: (valorizacion: ValorizacionDto) => void;
  onDeleteValorizacion: (valorizacion: ValorizacionDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const moneyFormatter = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SORT_LABELS: Record<SortColumn, string> = {
  codigo: 'Código',
  cliente: 'Cliente / Sede',
  periodo: 'Tipo y periodo',
  emision: 'Emisión',
  total: 'Total inc. IGV',
  estado: 'Estado',
};

function formatMoney(moneda: Moneda, value: string | number): string {
  const num = typeof value === 'string' ? Number(value) : value;
  return `${moneda} ${moneyFormatter.format(Number.isFinite(num) ? num : 0)}`;
}

export function ValorizacionesListView({
  valorizaciones,
  loading,
  search,
  estadoFiltro,
  tipoFiltro,
  monedaFiltro,
  onSearchChange,
  onEstadoFiltroChange,
  onTipoFiltroChange,
  onMonedaFiltroChange,
  onCreateValorizacion,
  onSelectValorizacion,
  onEditValorizacion,
  onDuplicateValorizacion,
  onDeleteValorizacion,
}: ValorizacionesListViewProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('emision');
  const [sortDirection, setSortDirection] = useState<SortDirection>('descending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();
  const searchId = useId();
  const estadoId = useId();
  const tipoId = useId();
  const monedaId = useId();

  // KPIs estrictamente separados por moneda (PEN y USD nunca se suman entre sí)
  const kpis = useMemo(() => {
    let borradores = 0;
    let enviadas = 0;
    let observadas = 0;
    let listasOAprobadas = 0;
    let conPendientes = 0;
    let totalPenCentavos = 0;
    let totalUsdCentavos = 0;
    let countPen = 0;
    let countUsd = 0;

    for (const v of valorizaciones) {
      if (v.estado === 'BORR') borradores += 1;
      if (v.estado === 'ENV') enviadas += 1;
      if (v.estado === 'OBS') observadas += 1;
      if (v.estado === 'APROB' || v.estado === 'LISTA') listasOAprobadas += 1;
      if (
        (v.estado === 'ENV' || v.estado === 'APROB') &&
        v.requisitosPendientes.length > 0
      ) {
        conPendientes += 1;
      }

      if (v.estado !== 'POSP') {
        const cents = Math.round(Number(v.total) * 100);
        if (v.moneda === 'PEN') {
          totalPenCentavos += cents;
          countPen += 1;
        } else {
          totalUsdCentavos += cents;
          countUsd += 1;
        }
      }
    }

    return {
      total: valorizaciones.length,
      borradores,
      enviadas,
      observadas,
      listasOAprobadas,
      conPendientes,
      totalPen: totalPenCentavos / 100,
      totalUsd: totalUsdCentavos / 100,
      countPen,
      countUsd,
    };
  }, [valorizaciones]);

  const sorted = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...valorizaciones].sort((a, b) => {
      switch (sortColumn) {
        case 'codigo':
          return factor * textCollator.compare(a.codigoValorizacion, b.codigoValorizacion);
        case 'cliente':
          return (
            factor *
            textCollator.compare(
              `${a.cliente.razonSocial} ${a.operacion?.nombreOperacion ?? ''}`,
              `${b.cliente.razonSocial} ${b.operacion?.nombreOperacion ?? ''}`,
            )
          );
        case 'periodo':
          return factor * textCollator.compare(a.periodoInicio, b.periodoInicio);
        case 'emision':
          return factor * textCollator.compare(a.fechaEmision, b.fechaEmision);
        case 'total':
          return factor * (Number(a.total) - Number(b.total));
        case 'estado':
          return factor * textCollator.compare(a.estado, b.estado);
      }
    });
  }, [valorizaciones, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, safePage, pageSize]);

  const handleSort = (column: SortColumn) => {
    const nextDirection: SortDirection =
      sortColumn === column && sortDirection === 'ascending' ? 'descending' : 'ascending';
    setSortColumn(column);
    setSortDirection(nextDirection);
    setPage(1);
    setSortAnnouncement(
      `Ordenado por ${SORT_LABELS[column]}, ${
        nextDirection === 'ascending' ? 'ascendente' : 'descendente'
      }, ${sorted.length} valorizaciones`,
    );
  };

  const getAriaSort = (column: SortColumn): SortDirection | undefined =>
    sortColumn === column ? sortDirection : undefined;

  const startIndex = sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, sorted.length);
  const hasFilters =
    search.trim().length > 0 ||
    estadoFiltro !== 'all' ||
    tipoFiltro !== 'all' ||
    monedaFiltro !== 'all';

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <h1>Valorizaciones a Clientes</h1>
          <p>
            Consolide días de servicio, adicionales y unidades retén por cliente o cotización,
            controle requisitos (OC, HES, OS, firma) e imprima el formato listo para envío.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={onCreateValorizacion}>
          + Nueva valorización
        </button>
      </div>

      <section className="kpi-grid" aria-label="Resumen de valorizaciones">
        <article className="kpi-card">
          <span className="kpi-label">Valorizaciones</span>
          <strong className="kpi-value">{kpis.total}</strong>
          <span className="kpi-meta">
            {kpis.borradores} borrador · {kpis.enviadas} enviadas
            {kpis.observadas > 0 ? ` · ${kpis.observadas} obs.` : ''}
          </span>
        </article>

        <article className="kpi-card">
          <span className="kpi-label">Aprobadas / Listas</span>
          <strong className="kpi-value">{kpis.listasOAprobadas}</strong>
          <span className={`kpi-meta ${kpis.conPendientes > 0 ? 'text-warn' : ''}`}>
            {kpis.conPendientes > 0
              ? `${kpis.conPendientes} con OC/HES/Firma pendiente`
              : 'Sin requisitos pendientes'}
          </span>
        </article>

        <article className="kpi-card">
          <span className="kpi-label">Valorizado en Soles (PEN)</span>
          <strong className="kpi-value kpi-value--money">{formatMoney('PEN', kpis.totalPen)}</strong>
          <span className="kpi-meta">
            {kpis.countPen} {kpis.countPen === 1 ? 'documento activo' : 'documentos activos'} (inc.
            IGV)
          </span>
        </article>

        <article className="kpi-card">
          <span className="kpi-label">Valorizado en Dólares (USD)</span>
          <strong className="kpi-value kpi-value--money">{formatMoney('USD', kpis.totalUsd)}</strong>
          <span className="kpi-meta">
            {kpis.countUsd} {kpis.countUsd === 1 ? 'documento activo' : 'documentos activos'} (inc.
            IGV)
          </span>
        </article>
      </section>

      <section className="panel" aria-label="Listado de valorizaciones">
        <search className="toolbar" aria-label="Buscar y filtrar valorizaciones">
          <div className="search-field">
            <label htmlFor={searchId} className="visually-hidden">
              Buscar valorización
            </label>
            <input
              id={searchId}
              type="search"
              placeholder="Buscar por código, cliente, sede, cotización u OC/HES..."
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="filter-select">
            <label htmlFor={estadoId} className="visually-hidden">
              Filtrar por estado
            </label>
            <select
              id={estadoId}
              value={estadoFiltro}
              onChange={(e) => {
                onEstadoFiltroChange(e.target.value as EstadoValorizacionFiltro);
                setPage(1);
              }}
            >
              <option value="all">Todos los estados</option>
              {ESTADOS_VALORIZACION.map((est) => (
                <option key={est} value={est}>
                  {ESTADO_VALORIZACION_LABELS[est]}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-select">
            <label htmlFor={tipoId} className="visually-hidden">
              Filtrar por tipo
            </label>
            <select
              id={tipoId}
              value={tipoFiltro}
              onChange={(e) => {
                onTipoFiltroChange(e.target.value as TipoValorizacionFiltro);
                setPage(1);
              }}
            >
              <option value="all">Todos los tipos</option>
              {TIPOS_VALORIZACION.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {TIPO_VALORIZACION_LABELS[tipo]}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-select">
            <label htmlFor={monedaId} className="visually-hidden">
              Filtrar por moneda
            </label>
            <select
              id={monedaId}
              value={monedaFiltro}
              onChange={(e) => {
                onMonedaFiltroChange(e.target.value as MonedaValorizacionFiltro);
                setPage(1);
              }}
            >
              <option value="all">PEN y USD</option>
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <span className="results-counter">
            {loading ? 'Actualizando...' : `${sorted.length} valorizaciones`}
          </span>
        </search>

        <div role="status" aria-live="polite" className="visually-hidden">
          {sortAnnouncement}
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          className="table-wrapper table-wrapper--list"
        >
          <table className="data-table data-table--cotizaciones data-table--valorizaciones">
            <caption id={captionId} className="visually-hidden">
              Directorio de valorizaciones a clientes
            </caption>
            <thead>
              <tr>
                <th scope="col" aria-sort={getAriaSort('codigo')}>
                  <button
                    type="button"
                    className="sort-btn"
                    aria-description="Ordenable"
                    onClick={() => handleSort('codigo')}
                  >
                    Código
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('cliente')}>
                  <button
                    type="button"
                    className="sort-btn"
                    aria-description="Ordenable"
                    onClick={() => handleSort('cliente')}
                  >
                    Cliente y sede
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('periodo')}>
                  <button
                    type="button"
                    className="sort-btn"
                    aria-description="Ordenable"
                    onClick={() => handleSort('periodo')}
                  >
                    Tipo y periodo
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('emision')}>
                  <button
                    type="button"
                    className="sort-btn"
                    aria-description="Ordenable"
                    onClick={() => handleSort('emision')}
                  >
                    Respaldo / Emisión
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('total')}>
                  <button
                    type="button"
                    className="sort-btn"
                    aria-description="Ordenable"
                    onClick={() => handleSort('total')}
                  >
                    Total inc. IGV
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('estado')}>
                  <button
                    type="button"
                    className="sort-btn"
                    aria-description="Ordenable"
                    onClick={() => handleSort('estado')}
                  >
                    Estado
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
              </tr>
            </thead>
            {loading && valorizaciones.length === 0 ? (
              <tbody>
                <tr className="empty-row">
                  <td colSpan={6} className="empty-cell">
                    Cargando valorizaciones...
                  </td>
                </tr>
              </tbody>
            ) : paginated.length === 0 ? (
              <tbody>
                <tr className="empty-row">
                  <td colSpan={6} className="empty-cell">
                    {hasFilters
                      ? 'No se encontraron valorizaciones con los filtros aplicados.'
                      : 'Aún no hay valorizaciones registradas. Cree la primera desde "+ Nueva valorización" o desde una cotización aprobada.'}
                  </td>
                </tr>
              </tbody>
            ) : (
              paginated.map((val) => {
                const canDelete = val.estado !== 'LISTA' && val.estado !== 'APROB';
                const canEdit = val.estado !== 'LISTA';
                return (
                  <tbody key={val.idValorizacion} className="cotizacion-row-group">
                    <tr
                      className="cotizacion-data-row"
                      onClick={() => onSelectValorizacion(val)}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          className="row-select-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectValorizacion(val);
                          }}
                        >
                          <div className="client-name-block">
                            <strong className="mono">{val.codigoValorizacion}</strong>
                            <small>
                              {val.cotizacion
                                ? `Ref. ${val.cotizacion.codigoCotizacion}`
                                : 'Directa'}
                              {val.totalItems > 0
                                ? ` · ${val.totalItems} ${val.totalItems === 1 ? 'ítem' : 'ítems'}`
                                : ' · Sin ítems'}
                            </small>
                          </div>
                        </button>
                      </th>
                      <td>
                        <div className="client-name-block">
                          <strong>{val.cliente.razonSocial}</strong>
                          <small>
                            {val.operacion
                              ? `${val.operacion.nombreOperacion} (${val.operacion.ciudadSede})`
                              : `RUC ${val.cliente.rucDni}`}
                          </small>
                        </div>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <span className={`tipo-val-badge tipo-val-badge--${val.tipoValorizacion}`}>
                            {TIPO_VALORIZACION_LABELS[val.tipoValorizacion]}
                          </span>
                          <span className="cell-sub mono">
                            {formatDateDisplay(val.periodoInicio)} —{' '}
                            {formatDateDisplay(val.periodoFin)}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <span className="mono">{formatDateDisplay(val.fechaEmision)}</span>
                          {val.requisitosPendientes.length > 0 && val.estado !== 'POSP' ? (
                            <span className="val-req-pill val-req-pill--pending">
                              Falta: {val.requisitosPendientes.join(', ')}
                            </span>
                          ) : val.numOc || val.numHes || val.numOs ? (
                            <span className="cell-sub mono">
                              {[
                                val.numOc ? `OC ${val.numOc}` : null,
                                val.numHes ? `HES ${val.numHes}` : null,
                                val.numOs ? `OS ${val.numOs}` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          ) : (
                            <span className="cell-sub">Sin requisitos pendientes</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <strong className="mono">{formatMoney(val.moneda, val.total)}</strong>
                          <span className="cell-sub mono">
                            Subt. {formatMoney(val.moneda, val.subtotal)}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`estado-val estado-val--${val.estado}`}>
                          {ESTADO_VALORIZACION_LABELS[val.estado]}
                        </span>
                      </td>
                    </tr>
                    <tr className="cotizacion-actions-row">
                      <td colSpan={6} className="cotizacion-actions-cell">
                        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => onSelectValorizacion(val)}
                          >
                            Ver
                          </button>
                          {canEdit ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => onEditValorizacion(val)}
                            >
                              {val.estado === 'BORR' || val.estado === 'OBS'
                                ? 'Editar'
                                : 'Respaldo'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => onDuplicateValorizacion(val)}
                          >
                            Duplicar
                          </button>
                          {canDelete ? (
                            <button
                              type="button"
                              className="btn btn--danger-text btn--xs"
                              onClick={() => onDeleteValorizacion(val)}
                            >
                              Eliminar
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                );
              })
            )}
          </table>
        </div>

        <footer className="table-footer">
          <div className="table-footer-size">
            <label htmlFor={pageSizeId}>Filas por página</label>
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

          <div className="pagination">
            <span className="pagination-info">
              Mostrando {startIndex}–{endIndex} de {sorted.length}
            </span>
            <div className="pagination-buttons">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Siguiente
              </button>
            </div>
          </div>
        </footer>
      </section>
    </div>
  );
}
