import {
  CATEGORIA_SERVICIO_LABELS,
  MONEDAS,
  UNIDAD_MEDIDA_LABELS,
  type ProveedorDto,
  type ProveedorServicioListadoDto,
  type ServicioDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';
import type { EstadoActivoFiltro } from './CatalogoServiciosTab';
import type { MonedaFiltro } from './TarifarioServiciosTab';

type SortColumn = 'descripcion' | 'proveedor' | 'categoria' | 'costo' | 'activo';
type SortDirection = 'ascending' | 'descending';

interface TarifasProveedoresTabProps {
  tarifas: ProveedorServicioListadoDto[];
  proveedores: ProveedorDto[];
  servicios: ServicioDto[];
  loading: boolean;
  search: string;
  proveedorFiltro: string;
  servicioFiltro: string;
  monedaFiltro: MonedaFiltro;
  activoFiltro: EstadoActivoFiltro;
  onSearchChange: (value: string) => void;
  onProveedorFiltroChange: (value: string) => void;
  onServicioFiltroChange: (value: string) => void;
  onMonedaFiltroChange: (value: MonedaFiltro) => void;
  onActivoFiltroChange: (value: EstadoActivoFiltro) => void;
  onOpenProveedor?: (idProveedor: string) => void;
  onEdit: (item: ProveedorServicioListadoDto) => void;
  onToggleActivo: (item: ProveedorServicioListadoDto) => void;
  onDelete: (item: ProveedorServicioListadoDto) => void;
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
  categoria: 'Categoría',
  costo: 'Costo de compra',
  activo: 'Estado',
};

export function TarifasProveedoresTab({
  tarifas,
  proveedores,
  servicios,
  loading,
  search,
  proveedorFiltro,
  servicioFiltro,
  monedaFiltro,
  activoFiltro,
  onSearchChange,
  onProveedorFiltroChange,
  onServicioFiltroChange,
  onMonedaFiltroChange,
  onActivoFiltroChange,
  onOpenProveedor,
  onEdit,
  onToggleActivo,
  onDelete,
}: TarifasProveedoresTabProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('proveedor');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();
  const searchId = useId();
  const provId = useId();
  const srvId = useId();
  const monedaId = useId();
  const estadoId = useId();

  const serviciosTercerizables = useMemo(
    () => servicios.filter((s) => s.esTercerizable),
    [servicios],
  );

  const sortedTarifas = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...tarifas].sort((a, b) => {
      switch (sortColumn) {
        case 'descripcion':
          return factor * textCollator.compare(a.descripcionTarifa, b.descripcionTarifa);
        case 'proveedor': {
          const cmp = textCollator.compare(a.proveedor.nomProveedor, b.proveedor.nomProveedor);
          return cmp !== 0
            ? factor * cmp
            : textCollator.compare(a.descripcionTarifa, b.descripcionTarifa);
        }
        case 'categoria': {
          const cmp = textCollator.compare(a.servicio.categoria, b.servicio.categoria);
          return cmp !== 0
            ? factor * cmp
            : textCollator.compare(a.descripcionTarifa, b.descripcionTarifa);
        }
        case 'costo': {
          const monCmp = textCollator.compare(a.moneda ?? 'ZZZ', b.moneda ?? 'ZZZ');
          if (monCmp !== 0) return factor * monCmp;
          return factor * (Number(a.costoReferencial ?? -1) - Number(b.costoReferencial ?? -1));
        }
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
      `Ordenado por ${SORT_LABELS[column]}, ${dirLabel}, ${tarifas.length} tarifas de proveedores`,
    );
  };

  const getAriaSort = (column: SortColumn): SortDirection | undefined =>
    sortColumn === column ? sortDirection : undefined;

  return (
    <div className="tabpanel-inner">
      <search className="toolbar toolbar--inline">
        <div className="search-field">
          <label htmlFor={searchId} className="visually-hidden">
            Buscar tarifas de proveedores por descripción, proveedor o servicio
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar tarifa, proveedor o servicio..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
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
            {proveedores.map((p) => (
              <option key={p.idProveedor} value={p.idProveedor}>
                {p.nomProveedor}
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
            {serviciosTercerizables.map((s) => (
              <option key={s.idServicio} value={s.idServicio}>
                {s.nombreServicio}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-select">
          <label htmlFor={monedaId} className="visually-hidden">
            Filtrar por moneda de compra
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
        <table className="data-table data-table--tarifas-proveedores">
          <caption id={captionId} className="visually-hidden">
            Tarifas de compra registradas por proveedor
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={getAriaSort('descripcion')}>
                <button
                  type="button"
                  className="sort-btn"
                  onClick={() => handleSort('descripcion')}
                >
                  Tarifa / Servicio <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('proveedor')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('proveedor')}>
                  Proveedor <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('categoria')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('categoria')}>
                  Categoría <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('costo')}>
                <button type="button" className="sort-btn" onClick={() => handleSort('costo')}>
                  Costo de compra <span className="sort-indicator" aria-hidden="true" />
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
                    ? 'Cargando tarifas de proveedores...'
                    : 'No se encontraron tarifas de compra con los filtros seleccionados.'}
                </td>
              </tr>
            ) : (
              paginated.map((row) => (
                <tr key={row.idProveedorServicio}>
                  <th scope="row">
                    <div className="client-name-block">
                      <strong>{row.descripcionTarifa}</strong>
                      <small>
                        {row.servicio.nombreServicio}
                        {row.observaciones ? ` · ${row.observaciones}` : ''}
                      </small>
                    </div>
                  </th>
                  <td>
                    <div className="contact-lines">
                      {onOpenProveedor ? (
                        <button
                          type="button"
                          className="breadcrumb-link"
                          onClick={() => onOpenProveedor(row.proveedor.idProveedor)}
                          title="Abrir ficha del proveedor"
                        >
                          {row.proveedor.nomProveedor}
                        </button>
                      ) : (
                        <strong>{row.proveedor.nomProveedor}</strong>
                      )}
                      <span className="cell-sub mono">{row.proveedor.docProveedor}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`categoria-badge categoria-badge--${row.servicio.categoria}`}>
                      {CATEGORIA_SERVICIO_LABELS[row.servicio.categoria]}
                    </span>
                  </td>
                  <td>
                    <div className="contact-lines">
                      {row.moneda && row.costoReferencial !== null ? (
                        <span className="tarifa-amount">
                          <span className={`currency-badge currency-badge--${row.moneda}`}>
                            {row.moneda}
                          </span>{' '}
                          <strong className="mono">
                            {moneyFmt.format(Number(row.costoReferencial))}
                          </strong>
                        </span>
                      ) : (
                        <span className="cell-sub">A cotizar</span>
                      )}
                      <span className="cell-sub">
                        por {UNIDAD_MEDIDA_LABELS[row.unidadMedidaEfectiva].toLowerCase()}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span
                      className={`status-pill ${row.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                    >
                      {row.activo ? 'Activa' : 'Inactiva'}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => onEdit(row)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => onToggleActivo(row)}
                      >
                        {row.activo ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger-text btn--xs"
                        onClick={() => onDelete(row)}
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
