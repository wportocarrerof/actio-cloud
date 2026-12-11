import {
  ESTADO_UNIDAD_LABELS,
  UNIDAD_COBRO_TARIFA_LABELS,
  type ProveedorDetalleDto,
  type TarifarioServicioDto,
} from '@actio/shared';
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';

export type ProveedorTab = 'tarifas' | 'flota';

interface ProveedorDetailViewProps {
  detalle: ProveedorDetalleDto | null;
  tarifas: TarifarioServicioDto[];
  loading: boolean;
  loadingTarifas: boolean;
  activeTab: ProveedorTab;
  onTabChange: (tab: ProveedorTab) => void;
  onBack: () => void;
  onEditProveedor: (proveedor: ProveedorDetalleDto) => void;
  onToggleProveedorActivo: (proveedor: ProveedorDetalleDto) => void;
  onDeleteProveedor: (proveedor: ProveedorDetalleDto) => void;
  onNewTarifa: () => void;
  onEditTarifa: (tarifa: TarifarioServicioDto) => void;
  onToggleTarifaActivo: (tarifa: TarifarioServicioDto) => void;
  onDeleteTarifa: (tarifa: TarifarioServicioDto) => void;
  onOpenUnidad?: (idUnidad: string) => void;
}

const numberFormatter = new Intl.NumberFormat('es-PE');
const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function ProveedorDetailView({
  detalle,
  tarifas,
  loading,
  loadingTarifas,
  activeTab,
  onTabChange,
  onBack,
  onEditProveedor,
  onToggleProveedorActivo,
  onDeleteProveedor,
  onNewTarifa,
  onEditTarifa,
  onToggleTarifaActivo,
  onDeleteTarifa,
  onOpenUnidad,
}: ProveedorDetailViewProps) {
  const captionTarifasId = useId();
  const captionFlotaId = useId();

  const tabTarifasRef = useRef<HTMLButtonElement>(null);
  const tabFlotaRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const activeRef = activeTab === 'tarifas' ? tabTarifasRef.current : tabFlotaRef.current;
    activeRef?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTab]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const nextTab: ProveedorTab = activeTab === 'tarifas' ? 'flota' : 'tarifas';
    onTabChange(nextTab);
    if (nextTab === 'tarifas') tabTarifasRef.current?.focus();
    else tabFlotaRef.current?.focus();
  };

  return (
    <div className="detail-page">
      <nav className="breadcrumb-bar" aria-label="Ruta de navegación">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
          ← Volver a proveedores
        </button>
        {detalle ? (
          <ol className="breadcrumb-list">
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
                    {tarifas.length} {tarifas.length === 1 ? 'tarifa' : 'tarifas'} ·{' '}
                    {detalle.unidades.length}{' '}
                    {detalle.unidades.length === 1 ? 'unidad' : 'unidades'}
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
                  Editar proveedor y cuentas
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
                  ref={tabTarifasRef}
                  type="button"
                  role="tab"
                  id="tab-prov-tarifas"
                  aria-selected={activeTab === 'tarifas'}
                  tabIndex={activeTab === 'tarifas' ? 0 : -1}
                  className="tab-btn"
                  onClick={() => onTabChange('tarifas')}
                >
                  Servicios y Tarifas ({tarifas.length})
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
                  Unidades / Flota ({detalle.unidades.length})
                </button>
              </div>

              {/* TAB 1: SERVICIOS Y TARIFAS DEL PROVEEDOR (Tarifario único) */}
              <div
                role="tabpanel"
                aria-labelledby="tab-prov-tarifas"
                hidden={activeTab !== 'tarifas'}
              >
                <div className="tabpanel-inner">
                  <div className="subpanel-bar">
                    <p className="panel-subtitle">
                      Servicios y tarifas que brinda este proveedor (costo de compra y precio de
                      venta sugerido).
                    </p>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={onNewTarifa}
                    >
                      + Nueva tarifa
                    </button>
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby={captionTarifasId}
                    className="table-wrapper"
                  >
                    <table className="data-table data-table--tarifario-servicios">
                      <caption id={captionTarifasId} className="visually-hidden">
                        Servicios y tarifas registrados para este proveedor
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Tarifa / Servicio</th>
                          <th scope="col">Costo</th>
                          <th scope="col">Precio de venta</th>
                          <th scope="col">Estado</th>
                          <th scope="col">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loadingTarifas ? (
                          <tr className="empty-row">
                            <td colSpan={5} className="empty-cell">
                              Cargando tarifas del proveedor...
                            </td>
                          </tr>
                        ) : tarifas.length === 0 ? (
                          <tr className="empty-row">
                            <td colSpan={5} className="empty-cell">
                              Este proveedor aún no tiene tarifas registradas.
                            </td>
                          </tr>
                        ) : (
                          tarifas.map((tar) => {
                            const cobroLabel =
                              UNIDAD_COBRO_TARIFA_LABELS[tar.unidadCobro].toLowerCase();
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
                                      onClick={() => onEditTarifa(tar)}
                                    >
                                      Editar
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn--ghost btn--xs"
                                      onClick={() => onToggleTarifaActivo(tar)}
                                    >
                                      {tar.activo ? 'Desactivar' : 'Activar'}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn--danger-text btn--xs"
                                      onClick={() => onDeleteTarifa(tar)}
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
                </div>
              </div>

              {/* TAB 2: UNIDADES / FLOTA */}
              <div
                role="tabpanel"
                aria-labelledby="tab-prov-flota"
                hidden={activeTab !== 'flota'}
              >
                <div className="tabpanel-inner">
                  <div className="subpanel-bar">
                    <p className="panel-subtitle">
                      Unidades vehiculares registradas en Operaciones → Flota y Unidades cuyo
                      propietario es este proveedor.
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
                                <div className="flota-thumb-cell">
                                  {u.fotoPortadaUrl ? (
                                    <img
                                      src={u.fotoPortadaUrl}
                                      alt={`Foto de ${u.placa}`}
                                      className="flota-thumb"
                                      width={48}
                                      height={34}
                                      loading="lazy"
                                      decoding="async"
                                    />
                                  ) : null}
                                  <span className="prefix-badge">{u.placa}</span>
                                </div>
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
                                    Ver unidad →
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
            </div>
          </>
        )}
      </section>
    </div>
  );
}
