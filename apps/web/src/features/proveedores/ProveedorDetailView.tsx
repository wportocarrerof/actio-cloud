import {
  MONEDAS,
  TIPO_CUENTA_BANCARIA_LABELS,
  type CuentaBancariaProveedorDto,
  type Moneda,
  type ProveedorDetalleDto,
} from '@actio/shared';
import { useId, useMemo, useState } from 'react';

interface ProveedorDetailViewProps {
  detalle: ProveedorDetalleDto | null;
  loading: boolean;
  onBack: () => void;
  onEditProveedor: (proveedor: ProveedorDetalleDto) => void;
  onToggleProveedorActivo: (proveedor: ProveedorDetalleDto) => void;
  onDeleteProveedor: (proveedor: ProveedorDetalleDto) => void;
  onNewCuenta: () => void;
  onEditCuenta: (cuenta: CuentaBancariaProveedorDto) => void;
  onDeleteCuenta: (cuenta: CuentaBancariaProveedorDto) => void;
}

export function ProveedorDetailView({
  detalle,
  loading,
  onBack,
  onEditProveedor,
  onToggleProveedorActivo,
  onDeleteProveedor,
  onNewCuenta,
  onEditCuenta,
  onDeleteCuenta,
}: ProveedorDetailViewProps) {
  const [monedaFiltro, setMonedaFiltro] = useState<Moneda | 'ALL'>('ALL');
  const captionCuentasId = useId();

  const filteredCuentas = useMemo(() => {
    if (!detalle) return [];
    if (monedaFiltro === 'ALL') return detalle.cuentasBancarias;
    return detalle.cuentasBancarias.filter((c) => c.moneda === monedaFiltro);
  }, [detalle, monedaFiltro]);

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
                    {detalle.cuentasBancarias.length}{' '}
                    {detalle.cuentasBancarias.length === 1 ? 'cuenta' : 'cuentas'} ·{' '}
                    {detalle.totalUnidades}{' '}
                    {detalle.totalUnidades === 1 ? 'unidad' : 'unidades'}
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
          </>
        )}
      </section>
    </div>
  );
}
