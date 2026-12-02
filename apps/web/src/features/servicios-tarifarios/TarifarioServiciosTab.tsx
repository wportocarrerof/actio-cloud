import {
  CATEGORIA_SERVICIO_LABELS,
  CATEGORIAS_SERVICIO,
  ESTADO_VIGENCIA_TARIFA_LABELS,
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  MONEDAS,
  servicioUsaCamposFlota,
  UNIDAD_COBRO_TARIFA_LABELS,
  type CategoriaServicio,
  type Moneda,
  type ServicioDto,
  type TarifarioServicioDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';
import { formatDateDisplay } from '../../lib/dates';

type SortColumn = 'codigo' | 'alcance' | 'tarifa' | 'vigencia' | 'activo';
type SortDirection = 'ascending' | 'descending';

export type CategoriaServicioFiltro = 'all' | CategoriaServicio;
export type MonedaFiltro = 'all' | Moneda;
export type EstadoActivoFiltro = 'all' | 'true' | 'false';

interface TarifarioServiciosTabProps {
  tarifas: TarifarioServicioDto[];
  servicios: ServicioDto[];
  loading: boolean;
  search: string;
  categoriaFiltro: CategoriaServicioFiltro;
  servicioFiltro: string;
  monedaFiltro: MonedaFiltro;
  activoFiltro: EstadoActivoFiltro;
  onSearchChange: (value: string) => void;
  onCategoriaFiltroChange: (value: CategoriaServicioFiltro) => void;
  onServicioFiltroChange: (value: string) => void;
  onMonedaFiltroChange: (value: MonedaFiltro) => void;
  onActivoFiltroChange: (value: EstadoActivoFiltro) => void;
  onEdit: (tarifa: TarifarioServicioDto) => void;
  onToggleActivo: (tarifa: TarifarioServicioDto) => void;
  onDelete: (tarifa: TarifarioServicioDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const intFormatter = new Intl.NumberFormat('es-PE');
const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SORT_LABELS: Record<SortColumn, string> = {
  codigo: 'Tarifa',
  alcance: 'Categoría / Alcance',
  tarifa: 'Precio de venta',
  vigencia: 'Vigencia',
  activo: 'Estado',
};

export function TarifarioServiciosTab({
  tarifas,
  servicios,
  loading,
  search,
  categoriaFiltro,
  servicioFiltro,
  monedaFiltro,
  activoFiltro,
  onSearchChange,
  onCategoriaFiltroChange,
  onServicioFiltroChange,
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
  const catId = useId();
  const srvId = useId();
  const monedaId = useId();
  const estadoId = useId();

  const serviciosDisponibles = useMemo(() => {
    const base =
      categoriaFiltro === 'all'
        ? servicios
        : servicios.filter((s) => s.categoria === categoriaFiltro);
    return [...base].sort((a, b) => textCollator.compare(a.nombreServicio, b.nombreServicio));
  }, [servicios, categoriaFiltro]);

  const sortedTarifas = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...tarifas].sort((a, b) => {
      switch (sortColumn) {
        case 'codigo':
          return factor * textCollator.compare(a.codigo, b.codigo);
        case 'alcance':
          return (
            factor *
            textCollator.compare(
              `${a.servicio.categoria} ${a.tipoUnidad ?? ''} ${a.ciudadRuta ?? ''}`,
              `${b.servicio.categoria} ${b.tipoUnidad ?? ''} ${b.ciudadRuta ?? ''}`,
            )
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
            Buscar tarifas por código, descripción, servicio, unidad o ruta
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por código, descripción, servicio, unidad o ruta..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>

        <div className="filter-select">
          <label htmlFor={catId} className="visually-hidden">
            Filtrar por categoría de servicio
          </label>
          <select
            id={catId}
            value={categoriaFiltro}
            onChange={(e) => {
              onCategoriaFiltroChange(e.target.value as CategoriaServicioFiltro);
              setPage(1);
            }}
          >
            <option value="all">Todas las categorías</option>
            {CATEGORIAS_SERVICIO.map((c) => (
              <option key={c} value={c}>
                {CATEGORIA_SERVICIO_LABELS[c]}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-select">
          <label htmlFor={srvId} className="visually-hidden">
            Filtrar por servicio base
          </label>
          <select
            id={srvId}
            value={servicioFiltro}
            onChange={(e) => {
              onServicioFiltroChange(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos los servicios</option>
            {serviciosDisponibles.map((s) => (
              <option key={s.idServicio} value={s.idServicio}>
                {s.nombreServicio}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-select">
          <label htmlFor={monedaId} className="visually-hidden">
            Filtrar por moneda de venta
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
            Tarifario único de venta al cliente
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={getAriaSort('codigo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('codigo')}>
                  Tarifa / Servicio <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('alcance')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('alcance')}>
                  Categoría / Alcance <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('tarifa')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('tarifa')}>
                  Precio de venta <span className="sort-indicator" aria-hidden="true" />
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
                <td colSpan={6} className="empty-cell">
                  {loading
                    ? 'Cargando tarifario de venta...'
                    : 'No se encontraron tarifas con los filtros seleccionados.'}
                </td>
              </tr>
            ) : (
              paginated.map((t) => {
                const esFlota = servicioUsaCamposFlota(t.servicio);
                return (
                  <tr key={t.idTarifaServicio}>
                    <th scope="row">
                      <div className="client-name-block">
                        <strong>{t.descripcion}</strong>
                        <small>
                          <span className="mono">{t.codigo}</span> · {t.servicio.nombreServicio}
                        </small>
                      </div>
                    </th>
                    <td>
                      <div className="contact-lines">
                        <div className="req-list">
                          <span className={`categoria-badge categoria-badge--${t.servicio.categoria}`}>
                            {CATEGORIA_SERVICIO_LABELS[t.servicio.categoria]}
                          </span>
                          {t.modalidadServicio ? (
                            <span
                              className={`tipo-badge tipo-badge--${t.modalidadServicio === 'REGULAR' ? 'OP' : 'COM'}`}
                            >
                              {MODALIDAD_SERVICIO_LABELS[t.modalidadServicio]}
                            </span>
                          ) : null}
                          {t.modalidadOperativa ? (
                            <span className="scope-badge">
                              {MODALIDAD_OPERATIVA_LABELS[t.modalidadOperativa]}
                            </span>
                          ) : null}
                        </div>
                        <span className="cell-sub">
                          {esFlota
                            ? [t.tipoUnidad, t.ciudadRuta].filter(Boolean).join(' · ') ||
                              'Flota estándar'
                            : t.ciudadRuta || 'Aplicación general'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="contact-lines">
                        <span>
                          <span className={`moneda-badge moneda-badge--${t.moneda}`}>
                            {t.moneda}
                          </span>{' '}
                          <strong className="mono">{moneyFmt.format(Number(t.tarifaBase))}</strong>{' '}
                          <span className="cell-sub">
                            / {UNIDAD_COBRO_TARIFA_LABELS[t.unidadCobro].toLowerCase()}
                          </span>
                        </span>
                        {esFlota ? (
                          <span className="cell-sub">
                            {t.kmIncluido !== null
                              ? `${intFormatter.format(t.kmIncluido)} km inc.`
                              : 'KM ilimitado'}
                            {t.tarifaKmAdicional
                              ? ` · +${t.moneda} ${Number(t.tarifaKmAdicional).toFixed(2)}/km`
                              : ''}
                          </span>
                        ) : t.costoReferencial && t.monedaCosto ? (
                          <span className="cell-sub">
                            Ref. costo {t.monedaCosto}{' '}
                            {moneyFmt.format(Number(t.costoReferencial))}
                            {t.margenMarkupPct
                              ? ` × ${Number(t.margenMarkupPct).toFixed(0)}%`
                              : ''}
                          </span>
                        ) : null}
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
                );
              })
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
