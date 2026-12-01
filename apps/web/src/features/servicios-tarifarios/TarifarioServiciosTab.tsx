import {
  ESTADO_VIGENCIA_TARIFA_LABELS,
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  MODALIDADES_OPERATIVA,
  MODALIDADES_SERVICIO,
  MONEDAS,
  UNIDAD_COBRO_TARIFA_LABELS,
  type ModalidadOperativa,
  type ModalidadServicio,
  type Moneda,
  type TarifarioServicioDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';
import { formatDateDisplay } from '../../lib/dates';

type SortColumn = 'codigo' | 'unidad' | 'tarifa' | 'vigencia' | 'activo';
type SortDirection = 'ascending' | 'descending';

export type ModalidadServicioFiltro = 'all' | ModalidadServicio;
export type ModalidadOperativaFiltro = 'all' | ModalidadOperativa;
export type MonedaFiltro = 'all' | Moneda;
export type EstadoActivoFiltro = 'all' | 'true' | 'false';

interface TarifarioServiciosTabProps {
  tarifas: TarifarioServicioDto[];
  loading: boolean;
  search: string;
  modalidadFiltro: ModalidadServicioFiltro;
  operativaFiltro: ModalidadOperativaFiltro;
  monedaFiltro: MonedaFiltro;
  activoFiltro: EstadoActivoFiltro;
  onSearchChange: (value: string) => void;
  onModalidadFiltroChange: (value: ModalidadServicioFiltro) => void;
  onOperativaFiltroChange: (value: ModalidadOperativaFiltro) => void;
  onMonedaFiltroChange: (value: MonedaFiltro) => void;
  onActivoFiltroChange: (value: EstadoActivoFiltro) => void;
  onEdit: (tarifa: TarifarioServicioDto) => void;
  onToggleActivo: (tarifa: TarifarioServicioDto) => void;
  onDelete: (tarifa: TarifarioServicioDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const intFormatter = new Intl.NumberFormat('es-PE');

const SORT_LABELS: Record<SortColumn, string> = {
  codigo: 'Código',
  unidad: 'Unidad y ruta',
  tarifa: 'Tarifa base',
  vigencia: 'Vigencia',
  activo: 'Estado',
};

export function TarifarioServiciosTab({
  tarifas,
  loading,
  search,
  modalidadFiltro,
  operativaFiltro,
  monedaFiltro,
  activoFiltro,
  onSearchChange,
  onModalidadFiltroChange,
  onOperativaFiltroChange,
  onMonedaFiltroChange,
  onActivoFiltroChange,
  onEdit,
  onToggleActivo,
  onDelete,
}: TarifarioServiciosTabProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('codigo');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();
  const searchId = useId();
  const modServId = useId();
  const modOpId = useId();
  const monedaId = useId();
  const estadoId = useId();

  const sortedTarifas = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...tarifas].sort((a, b) => {
      switch (sortColumn) {
        case 'codigo':
          return factor * textCollator.compare(a.codigo, b.codigo);
        case 'unidad':
          return (
            factor *
            textCollator.compare(`${a.tipoUnidad} ${a.ciudadRuta}`, `${b.tipoUnidad} ${b.ciudadRuta}`)
          );
        case 'tarifa':
          return factor * (Number(a.tarifaBase) - Number(b.tarifaBase));
        case 'vigencia':
          return factor * textCollator.compare(a.vigenteDesde, b.vigenteDesde);
        case 'activo':
          return factor * (Number(b.activo) - Number(a.activo));
      }
    });
  }, [tarifas, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedTarifas.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedTarifas.slice(start, start + pageSize);
  }, [sortedTarifas, safePage, pageSize]);

  const rangeStart = sortedTarifas.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, sortedTarifas.length);

  const handleSort = (column: SortColumn) => {
    const nextDirection: SortDirection =
      sortColumn === column && sortDirection === 'ascending' ? 'descending' : 'ascending';
    setSortColumn(column);
    setSortDirection(nextDirection);
    setPage(1);
    const dirLabel = nextDirection === 'ascending' ? 'ascendente' : 'descendente';
    setSortAnnouncement(
      `Ordenado por ${SORT_LABELS[column]}, ${dirLabel}, ${tarifas.length} tarifas`,
    );
  };

  const getAriaSort = (column: SortColumn): SortDirection | undefined =>
    sortColumn === column ? sortDirection : undefined;

  return (
    <div className="tabpanel-inner">
      <search className="toolbar toolbar--inline">
        <div className="search-field">
          <label htmlFor={searchId} className="visually-hidden">
            Buscar tarifas por código, tipo de unidad o ciudad
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por código, tipo de unidad, ciudad o ruta..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>

        <div className="filter-select">
          <label htmlFor={modServId} className="visually-hidden">
            Filtrar por modalidad comercial
          </label>
          <select
            id={modServId}
            value={modalidadFiltro}
            onChange={(e) => {
              onModalidadFiltroChange(e.target.value as ModalidadServicioFiltro);
              setPage(1);
            }}
          >
            <option value="all">Regular y Spot</option>
            {MODALIDADES_SERVICIO.map((m) => (
              <option key={m} value={m}>
                {MODALIDAD_SERVICIO_LABELS[m]}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-select">
          <label htmlFor={modOpId} className="visually-hidden">
            Filtrar por modalidad operativa
          </label>
          <select
            id={modOpId}
            value={operativaFiltro}
            onChange={(e) => {
              onOperativaFiltroChange(e.target.value as ModalidadOperativaFiltro);
              setPage(1);
            }}
          >
            <option value="all">Todas las modalidades op.</option>
            {MODALIDADES_OPERATIVA.map((m) => (
              <option key={m} value={m}>
                {MODALIDAD_OPERATIVA_LABELS[m]}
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
              onMonedaFiltroChange(e.target.value as MonedaFiltro);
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

        <div className="filter-select">
          <label htmlFor={estadoId} className="visually-hidden">
            Filtrar por estado
          </label>
          <select
            id={estadoId}
            value={activoFiltro}
            onChange={(e) => {
              onActivoFiltroChange(e.target.value as EstadoActivoFiltro);
              setPage(1);
            }}
          >
            <option value="all">Todos los estados</option>
            <option value="true">Solo activas</option>
            <option value="false">Solo inactivas</option>
          </select>
        </div>

        <span className="results-counter">
          {loading ? 'Actualizando...' : `${sortedTarifas.length} tarifas`}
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
        <table className="data-table data-table--tarifario-servicios">
          <caption id={captionId} className="visually-hidden">
            Tarifario comercial de servicios de alquiler
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={getAriaSort('codigo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('codigo')}>
                  Código / Servicio <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('unidad')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('unidad')}>
                  Unidad y ruta <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Modalidad</th>
              <th scope="col" aria-sort={getAriaSort('tarifa')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('tarifa')}>
                  Tarifa y KM <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('vigencia')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('vigencia')}>
                  Vigencia <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('activo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('activo')}>
                  Estado <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={7} className="empty-cell">
                  {loading
                    ? 'Cargando tarifario comercial...'
                    : 'No se encontraron tarifas con los filtros seleccionados.'}
                </td>
              </tr>
            ) : (
              paginated.map((t) => (
                <tr key={t.idTarifaServicio}>
                  <th scope="row">
                    <div className="client-name-block">
                      <strong className="mono">{t.codigo}</strong>
                      <small>{t.servicio ? t.servicio.nombreServicio : 'Tarifa general'}</small>
                    </div>
                  </th>
                  <td>
                    <div className="contact-lines">
                      <strong>{t.tipoUnidad}</strong>
                      <span className="text-muted">{t.ciudadRuta}</span>
                    </div>
                  </td>
                  <td>
                    <div className="contact-lines">
                      <div className="req-list">
                        <span
                          className={`tipo-badge tipo-badge--${t.modalidadServicio === 'REGULAR' ? 'OP' : 'COM'}`}
                        >
                          {MODALIDAD_SERVICIO_LABELS[t.modalidadServicio]}
                        </span>
                        <span className="scope-badge">
                          {MODALIDAD_OPERATIVA_LABELS[t.modalidadOperativa]}
                        </span>
                      </div>
                      <span className="cell-sub">
                        Cobro {UNIDAD_COBRO_TARIFA_LABELS[t.unidadCobro].toLowerCase()}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="contact-lines">
                      <span>
                        <span className={`moneda-badge moneda-badge--${t.moneda}`}>{t.moneda}</span>{' '}
                        <strong className="mono">{t.tarifaBase}</strong>
                      </span>
                      <span className="cell-sub">
                        {t.kmIncluido !== null
                          ? `${intFormatter.format(t.kmIncluido)} km inc.`
                          : 'KM ilimitado'}
                        {t.tarifaKmAdicional
                          ? ` · +${t.moneda} ${Number(t.tarifaKmAdicional).toFixed(2)}/km`
                          : ''}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="contact-lines">
                      <span
                        className={`vigencia-badge vigencia-badge--${
                          t.estadoVigencia === 'VIGENTE'
                            ? 'VIGENTE'
                            : t.estadoVigencia === 'PROGRAMADA'
                              ? 'POR_VENCER'
                              : 'VENCIDO'
                        }`}
                      >
                        {ESTADO_VIGENCIA_TARIFA_LABELS[t.estadoVigencia]}
                      </span>
                      <span className="cell-sub mono">
                        {formatDateDisplay(t.vigenteDesde)}{' '}
                        {t.vigenteHasta ? `→ ${formatDateDisplay(t.vigenteHasta)}` : '→ Indef.'}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span
                      className={`status-pill ${t.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                    >
                      {t.activo ? 'Activa' : 'Inactiva'}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => onEdit(t)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => onToggleActivo(t)}
                      >
                        {t.activo ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger-text btn--xs"
                        onClick={() => onDelete(t)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="table-footer">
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

        <div className="pagination">
          <span className="pagination-info">
            Mostrando {rangeStart}–{rangeEnd} de {sortedTarifas.length}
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
      </div>
    </div>
  );
}
