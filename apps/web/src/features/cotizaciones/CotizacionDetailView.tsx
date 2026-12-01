import {
  CANAL_ORIGEN_COTIZACION_LABELS,
  ESTADO_COTIZACION_LABELS,
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  modalidadServicioUsaOperacion,
  TRANSICIONES_ESTADO_COTIZACION,
  UNIDAD_COBRO_TARIFA_LABELS,
  type CotizacionDetalleDto,
  type CotizacionItemDto,
  type EstadoCotizacion,
  type Moneda,
} from '@actio/shared';
import { useId } from 'react';
import { formatDateDisplay } from '../../lib/dates';

interface CotizacionDetailViewProps {
  cotizacion: CotizacionDetalleDto;
  loading: boolean;
  onBack: () => void;
  onEditHeader: () => void;
  onDeleteCotizacion: () => void;
  onDuplicateCotizacion: () => void;
  onOpenPreview: () => void;
  onRequestEstadoChange: (nextEstado: EstadoCotizacion) => void;
  onCreateItem: () => void;
  onEditItem: (item: CotizacionItemDto) => void;
  onDeleteItem: (item: CotizacionItemDto) => void;
  onOpenCliente?: (idCliente: string) => void;
  onOpenProveedor?: (idProveedor: string) => void;
}

const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const intFmt = new Intl.NumberFormat('es-PE');

function formatMoney(moneda: Moneda, value: string | number): string {
  const num = typeof value === 'string' ? Number(value) : value;
  return `${moneda} ${moneyFmt.format(Number.isFinite(num) ? num : 0)}`;
}

const TRANSITION_BUTTON_META: Record<
  EstadoCotizacion,
  { label: string; variant: 'primary' | 'secondary' | 'danger-outline' }
> = {
  ENVIADA: { label: 'Marcar enviada', variant: 'primary' },
  APROBADA: { label: 'Aprobar acuerdo', variant: 'primary' },
  RECHAZADA: { label: 'Rechazar', variant: 'danger-outline' },
  VENCIDA: { label: 'Marcar vencida', variant: 'secondary' },
  BORRADOR: { label: 'Reabrir borrador', variant: 'secondary' },
};

export function CotizacionDetailView({
  cotizacion,
  loading,
  onBack,
  onEditHeader,
  onDeleteCotizacion,
  onDuplicateCotizacion,
  onOpenPreview,
  onRequestEstadoChange,
  onCreateItem,
  onEditItem,
  onDeleteItem,
  onOpenCliente,
  onOpenProveedor,
}: CotizacionDetailViewProps) {
  const itemsCaptionId = useId();
  const isLocked = cotizacion.estado === 'APROBADA';
  const esFlota = modalidadServicioUsaOperacion(cotizacion.modalidadServicio);
  const transicionesDisponibles = TRANSICIONES_ESTADO_COTIZACION[cotizacion.estado];

  return (
    <div className="detail-page">
      <div className="breadcrumb-bar">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
          ← Volver a Cotizaciones
        </button>
        <nav aria-label="Ruta de navegación">
          <ol className="breadcrumb-list">
            <li>
              <button type="button" className="breadcrumb-link" onClick={onBack}>
                Módulo 2 · Cotizaciones
              </button>
            </li>
            <li aria-current="page" className="breadcrumb-current mono">
              {cotizacion.codigoCotizacion}
            </li>
          </ol>
        </nav>
      </div>

      {isLocked ? (
        <div className="alert alert--success" role="status">
          Acuerdo comercial aprobado el{' '}
          <strong>
            {formatDateDisplay(cotizacion.fechaAprobacion ?? cotizacion.fechaEmision)}
          </strong>
          . Esta cotización está protegida contra ediciones y lista para respaldar la ejecución
          operativa y valorizaciones. Si requiere cambios, use <strong>Duplicar</strong>.
        </div>
      ) : null}

      {cotizacion.vigenciaVencida ? (
        <div className="alert alert--warning" role="status">
          Atención: la fecha de vigencia ({formatDateDisplay(cotizacion.fechaVigencia)}) ya fue
          superada. Puede actualizar la vigencia o marcar la cotización como vencida.
        </div>
      ) : null}

      {cotizacion.estado === 'RECHAZADA' && cotizacion.motivoRechazo ? (
        <div className="alert alert--error" role="status">
          <strong>Motivo de rechazo:</strong> {cotizacion.motivoRechazo}
        </div>
      ) : null}

      <section className="panel" aria-label="Detalle de cotización">
        <header className="detail-header">
          <div className="detail-title-group">
            <div className="detail-badges">
              <span className="prefix-badge prefix-badge--lg mono">
                {cotizacion.cliente.codigoPrefijo}
              </span>
              <span className={`estado-cot estado-cot--${cotizacion.estado}`}>
                {ESTADO_COTIZACION_LABELS[cotizacion.estado]}
              </span>
              <span className={`modalidad-badge modalidad-badge--${cotizacion.modalidadServicio}`}>
                {MODALIDAD_SERVICIO_LABELS[cotizacion.modalidadServicio]}
              </span>
              {cotizacion.modalidadOperativa ? (
                <span className="scope-badge">
                  {MODALIDAD_OPERATIVA_LABELS[cotizacion.modalidadOperativa]}
                </span>
              ) : null}
              <span className={`moneda-badge moneda-badge--${cotizacion.moneda}`}>
                {cotizacion.moneda}
              </span>
              {cotizacion.incluyeIgv ? (
                <span className="scope-badge">Tarifas inc. IGV</span>
              ) : null}
              <span className="canal-badge">
                {CANAL_ORIGEN_COTIZACION_LABELS[cotizacion.canalOrigen]}
              </span>
            </div>

            <h1 className="mono">{cotizacion.codigoCotizacion}</h1>

            <p className="detail-meta">
              <span>
                Cliente:{' '}
                {onOpenCliente ? (
                  <button
                    type="button"
                    className="breadcrumb-link"
                    onClick={() => onOpenCliente(cotizacion.idCliente)}
                  >
                    {cotizacion.cliente.razonSocial}
                  </button>
                ) : (
                  <strong>{cotizacion.cliente.razonSocial}</strong>
                )}{' '}
                ({cotizacion.cliente.rucDni})
              </span>
              {cotizacion.operacion ? (
                <>
                  <span>·</span>
                  <span>
                    Sede: <strong>{cotizacion.operacion.nombreOperacion}</strong> (
                    {cotizacion.operacion.ciudadSede})
                  </span>
                </>
              ) : null}
            </p>

            {cotizacion.periodoServicio ? (
              <p className="detail-address">
                <strong>Período / Alcance:</strong> {cotizacion.periodoServicio}
              </p>
            ) : null}

            <div className="detail-subcards">
              <div className="detail-mini-box">
                <span className="detail-mini-label">Atención / Contacto</span>
                <strong>
                  {cotizacion.atencionNombre ?? cotizacion.contacto?.nombre ?? 'No especificado'}
                </strong>
                {cotizacion.contacto?.email || cotizacion.contacto?.telefono ? (
                  <span className="text-muted">
                    {[cotizacion.contacto.telefono, cotizacion.contacto.email]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                ) : null}
              </div>

              <div className="detail-mini-box">
                <span className="detail-mini-label">Fechas clave</span>
                <span>
                  Emisión:{' '}
                  <strong className="mono">{formatDateDisplay(cotizacion.fechaEmision)}</strong>
                </span>
                <span>
                  Vigencia:{' '}
                  <strong className={`mono ${cotizacion.vigenciaVencida ? 'text-warn' : ''}`}>
                    {cotizacion.fechaVigencia
                      ? formatDateDisplay(cotizacion.fechaVigencia)
                      : 'Sin límite'}
                  </strong>
                </span>
                {cotizacion.fechaAprobacion ? (
                  <span>
                    Aprobación:{' '}
                    <strong className="mono">
                      {formatDateDisplay(cotizacion.fechaAprobacion)}
                    </strong>
                  </span>
                ) : null}
              </div>

              <div className="detail-mini-box">
                <span className="detail-mini-label">Condiciones y crédito</span>
                <strong>
                  {cotizacion.diasCredito !== null
                    ? cotizacion.diasCredito === 0
                      ? 'Contado / Contra conformidad'
                      : `Crédito ${cotizacion.diasCredito} días`
                    : 'Crédito por definir'}
                </strong>
                {cotizacion.operacion ? (
                  <div className="req-list" style={{ marginTop: '0.2rem' }}>
                    {cotizacion.operacion.requiereOc ? <span className="req-badge">OC</span> : null}
                    {cotizacion.operacion.requiereHes ? (
                      <span className="req-badge">HES</span>
                    ) : null}
                    {cotizacion.operacion.requiereOs ? <span className="req-badge">OS</span> : null}
                    {cotizacion.operacion.requiereFirmaVal ? (
                      <span className="req-badge">Firma</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="detail-actions">
            {transicionesDisponibles.map((nextEstado) => {
              const meta = TRANSITION_BUTTON_META[nextEstado];
              const requiresItems = nextEstado === 'ENVIADA' || nextEstado === 'APROBADA';
              return (
                <button
                  key={nextEstado}
                  type="button"
                  className={`btn btn--${meta.variant} btn--sm`}
                  disabled={loading || (requiresItems && cotizacion.items.length === 0)}
                  title={
                    requiresItems && cotizacion.items.length === 0
                      ? 'Agregue al menos un ítem antes de enviar o aprobar'
                      : undefined
                  }
                  onClick={() => onRequestEstadoChange(nextEstado)}
                >
                  {meta.label}
                </button>
              );
            })}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onOpenPreview}
              disabled={loading}
            >
              Vista Previa
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onDuplicateCotizacion}
              disabled={loading}
            >
              Duplicar
            </button>
            {!isLocked ? (
              <>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={onEditHeader}
                  disabled={loading}
                >
                  Editar cabecera
                </button>
                <button
                  type="button"
                  className="btn btn--danger-outline btn--sm"
                  onClick={onDeleteCotizacion}
                  disabled={loading}
                >
                  Eliminar
                </button>
              </>
            ) : null}
          </div>
        </header>

        <div className="tabpanel-inner">
          <div className="subpanel-bar">
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
                Detalle de ítems y tarifas pactadas ({cotizacion.items.length})
              </h2>
              <p className="panel-subtitle">
                {esFlota ? 'Unidades' : 'Ítems'}, tarifas comerciales ({cotizacion.moneda}{' '}
                {cotizacion.incluyeIgv ? 'inc. IGV' : 'sin IGV'}) y costo interno de proveedor.
                {cotizacion.totalItemsOpcionales > 0
                  ? ` Incluye ${cotizacion.totalItemsOpcionales} ${cotizacion.totalItemsOpcionales === 1 ? 'ítem alternativo' : 'ítems alternativos'} que no suman al total.`
                  : ''}
              </p>
            </div>
            {!isLocked ? (
              <button type="button" className="btn btn--primary btn--sm" onClick={onCreateItem}>
                + Agregar ítem
              </button>
            ) : null}
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby={itemsCaptionId}
            className="table-wrapper"
          >
            <table className="data-table data-table--cotizacion-items">
              <caption id={itemsCaptionId} className="visually-hidden">
                Ítems de la cotización {cotizacion.codigoCotizacion}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Ítem / Descripción</th>
                  <th scope="col">Cant. y cobro</th>
                  <th scope="col">{esFlota ? 'Tarifa y KM' : 'Tarifa unitaria'}</th>
                  <th scope="col">Proveedor interno</th>
                  <th scope="col">
                    {cotizacion.incluyeIgv ? 'Importe inc. IGV' : 'Subtotal'} ({cotizacion.moneda})
                  </th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {cotizacion.items.length === 0 ? (
                  <tr className="empty-row">
                    <td colSpan={6} className="empty-cell">
                      Aún no hay ítems en esta cotización. Agregue el primer ítem (puede
                      autocompletar desde los tarifarios vigentes).
                    </td>
                  </tr>
                ) : (
                  cotizacion.items.map((item) => {
                    const metaParts = [
                      item.tipoUnidad,
                      item.rutaOSede,
                      item.tarifaServicio ? `Ref. ${item.tarifaServicio.codigo}` : null,
                      item.tarifaCorrectivo ? `Ref. ${item.tarifaCorrectivo.codigo}` : null,
                    ].filter(Boolean);
                    const esPuntual =
                      item.unidadCobro === 'SERVICIO' || item.unidadCobro === 'UNIDAD';
                    const periodosNum = Number(item.cantidadPeriodos);

                    return (
                      <tr
                        key={item.idCotizacionItem}
                        className={item.esOpcional ? 'cotizacion-item--opcional' : undefined}
                      >
                        <th scope="row">
                          <div className="client-name-block">
                            <strong>{item.descripcion}</strong>
                            {item.esOpcional ? (
                              <span className="item-opcional-badge">
                                Opción alternativa (no suma al total)
                              </span>
                            ) : null}
                            {metaParts.length > 0 ? <small>{metaParts.join(' · ')}</small> : null}
                          </div>
                        </th>
                        <td>
                          <div className="contact-lines">
                            <strong>
                              {item.cantidadUnidades}{' '}
                              {esPuntual
                                ? item.cantidadUnidades === 1
                                  ? 'ítem'
                                  : 'ítems'
                                : item.cantidadUnidades === 1
                                  ? 'unidad'
                                  : 'unidades'}
                            </strong>
                            <span className="cell-sub">
                              {esPuntual && periodosNum === 1
                                ? UNIDAD_COBRO_TARIFA_LABELS[item.unidadCobro]
                                : `${periodosNum} × ${UNIDAD_COBRO_TARIFA_LABELS[item.unidadCobro]}`}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="contact-lines">
                            <strong className="mono">
                              {formatMoney(cotizacion.moneda, item.tarifaPactada)}
                            </strong>
                            {esFlota ||
                            item.kmLibreIncluido !== null ||
                            item.tarifaKmExcedente !== null ? (
                              <span className="cell-sub">
                                {item.kmLibreIncluido !== null
                                  ? `${intFmt.format(item.kmLibreIncluido)} km libres`
                                  : 'KM sin límite'}
                                {item.tarifaKmExcedente !== null
                                  ? ` · Exc. ${cotizacion.moneda} ${Number(item.tarifaKmExcedente).toFixed(2)}/km`
                                  : ''}
                              </span>
                            ) : (
                              <span className="cell-sub">
                                {UNIDAD_COBRO_TARIFA_LABELS[item.unidadCobro]}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="contact-lines">
                            {item.proveedorAsignado ? (
                              onOpenProveedor ? (
                                <button
                                  type="button"
                                  className="breadcrumb-link"
                                  style={{ textAlign: 'left' }}
                                  onClick={() =>
                                    onOpenProveedor(item.proveedorAsignado!.idProveedor)
                                  }
                                >
                                  {item.proveedorAsignado.nomProveedor}
                                </button>
                              ) : (
                                <strong>{item.proveedorAsignado.nomProveedor}</strong>
                              )
                            ) : (
                              <span className="text-muted">
                                {esFlota ? 'Flota propia / Por definir' : 'Interno / Por definir'}
                              </span>
                            )}
                            {item.tarifaProveedorPactada !== null ? (
                              <span className="cell-sub mono">
                                Costo: {formatMoney(cotizacion.moneda, item.tarifaProveedorPactada)}
                                {item.margenLinea !== null
                                  ? ` · Margen ${formatMoney(cotizacion.moneda, item.margenLinea)}`
                                  : ''}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <div className="contact-lines">
                            <strong className="mono">
                              {formatMoney(cotizacion.moneda, item.subtotalLinea)}
                            </strong>
                            {item.esOpcional ? (
                              <span className="cell-sub">Referencial</span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          {isLocked ? (
                            <span className="text-muted">Bloqueado</span>
                          ) : (
                            <div className="row-actions">
                              <button
                                type="button"
                                className="btn btn--ghost btn--xs"
                                onClick={() => onEditItem(item)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="btn btn--danger-text btn--xs"
                                onClick={() => onDeleteItem(item)}
                              >
                                Quitar
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="cotizacion-summary-grid">
            <div className="internal-margin-box">
              <span className="detail-mini-label">Análisis comercial interno (no visible al cliente)</span>
              {cotizacion.resumenInterno.itemsConProveedor > 0 ? (
                <dl className="summary-dl">
                  <div>
                    <dt>Costo proveedor estimado</dt>
                    <dd className="mono">
                      {formatMoney(
                        cotizacion.moneda,
                        cotizacion.resumenInterno.costoProveedorEstimado,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Margen bruto estimado (sin IGV)</dt>
                    <dd
                      className={`mono ${Number(cotizacion.resumenInterno.margenBrutoEstimado) < 0 ? 'text-danger' : ''}`}
                    >
                      {formatMoney(cotizacion.moneda, cotizacion.resumenInterno.margenBrutoEstimado)}
                      {cotizacion.resumenInterno.margenPorcentaje !== null
                        ? ` (${cotizacion.resumenInterno.margenPorcentaje}%)`
                        : ''}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-muted" style={{ margin: '0.25rem 0 0' }}>
                  Registre tarifa de proveedor en los ítems tercerizados para visualizar el margen
                  estimado.
                </p>
              )}

              {cotizacion.condicionesPago || cotizacion.observaciones ? (
                <div className="notes-block">
                  {cotizacion.condicionesPago ? (
                    <p>
                      <strong>Condiciones de pago:</strong> {cotizacion.condicionesPago}
                    </p>
                  ) : null}
                  {cotizacion.observaciones ? (
                    <p>
                      <strong>Observaciones internas:</strong> {cotizacion.observaciones}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="totals-summary">
              <span className="detail-mini-label">Totales económicos ({cotizacion.moneda})</span>
              <dl className="summary-dl">
                <div>
                  <dt>Subtotal (sin IGV)</dt>
                  <dd className="mono">
                    {formatMoney(cotizacion.moneda, cotizacion.subtotalEstimado)}
                  </dd>
                </div>
                <div>
                  <dt>IGV (18%)</dt>
                  <dd className="mono">{formatMoney(cotizacion.moneda, cotizacion.igvEstimado)}</dd>
                </div>
                <div className="summary-dl-total">
                  <dt>Total estimado (inc. IGV)</dt>
                  <dd className="mono">
                    {formatMoney(cotizacion.moneda, cotizacion.totalEstimado)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
