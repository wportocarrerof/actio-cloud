import {
  CATEGORIA_SERVICIO_LABELS,
  ESTADO_UNIDAD_LABELS,
  MONEDAS,
  TIPO_CUENTA_BANCARIA_LABELS,
  UNIDAD_MEDIDA_LABELS,
  type CuentaBancariaProveedorDto,
  type Moneda,
  type ProveedorDetalleDto,
  type ProveedorServicioDto,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

export type ProveedorTab = 'servicios' | 'flota' | 'cuentas';

interface ProveedorDetailViewProps {
  detalle: ProveedorDetalleDto | null;
  loading: boolean;
  activeTab: ProveedorTab;
  onTabChange: (tab: ProveedorTab) => void;
  onBack: () => void;
  onEditProveedor: (proveedor: ProveedorDetalleDto) => void;
  onToggleProveedorActivo: (proveedor: ProveedorDetalleDto) => void;
  onDeleteProveedor: (proveedor: ProveedorDetalleDto) => void;
  onNewCuenta: () => void;
  onEditCuenta: (cuenta: CuentaBancariaProveedorDto) => void;
  onDeleteCuenta: (cuenta: CuentaBancariaProveedorDto) => void;
  onNewServicio: () => void;
  onEditServicio: (ps: ProveedorServicioDto) => void;
  onDeleteServicio: (ps: ProveedorServicioDto) => void;
  onOpenUnidad?: (idUnidad: string) => void;
}

const numberFormatter = new Intl.NumberFormat('es-PE');

export function ProveedorDetailView({
  detalle,
  loading,
  activeTab,
  onTabChange,
  onBack,
  onEditProveedor,
  onToggleProveedorActivo,
  onDeleteProveedor,
  onNewCuenta,
  onEditCuenta,
  onDeleteCuenta,
  onNewServicio,
  onEditServicio,
  onDeleteServicio,
  onOpenUnidad,
}: ProveedorDetailViewProps) {
  const [monedaFiltro, setMonedaFiltro] = useState<Moneda | 'ALL'>('ALL');
  const captionCuentasId = useId();
  const captionServiciosId = useId();
  const captionFlotaId = useId();

  const tabCuentasRef = useRef<HTMLButtonElement>(null);
  const tabServiciosRef = useRef<HTMLButtonElement>(null);
  const tabFlotaRef = useRef<HTMLButtonElement>(null);

  const filteredCuentas = useMemo(() => {
    if (!detalle) return [];
    if (monedaFiltro === 'ALL') return detalle.cuentasBancarias;
    return detalle.cuentasBancarias.filter((c) => c.moneda === monedaFiltro);
  }, [detalle, monedaFiltro]);

  useEffect(() => {
    const activeRef =
      activeTab === 'cuentas'
        ? tabCuentasRef.current
        : activeTab === 'servicios'
          ? tabServiciosRef.current
          : tabFlotaRef.current;
    activeRef?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTab]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const order: ProveedorTab[] = ['servicios', 'flota', 'cuentas'];
    const idx = order.indexOf(activeTab);
    const nextIdx =
      event.key === 'ArrowRight' ? (idx + 1) % order.length : (idx - 1 + order.length) % order.length;
    const nextTab = order[nextIdx] ?? 'servicios';
    onTabChange(nextTab);
    if (nextTab === 'servicios') tabServiciosRef.current?.focus();
    else if (nextTab === 'flota') tabFlotaRef.current?.focus();
    else tabCuentasRef.current?.focus();
  };

  return (
    <div className="detail-page">
      <nav className="breadcrumb-bar" aria-label="Ruta de navegación">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
          ← Volver a proveedores
        </button>
        {detalle ? (
          <ol className="breadcrumb-list">
            <li>
              <button type="button" className="breadcrumb-link" onClick={onBack}>
                Proveedores
              </button>
            </li>
            <li aria-current="page">
              <span className="breadcrumb-current">
                {detalle.docProveedor} · {detalle.nomProveedor}
              </span>
            </li>
          </ol>
        ) : null}
      </nav>

      <section className="panel panel--detail" aria-label="Ficha del proveedor">
        {loading && !detalle ? (
          <div className="empty-state">Cargando ficha del proveedor...</div>
        ) : !detalle ? (
          <div className="empty-state">
            <h2>Proveedor no encontrado</h2>
            <p>El proveedor solicitado no existe o fue eliminado.</p>
            <button type="button" className="btn btn--primary btn--sm" onClick={onBack}>
              Volver al directorio
            </button>
          </div>
        ) : (
          <>
            <header className="detail-header">
              <div className="detail-title-group">
                <div className="detail-badges">
                  <span
                    className={`status-pill ${detalle.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                  >
                    {detalle.activo ? 'Activo' : 'Inactivo'}
                  </span>
                  <span className="count-pill">
                    {detalle.servicios.length}{' '}
                    {detalle.servicios.length === 1 ? 'tarifa de compra' : 'tarifas de compra'} ·{' '}
                    {detalle.unidades.length}{' '}
                    {detalle.unidades.length === 1 ? 'unidad' : 'unidades'} ·{' '}
                    {detalle.cuentasBancarias.length}{' '}
                    {detalle.cuentasBancarias.length === 1 ? 'cuenta' : 'cuentas'}
                  </span>
                </div>
                <h1>{detalle.nomProveedor}</h1>
                <p className="detail-meta">
                  <span className="mono">RUC/DNI: {detalle.docProveedor}</span>
                  {detalle.ubigeo ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {detalle.ubigeo.distrito}, {detalle.ubigeo.provincia} (
                        {detalle.ubigeo.departamentoRegion})
                      </span>
                    </>
                  ) : null}
                </p>
                {detalle.dirProveedor ? (
                  <p className="detail-address">{detalle.dirProveedor}</p>
                ) : null}
                {detalle.nomContacto || detalle.telefProveedor || detalle.emailProveedor ? (
                  <p className="detail-meta" style={{ marginTop: '0.35rem' }}>
                    {detalle.nomContacto ? <span>Contacto: {detalle.nomContacto}</span> : null}
                    {detalle.telefProveedor ? (
                      <>
                        {detalle.nomContacto ? <span aria-hidden="true">·</span> : null}
                        <span className="mono">{detalle.telefProveedor}</span>
                      </>
                    ) : null}
                    {detalle.emailProveedor ? (
                      <>
                        {detalle.nomContacto || detalle.telefProveedor ? (
                          <span aria-hidden="true">·</span>
                        ) : null}
                        <span>{detalle.emailProveedor}</span>
                      </>
                    ) : null}
                  </p>
                ) : null}
              </div>

              <div className="detail-actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => onEditProveedor(detalle)}
                >
                  Editar proveedor
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onToggleProveedorActivo(detalle)}
                >
                  {detalle.activo ? 'Desactivar' : 'Activar'}
                </button>
                <button
                  type="button"
                  className="btn btn--danger-outline btn--sm"
                  onClick={() => onDeleteProveedor(detalle)}
                >
                  Eliminar
                </button>
              </div>
            </header>

            <div className="tabs">
              <div
                role="tablist"
                aria-label="Secciones del proveedor"
                className="tablist"
                onKeyDown={handleTabKeyDown}
              >
                <button
                  ref={tabServiciosRef}
                  type="button"
                  role="tab"
                  id="tab-prov-servicios"
                  aria-selected={activeTab === 'servicios'}
                  tabIndex={activeTab === 'servicios' ? 0 : -1}
                  className="tab-btn"
                  onClick={() => onTabChange('servicios')}
                >
                  Tarifas de compra ({detalle.servicios.length})
                </button>
                <button
                  ref={tabFlotaRef}
                  type="button"
                  role="tab"
                  id="tab-prov-flota"
                  aria-selected={activeTab === 'flota'}
                  tabIndex={activeTab === 'flota' ? 0 : -1}
                  className="tab-btn"
                  onClick={() => onTabChange('flota')}
                >
                  Flota asociada ({detalle.unidades.length})
                </button>
                <button
                  ref={tabCuentasRef}
                  type="button"
                  role="tab"
                  id="tab-prov-cuentas"
                  aria-selected={activeTab === 'cuentas'}
                  tabIndex={activeTab === 'cuentas' ? 0 : -1}
                  className="tab-btn"
                  onClick={() => onTabChange('cuentas')}
                >
                  Cuentas bancarias ({detalle.cuentasBancarias.length})
                </button>
              </div>

              {/* TAB 1: TARIFAS DE COMPRA DEL PROVEEDOR (proveedor_servicios) */}
              <div
                role="tabpanel"
                aria-labelledby="tab-prov-servicios"
                hidden={activeTab !== 'servicios'}
              >
                <div className="tabpanel-inner">
                  <div className="subpanel-bar">
                    <p className="panel-subtitle">
                      Tarifas de compra que te cobra este proveedor por cada servicio del catálogo.
                      Un proveedor puede tener varias tarifas para un mismo servicio (ej. por tipo
                      de unidad o tipo de mantenimiento).
                    </p>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={onNewServicio}
                    >
                      + Nueva tarifa de compra
                    </button>
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby={captionServiciosId}
                    className="table-wrapper"
                  >
                    <table className="data-table data-table--prov-servicios">
                      <caption id={captionServiciosId} className="visually-hidden">
                        Tarifas de compra registradas para el proveedor
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Tarifa de compra / Servicio</th>
                          <th scope="col">Categoría</th>
                          <th scope="col">Costo de compra</th>
                          <th scope="col">Unidad</th>
                          <th scope="col">Observaciones</th>
                          <th scope="col">Estado</th>
                          <th scope="col">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detalle.servicios.length === 0 ? (
                          <tr className="empty-row">
                            <td colSpan={7} className="empty-cell">
                              Este proveedor aún no tiene tarifas de compra registradas.
                            </td>
                          </tr>
                        ) : (
                          detalle.servicios.map((ps) => (
                            <tr key={ps.idProveedorServicio}>
                              <th scope="row">
                                <div className="client-name-block">
                                  <strong>{ps.descripcionTarifa}</strong>
                                  <small>{ps.servicio.nombreServicio}</small>
                                </div>
                              </th>
                              <td>
                                <span
                                  className={`categoria-badge categoria-badge--${ps.servicio.categoria}`}
                                >
                                  {CATEGORIA_SERVICIO_LABELS[ps.servicio.categoria]}
                                </span>
                              </td>
                              <td>
                                {ps.costoReferencial && ps.moneda ? (
                                  <span className="mono">
                                    <span className={`moneda-badge moneda-badge--${ps.moneda}`}>
                                      {ps.moneda}
                                    </span>{' '}
                                    <strong>{ps.costoReferencial}</strong>
                                  </span>
                                ) : ps.moneda ? (
                                  <span className={`moneda-badge moneda-badge--${ps.moneda}`}>
                                    {ps.moneda} (a cotizar)
                                  </span>
                                ) : (
                                  <span className="text-muted">Según cotización</span>
                                )}
                              </td>
                              <td>
                                <span className="scope-badge">
                                  {UNIDAD_MEDIDA_LABELS[ps.unidadMedidaEfectiva]}
                                </span>
                              </td>
                              <td>
                                {ps.observaciones ? (
                                  <span>{ps.observaciones}</span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td>
                                <span
                                  className={`status-pill ${ps.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                                >
                                  {ps.activo ? 'Activo' : 'Inactivo'}
                                </span>
                              </td>
                              <td>
                                <div className="row-actions">
                                  <button
                                    type="button"
                                    className="btn btn--ghost btn--xs"
                                    onClick={() => onEditServicio(ps)}
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn--danger-text btn--xs"
                                    onClick={() => onDeleteServicio(ps)}
                                  >
                                    Quitar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* TAB 2: FLOTA ASOCIADA */}
              <div
                role="tabpanel"
                aria-labelledby="tab-prov-flota"
                hidden={activeTab !== 'flota'}
              >
                <div className="tabpanel-inner">
                  <div className="subpanel-bar">
                    <p className="panel-subtitle">
                      Unidades vehiculares registradas en 1.3 Flota y Unidades cuyo propietario es
                      este proveedor.
                    </p>
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby={captionFlotaId}
                    className="table-wrapper"
                  >
                    <table className="data-table data-table--prov-unidades">
                      <caption id={captionFlotaId} className="visually-hidden">
                        Unidades vehiculares asociadas al proveedor
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Placa</th>
                          <th scope="col">Vehículo</th>
                          <th scope="col">Odómetro</th>
                          <th scope="col">Estado operativo</th>
                          <th scope="col">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detalle.unidades.length === 0 ? (
                          <tr className="empty-row">
                            <td colSpan={5} className="empty-cell">
                              Este proveedor no tiene unidades vehiculares asociadas en Flota.
                            </td>
                          </tr>
                        ) : (
                          detalle.unidades.map((u) => (
                            <tr key={u.idUnidad}>
                              <th scope="row">
                                <span className="prefix-badge">{u.placa}</span>
                              </th>
                              <td>
                                <div className="contact-lines">
                                  <strong>
                                    {u.marca} {u.modelo}
                                    {u.anio ? ` (${u.anio})` : ''}
                                  </strong>
                                  <span className="cell-sub">{u.tipoUnidad}</span>
                                </div>
                              </td>
                              <td className="mono">{numberFormatter.format(u.kilometraje)} km</td>
                              <td>
                                <span className={`estado-unidad estado-unidad--${u.estado}`}>
                                  {ESTADO_UNIDAD_LABELS[u.estado]}
                                </span>
                              </td>
                              <td>
                                {onOpenUnidad ? (
                                  <button
                                    type="button"
                                    className="btn btn--secondary btn--xs"
                                    onClick={() => onOpenUnidad(u.idUnidad)}
                                  >
                                    Ver en Flota →
                                  </button>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* TAB 3: CUENTAS BANCARIAS */}
              <div
                role="tabpanel"
                aria-labelledby="tab-prov-cuentas"
                hidden={activeTab !== 'cuentas'}
              >
                <div className="tabpanel-inner">
                  <div className="subpanel-bar">
                    <div className="chip-group" role="group" aria-label="Filtrar cuentas por moneda">
                      <button
                        type="button"
                        className={`chip ${monedaFiltro === 'ALL' ? 'chip--active' : ''}`}
                        onClick={() => setMonedaFiltro('ALL')}
                      >
                        Todas ({detalle.cuentasBancarias.length})
                      </button>
                      {MONEDAS.map((moneda) => (
                        <button
                          key={moneda}
                          type="button"
                          className={`chip ${monedaFiltro === moneda ? 'chip--active' : ''}`}
                          onClick={() => setMonedaFiltro(moneda)}
                        >
                          {moneda} (
                          {detalle.cuentasBancarias.filter((c) => c.moneda === moneda).length})
                        </button>
                      ))}
                    </div>
                    <button type="button" className="btn btn--primary btn--sm" onClick={onNewCuenta}>
                      + Nueva cuenta bancaria
                    </button>
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby={captionCuentasId}
                    className="table-wrapper"
                  >
                    <table className="data-table data-table--cuentas">
                      <caption id={captionCuentasId} className="visually-hidden">
                        Cuentas bancarias registradas del proveedor
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Banco</th>
                          <th scope="col">Tipo</th>
                          <th scope="col">Moneda</th>
                          <th scope="col">N.º de cuenta / CCI</th>
                          <th scope="col">Titular</th>
                          <th scope="col">Estado</th>
                          <th scope="col">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCuentas.length === 0 ? (
                          <tr className="empty-row">
                            <td colSpan={7} className="empty-cell">
                              No hay cuentas bancarias registradas para este filtro.
                            </td>
                          </tr>
                        ) : (
                          filteredCuentas.map((cuenta) => (
                            <tr key={cuenta.idCuentaBancaria}>
                              <th scope="row">
                                <strong>{cuenta.banco}</strong>
                                {cuenta.esPrincipal ? (
                                  <span className="principal-badge">Principal</span>
                                ) : null}
                              </th>
                              <td>
                                <span className={`tipo-badge tipo-badge--${cuenta.tipoCuenta}`}>
                                  {TIPO_CUENTA_BANCARIA_LABELS[cuenta.tipoCuenta]}
                                </span>
                              </td>
                              <td>
                                <span className={`moneda-badge moneda-badge--${cuenta.moneda}`}>
                                  {cuenta.moneda}
                                </span>
                              </td>
                              <td>
                                <div className="contact-lines">
                                  <span className="mono">{cuenta.numeroCuenta}</span>
                                  {cuenta.cci ? (
                                    <span className="cell-sub mono">CCI: {cuenta.cci}</span>
                                  ) : null}
                                </div>
                              </td>
                              <td>
                                {cuenta.titular ? (
                                  <span>{cuenta.titular}</span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td>
                                <span
                                  className={`status-pill ${cuenta.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                                >
                                  {cuenta.activo ? 'Activa' : 'Inactiva'}
                                </span>
                              </td>
                              <td>
                                <div className="row-actions">
                                  <button
                                    type="button"
                                    className="btn btn--ghost btn--xs"
                                    onClick={() => onEditCuenta(cuenta)}
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn--danger-text btn--xs"
                                    onClick={() => onDeleteCuenta(cuenta)}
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
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
