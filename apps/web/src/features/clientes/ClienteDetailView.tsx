import {
  TIPO_CONTACTO_LABELS,
  TIPOS_CONTACTO,
  type ClienteDetalleDto,
  type ContactoClienteDto,
  type OperacionClienteDto,
  type TipoContacto,
} from '@actio/shared';
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

export type DetailTab = 'operaciones' | 'contactos';

interface ClienteDetailViewProps {
  detalle: ClienteDetalleDto | null;
  loading: boolean;
  activeTab: DetailTab;
  onTabChange: (tab: DetailTab) => void;
  onBack: () => void;
  onEditCliente: (cliente: ClienteDetalleDto) => void;
  onToggleClienteActivo: (cliente: ClienteDetalleDto) => void;
  onDeleteCliente: (cliente: ClienteDetalleDto) => void;
  onNewOperacion: () => void;
  onEditOperacion: (operacion: OperacionClienteDto) => void;
  onDeleteOperacion: (operacion: OperacionClienteDto) => void;
  onNewContacto: () => void;
  onEditContacto: (contacto: ContactoClienteDto) => void;
  onDeleteContacto: (contacto: ContactoClienteDto) => void;
}

export function ClienteDetailView({
  detalle,
  loading,
  activeTab,
  onTabChange,
  onBack,
  onEditCliente,
  onToggleClienteActivo,
  onDeleteCliente,
  onNewOperacion,
  onEditOperacion,
  onDeleteOperacion,
  onNewContacto,
  onEditContacto,
  onDeleteContacto,
}: ClienteDetailViewProps) {
  const [tipoContactoFiltro, setTipoContactoFiltro] = useState<TipoContacto | 'ALL'>('ALL');

  const tabOpsRef = useRef<HTMLButtonElement>(null);
  const tabContactsRef = useRef<HTMLButtonElement>(null);
  const captionOpsId = useId();
  const captionContactsId = useId();

  const filteredContactos = useMemo(() => {
    if (!detalle) return [];
    if (tipoContactoFiltro === 'ALL') return detalle.contactos;
    return detalle.contactos.filter((c) => c.tipoContacto === tipoContactoFiltro);
  }, [detalle, tipoContactoFiltro]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const nextTab: DetailTab = activeTab === 'operaciones' ? 'contactos' : 'operaciones';
    onTabChange(nextTab);
    if (nextTab === 'operaciones') {
      tabOpsRef.current?.focus();
    } else {
      tabContactsRef.current?.focus();
    }
  };

  return (
    <div className="detail-page">
      <nav className="breadcrumb-bar" aria-label="Ruta de navegación">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
          ← Volver a clientes
        </button>
        {detalle ? (
          <ol className="breadcrumb-list">
            <li>
              <button type="button" className="breadcrumb-link" onClick={onBack}>
                Clientes
              </button>
            </li>
            <li aria-current="page">
              <span className="breadcrumb-current">
                {detalle.codigoPrefijo} · {detalle.razonSocial}
              </span>
            </li>
          </ol>
        ) : null}
      </nav>

      <section className="panel panel--detail" aria-label="Ficha del cliente">
        {loading && !detalle ? (
          <div className="empty-state">Cargando ficha del cliente...</div>
        ) : !detalle ? (
          <div className="empty-state">
            <h2>Cliente no encontrado</h2>
            <p>El cliente solicitado no existe o fue eliminado.</p>
            <button type="button" className="btn btn--primary btn--sm" onClick={onBack}>
              Volver al directorio
            </button>
          </div>
        ) : (
          <>
            <header className="detail-header">
              <div className="detail-title-group">
                <div className="detail-badges">
                  <span className="prefix-badge prefix-badge--lg">{detalle.codigoPrefijo}</span>
                  <span
                    className={`status-pill ${detalle.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                  >
                    {detalle.activo ? 'Activo' : 'Inactivo'}
                  </span>
                  <span className="count-pill">
                    {detalle.operaciones.length}{' '}
                    {detalle.operaciones.length === 1 ? 'sede' : 'sedes'} ·{' '}
                    {detalle.contactos.length}{' '}
                    {detalle.contactos.length === 1 ? 'contacto' : 'contactos'}
                  </span>
                </div>
                <h1>{detalle.razonSocial}</h1>
                <p className="detail-meta">
                  <span className="mono">RUC/DNI: {detalle.rucDni}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {detalle.ubigeo.distrito}, {detalle.ubigeo.provincia} (
                    {detalle.ubigeo.departamentoRegion})
                  </span>
                </p>
                {detalle.direccion ? <p className="detail-address">{detalle.direccion}</p> : null}
              </div>

              <div className="detail-actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => onEditCliente(detalle)}
                >
                  Editar cliente
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onToggleClienteActivo(detalle)}
                >
                  {detalle.activo ? 'Desactivar' : 'Activar'}
                </button>
                <button
                  type="button"
                  className="btn btn--danger-outline btn--sm"
                  onClick={() => onDeleteCliente(detalle)}
                >
                  Eliminar
                </button>
              </div>
            </header>

            <div className="tabs">
              <div
                role="tablist"
                aria-label="Secciones del cliente"
                className="tablist"
                onKeyDown={handleTabKeyDown}
              >
                <button
                  ref={tabOpsRef}
                  type="button"
                  role="tab"
                  id="tab-operaciones"
                  aria-selected={activeTab === 'operaciones'}
                  tabIndex={activeTab === 'operaciones' ? 0 : -1}
                  className="tab-btn"
                  onClick={() => onTabChange('operaciones')}
                >
                  Operaciones / Sedes ({detalle.operaciones.length})
                </button>
                <button
                  ref={tabContactsRef}
                  type="button"
                  role="tab"
                  id="tab-contactos"
                  aria-selected={activeTab === 'contactos'}
                  tabIndex={activeTab === 'contactos' ? 0 : -1}
                  className="tab-btn"
                  onClick={() => onTabChange('contactos')}
                >
                  Contactos ({detalle.contactos.length})
                </button>
              </div>

              {/* TAB PANEL: OPERACIONES / SEDES */}
              <div
                role="tabpanel"
                aria-labelledby="tab-operaciones"
                hidden={activeTab !== 'operaciones'}
              >
                <div className="tabpanel-inner">
                  <div className="subpanel-bar">
                    <p className="panel-subtitle">
                      Reglas de corte mensual y requisitos previos a facturación por cada sede.
                    </p>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={onNewOperacion}
                    >
                      + Nueva operación
                    </button>
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby={captionOpsId}
                    className="table-wrapper"
                  >
                    <table className="data-table data-table--operaciones">
                      <caption id={captionOpsId} className="visually-hidden">
                        Operaciones y sedes del cliente
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Operación / Sede</th>
                          <th scope="col">Corte mensual</th>
                          <th scope="col">Requisitos aprobación</th>
                          <th scope="col">Estado</th>
                          <th scope="col">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detalle.operaciones.length === 0 ? (
                          <tr className="empty-row">
                            <td colSpan={5} className="empty-cell">
                              Este cliente aún no tiene operaciones o sedes registradas.
                            </td>
                          </tr>
                        ) : (
                          detalle.operaciones.map((op) => {
                            const reqs = [
                              op.requiereOc ? 'OC' : null,
                              op.requiereHes ? 'HES' : null,
                              op.requiereOs ? 'OS' : null,
                              op.requiereFirmaVal ? 'Firma' : null,
                            ].filter((x): x is string => x !== null);

                            return (
                              <tr key={op.idOperacion}>
                                <th scope="row">
                                  <strong>{op.nombreOperacion}</strong>
                                  <div className="cell-sub">
                                    {op.ciudadSede} · {op.ubigeo.distrito} (
                                    {op.ubigeo.ubigeoDistInei})
                                  </div>
                                </th>
                                <td>
                                  {op.diaCorteMensual !== null ? (
                                    <span className="corte-badge">Día {op.diaCorteMensual}</span>
                                  ) : (
                                    <span className="text-muted">Spot / sin corte</span>
                                  )}
                                </td>
                                <td>
                                  <div className="req-list">
                                    {reqs.length > 0 ? (
                                      reqs.map((req) => (
                                        <span key={req} className="req-badge">
                                          {req}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-muted">Sin requisitos extra</span>
                                    )}
                                  </div>
                                </td>
                                <td>
                                  <span
                                    className={`status-pill ${op.activo ? 'status-pill--ok' : 'status-pill--muted'}`}
                                  >
                                    {op.activo ? 'Activa' : 'Inactiva'}
                                  </span>
                                </td>
                                <td>
                                  <div className="row-actions">
                                    <button
                                      type="button"
                                      className="btn btn--ghost btn--xs"
                                      onClick={() => onEditOperacion(op)}
                                    >
                                      Editar
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn--danger-text btn--xs"
                                      onClick={() => onDeleteOperacion(op)}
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

              {/* TAB PANEL: CONTACTOS */}
              <div
                role="tabpanel"
                aria-labelledby="tab-contactos"
                hidden={activeTab !== 'contactos'}
              >
                <div className="tabpanel-inner">
                  <div className="subpanel-bar">
                    <div className="chip-group" role="group" aria-label="Filtrar por tipo">
                      <button
                        type="button"
                        className={`chip ${tipoContactoFiltro === 'ALL' ? 'chip--active' : ''}`}
                        onClick={() => setTipoContactoFiltro('ALL')}
                      >
                        Todos
                      </button>
                      {TIPOS_CONTACTO.map((tipo) => (
                        <button
                          key={tipo}
                          type="button"
                          className={`chip ${tipoContactoFiltro === tipo ? 'chip--active' : ''}`}
                          onClick={() => setTipoContactoFiltro(tipo)}
                        >
                          {tipo} · {TIPO_CONTACTO_LABELS[tipo]}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={onNewContacto}
                    >
                      + Nuevo contacto
                    </button>
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby={captionContactsId}
                    className="table-wrapper"
                  >
                    <table className="data-table data-table--contactos">
                      <caption id={captionContactsId} className="visually-hidden">
                        Contactos registrados del cliente
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Contacto</th>
                          <th scope="col">Área</th>
                          <th scope="col">Alcance</th>
                          <th scope="col">Datos</th>
                          <th scope="col">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredContactos.length === 0 ? (
                          <tr className="empty-row">
                            <td colSpan={5} className="empty-cell">
                              No hay contactos registrados para este filtro.
                            </td>
                          </tr>
                        ) : (
                          filteredContactos.map((c) => (
                            <tr key={c.idContacto}>
                              <th scope="row">
                                <strong>{c.nombre}</strong>
                                {!c.activo ? (
                                  <span className="status-pill status-pill--muted inline-pill">
                                    Inactivo
                                  </span>
                                ) : null}
                              </th>
                              <td>
                                <span className={`tipo-badge tipo-badge--${c.tipoContacto}`}>
                                  {TIPO_CONTACTO_LABELS[c.tipoContacto]}
                                </span>
                              </td>
                              <td>
                                {c.nombreOperacion ? (
                                  <span className="scope-badge">{c.nombreOperacion}</span>
                                ) : (
                                  <span className="text-muted">General del cliente</span>
                                )}
                              </td>
                              <td>
                                <div className="contact-lines">
                                  {c.email ? <span>{c.email}</span> : null}
                                  {c.telefono ? <span className="mono">{c.telefono}</span> : null}
                                  {!c.email && !c.telefono ? (
                                    <span className="text-muted">Sin teléfono ni correo</span>
                                  ) : null}
                                </div>
                              </td>
                              <td>
                                <div className="row-actions">
                                  <button
                                    type="button"
                                    className="btn btn--ghost btn--xs"
                                    onClick={() => onEditContacto(c)}
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn--danger-text btn--xs"
                                    onClick={() => onDeleteContacto(c)}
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
