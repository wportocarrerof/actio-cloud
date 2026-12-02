import {
  CATEGORIA_SERVICIO_LABELS,
  CATEGORIAS_SERVICIO,
  UNIDAD_MEDIDA_LABELS,
  VINCULO_UNIDAD_LABELS,
  type CategoriaServicio,
  type ServicioDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';

type SortColumn = 'nombre' | 'categoria' | 'unidad' | 'activo';
type SortDirection = 'ascending' | 'descending';

export type CategoriaServicioFiltro = 'all' | CategoriaServicio;
export type EstadoActivoFiltro = 'all' | 'true' | 'false';

interface CatalogoServiciosTabProps {
  servicios: ServicioDto[];
  loading: boolean;
  search: string;
  categoriaFiltro: CategoriaServicioFiltro;
  activoFiltro: EstadoActivoFiltro;
  onSearchChange: (value: string) => void;
  onCategoriaFiltroChange: (value: CategoriaServicioFiltro) => void;
  onActivoFiltroChange: (value: EstadoActivoFiltro) => void;
  onViewTarifas: (servicio: ServicioDto) => void;
  onViewTarifasProveedor: (servicio: ServicioDto) => void;
  onCreateTarifa: (servicio: ServicioDto) => void;
  onEdit: (servicio: ServicioDto) => void;
  onToggleActivo: (servicio: ServicioDto) => void;
  onDelete: (servicio: ServicioDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

const SORT_LABELS: Record<SortColumn, string> = {
  nombre: 'Servicio',
  categoria: 'Categoría',
  unidad: 'Unidad',
  activo: 'Estado',
};

export function CatalogoServiciosTab({
  servicios,
  loading,
  search,
  categoriaFiltro,
  activoFiltro,
  onSearchChange,
  onCategoriaFiltroChange,
  onActivoFiltroChange,
  onViewTarifas,
  onViewTarifasProveedor,
  onCreateTarifa,
  onEdit,
  onToggleActivo,
  onDelete,
}: CatalogoServiciosTabProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('categoria');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();
  const searchId = useId();
  const catFilterId = useId();
  const estadoFilterId = useId();

  const sortedServicios = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...servicios].sort((a, b) => {
      switch (sortColumn) {
        case 'nombre':
          return factor * textCollator.compare(a.nombreServicio, b.nombreServicio);
        case 'categoria': {
          const cmp = textCollator.compare(a.categoria, b.categoria);
          return cmp !== 0 ? factor * cmp : textCollator.compare(a.nombreServicio, b.nombreServicio);
        }
        case 'unidad':
          return factor * textCollator.compare(a.unidadMedida, b.unidadMedida);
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
            Buscar servicios por código, nombre o descripción
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por código, nombre o descripción..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>

        <div className="filter-select">
          <label htmlFor={catFilterId} className="visually-hidden">
            Filtrar por categoría
          </label>
          <select
            id={catFilterId}
            value={categoriaFiltro}
            onChange={(e) => {
              onCategoriaFiltroChange(e.target.value as CategoriaServicioFiltro);
              setPage(1);
            }}
          >
            <option value="all">Todas las categorías</option>
            {CATEGORIAS_SERVICIO.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORIA_SERVICIO_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-select">
          <label htmlFor={estadoFilterId} className="visually-hidden">
            Filtrar por estado
          </label>
          <select
            id={estadoFilterId}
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
          {loading ? 'Actualizando...' : `${sortedServicios.length} servicios`}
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
        <table className="data-table data-table--servicios">
          <caption id={captionId} className="visually-hidden">
            Catálogo maestro de servicios
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={getAriaSort('nombre')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('nombre')}>
                  Servicio <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('categoria')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('categoria')}>
                  Categoría <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('unidad')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('unidad')}>
                  Unidad / Reglas <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Vínculos</th>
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
                    ? 'Cargando catálogo de servicios...'
                    : 'No se encontraron servicios con los filtros seleccionados.'}
                </td>
              </tr>
            ) : (
              paginated.map((srv) => (
                <tr key={srv.idServicio}>
                  <th scope="row">
                    <div className="client-name-block">
                      <strong>{srv.nombreServicio}</strong>
                      <small title={srv.descripcion ?? undefined}>
                        {srv.descripcion ?? 'Sin descripción operativa'}
                      </small>
                    </div>
                  </th>
                  <td>
                    <span className={`categoria-badge categoria-badge--${srv.categoria}`}>
                      {CATEGORIA_SERVICIO_LABELS[srv.categoria]}
                    </span>
                  </td>
                  <td>
                    <div className="contact-lines">
                      <span>
                        <strong>{UNIDAD_MEDIDA_LABELS[srv.unidadMedida]}</strong> ·{' '}
                        {VINCULO_UNIDAD_LABELS[srv.vinculoUnidad]}
                      </span>
                      <div className="req-list">
                        {srv.esTercerizable ? (
                          <span className="req-badge">Tercerizable</span>
                        ) : (
                          <span className="scope-badge">Solo interno</span>
                        )}
                        {srv.requiereKm && <span className="req-badge">KM</span>}
                        {srv.aplicaModalidad && <span className="req-badge">Modalidad</span>}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="contact-lines">
                      <button
                        type="button"
                        className="breadcrumb-link"
                        onClick={() => onViewTarifas(srv)}
                        title="Ver tarifas de venta de este servicio"
                      >
                        {srv.totalTarifas ?? 0}{' '}
                        {(srv.totalTarifas ?? 0) === 1 ? 'tarifa venta' : 'tarifas venta'}
                      </button>
                      <button
                        type="button"
                        className="breadcrumb-link"
                        onClick={() => onViewTarifasProveedor(srv)}
                        title="Ver tarifas de compra de proveedores para este servicio"
                      >
                        {srv.totalProveedores ?? 0}{' '}
                        {(srv.totalProveedores ?? 0) === 1 ? 'tarifa prov.' : 'tarifas prov.'}
                      </button>
                    </div>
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
                        onClick={() => onCreateTarifa(srv)}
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
            Mostrando {rangeStart}–{rangeEnd} de {sortedServicios.length}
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
