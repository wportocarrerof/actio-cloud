import type { ProveedorDto } from '@actio/shared';
import { useId, useMemo, useState } from 'react';

export type EstadoFiltro = 'all' | 'true' | 'false';

type SortColumn = 'nomProveedor' | 'docProveedor' | 'ubicacion' | 'totalUnidades' | 'activo';

type SortDirection = 'ascending' | 'descending';

interface ProveedoresListViewProps {
  proveedores: ProveedorDto[];
  loading: boolean;
  search: string;
  estadoFiltro: EstadoFiltro;
  onSearchChange: (value: string) => void;
  onEstadoFiltroChange: (value: EstadoFiltro) => void;
  onSelectProveedor: (idProveedor: string) => void;
  onNewProveedor: () => void;
  onEditProveedor: (proveedor: ProveedorDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

const textCollator = new Intl.Collator('es', {
  numeric: true,
  sensitivity: 'base',
});

const SORT_LABELS: Record<SortColumn, string> = {
  nomProveedor: 'Proveedor',
  docProveedor: 'RUC / DNI',
  ubicacion: 'Ubicación',
  totalUnidades: 'Flota',
  activo: 'Estado',
};

export function ProveedoresListView({
  proveedores,
  loading,
  search,
  estadoFiltro,
  onSearchChange,
  onEstadoFiltroChange,
  onSelectProveedor,
  onNewProveedor,
  onEditProveedor,
}: ProveedoresListViewProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('nomProveedor');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();

  const metrics = useMemo(() => {
    const activos = proveedores.filter((p) => p.activo).length;
    const totalCuentas = proveedores.reduce((acc, p) => acc + p.totalCuentas, 0);
    const totalServicios = proveedores.reduce((acc, p) => acc + p.totalServicios, 0);
    const totalUnidades = proveedores.reduce((acc, p) => acc + p.totalUnidades, 0);
    return {
      totalProveedores: proveedores.length,
      activos,
      totalCuentas,
      totalServicios,
      totalUnidades,
    };
  }, [proveedores]);

  const sortedProveedores = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...proveedores].sort((a, b) => {
      switch (sortColumn) {
        case 'nomProveedor':
          return factor * textCollator.compare(a.nomProveedor, b.nomProveedor);
        case 'docProveedor':
          return factor * textCollator.compare(a.docProveedor, b.docProveedor);
        case 'ubicacion': {
          const locA = a.ubigeo
            ? `${a.ubigeo.departamentoRegion} ${a.ubigeo.distrito}`
            : 'Sin ubigeo';
          const locB = b.ubigeo
            ? `${b.ubigeo.departamentoRegion} ${b.ubigeo.distrito}`
            : 'Sin ubigeo';
          return factor * textCollator.compare(locA, locB);
        }
        case 'totalUnidades':
          return factor * (a.totalUnidades - b.totalUnidades);
        case 'activo':
          return factor * (Number(b.activo) - Number(a.activo));
      }
    });
  }, [proveedores, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedProveedores.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedProveedores = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedProveedores.slice(start, start + pageSize);
  }, [sortedProveedores, safePage, pageSize]);

  const rangeStart = sortedProveedores.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, sortedProveedores.length);

  const handleSort = (column: SortColumn) => {
    const nextDirection: SortDirection =
      sortColumn === column && sortDirection === 'ascending' ? 'descending' : 'ascending';
    setSortColumn(column);
    setSortDirection(nextDirection);
    setPage(1);
    const dirLabel = nextDirection === 'ascending' ? 'ascendente' : 'descendente';
    setSortAnnouncement(
      `Ordenado por ${SORT_LABELS[column]}, ${dirLabel}, ${proveedores.length} proveedores`,
    );
  };

  const handleSearchInput = (value: string) => {
    setPage(1);
    onSearchChange(value);
  };

  const handleEstadoSelect = (value: EstadoFiltro) => {
    setPage(1);
    onEstadoFiltroChange(value);
  };

  const handlePageSizeSelect = (value: number) => {
    setPageSize(value);
    setPage(1);
  };

  const getAriaSort = (column: SortColumn): SortDirection | undefined =>
    sortColumn === column ? sortDirection : undefined;

  return (
    <>
      <div className="page-intro">
        <div>
          <h1>Proveedores</h1>
          <p>
            Directorio de subarrendadores de flota, talleres mecánicos y datos bancarios (PEN, USD y
            detracción Banco de la Nación) para control de valorizaciones.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={onNewProveedor}>
          + Nuevo proveedor
        </button>
      </div>

      <section className="kpi-grid" aria-label="Resumen de proveedores">
        <article className="kpi-card">
          <span className="kpi-label">Proveedores registrados</span>
          <strong className="kpi-value">{metrics.totalProveedores}</strong>
          <span className="kpi-meta">{metrics.activos} activos en vista</span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Cuentas bancarias</span>
          <strong className="kpi-value">{metrics.totalCuentas}</strong>
          <span className="kpi-meta">Corriente, ahorros y detracción BN</span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Tarifas de compra y flota</span>
          <strong className="kpi-value">
            {metrics.totalServicios} / {metrics.totalUnidades}
          </strong>
          <span className="kpi-meta">Tarifas de compra / Unidades vinculadas</span>
        </article>
      </section>

      <section className="panel" aria-labelledby="proveedores-panel-title">
        <div className="panel-header">
          <div>
            <h2 id="proveedores-panel-title">Directorio de proveedores</h2>
            <p className="panel-subtitle">
              Haga clic en un proveedor o en «Gestionar» para abrir su ficha completa y cuentas
              bancarias.
            </p>
          </div>
          <span className="results-counter">
            {loading
              ? 'Cargando...'
              : sortedProveedores.length === 0
                ? '0 proveedores'
                : `Mostrando ${rangeStart}–${rangeEnd} de ${sortedProveedores.length}`}
          </span>
        </div>

        <div className="toolbar">
          <label className="search-field">
            <span className="visually-hidden">Buscar proveedor</span>
            <input
              type="search"
              value={search}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Buscar por razón social, RUC/DNI o contacto..."
            />
          </label>
          <label className="filter-select">
            <span className="visually-hidden">Filtrar por estado</span>
            <select
              value={estadoFiltro}
              onChange={(e) => handleEstadoSelect(e.target.value as EstadoFiltro)}
            >
              <option value="all">Todos los estados</option>
              <option value="true">Solo activos</option>
              <option value="false">Solo inactivos</option>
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
          <table className="data-table data-table--proveedores">
            <caption id={captionId} className="visually-hidden">
              Directorio de proveedores registrados
            </caption>
            <thead>
              <tr>
                <th scope="col" aria-sort={getAriaSort('nomProveedor')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('nomProveedor')}
                  >
                    <span>Proveedor</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('docProveedor')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('docProveedor')}
                  >
                    <span>RUC / DNI</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('ubicacion')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('ubicacion')}
                  >
                    <span>Ubicación</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('totalUnidades')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('totalUnidades')}
                  >
                    <span>Flota</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('activo')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('activo')}
                  >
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
                    Cargando proveedores desde actio_dev...
                  </td>
                </tr>
              ) : paginatedProveedores.length === 0 ? (
                <tr className="empty-row">
                  <td colSpan={6} className="empty-cell">
                    No se encontraron proveedores con los filtros actuales.
                  </td>
                </tr>
              ) : (
                paginatedProveedores.map((prov) => {
                  const subtitle = [prov.nomContacto, prov.telefProveedor]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <tr
                      key={prov.idProveedor}
                      onClick={() => onSelectProveedor(prov.idProveedor)}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          className="row-select-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectProveedor(prov.idProveedor);
                          }}
                        >
                          <span className="client-name-block">
                            <strong>{prov.nomProveedor}</strong>
                            {subtitle ? (
                              <small>{subtitle}</small>
                            ) : prov.dirProveedor ? (
                              <small>{prov.dirProveedor}</small>
                            ) : null}
                          </span>
                        </button>
                      </th>
                      <td className="mono">{prov.docProveedor}</td>
                      <td>
                        {prov.ubigeo ? (
                          <span className="location-cell">
                            {prov.ubigeo.distrito}, {prov.ubigeo.departamentoRegion}
                          </span>
                        ) : (
                          <span className="text-muted">Sin ubigeo</span>
                        )}
                      </td>
                      <td>
                        <span className="metric-pill">
                          {prov.totalServicios}{' '}
                          {prov.totalServicios === 1 ? 'tarifa' : 'tarifas'} · {prov.totalUnidades}{' '}
                          {prov.totalUnidades === 1 ? 'unid.' : 'unids.'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`status-pill ${prov.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                        >
                          {prov.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn--secondary btn--xs"
                            onClick={() => onSelectProveedor(prov.idProveedor)}
                          >
                            Gestionar →
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => onEditProveedor(prov)}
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
              onChange={(e) => handlePageSizeSelect(Number(e.target.value))}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>

          <nav className="pagination" aria-label="Paginación de proveedores">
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
