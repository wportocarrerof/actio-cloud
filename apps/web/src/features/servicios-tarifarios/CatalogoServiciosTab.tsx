import { servicioUsaCamposFlota, type ServicioDto } from '@actio/shared';
import { useId, useMemo, useState } from 'react';

type SortColumn = 'nombreServicio' | 'tipo' | 'tarifas' | 'activo';
type SortDirection = 'ascending' | 'descending';

export type EstadoActivoFiltro = 'all' | 'true' | 'false';

interface CatalogoServiciosTabProps {
  servicios: ServicioDto[];
  loading: boolean;
  search: string;
  activoFiltro: EstadoActivoFiltro;
  onSearchChange: (value: string) => void;
  onActivoFiltroChange: (value: EstadoActivoFiltro) => void;
  onEdit: (servicio: ServicioDto) => void;
  onToggleActivo: (servicio: ServicioDto) => void;
  onDelete: (servicio: ServicioDto) => void;
  onAddTarifaForServicio: (servicio: ServicioDto) => void;
  onViewTarifasForServicio: (servicio: ServicioDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

const SORT_LABELS: Record<SortColumn, string> = {
  nombreServicio: 'Servicio',
  tipo: 'Tipo',
  tarifas: 'Tarifas',
  activo: 'Estado',
};

export function CatalogoServiciosTab({
  servicios,
  loading,
  search,
  activoFiltro,
  onSearchChange,
  onActivoFiltroChange,
  onEdit,
  onToggleActivo,
  onDelete,
  onAddTarifaForServicio,
  onViewTarifasForServicio,
}: CatalogoServiciosTabProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('nombreServicio');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();
  const searchId = useId();
  const estadoId = useId();

  const sortedServicios = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...servicios].sort((a, b) => {
      switch (sortColumn) {
        case 'nombreServicio':
          return factor * textCollator.compare(a.nombreServicio, b.nombreServicio);
        case 'tipo':
          return factor * (Number(servicioUsaCamposFlota(b)) - Number(servicioUsaCamposFlota(a)));
        case 'tarifas':
          return factor * ((a.totalTarifas ?? 0) - (b.totalTarifas ?? 0));
        case 'activo':
          return factor * (Number(b.activo) - Number(a.activo));
      }
    });
  }, [servicios, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedServicios.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedServicios.slice(start, start + pageSize);
  }, [sortedServicios, safePage, pageSize]);

  const rangeStart = sortedServicios.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, sortedServicios.length);

  const handleSort = (column: SortColumn) => {
    const nextDirection: SortDirection =
      sortColumn === column && sortDirection === 'ascending' ? 'descending' : 'ascending';
    setSortColumn(column);
    setSortDirection(nextDirection);
    setPage(1);
    const dirLabel = nextDirection === 'ascending' ? 'ascendente' : 'descendente';
    setSortAnnouncement(
      `Ordenado por ${SORT_LABELS[column]}, ${dirLabel}, ${servicios.length} servicios`,
    );
  };

  const getAriaSort = (column: SortColumn): SortDirection | undefined =>
    sortColumn === column ? sortDirection : undefined;

  return (
    <div className="tabpanel-inner">
      <search className="toolbar toolbar--inline">
        <div className="search-field">
          <label htmlFor={searchId} className="visually-hidden">
            Buscar servicios por nombre o descripción
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar servicio..."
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
            value={activoFiltro}
            onChange={(e) => {
              onActivoFiltroChange(e.target.value as EstadoActivoFiltro);
              setPage(1);
            }}
          >
            <option value="all">Todos los estados</option>
            <option value="true">Solo activos</option>
            <option value="false">Solo inactivos</option>
          </select>
        </div>

        <span className="results-counter">
          {loading
            ? 'Cargando...'
            : `${servicios.length} ${servicios.length === 1 ? 'servicio' : 'servicios'}`}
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
        <table className="data-table data-table--servicios">
          <caption id={captionId} className="visually-hidden">
            Catálogo base de servicios
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={getAriaSort('nombreServicio')}>
                <button
                  type="button"
                  className="sort-btn"
                  onClick={() => handleSort('nombreServicio')}
                >
                  <span>Servicio</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('tipo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('tipo')}>
                  <span>Tipo</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('tarifas')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('tarifas')}>
                  <span>Tarifas</span>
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
                <td colSpan={5} className="empty-cell">
                  Cargando servicios...
                </td>
              </tr>
            ) : paginated.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={5} className="empty-cell">
                  No se encontraron servicios con los filtros actuales.
                </td>
              </tr>
            ) : (
              paginated.map((srv) => {
                const esVehiculo = servicioUsaCamposFlota(srv);
                const totalTar = srv.totalTarifas ?? 0;
                return (
                  <tr key={srv.idServicio}>
                    <th scope="row">
                      <div className="client-name-block">
                        <strong>{srv.nombreServicio}</strong>
                        {srv.descripcion ? <small>{srv.descripcion}</small> : null}
                      </div>
                    </th>
                    <td>
                      <span
                        className={`categoria-badge ${esVehiculo ? 'categoria-badge--FLOTA' : 'categoria-badge--GENERAL'}`}
                      >
                        {esVehiculo ? 'Vehículo / Flota' : 'Servicio general'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--link btn--xs"
                        onClick={() => onViewTarifasForServicio(srv)}
                        title="Ver tarifas de este servicio"
                      >
                        {totalTar} {totalTar === 1 ? 'tarifa' : 'tarifas'}
                      </button>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${srv.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                      >
                        {srv.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn--secondary btn--xs"
                          onClick={() => onAddTarifaForServicio(srv)}
                        >
                          + Tarifa
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => onEdit(srv)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => onToggleActivo(srv)}
                        >
                          {srv.activo ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger-text btn--xs"
                          onClick={() => onDelete(srv)}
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

        <nav className="pagination" aria-label="Paginación de servicios">
          <span className="pagination-info">
            {sortedServicios.length === 0
              ? '0 registros'
              : `Mostrando ${rangeStart}–${rangeEnd} de ${sortedServicios.length}`}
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
