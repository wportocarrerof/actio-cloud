import {
  MONEDAS,
  UNIDAD_COBRO_TARIFA_LABELS,
  type Moneda,
  type ProveedorDto,
  type ServicioDto,
  type TarifarioServicioDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';

type SortColumn = 'descripcion' | 'proveedor' | 'costo' | 'venta' | 'activo';
type SortDirection = 'ascending' | 'descending';

export type MonedaFiltro = 'all' | Moneda;
export type EstadoActivoFiltro = 'all' | 'true' | 'false';

interface TarifarioServiciosTabProps {
  tarifas: TarifarioServicioDto[];
  servicios: ServicioDto[];
  proveedores: ProveedorDto[];
  loading: boolean;
  search: string;
  servicioFiltro: string;
  proveedorFiltro: string;
  monedaFiltro: MonedaFiltro;
  activoFiltro: EstadoActivoFiltro;
  onSearchChange: (value: string) => void;
  onServicioFiltroChange: (value: string) => void;
  onProveedorFiltroChange: (value: string) => void;
  onMonedaFiltroChange: (value: MonedaFiltro) => void;
  onActivoFiltroChange: (value: EstadoActivoFiltro) => void;
  onEdit: (tarifa: TarifarioServicioDto) => void;
  onToggleActivo: (tarifa: TarifarioServicioDto) => void;
  onDelete: (tarifa: TarifarioServicioDto) => void;
  onOpenProveedor?: (idProveedor: string) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SORT_LABELS: Record<SortColumn, string> = {
  descripcion: 'Tarifa / Servicio',
  proveedor: 'Proveedor',
  costo: 'Costo',
  venta: 'Precio de venta',
  activo: 'Estado',
};

export function TarifarioServiciosTab({
  tarifas,
  servicios,
  proveedores,
  loading,
  search,
  servicioFiltro,
  proveedorFiltro,
  monedaFiltro,
  activoFiltro,
  onSearchChange,
  onServicioFiltroChange,
  onProveedorFiltroChange,
  onMonedaFiltroChange,
  onActivoFiltroChange,
  onEdit,
  onToggleActivo,
  onDelete,
  onOpenProveedor,
}: TarifarioServiciosTabProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('descripcion');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();
  const searchId = useId();
  const srvId = useId();
  const provId = useId();
  const monedaId = useId();
  const estadoId = useId();

  const serviciosOrdenados = useMemo(
    () => [...servicios].sort((a, b) => textCollator.compare(a.nombreServicio, b.nombreServicio)),
    [servicios],
  );

  const proveedoresOrdenados = useMemo(
    () => [...proveedores].sort((a, b) => textCollator.compare(a.nomProveedor, b.nomProveedor)),
    [proveedores],
  );

  const sortedTarifas = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...tarifas].sort((a, b) => {
      switch (sortColumn) {
        case 'descripcion':
          return (
            factor *
            textCollator.compare(
              `${a.servicio.nombreServicio} ${a.descripcion}`,
              `${b.servicio.nombreServicio} ${b.descripcion}`,
            )
          );
        case 'proveedor':
          return (
            factor *
            textCollator.compare(
              a.proveedor?.nomProveedor ?? 'ACTIO (Propio)',
              b.proveedor?.nomProveedor ?? 'ACTIO (Propio)',
            )
          );
        case 'costo':
          return factor * (Number(a.costoReferencial ?? -1) - Number(b.costoReferencial ?? -1));
        case 'venta':
          return factor * (Number(a.tarifaBase) - Number(b.tarifaBase));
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
            Buscar tarifas por descripción, servicio o proveedor
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar tarifa, servicio o proveedor..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>

        <div className="filter-select">
          <label htmlFor={srvId} className="visually-hidden">
            Filtrar por servicio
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
            {serviciosOrdenados.map((s) => (
              <option key={s.idServicio} value={s.idServicio}>
                {s.nombreServicio}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-select">
          <label htmlFor={provId} className="visually-hidden">
            Filtrar por proveedor
          </label>
          <select
            id={provId}
            value={proveedorFiltro}
            onChange={(e) => {
              onProveedorFiltroChange(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos los proveedores</option>
            <option value="PROPIO">ACTIO (Propio)</option>
            {proveedoresOrdenados.map((p) => (
              <option key={p.idProveedor} value={p.idProveedor}>
                {p.nomProveedor}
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
          {loading
            ? 'Cargando...'
            : `${tarifas.length} ${tarifas.length === 1 ? 'tarifa' : 'tarifas'}`}
        </span>
      </search>

      <p role="status" className="visually-hidden">
        {sortAnnouncement}
      </p>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-wrapper table-wrapper--list"
      >
        <table className="data-table data-table--tarifario-servicios">
          <caption id={captionId} className="visually-hidden">
            Tarifario de servicios por proveedor
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={getAriaSort('descripcion')}>
                <button
                  type="button"
                  className="sort-btn"
                  onClick={() => handleSort('descripcion')}
                >
                  <span>Tarifa / Servicio</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('proveedor')}>
                <button
                  type="button"
                  className="sort-btn"
                  onClick={() => handleSort('proveedor')}
                >
                  <span>Proveedor</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('costo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('costo')}>
                  <span>Costo</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('venta')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('venta')}>
                  <span>Precio de venta</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('activo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('activo')}>
                  <span>Estado</span>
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
                  Cargando tarifario...
                </td>
              </tr>
            ) : paginated.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={6} className="empty-cell">
                  No se encontraron tarifas con los filtros actuales.
                </td>
              </tr>
            ) : (
              paginated.map((tar) => {
                const cobroLabel = UNIDAD_COBRO_TARIFA_LABELS[tar.unidadCobro].toLowerCase();
                return (
                  <tr key={tar.idTarifaServicio}>
                    <th scope="row">
                      <div className="client-name-block">
                        <strong>{tar.descripcion}</strong>
                        <small>
                          {tar.servicio.nombreServicio}
                          {tar.ciudadRuta ? ` · ${tar.ciudadRuta}` : ''}
                        </small>
                      </div>
                    </th>
                    <td>
                      {tar.proveedor ? (
                        <div className="client-name-block">
                          {onOpenProveedor ? (
                            <button
                              type="button"
                              className="btn btn--link btn--xs"
                              onClick={() => onOpenProveedor(tar.proveedor!.idProveedor)}
                            >
                              {tar.proveedor.nomProveedor}
                            </button>
                          ) : (
                            <strong>{tar.proveedor.nomProveedor}</strong>
                          )}
                          <small className="mono">{tar.proveedor.docProveedor}</small>
                        </div>
                      ) : (
                        <span className="scope-badge">ACTIO Propio</span>
                      )}
                    </td>
                    <td>
                      {tar.costoReferencial ? (
                        <div className="contact-lines">
                          <span className="mono">
                            <span
                              className={`moneda-badge moneda-badge--${tar.monedaCosto ?? tar.moneda}`}
                            >
                              {tar.monedaCosto ?? tar.moneda}
                            </span>{' '}
                            {moneyFmt.format(Number(tar.costoReferencial))}
                          </span>
                          <span className="cell-sub">{cobroLabel}</span>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      <div className="contact-lines">
                        <span className="mono">
                          <span className={`moneda-badge moneda-badge--${tar.moneda}`}>
                            {tar.moneda}
                          </span>{' '}
                          <strong>{moneyFmt.format(Number(tar.tarifaBase))}</strong>
                        </span>
                        <span className="cell-sub">{cobroLabel}</span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${tar.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                      >
                        {tar.activo ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => onEdit(tar)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => onToggleActivo(tar)}
                        >
                          {tar.activo ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger-text btn--xs"
                          onClick={() => onDelete(tar)}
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

        <nav className="pagination" aria-label="Paginación de tarifas">
          <span className="pagination-info">
            {sortedTarifas.length === 0
              ? '0 registros'
              : `Mostrando ${rangeStart}–${rangeEnd} de ${sortedTarifas.length}`}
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
    </div>
  );
}
