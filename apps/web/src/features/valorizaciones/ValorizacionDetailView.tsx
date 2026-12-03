import {
  ESTADO_VALORIZACION_LABELS,
  TIPO_CONCEPTO_VALORIZACION_LABELS,
  TIPO_VALORIZACION_LABELS,
  TRANSICIONES_ESTADO_VALORIZACION,
  type EstadoValorizacion,
  type Moneda,
  type ValorizacionDetalleDto,
  type ValorizacionItemDto,
} from '@actio/shared';
import { useEffect, useId, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  DocumentCompanyBankAccounts,
  DocumentCompanyFooter,
  DocumentCompanyHeader,
  type DocumentHeaderMetaItem,
} from '../../components/DocumentCompanyHeader';
import { formatDateDisplay } from '../../lib/dates';
import {
  toDocumentCompanyData,
  useEmpresaConfig,
  type DocumentCompanyPreviewData,
} from '../../lib/useEmpresaConfig';

interface ValorizacionDetailViewProps {
  valorizacion: ValorizacionDetalleDto;
  loading: boolean;
  onBack: () => void;
  onEditCabecera: () => void;
  onEditCondiciones: () => void;
  onEditSeguimiento: () => void;
  onDeleteValorizacion: () => void;
  onDuplicateValorizacion: () => void;
  onRequestEstadoChange: (nextEstado: EstadoValorizacion) => void;
  onCreateItem: () => void;
  onImportExcel?: () => void;
  onEditItem: (item: ValorizacionItemDto) => void;
  onDeleteItem: (item: ValorizacionItemDto) => void;
  onOpenCliente?: (idCliente: string) => void;
  onOpenCotizacion?: (idCotizacion: string) => void;
}

const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatMoney(moneda: Moneda, value: string | number): string {
  const num = typeof value === 'string' ? Number(value) : value;
  return `${moneda} ${moneyFmt.format(Number.isFinite(num) ? num : 0)}`;
}

function formatQty(value: string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return value;
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

function formatItemFechas(item: ValorizacionItemDto): string {
  if (!item.fechaInicio && !item.fechaFin) return '—';
  if (item.fechaInicio && item.fechaFin && item.fechaInicio !== item.fechaFin) {
    return `${formatDateDisplay(item.fechaInicio)} al ${formatDateDisplay(item.fechaFin)}`;
  }
  return formatDateDisplay(item.fechaInicio ?? item.fechaFin);
}

const TRANSITION_BUTTON_META: Record<
  EstadoValorizacion,
  { label: string; variant: 'primary' | 'secondary' | 'danger-outline' }
> = {
  ENV: { label: 'Marcar enviada', variant: 'primary' },
  APROB: { label: 'Aprobar valorización', variant: 'primary' },
  LISTA: { label: 'Lista para Facturar', variant: 'primary' },
  OBS: { label: 'Registrar observación', variant: 'secondary' },
  POSP: { label: 'Posponer', variant: 'danger-outline' },
  BORR: { label: 'Reabrir borrador', variant: 'secondary' },
};

interface ValorizacionDocumentSheetProps {
  valorizacion: ValorizacionDetalleDto;
  companyData: DocumentCompanyPreviewData | null;
  docMeta: DocumentHeaderMetaItem[];
  interactive: boolean;
  canEditContent: boolean;
  tableCaptionId?: string;
  onEditCabecera?: () => void;
  onEditCondiciones?: () => void;
  onCreateItem?: () => void;
  onImportExcel?: () => void;
  onEditItem?: (item: ValorizacionItemDto) => void;
  onDeleteItem?: (item: ValorizacionItemDto) => void;
  onOpenCliente?: (idCliente: string) => void;
}

function ValorizacionDocumentSheet({
  valorizacion,
  companyData,
  docMeta,
  interactive,
  canEditContent,
  tableCaptionId,
  onEditCabecera,
  onEditCondiciones,
  onCreateItem,
  onImportExcel,
  onEditItem,
  onDeleteItem,
  onOpenCliente,
}: ValorizacionDocumentSheetProps) {
  const showEditControls = interactive && canEditContent;
  const tieneAdicionales = valorizacion.items.some(
    (it) => Number(it.adicional) > 0 || Boolean(it.descripcionAdicional),
  );
  const showAdicionalCol = interactive || tieneAdicionales;

  const condicionesLines = useMemo(() => {
    if (!valorizacion.condiciones) return [];
    return valorizacion.condiciones
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
  }, [valorizacion.condiciones]);

  return (
    <article
      className={`cotizacion-print-sheet ${interactive ? 'cotizacion-print-sheet--workspace' : ''}`}
      aria-label="Documento formal de valorización"
    >
      {showEditControls && onEditCabecera ? (
        <div className="sheet-top-actions no-print">
          <button type="button" className="btn btn--soft btn--sm" onClick={onEditCabecera}>
            Editar cabecera
          </button>
        </div>
      ) : null}

      <DocumentCompanyHeader
        company={companyData}
        docTitle="VALORIZACIÓN"
        docCode={valorizacion.codigoValorizacion}
        docMeta={docMeta}
      />

      <p className="val-greeting">
        Estimado <strong>{valorizacion.cliente.razonSocial}</strong>, adjuntamos el cuadro de
        valorización de servicio correspondiente al periodo indicado para su revisión y conformidad.
      </p>

      <section className="print-client-block" aria-label="Datos del cliente y periodo">
        <div className="print-client-header">
          <div className="print-client-primary">
            <span className="print-label">Cliente</span>
            {interactive && onOpenCliente ? (
              <button
                type="button"
                className="print-client-name print-client-name--link"
                onClick={() => onOpenCliente(valorizacion.idCliente)}
              >
                {valorizacion.cliente.razonSocial}
              </button>
            ) : (
              <strong className="print-client-name">{valorizacion.cliente.razonSocial}</strong>
            )}
          </div>
          <div className="print-client-doc">
            <span className="print-label">RUC / DNI</span>
            <strong className="mono">{valorizacion.cliente.rucDni}</strong>
          </div>
        </div>

        <dl className="print-meta-grid">
          <div>
            <dt>Operación / Sede</dt>
            <dd>
              {valorizacion.operacion
                ? `${valorizacion.operacion.nombreOperacion} (${valorizacion.operacion.ciudadSede})`
                : 'General / Servicio Spot'}
            </dd>
          </div>
          <div>
            <dt>Periodo de servicio</dt>
            <dd className="mono">
              {formatDateDisplay(valorizacion.periodoInicio)} al{' '}
              {formatDateDisplay(valorizacion.periodoFin)}
            </dd>
          </div>
          <div>
            <dt>Tipo de valorización</dt>
            <dd>{TIPO_VALORIZACION_LABELS[valorizacion.tipoValorizacion]}</dd>
          </div>
          <div>
            <dt>Moneda</dt>
            <dd className="mono">
              {valorizacion.moneda === 'USD' ? 'USD (Dólares)' : 'PEN (Soles)'}
            </dd>
          </div>
          {valorizacion.cotizacion ? (
            <div>
              <dt>Cotización de referencia</dt>
              <dd className="mono">{valorizacion.cotizacion.codigoCotizacion}</dd>
            </div>
          ) : null}
          {valorizacion.numOc ? (
            <div>
              <dt>N.° OC</dt>
              <dd className="mono">{valorizacion.numOc}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="print-items-section" aria-label="Detalle de valorización">
        <div className="print-section-head">
          <h2 className="print-section-title">VALORIZACIÓN DE SERVICIO</h2>
          {showEditControls && (onCreateItem || onImportExcel) ? (
            <div className="val-section-actions no-print">
              {onImportExcel ? (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={onImportExcel}
                >
                  Cargar Excel
                </button>
              ) : null}
              {onCreateItem ? (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={onCreateItem}
                >
                  + Agregar ítem
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="print-table-wrapper">
          <table className="print-table">
            <caption id={tableCaptionId} className="visually-hidden">
              Detalle de ítems de la valorización {valorizacion.codigoValorizacion}
            </caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Unidad</th>
                <th scope="col">Fecha(s)</th>
                <th scope="col">Servicio / Concepto</th>
                <th scope="col" className="num">
                  Cant.
                </th>
                <th scope="col" className="num">
                  Tarifa Unit.
                </th>
                {showAdicionalCol ? (
                  <th scope="col" className="num">
                    Adicional
                  </th>
                ) : null}
                <th scope="col" className="num">
                  Total ({valorizacion.moneda})
                </th>
                {showEditControls ? (
                  <th scope="col" className="no-print">
                    Acciones
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {valorizacion.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={6 + (showAdicionalCol ? 1 : 0) + (showEditControls ? 1 : 0)}
                    className="empty-cell"
                  >
                    {interactive
                      ? 'Esta valorización aún no tiene ítems. Use "+ Agregar ítem" para cargar días de servicio, excesos de KM, adicionales o unidades retén.'
                      : 'Sin ítems registrados.'}
                  </td>
                </tr>
              ) : (
                valorizacion.items.map((item, idx) => (
                  <tr
                    key={item.idValorizacionItem}
                    className={!item.esCobrado ? 'val-row--sincobro' : undefined}
                  >
                    <td className="mono" data-label="#">
                      {idx + 1}
                    </td>
                    <td data-label="Unidad">
                      {item.unidad ? (
                        <div>
                          <strong className="mono">{item.unidad.placa}</strong>
                          <div className="print-item-meta">
                            {item.unidad.marca} {item.unidad.modelo}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="mono" data-label="Fecha(s)">
                      {formatItemFechas(item)}
                    </td>
                    <td data-label="Servicio / Concepto">
                      <div>
                        <strong>{item.descripcion}</strong>
                        <div className="print-item-meta">
                          {TIPO_CONCEPTO_VALORIZACION_LABELS[item.tipoConcepto]}
                          {item.observaciones ? ` · ${item.observaciones}` : ''}
                        </div>
                        {!item.esCobrado ? (
                          <span className="val-sincobro-badge">Sin cobro (asumido por ACTIO)</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="num mono" data-label="Cant.">
                      {formatQty(item.cantidad)}
                    </td>
                    <td className="num mono" data-label="Tarifa Unit.">
                      {formatMoney(valorizacion.moneda, item.precioUnit)}
                    </td>
                    {showAdicionalCol ? (
                      <td className="num" data-label="Adicional">
                        {Number(item.adicional) > 0 || item.descripcionAdicional ? (
                          <div>
                            <span className="mono">
                              {formatMoney(valorizacion.moneda, item.adicional)}
                            </span>
                            {item.descripcionAdicional ? (
                              <div className="print-item-meta">{item.descripcionAdicional}</div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    ) : null}
                    <td className="num mono" data-label={`Total (${valorizacion.moneda})`}>
                      <strong>
                        {item.esCobrado
                          ? formatMoney(valorizacion.moneda, item.totalLinea)
                          : formatMoney(valorizacion.moneda, 0)}
                      </strong>
                    </td>
                    {showEditControls ? (
                      <td className="print-col-actions no-print" data-label="Acciones">
                        <div className="row-actions">
                          {onEditItem ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => onEditItem(item)}
                            >
                              Editar
                            </button>
                          ) : null}
                          {onDeleteItem ? (
                            <button
                              type="button"
                              className="btn btn--danger-text btn--xs"
                              onClick={() => onDeleteItem(item)}
                            >
                              Quitar
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="print-totals">
          <div>
            <span>Subtotal (sin IGV):</span>
            <strong className="mono">{formatMoney(valorizacion.moneda, valorizacion.subtotal)}</strong>
          </div>
          <div>
            <span>IGV (18%):</span>
            <strong className="mono">{formatMoney(valorizacion.moneda, valorizacion.igv)}</strong>
          </div>
          <div className="print-totals-grand">
            <span>Total con IGV:</span>
            <strong className="mono">{formatMoney(valorizacion.moneda, valorizacion.total)}</strong>
          </div>
        </div>
      </section>

      {condicionesLines.length > 0 || showEditControls ? (
        <section className="print-conditions" aria-label="Condiciones de valorización">
          <div className="print-section-head">
            <h3 className="print-section-title">CONDICIONES</h3>
            {showEditControls && onEditCondiciones ? (
              <button
                type="button"
                className="btn btn--soft btn--sm no-print"
                onClick={onEditCondiciones}
              >
                Editar condiciones
              </button>
            ) : null}
          </div>
          {condicionesLines.length > 0 ? (
            <div className="print-conditions-body">
              {condicionesLines.map((line, i) => (
                <p key={`${i}-${line.slice(0, 16)}`}>{line}</p>
              ))}
            </div>
          ) : (
            <p className="text-muted">Sin condiciones especificadas.</p>
          )}
        </section>
      ) : null}

      <DocumentCompanyBankAccounts company={companyData} />
      <DocumentCompanyFooter
        company={companyData}
        fallbackSubtitle="Administración y Valorizaciones — Documento emitido desde Actio Cloud"
      />
    </article>
  );
}

export function ValorizacionDetailView({
  valorizacion,
  loading,
  onBack,
  onEditCabecera,
  onEditCondiciones,
  onEditSeguimiento,
  onDeleteValorizacion,
  onDuplicateValorizacion,
  onRequestEstadoChange,
  onCreateItem,
  onImportExcel,
  onEditItem,
  onDeleteItem,
  onOpenCliente,
  onOpenCotizacion,
}: ValorizacionDetailViewProps) {
  const { empresa } = useEmpresaConfig(true);
  const companyData = useMemo(() => (empresa ? toDocumentCompanyData(empresa) : null), [empresa]);
  const itemsCaptionId = useId();

  const canEditContent = valorizacion.estado === 'BORR' || valorizacion.estado === 'OBS';
  const isLocked = valorizacion.estado === 'LISTA';
  const canDelete = valorizacion.estado !== 'LISTA' && valorizacion.estado !== 'APROB';
  const transiciones = TRANSICIONES_ESTADO_VALORIZACION[valorizacion.estado];

  const docMeta = useMemo<DocumentHeaderMetaItem[]>(() => {
    const meta: DocumentHeaderMetaItem[] = [
      { label: 'Fecha', value: formatDateDisplay(valorizacion.fechaEmision), mono: true },
      { label: 'Moneda', value: valorizacion.moneda, mono: true },
    ];
    if (valorizacion.cotizacion) {
      meta.push({
        label: 'Cotización',
        value: valorizacion.cotizacion.codigoCotizacion,
        mono: true,
      });
    }
    return meta;
  }, [valorizacion.fechaEmision, valorizacion.moneda, valorizacion.cotizacion]);

  useEffect(() => {
    const prev = document.title;
    document.title = `Valorización ${valorizacion.codigoValorizacion} - ${valorizacion.cliente.razonSocial}`;
    return () => {
      document.title = prev;
    };
  }, [valorizacion.codigoValorizacion, valorizacion.cliente.razonSocial]);

  const docItems = [
    {
      label: 'Orden de Compra (OC)',
      value: valorizacion.numOc,
      required: Boolean(valorizacion.operacion?.requiereOc),
    },
    {
      label: 'Hoja de Entrada (HES)',
      value: valorizacion.numHes,
      required: Boolean(valorizacion.operacion?.requiereHes),
    },
    {
      label: 'Orden de Servicio (OS)',
      value: valorizacion.numOs,
      required: Boolean(valorizacion.operacion?.requiereOs),
    },
    {
      label: 'Firma / Conformidad',
      value: valorizacion.firma,
      required: Boolean(valorizacion.operacion?.requiereFirmaVal),
    },
  ];

  return (
    <>
      <div className="detail-page quote-workspace">
        <div className="quote-workspace-bar no-print">
          <div className="quote-workspace-bar__left">
            <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
              ← Volver a Valorizaciones
            </button>
            <span className={`estado-val estado-val--${valorizacion.estado}`}>
              {ESTADO_VALORIZACION_LABELS[valorizacion.estado]}
            </span>
          </div>

          <div className="quote-workspace-bar__actions">
            {transiciones.map((nextEstado) => {
              const meta = TRANSITION_BUTTON_META[nextEstado];
              const requiresItems =
                nextEstado === 'ENV' || nextEstado === 'APROB' || nextEstado === 'LISTA';
              return (
                <button
                  key={nextEstado}
                  type="button"
                  className={`btn btn--${meta.variant} btn--sm`}
                  disabled={loading || (requiresItems && valorizacion.items.length === 0)}
                  title={
                    requiresItems && valorizacion.items.length === 0
                      ? 'Agregue al menos un ítem antes de cambiar a este estado'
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
              onClick={() => window.print()}
              disabled={loading}
            >
              Imprimir / Guardar PDF
            </button>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onDuplicateValorizacion}
              disabled={loading}
            >
              Duplicar
            </button>

            {canDelete ? (
              <button
                type="button"
                className="btn btn--danger-outline btn--sm"
                onClick={onDeleteValorizacion}
                disabled={loading}
              >
                Eliminar
              </button>
            ) : null}
          </div>
        </div>

        {isLocked ? (
          <div className="alert alert--success no-print" role="status">
            Valorización <strong>Lista para Facturar</strong>. Todos los requisitos están completos
            y el documento queda protegido para entrega a Contabilidad. Si requiere una nueva
            versión, use <strong>Duplicar</strong>.
          </div>
        ) : null}

        {valorizacion.estado === 'OBS' && valorizacion.motivoObservacion ? (
          <div className="alert alert--warning no-print" role="status">
            <strong>Observación del cliente:</strong>{' '}
            <span className="multiline-text">{valorizacion.motivoObservacion}</span> — Ajuste los
            ítems o cabecera y luego haga clic en <strong>Marcar enviada</strong>.
          </div>
        ) : null}

        {valorizacion.estado === 'POSP' && valorizacion.motivoObservacion ? (
          <div className="alert alert--error no-print" role="status">
            <strong>Motivo de postergación:</strong>{' '}
            <span className="multiline-text">{valorizacion.motivoObservacion}</span>
          </div>
        ) : null}

        {valorizacion.requisitosPendientes.length > 0 &&
        (valorizacion.estado === 'ENV' || valorizacion.estado === 'APROB') ? (
          <div className="alert alert--warning no-print" role="status">
            Requisitos pendientes de esta sede antes de pasar a Lista para Facturar:{' '}
            <strong>{valorizacion.requisitosPendientes.join(', ')}</strong>. Puede registrarlos en
            el panel inferior o al marcar <strong>Lista para Facturar</strong>.
          </div>
        ) : null}

        <ValorizacionDocumentSheet
          valorizacion={valorizacion}
          companyData={companyData}
          docMeta={docMeta}
          interactive
          canEditContent={canEditContent}
          tableCaptionId={itemsCaptionId}
          onEditCabecera={onEditCabecera}
          onEditCondiciones={onEditCondiciones}
          onCreateItem={onCreateItem}
          onImportExcel={onImportExcel}
          onEditItem={onEditItem}
          onDeleteItem={onDeleteItem}
          onOpenCliente={onOpenCliente}
        />

        <section
          className="quote-internal-panel no-print"
          aria-label="Respaldo documental y seguimiento interno"
        >
          <header className="quote-internal-panel__head">
            <div>
              <h2>Respaldo documental y seguimiento interno</h2>
              <p className="panel-subtitle">
                Registre OC, HES, OS, conformidad y notas internas de Administración. Las notas no
                aparecen en el PDF del cliente.
              </p>
            </div>
            <div className="quote-internal-panel__actions">
              <span className="quote-internal-pill">Control interno</span>
              {!isLocked ? (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={onEditSeguimiento}
                  disabled={loading}
                >
                  Editar OC / respaldo
                </button>
              ) : null}
            </div>
          </header>

          <div className="quote-internal-grid">
            <div className="quote-internal-card">
              <span className="detail-mini-label">Requisitos de aprobación y facturación</span>
              <div className="val-docs-grid">
                {docItems.map((doc) => {
                  const hasVal = Boolean(doc.value?.trim());
                  return (
                    <div key={doc.label} className="val-doc-chip">
                      <div className="val-doc-chip__head">
                        <span>{doc.label}</span>
                        {doc.required ? (
                          <span
                            className={`val-req-pill ${
                              hasVal ? 'val-req-pill--ok' : 'val-req-pill--pending'
                            }`}
                          >
                            {hasVal ? 'OK' : 'Falta'}
                          </span>
                        ) : null}
                      </div>
                      <span className={`val-doc-chip__val ${hasVal ? 'mono' : 'text-muted'}`}>
                        {hasVal ? doc.value : 'Sin registrar'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="quote-internal-card">
              <span className="detail-mini-label">Trazabilidad y observaciones internas</span>
              <dl className="quote-internal-meta">
                {valorizacion.cotizacion ? (
                  <div>
                    <dt>Cotización vinculada</dt>
                    <dd>
                      {onOpenCotizacion ? (
                        <button
                          type="button"
                          className="breadcrumb-link mono"
                          onClick={() => onOpenCotizacion(valorizacion.cotizacion!.idCotizacion)}
                        >
                          {valorizacion.cotizacion.codigoCotizacion}
                        </button>
                      ) : (
                        <span className="mono">{valorizacion.cotizacion.codigoCotizacion}</span>
                      )}
                    </dd>
                  </div>
                ) : null}
                {valorizacion.operacion?.diaCorteMensual ? (
                  <div>
                    <dt>Día de corte mensual</dt>
                    <dd>Día {valorizacion.operacion.diaCorteMensual} de cada mes</dd>
                  </div>
                ) : null}
                {valorizacion.totalItemsSinCobro > 0 ? (
                  <div>
                    <dt>Unidades retén / sin cobro</dt>
                    <dd>{valorizacion.totalItemsSinCobro} línea(s) registradas con total 0.00</dd>
                  </div>
                ) : null}
              </dl>

              <div className="notes-block">
                <div className="notes-item">
                  <strong>Observaciones internas:</strong>
                  {valorizacion.observaciones ? (
                    <p className="multiline-text">{valorizacion.observaciones}</p>
                  ) : (
                    <p className="text-muted">Sin observaciones internas registradas.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {createPortal(
        <div className="print-portal-root" aria-hidden="true">
          <ValorizacionDocumentSheet
            valorizacion={valorizacion}
            companyData={companyData}
            docMeta={docMeta}
            interactive={false}
            canEditContent={false}
          />
        </div>,
        document.body,
      )}
    </>
  );
}
