import {
  CANAL_ORIGEN_COTIZACION_LABELS,
  CANALES_ORIGEN_COTIZACION,
  ESTADO_COTIZACION_LABELS,
  ESTADOS_COTIZACION,
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  MODALIDADES_SERVICIO,
  MONEDAS,
  type CanalOrigenCotizacion,
  type CotizacionDto,
  type EstadoCotizacion,
  type ModalidadServicio,
  type Moneda,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';
import { formatDateDisplay } from '../../lib/dates';

type SortColumn = 'codigo' | 'cliente' | 'modalidad' | 'emision' | 'total' | 'estado';
type SortDirection = 'ascending' | 'descending';

export type EstadoCotizacionFiltro = 'all' | EstadoCotizacion;
export type CanalFiltro = 'all' | CanalOrigenCotizacion;
export type ModalidadCotizacionFiltro = 'all' | ModalidadServicio;
export type MonedaCotizacionFiltro = 'all' | Moneda;

interface CotizacionesListViewProps {
  cotizaciones: CotizacionDto[];
  loading: boolean;
  search: string;
  estadoFiltro: EstadoCotizacionFiltro;
  modalidadFiltro: ModalidadCotizacionFiltro;
  canalFiltro: CanalFiltro;
  monedaFiltro: MonedaCotizacionFiltro;
  onSearchChange: (value: string) => void;
  onEstadoFiltroChange: (value: EstadoCotizacionFiltro) => void;
  onModalidadFiltroChange: (value: ModalidadCotizacionFiltro) => void;
  onCanalFiltroChange: (value: CanalFiltro) => void;
  onMonedaFiltroChange: (value: MonedaCotizacionFiltro) => void;
  onCreateCotizacion: () => void;
  onSelectCotizacion: (cotizacion: CotizacionDto) => void;
  onEditCotizacion: (cotizacion: CotizacionDto) => void;
  onDuplicateCotizacion: (cotizacion: CotizacionDto) => void;
  onDeleteCotizacion: (cotizacion: CotizacionDto) => void;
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
  modalidad: 'Modalidad',
  emision: 'Emisión',
  total: 'Total est.',
  estado: 'Estado',
};

function formatMoney(moneda: Moneda, value: string | number): string {
  const num = typeof value === 'string' ? Number(value) : value;
  const symbol = moneda === 'USD' ? 'USD' : 'PEN';
  return `${symbol} ${moneyFormatter.format(Number.isFinite(num) ? num : 0)}`;
}

export function CotizacionesListView({
  cotizaciones,
  loading,
  search,
  estadoFiltro,
  modalidadFiltro,
  canalFiltro,
  monedaFiltro,
  onSearchChange,
  onEstadoFiltroChange,
  onModalidadFiltroChange,
  onCanalFiltroChange,
  onMonedaFiltroChange,
  onCreateCotizacion,
  onSelectCotizacion,
  onEditCotizacion,
  onDuplicateCotizacion,
  onDeleteCotizacion,
}: CotizacionesListViewProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('emision');
  const [sortDirection, setSortDirection] = useState<SortDirection>('descending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();
  const searchId = useId();
  const estadoId = useId();
  const modalidadId = useId();
  const canalId = useId();
  const monedaId = useId();

  // KPIs estrictamente separados por moneda (PEN y USD nunca se suman entre sí)
  const kpis = useMemo(() => {
    let aprobadas = 0;
    let enviadas = 0;
    let borradores = 0;
    let vencidasAlerta = 0;
    let totalPenCentavos = 0;
    let totalUsdCentavos = 0;
    let countPen = 0;
    let countUsd = 0;

    for (const c of cotizaciones) {
      if (c.estado === 'APROBADA') aprobadas += 1;
      if (c.estado === 'ENVIADA') enviadas += 1;
      if (c.estado === 'BORRADOR') borradores += 1;
      if (c.vigenciaVencida) vencidasAlerta += 1;

      const cents = Math.round(Number(c.totalEstimado) * 100);
      if (c.moneda === 'PEN') {
        totalPenCentavos += cents;
        countPen += 1;
      } else {
        totalUsdCentavos += cents;
        countUsd += 1;
      }
    }

    return {
      total: cotizaciones.length,
      aprobadas,
      enviadas,
      borradores,
      vencidasAlerta,
      totalPen: totalPenCentavos / 100,
      totalUsd: totalUsdCentavos / 100,
      countPen,
      countUsd,
    };
  }, [cotizaciones]);

  const sortedCotizaciones = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...cotizaciones].sort((a, b) => {
      switch (sortColumn) {
        case 'codigo':
          return factor * textCollator.compare(a.codigoCotizacion, b.codigoCotizacion);
        case 'cliente':
          return (
            factor *
            textCollator.compare(
              `${a.cliente.razonSocial} ${a.operacion?.nombreOperacion ?? ''}`,
              `${b.cliente.razonSocial} ${b.operacion?.nombreOperacion ?? ''}`,
            )
          );
        case 'modalidad':
          return (
            factor *
            textCollator.compare(
              `${a.modalidadServicio} ${a.modalidadOperativa ?? ''}`,
              `${b.modalidadServicio} ${b.modalidadOperativa ?? ''}`,
            )
          );
        case 'emision':
          return factor * textCollator.compare(a.fechaEmision, b.fechaEmision);
        case 'total':
          return factor * (Number(a.totalEstimado) - Number(b.totalEstimado));
        case 'estado':
          return factor * textCollator.compare(a.estado, b.estado);
      }
    });
  }, [cotizaciones, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedCotizaciones.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedCotizaciones.slice(start, start + pageSize);
  }, [sortedCotizaciones, safePage, pageSize]);

  const rangeStart = sortedCotizaciones.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, sortedCotizaciones.length);

  const handleSort = (column: SortColumn) => {
    const nextDirection: SortDirection =
      sortColumn === column && sortDirection === 'ascending' ? 'descending' : 'ascending';
    setSortColumn(column);
    setSortDirection(nextDirection);
    setPage(1);
    const dirLabel = nextDirection === 'ascending' ? 'ascendente' : 'descendente';
    setSortAnnouncement(
      `Ordenado por ${SORT_LABELS[column]}, ${dirLabel}, ${cotizaciones.length} cotizaciones`,
    );
  };

  const getAriaSort = (column: SortColumn): SortDirection | undefined =>
    sortColumn === column ? sortDirection : undefined;

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <h1>Gestión de Cotizaciones</h1>
          <p>
            Registro multicanal (Web, WhatsApp y Correo) de propuestas comerciales para alquileres
            regulares, servicios spot/traslados, implementaciones y correctivos.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={onCreateCotizacion}>
          + Nueva cotización
        </button>
      </div>

      <section className="kpi-grid" aria-label="Indicadores de cotizaciones">
        <article className="kpi-card">
          <span className="kpi-label">Cotizaciones</span>
          <strong className="kpi-value">{kpis.total}</strong>
          <span className="kpi-meta">
            {kpis.aprobadas} aprobadas · {kpis.enviadas} enviadas · {kpis.borradores} borrador
          </span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Total estimado PEN (inc. IGV)</span>
          <strong className="kpi-value kpi-value--money">{formatMoney('PEN', kpis.totalPen)}</strong>
          <span className="kpi-meta">
            {kpis.countPen} {kpis.countPen === 1 ? 'propuesta' : 'propuestas'} en soles
          </span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Total estimado USD (inc. IGV)</span>
          <strong className="kpi-value kpi-value--money">{formatMoney('USD', kpis.totalUsd)}</strong>
          <span className="kpi-meta">
            {kpis.countUsd} {kpis.countUsd === 1 ? 'propuesta' : 'propuestas'} en dólares
          </span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Vigencias por atender</span>
          <strong className={`kpi-value ${kpis.vencidasAlerta > 0 ? 'text-warn' : ''}`}>
            {kpis.vencidasAlerta}
          </strong>
          <span className="kpi-meta">Abiertas con fecha de vigencia superada</span>
        </article>
      </section>

      <section className="panel" aria-label="Directorio de cotizaciones">
        <search className="toolbar">
          <div className="search-field">
            <label htmlFor={searchId} className="visually-hidden">
              Buscar cotizaciones por código, cliente, sede o período / alcance
            </label>
            <input
              id={searchId}
              type="search"
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por código, cliente, operación / sede, atención o período / alcance..."
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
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
                onEstadoFiltroChange(e.target.value as EstadoCotizacionFiltro);
                setPage(1);
              }}
            >
              <option value="all">Todos los estados</option>
              {ESTADOS_COTIZACION.map((st) => (
                <option key={st} value={st}>
                  {ESTADO_COTIZACION_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-select">
            <label htmlFor={modalidadId} className="visually-hidden">
              Filtrar por modalidad comercial
            </label>
            <select
              id={modalidadId}
              value={modalidadFiltro}
              onChange={(e) => {
                onModalidadFiltroChange(e.target.value as ModalidadCotizacionFiltro);
                setPage(1);
              }}
            >
              <option value="all">Todas las modalidades</option>
              {MODALIDADES_SERVICIO.map((m) => (
                <option key={m} value={m}>
                  {MODALIDAD_SERVICIO_LABELS[m]}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-select">
            <label htmlFor={canalId} className="visually-hidden">
              Filtrar por canal de solicitud
            </label>
            <select
              id={canalId}
              value={canalFiltro}
              onChange={(e) => {
                onCanalFiltroChange(e.target.value as CanalFiltro);
                setPage(1);
              }}
            >
              <option value="all">Todos los canales</option>
              {CANALES_ORIGEN_COTIZACION.map((ch) => (
                <option key={ch} value={ch}>
                  {CANAL_ORIGEN_COTIZACION_LABELS[ch]}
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
                onMonedaFiltroChange(e.target.value as MonedaCotizacionFiltro);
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
            {loading ? 'Actualizando...' : `${sortedCotizaciones.length} cotizaciones`}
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
          <table className="data-table data-table--cotizaciones">
            <caption id={captionId} className="visually-hidden">
              Directorio de cotizaciones comerciales
            </caption>
            <thead>
              <tr>
                <th scope="col" aria-sort={getAriaSort('codigo')}>
                  <button type="button" className="sort-btn" onClick={() => handleSort('codigo')}>
                    Código y canal
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('cliente')}>
                  <button type="button" className="sort-btn" onClick={() => handleSort('cliente')}>
                    Cliente y sede
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('modalidad')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('modalidad')}
                  >
                    Modalidad
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('emision')}>
                  <button type="button" className="sort-btn" onClick={() => handleSort('emision')}>
                    Emisión / Vigencia
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('total')}>
                  <button type="button" className="sort-btn" onClick={() => handleSort('total')}>
                    Total inc. IGV
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('estado')}>
                  <button type="button" className="sort-btn" onClick={() => handleSort('estado')}>
                    Estado
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
              </tr>
            </thead>
            {loading && cotizaciones.length === 0 ? (
              <tbody>
                <tr className="empty-row">
                  <td colSpan={6} className="empty-cell">
                    Cargando cotizaciones...
                  </td>
                </tr>
              </tbody>
            ) : paginated.length === 0 ? (
              <tbody>
                <tr className="empty-row">
                  <td colSpan={6} className="empty-cell">
                    No se encontraron cotizaciones con los filtros aplicados.
                  </td>
                </tr>
              </tbody>
            ) : (
              paginated.map((cot) => {
                const isLocked = cot.estado === 'APROBADA';
                return (
                  <tbody key={cot.idCotizacion} className="cotizacion-row-group">
                    <tr className="cotizacion-data-row" onClick={() => onSelectCotizacion(cot)}>
                      <th scope="row">
                        <button
                          type="button"
                          className="row-select-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCotizacion(cot);
                          }}
                        >
                          <span className="client-name-block">
                            <strong className="mono">{cot.codigoCotizacion}</strong>
                            <small>
                              {CANAL_ORIGEN_COTIZACION_LABELS[cot.canalOrigen]} · {cot.totalItems}{' '}
                              {cot.totalItems === 1 ? 'ítem' : 'ítems'} (
                              {cot.totalUnidadesSolicitadas}{' '}
                              {cot.totalUnidadesSolicitadas === 1 ? 'unid.' : 'unids.'})
                            </small>
                          </span>
                        </button>
                      </th>
                      <td>
                        <div className="client-name-block">
                          <strong>{cot.cliente.razonSocial}</strong>
                          <small>
                            {cot.operacion
                              ? `${cot.operacion.nombreOperacion} (${cot.operacion.ciudadSede})`
                              : (cot.atencionNombre ?? 'Sin sede asignada')}
                          </small>
                        </div>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <span className={`modalidad-badge modalidad-badge--${cot.modalidadServicio}`}>
                            {MODALIDAD_SERVICIO_LABELS[cot.modalidadServicio]}
                          </span>
                          {cot.modalidadOperativa ? (
                            <span className="cell-sub">
                              {MODALIDAD_OPERATIVA_LABELS[cot.modalidadOperativa]}
                            </span>
                          ) : (
                            <span className="cell-sub">Sin modalidad operativa</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <span className="mono">{formatDateDisplay(cot.fechaEmision)}</span>
                          <span className={`cell-sub ${cot.vigenciaVencida ? 'text-warn' : ''}`}>
                            {cot.fechaVigencia
                              ? cot.vigenciaVencida
                                ? `Venció ${formatDateDisplay(cot.fechaVigencia)}`
                                : `Vig. ${formatDateDisplay(cot.fechaVigencia)}`
                              : 'Sin fecha límite'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <strong className="mono">
                            {formatMoney(cot.moneda, cot.totalEstimado)}
                          </strong>
                          <span className="cell-sub mono">
                            Subt. {formatMoney(cot.moneda, cot.subtotalEstimado)}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`estado-cot estado-cot--${cot.estado}`}>
                          {ESTADO_COTIZACION_LABELS[cot.estado]}
                        </span>
                      </td>
                    </tr>
                    <tr className="cotizacion-actions-row">
                      <td colSpan={6} className="cotizacion-actions-cell">
                        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => onSelectCotizacion(cot)}
                          >
                            Ver
                          </button>
                          {!isLocked ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => onEditCotizacion(cot)}
                            >
                              Editar
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => onDuplicateCotizacion(cot)}
                          >
                            Duplicar
                          </button>
                          {!isLocked ? (
                            <button
                              type="button"
                              className="btn btn--danger-text btn--xs"
                              onClick={() => onDeleteCotizacion(cot)}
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
              Mostrando {rangeStart}–{rangeEnd} de {sortedCotizaciones.length}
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
