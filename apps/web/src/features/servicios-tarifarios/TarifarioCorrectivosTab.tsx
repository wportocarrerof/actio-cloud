import {
  CATEGORIA_CORRECTIVO_LABELS,
  CATEGORIAS_CORRECTIVO,
  MONEDAS,
  type CategoriaCorrectivo,
  type Moneda,
  type TarifarioCorrectivoDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';

type SortColumn = 'codigo' | 'categoria' | 'costo' | 'venta' | 'activo';
type SortDirection = 'ascending' | 'descending';

export type CategoriaCorrectivoFiltro = 'all' | CategoriaCorrectivo;
export type MonedaFiltro = 'all' | Moneda;
export type EstadoActivoFiltro = 'all' | 'true' | 'false';

interface TarifarioCorrectivosTabProps {
  items: TarifarioCorrectivoDto[];
  loading: boolean;
  search: string;
  categoriaFiltro: CategoriaCorrectivoFiltro;
  monedaFiltro: MonedaFiltro;
  activoFiltro: EstadoActivoFiltro;
  onSearchChange: (value: string) => void;
  onCategoriaFiltroChange: (value: CategoriaCorrectivoFiltro) => void;
  onMonedaFiltroChange: (value: MonedaFiltro) => void;
  onActivoFiltroChange: (value: EstadoActivoFiltro) => void;
  onEdit: (item: TarifarioCorrectivoDto) => void;
  onToggleActivo: (item: TarifarioCorrectivoDto) => void;
  onDelete: (item: TarifarioCorrectivoDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

const SORT_LABELS: Record<SortColumn, string> = {
  codigo: 'Código / Descripción',
  categoria: 'Categoría',
  costo: 'Costo referencial',
  venta: 'Precio referencial venta',
  activo: 'Estado',
};

export function TarifarioCorrectivosTab({
  items,
  loading,
  search,
  categoriaFiltro,
  monedaFiltro,
  activoFiltro,
  onSearchChange,
  onCategoriaFiltroChange,
  onMonedaFiltroChange,
  onActivoFiltroChange,
  onEdit,
  onToggleActivo,
  onDelete,
}: TarifarioCorrectivosTabProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('categoria');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();
  const searchId = useId();
  const catId = useId();
  const monedaId = useId();
  const estadoId = useId();

  const sortedItems = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...items].sort((a, b) => {
      switch (sortColumn) {
        case 'codigo':
          return factor * textCollator.compare(a.codigo, b.codigo);
        case 'categoria': {
          const cmp = textCollator.compare(a.categoria, b.categoria);
          return cmp !== 0 ? factor * cmp : textCollator.compare(a.codigo, b.codigo);
        }
        case 'costo':
          return factor * (Number(a.costoReferencial) - Number(b.costoReferencial));
        case 'venta':
          return factor * (Number(a.precioReferencialVenta) - Number(b.precioReferencialVenta));
        case 'activo':
          return factor * (Number(b.activo) - Number(a.activo));
      }
    });
  }, [items, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, safePage, pageSize]);

  const rangeStart = sortedItems.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, sortedItems.length);

  const handleSort = (column: SortColumn) => {
    const nextDirection: SortDirection =
      sortColumn === column && sortDirection === 'ascending' ? 'descending' : 'ascending';
    setSortColumn(column);
    setSortDirection(nextDirection);
    setPage(1);
    const dirLabel = nextDirection === 'ascending' ? 'ascendente' : 'descendente';
    setSortAnnouncement(
      `Ordenado por ${SORT_LABELS[column]}, ${dirLabel}, ${items.length} ítems`,
    );
  };

  const getAriaSort = (column: SortColumn): SortDirection | undefined =>
    sortColumn === column ? sortDirection : undefined;

  return (
    <div className="tabpanel-inner">
      <search className="toolbar toolbar--inline">
        <div className="search-field">
          <label htmlFor={searchId} className="visually-hidden">
            Buscar implementos y reparaciones por código o descripción
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por código, implemento o reparación..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>

        <div className="filter-select">
          <label htmlFor={catId} className="visually-hidden">
            Filtrar por categoría
          </label>
          <select
            id={catId}
            value={categoriaFiltro}
            onChange={(e) => {
              onCategoriaFiltroChange(e.target.value as CategoriaCorrectivoFiltro);
              setPage(1);
            }}
          >
            <option value="all">Todas las categorías</option>
            {CATEGORIAS_CORRECTIVO.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORIA_CORRECTIVO_LABELS[cat]}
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
            <option value="true">Solo activos</option>
            <option value="false">Solo inactivos</option>
          </select>
        </div>

        <span className="results-counter">
          {loading ? 'Actualizando...' : `${sortedItems.length} ítems`}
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
        <table className="data-table data-table--tarifario-correctivos">
          <caption id={captionId} className="visually-hidden">
            Tarifario de implementos y reparaciones correctivas
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={getAriaSort('codigo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('codigo')}>
                  Implemento / Reparación <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('categoria')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('categoria')}>
                  Categoría <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('costo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('costo')}>
                  Costo ref. <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Markup</th>
              <th scope="col" aria-sort={getAriaSort('venta')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('venta')}>
                  Precio venta ref. <span className="sort-indicator" aria-hidden="true" />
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
                    ? 'Cargando tarifario correctivo...'
                    : 'No se encontraron ítems con los filtros seleccionados.'}
                </td>
              </tr>
            ) : (
              paginated.map((item) => (
                <tr key={item.idTarifaCorrectivo}>
                  <th scope="row">
                    <div className="client-name-block">
                      <strong>{item.descripcion}</strong>
                      <small className="mono">{item.codigo}</small>
                    </div>
                  </th>
                  <td>
                    <span
                      className={`categoria-badge categoria-badge--${
                        item.categoria === 'REPARACION'
                          ? 'CORRECTIVO'
                          : item.categoria === 'IMPLEMENTO'
                            ? 'VIATICOS'
                            : 'ADICIONAL'
                      }`}
                    >
                      {CATEGORIA_CORRECTIVO_LABELS[item.categoria]}
                    </span>
                  </td>
                  <td>
                    <span className={`moneda-badge moneda-badge--${item.monedaCosto}`}>
                      {item.monedaCosto}
                    </span>{' '}
                    <span className="mono">{item.costoReferencial}</span>
                  </td>
                  <td>
                    <span className="metric-pill mono">{item.margenMarkupPct}%</span>
                  </td>
                  <td>
                    <strong className="mono">
                      {item.monedaCosto} {item.precioReferencialVenta}
                    </strong>
                  </td>
                  <td>
                    <span
                      className={`status-pill ${item.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                    >
                      {item.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => onEdit(item)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => onToggleActivo(item)}
                      >
                        {item.activo ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger-text btn--xs"
                        onClick={() => onDelete(item)}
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
            Mostrando {rangeStart}–{rangeEnd} de {sortedItems.length}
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
