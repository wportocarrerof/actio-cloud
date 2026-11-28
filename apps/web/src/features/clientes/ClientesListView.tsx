import type { ClienteDto } from '@actio/shared';
import { useId, useMemo, useState } from 'react';

export type EstadoFiltro = 'all' | 'true' | 'false';

type SortColumn = 'razonSocial' | 'rucDni' | 'ubicacion' | 'totalOperaciones' | 'activo';

type SortDirection = 'ascending' | 'descending';

interface ClientesListViewProps {
  clientes: ClienteDto[];
  loading: boolean;
  search: string;
  estadoFiltro: EstadoFiltro;
  onSearchChange: (value: string) => void;
  onEstadoFiltroChange: (value: EstadoFiltro) => void;
  onSelectCliente: (idCliente: string) => void;
  onNewCliente: () => void;
  onEditCliente: (cliente: ClienteDto) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

const textCollator = new Intl.Collator('es', {
  numeric: true,
  sensitivity: 'base',
});

const SORT_LABELS: Record<SortColumn, string> = {
  razonSocial: 'Cliente',
  rucDni: 'RUC / DNI',
  ubicacion: 'Ubicación',
  totalOperaciones: 'Sedes',
  activo: 'Estado',
};

export function ClientesListView({
  clientes,
  loading,
  search,
  estadoFiltro,
  onSearchChange,
  onEstadoFiltroChange,
  onSelectCliente,
  onNewCliente,
  onEditCliente,
}: ClientesListViewProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('razonSocial');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState<number>(1);

  const captionId = useId();
  const pageSizeId = useId();

  const metrics = useMemo(() => {
    const activos = clientes.filter((c) => c.activo).length;
    const totalOperaciones = clientes.reduce((acc, c) => acc + c.totalOperaciones, 0);
    const totalContactos = clientes.reduce((acc, c) => acc + c.totalContactos, 0);
    return {
      totalClientes: clientes.length,
      activos,
      totalOperaciones,
      totalContactos,
    };
  }, [clientes]);

  const sortedClientes = useMemo(() => {
    const factor = sortDirection === 'ascending' ? 1 : -1;
    return [...clientes].sort((a, b) => {
      switch (sortColumn) {
        case 'razonSocial':
          return factor * textCollator.compare(a.razonSocial, b.razonSocial);
        case 'rucDni':
          return factor * textCollator.compare(a.rucDni, b.rucDni);
        case 'ubicacion': {
          const locA = `${a.ubigeo.departamentoRegion} ${a.ubigeo.distrito}`;
          const locB = `${b.ubigeo.departamentoRegion} ${b.ubigeo.distrito}`;
          return factor * textCollator.compare(locA, locB);
        }
        case 'totalOperaciones':
          return factor * (a.totalOperaciones - b.totalOperaciones);
        case 'activo':
          return factor * (Number(b.activo) - Number(a.activo));
      }
    });
  }, [clientes, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedClientes.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedClientes = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedClientes.slice(start, start + pageSize);
  }, [sortedClientes, safePage, pageSize]);

  const rangeStart = sortedClientes.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, sortedClientes.length);

  const handleSort = (column: SortColumn) => {
    const nextDirection: SortDirection =
      sortColumn === column && sortDirection === 'ascending' ? 'descending' : 'ascending';
    setSortColumn(column);
    setSortDirection(nextDirection);
    setPage(1);
    const dirLabel = nextDirection === 'ascending' ? 'ascendente' : 'descendente';
    setSortAnnouncement(
      `Ordenado por ${SORT_LABELS[column]}, ${dirLabel}, ${clientes.length} clientes`,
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
          <h1>Clientes, Operaciones y Contactos</h1>
          <p>
            Administración de cuentas corporativas y Spot, fechas de corte mensual y requisitos de
            aprobación de valorizaciones (OC, HES, OS y firma).
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={onNewCliente}>
          + Nuevo cliente
        </button>
      </div>

      <section className="kpi-grid" aria-label="Resumen de clientes">
        <article className="kpi-card">
          <span className="kpi-label">Clientes registrados</span>
          <strong className="kpi-value">{metrics.totalClientes}</strong>
          <span className="kpi-meta">{metrics.activos} activos en vista</span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Operaciones / Sedes</span>
          <strong className="kpi-value">{metrics.totalOperaciones}</strong>
          <span className="kpi-meta">Con reglas de corte y requisitos</span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Contactos clave</span>
          <strong className="kpi-value">{metrics.totalContactos}</strong>
          <span className="kpi-meta">Comercial, Operaciones y Valorizaciones</span>
        </article>
      </section>

      <section className="panel" aria-labelledby="clientes-panel-title">
        <div className="panel-header">
          <div>
            <h2 id="clientes-panel-title">Directorio de clientes</h2>
            <p className="panel-subtitle">
              Haga clic en un cliente o en «Gestionar» para abrir su ficha completa de sedes y
              contactos.
            </p>
          </div>
          <span className="results-counter">
            {loading
              ? 'Cargando...'
              : sortedClientes.length === 0
                ? '0 clientes'
                : `Mostrando ${rangeStart}–${rangeEnd} de ${sortedClientes.length}`}
          </span>
        </div>

        <div className="toolbar">
          <label className="search-field">
            <span className="visually-hidden">Buscar cliente</span>
            <input
              type="search"
              value={search}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Buscar por RUC, razón social o prefijo..."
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
          <table className="data-table data-table--clientes">
            <caption id={captionId} className="visually-hidden">
              Directorio de clientes registrados
            </caption>
            <thead>
              <tr>
                <th scope="col" aria-sort={getAriaSort('razonSocial')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('razonSocial')}
                  >
                    <span>Cliente</span>
                    <span className="sort-indicator" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('rucDni')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('rucDni')}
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
                <th scope="col" aria-sort={getAriaSort('totalOperaciones')}>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort('totalOperaciones')}
                  >
                    <span>Sedes</span>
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
                    Cargando clientes desde actio_dev...
                  </td>
                </tr>
              ) : paginatedClientes.length === 0 ? (
                <tr className="empty-row">
                  <td colSpan={6} className="empty-cell">
                    No se encontraron clientes con los filtros actuales.
                  </td>
                </tr>
              ) : (
                paginatedClientes.map((cliente) => (
                  <tr
                    key={cliente.idCliente}
                    onClick={() => onSelectCliente(cliente.idCliente)}
                  >
                    <th scope="row">
                      <button
                        type="button"
                        className="row-select-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCliente(cliente.idCliente);
                        }}
                      >
                        <span className="prefix-badge">{cliente.codigoPrefijo}</span>
                        <span className="client-name-block">
                          <strong>{cliente.razonSocial}</strong>
                          {cliente.direccion ? <small>{cliente.direccion}</small> : null}
                        </span>
                      </button>
                    </th>
                    <td className="mono">{cliente.rucDni}</td>
                    <td>
                      <span className="location-cell">
                        {cliente.ubigeo.distrito}, {cliente.ubigeo.departamentoRegion}
                      </span>
                    </td>
                    <td>
                      <span className="metric-pill">
                        {cliente.totalOperaciones}{' '}
                        {cliente.totalOperaciones === 1 ? 'sede' : 'sedes'}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${cliente.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                      >
                        {cliente.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn--secondary btn--xs"
                          onClick={() => onSelectCliente(cliente.idCliente)}
                        >
                          Gestionar →
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => onEditCliente(cliente)}
                        >
                          Editar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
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

          <nav className="pagination" aria-label="Paginación de clientes">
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
