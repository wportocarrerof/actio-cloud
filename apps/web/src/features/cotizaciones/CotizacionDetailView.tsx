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

interface CotizacionDetailViewProps {
  cotizacion: CotizacionDetalleDto;
  loading: boolean;
  onBack: () => void;
  onEditCabecera: () => void;
  onEditCondiciones: () => void;
  onEditInterno: () => void;
  onDeleteCotizacion: () => void;
  onDuplicateCotizacion: () => void;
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

const DEFAULT_CONDICIONES_GENERALES =
  'Incluye monitoreo GPS, SOAT vigente, póliza de seguro y mantenimiento preventivo cada 5,000 km. No incluye correctivos, siniestros ni desgastes prematuros imputables a la operación.';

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

type CondicionBlock =
  | { kind: 'heading'; text: string; sectionNumber: number | null }
  | { kind: 'paragraph'; lines: string[] }
  | { kind: 'list'; items: string[] };

const NUMBERED_HEADING_RE = /^(\d+)\s*[.-]+\s*[A-ZÁÉÍÓÚÑ0-9].*/;
const BULLET_LINE_RE = /^[•\-–*]\s+(.+)$/;
const DUPLICATE_SECTION_2_RE = /^2\s*[.-]+\s*FORMA\s+DE\s+PAGO/i;

function matchHeadingLine(line: string): { isHeading: boolean; sectionNumber: number | null } {
  const match = NUMBERED_HEADING_RE.exec(line);
  if (!match) return { isHeading: false, sectionNumber: null };
  const isHeading = line.endsWith(':') || line === line.toUpperCase();
  if (!isHeading) return { isHeading: false, sectionNumber: null };
  const num = Number.parseInt(match[1] ?? '', 10);
  return { isHeading: true, sectionNumber: Number.isFinite(num) ? num : null };
}

function parseCondicionesBlocks(rawText: string): {
  blocks: CondicionBlock[];
  maxSectionNumber: number;
} {
  const normalized = rawText.replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');
  const blocks: CondicionBlock[] = [];
  let maxSectionNumber = 2;

  let currentParagraph: string[] | null = null;
  let currentList: string[] | null = null;

  const flushParagraph = () => {
    if (currentParagraph && currentParagraph.length > 0) {
      blocks.push({ kind: 'paragraph', lines: currentParagraph });
    }
    currentParagraph = null;
  };

  const flushList = () => {
    if (currentList && currentList.length > 0) {
      blocks.push({ kind: 'list', items: currentList });
    }
    currentList = null;
  };

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = matchHeadingLine(line);
    if (heading.isHeading) {
      flushParagraph();
      flushList();
      if (heading.sectionNumber !== null && heading.sectionNumber > maxSectionNumber) {
        maxSectionNumber = heading.sectionNumber;
      }
      if (blocks.length === 0 && DUPLICATE_SECTION_2_RE.test(line)) {
        continue;
      }
      blocks.push({ kind: 'heading', text: line, sectionNumber: heading.sectionNumber });
      continue;
    }

    const bulletMatch = BULLET_LINE_RE.exec(line);
    if (bulletMatch?.[1]) {
      flushParagraph();
      if (!currentList) {
        currentList = [];
      }
      currentList.push(bulletMatch[1].trim());
      continue;
    }

    if (currentList && currentList.length > 0) {
      const lastIdx = currentList.length - 1;
      const prevItem = currentList[lastIdx] ?? '';
      const startsLowerOrParen = /^[a-záéíóúñ(]/.test(line);
      const prevLooksIncomplete = !/[.!?:]$/.test(prevItem);
      if (startsLowerOrParen || prevLooksIncomplete) {
        currentList[lastIdx] = `${prevItem} ${line}`;
        continue;
      }
      flushList();
    }

    if (!currentParagraph) {
      currentParagraph = [];
    }
    currentParagraph.push(line);
  }

  flushParagraph();
  flushList();

  return { blocks, maxSectionNumber };
}

interface CotizacionDocumentSheetProps {
  cotizacion: CotizacionDetalleDto;
  companyData: DocumentCompanyPreviewData | null;
  docMeta: DocumentHeaderMetaItem[];
  condicionesGenerales: string | null;
  interactive: boolean;
  isLocked: boolean;
  tableCaptionId?: string;
  onEditCabecera?: () => void;
  onEditCondiciones?: () => void;
  onCreateItem?: () => void;
  onEditItem?: (item: CotizacionItemDto) => void;
  onDeleteItem?: (item: CotizacionItemDto) => void;
  onOpenCliente?: (idCliente: string) => void;
}

function CotizacionDocumentSheet({
  cotizacion,
  companyData,
  docMeta,
  condicionesGenerales,
  interactive,
  isLocked,
  tableCaptionId,
  onEditCabecera,
  onEditCondiciones,
  onCreateItem,
  onEditItem,
  onDeleteItem,
  onOpenCliente,
}: CotizacionDocumentSheetProps) {
  const soloAlternativas =
    cotizacion.items.length > 0 && cotizacion.items.every((item) => item.esOpcional);
  const tieneAlternativas = cotizacion.items.some((item) => item.esOpcional);
  const showEditControls = interactive && !isLocked;

  const parsedCondiciones = useMemo(
    () => (cotizacion.condicionesPago ? parseCondicionesBlocks(cotizacion.condicionesPago) : null),
    [cotizacion.condicionesPago],
  );

  const bankSectionNumber = (parsedCondiciones?.maxSectionNumber ?? 2) + 1;

  return (
    <article
      className={`cotizacion-print-sheet ${interactive ? 'cotizacion-print-sheet--workspace' : ''}`}
      aria-label="Documento formal de cotización"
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
        docTitle="COTIZACIÓN"
        docCode={cotizacion.codigoCotizacion}
        docMeta={docMeta}
      />

      <section className="print-client-block" aria-label="Datos del cliente y servicio">
        <div className="print-client-header">
          <div className="print-client-primary">
            <span className="print-label">Cliente</span>
            {interactive && onOpenCliente ? (
              <button
                type="button"
                className="print-client-name print-client-name--link"
                onClick={() => onOpenCliente(cotizacion.idCliente)}
              >
                {cotizacion.cliente.razonSocial}
              </button>
            ) : (
              <strong className="print-client-name">{cotizacion.cliente.razonSocial}</strong>
            )}
          </div>
          <div className="print-client-doc">
            <span className="print-label">RUC / DNI</span>
            <strong className="mono">{cotizacion.cliente.rucDni}</strong>
          </div>
        </div>

        <dl className="print-meta-grid">
          <div>
            <dt>Atención</dt>
            <dd>
              <span>
                {cotizacion.atencionNombre ?? cotizacion.contacto?.nombre ?? 'Área Comercial / Logística'}
              </span>
              {interactive && (cotizacion.contacto?.telefono || cotizacion.contacto?.email) ? (
                <span className="print-sub">
                  {[cotizacion.contacto.telefono, cotizacion.contacto.email]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              ) : null}
            </dd>
          </div>
          {cotizacion.operacion ? (
            <div>
              <dt>Operación / Sede</dt>
              <dd>
                {cotizacion.operacion.nombreOperacion} ({cotizacion.operacion.ciudadSede})
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Modalidad</dt>
            <dd>
              {MODALIDAD_SERVICIO_LABELS[cotizacion.modalidadServicio]}
              {cotizacion.modalidadOperativa
                ? ` — ${MODALIDAD_OPERATIVA_LABELS[cotizacion.modalidadOperativa]}`
                : ''}
            </dd>
          </div>
          {cotizacion.periodoServicio ? (
            <div>
              <dt>Período / Alcance</dt>
              <dd>{cotizacion.periodoServicio}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <p className="print-intro">
        Por medio de la presente nos es grato dirigirnos a Uds. para saludarlos y alcanzarles
        nuestra mejor propuesta económica, de acuerdo con el servicio requerido:
      </p>

      <div className="print-section-head">
        <h3 className="print-section-title">1.- DETALLE DEL SERVICIO</h3>
        {showEditControls && onCreateItem ? (
          <button type="button" className="btn btn--primary btn--sm no-print" onClick={onCreateItem}>
            + Agregar ítem
          </button>
        ) : null}
      </div>

      <div
        className="print-table-wrapper"
        tabIndex={interactive ? 0 : undefined}
        role={interactive ? 'region' : undefined}
        aria-labelledby={interactive ? tableCaptionId : undefined}
      >
        <table className="print-table">
          {interactive && tableCaptionId ? (
            <caption id={tableCaptionId} className="visually-hidden">
              Ítems de la cotización {cotizacion.codigoCotizacion}
            </caption>
          ) : null}
          <thead>
            <tr>
              <th scope="col">Cant.</th>
              <th scope="col">Descripción del servicio / producto</th>
              <th scope="col">Cobro</th>
              <th scope="col" className="num">
                Tarifa ({cotizacion.moneda}
                {cotizacion.incluyeIgv ? ' inc. IGV' : ''})
              </th>
              <th scope="col" className="num">
                {cotizacion.incluyeIgv ? 'Importe' : 'Subtotal'} ({cotizacion.moneda})
              </th>
              {showEditControls ? (
                <th scope="col" className="print-col-actions no-print">
                  Acciones
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {cotizacion.items.length === 0 ? (
              <tr className="print-empty-row">
                <td colSpan={showEditControls ? 6 : 5} className="print-empty-cell">
                  {interactive
                    ? 'Aún no hay ítems registrados. Use «+ Agregar ítem» para cargar servicios o unidades desde los tarifarios.'
                    : 'Sin ítems registrados.'}
                </td>
              </tr>
            ) : (
              cotizacion.items.map((item) => {
                const metaParts = [
                  item.unidad
                    ? `Placa: ${item.unidad.placa} (${item.unidad.marca} ${item.unidad.modelo})`
                    : null,
                  item.tipoUnidad ? `Unidad / Referencia: ${item.tipoUnidad}` : null,
                  item.rutaOSede ? `Sede / Ruta: ${item.rutaOSede}` : null,
                  item.kmLibreIncluido !== null
                    ? `KM libre: ${intFmt.format(item.kmLibreIncluido)} km`
                    : null,
                  item.tarifaKmExcedente !== null
                    ? `KM adicional: ${cotizacion.moneda} ${Number(item.tarifaKmExcedente).toFixed(2)}`
                    : null,
                ].filter(Boolean);
                const esPuntual =
                  item.unidadCobro === 'SERVICIO' || item.unidadCobro === 'UNIDAD';
                const periodosNum = Number(item.cantidadPeriodos);

                return (
                  <tr
                    key={item.idCotizacionItem}
                    className={item.esOpcional ? 'print-row--opcional' : undefined}
                  >
                    <td className="mono" data-label="Cant.">
                      {String(item.cantidadUnidades).padStart(2, '0')}
                    </td>
                    <td data-label="Servicio / Unidad">
                      <strong>{item.descripcion}</strong>
                      {item.esOpcional ? (
                        <div style={{ marginTop: '0.2rem' }}>
                          <span className="item-opcional-badge">OPCIÓN ALTERNATIVA</span>
                        </div>
                      ) : null}
                      {metaParts.length > 0 ? (
                        <div className="print-item-meta">{metaParts.join(' · ')}</div>
                      ) : null}
                    </td>
                    <td data-label="Cobro">
                      {esPuntual && periodosNum === 1
                        ? UNIDAD_COBRO_TARIFA_LABELS[item.unidadCobro]
                        : `${periodosNum} × ${UNIDAD_COBRO_TARIFA_LABELS[item.unidadCobro]}`}
                    </td>
                    <td className="num mono" data-label={`Tarifa (${cotizacion.moneda})`}>
                      {moneyFmt.format(Number(item.tarifaPactada))}
                    </td>
                    <td className="num mono" data-label={`Importe (${cotizacion.moneda})`}>
                      {moneyFmt.format(Number(item.subtotalLinea))}
                      {item.esOpcional ? <div className="print-item-meta">Referencial</div> : null}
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
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {soloAlternativas ? (
        <p className="print-note-muted">
          Propuesta con opciones alternativas referenciales. Los importes mostrados corresponden a
          cada alternativa por separado y no se suman entre sí.
        </p>
      ) : (
        <>
          <div className="print-totals">
            <div>
              <span>Subtotal (sin IGV):</span>
              <strong className="mono">
                {cotizacion.moneda} {moneyFmt.format(Number(cotizacion.subtotalEstimado))}
              </strong>
            </div>
            <div>
              <span>IGV (18%):</span>
              <strong className="mono">
                {cotizacion.moneda} {moneyFmt.format(Number(cotizacion.igvEstimado))}
              </strong>
            </div>
            <div className="print-totals-grand">
              <span>Total estimado (inc. IGV):</span>
              <strong className="mono">
                {cotizacion.moneda} {moneyFmt.format(Number(cotizacion.totalEstimado))}
              </strong>
            </div>
          </div>
          {tieneAlternativas ? (
            <p className="print-note-muted">
              * Los ítems marcados como OPCIÓN ALTERNATIVA son referenciales y no se suman al total
              estimado.
            </p>
          ) : null}
        </>
      )}

      <div className="print-section-head">
        <h3 className="print-section-title">2.- FORMA DE PAGO Y CONDICIONES COMERCIALES</h3>
        {showEditControls && onEditCondiciones ? (
          <button
            type="button"
            className="btn btn--soft btn--sm no-print"
            onClick={onEditCondiciones}
          >
            Editar forma de pago
          </button>
        ) : null}
      </div>
      <ul className="print-conditions">
        <li>
          Tarifas expresadas en <strong>{cotizacion.moneda}</strong> —{' '}
          <strong>
            {cotizacion.incluyeIgv ? 'INCLUYEN IGV (18%)' : 'NO INCLUYEN IGV (18%)'}
          </strong>
          .
        </li>
        {cotizacion.diasCredito !== null ? (
          <li>
            Crédito:{' '}
            <strong>
              {cotizacion.diasCredito === 0
                ? 'Contado / Contra conformidad'
                : `${cotizacion.diasCredito} días`}
            </strong>
            .
          </li>
        ) : null}
      </ul>

      {parsedCondiciones && parsedCondiciones.blocks.length > 0 ? (
        <div className="print-conditions-body">
          {parsedCondiciones.blocks.map((block, index) => {
            if (block.kind === 'heading') {
              return (
                <h4 key={index} className="print-section-title print-section-title--sub">
                  {block.text}
                </h4>
              );
            }
            if (block.kind === 'list') {
              return (
                <ul key={index} className="print-conditions print-conditions--detail">
                  {block.items.map((itemText, itemIdx) => (
                    <li key={itemIdx}>{itemText}</li>
                  ))}
                </ul>
              );
            }
            return (
              <p key={index} className="print-condition-paragraph multiline-text">
                {block.lines.join('\n')}
              </p>
            );
          })}
        </div>
      ) : null}

      {condicionesGenerales ? (
        <p className="print-condition-paragraph print-condition-paragraph--general multiline-text">
          {condicionesGenerales}
        </p>
      ) : null}

      <DocumentCompanyBankAccounts
        company={companyData}
        sectionTitle={`${bankSectionNumber}.- CUENTAS BANCARIAS PARA DEPÓSITO Y DETRACCIÓN`}
      />

      <DocumentCompanyFooter
        company={companyData}
        fallbackSubtitle="Área Comercial — Propuesta emitida desde Actio Cloud"
      />
    </article>
  );
}

export function CotizacionDetailView({
  cotizacion,
  loading,
  onBack,
  onEditCabecera,
  onEditCondiciones,
  onEditInterno,
  onDeleteCotizacion,
  onDuplicateCotizacion,
  onRequestEstadoChange,
  onCreateItem,
  onEditItem,
  onDeleteItem,
  onOpenCliente,
  onOpenProveedor,
}: CotizacionDetailViewProps) {
  const itemsCaptionId = useId();
  const { empresa } = useEmpresaConfig(true);

  const isLocked = cotizacion.estado === 'APROBADA';
  const esFlota = modalidadServicioUsaOperacion(cotizacion.modalidadServicio);
  const transicionesDisponibles = TRANSICIONES_ESTADO_COTIZACION[cotizacion.estado];

  const companyData = useMemo(
    () => (empresa ? toDocumentCompanyData(empresa) : null),
    [empresa],
  );

  const docMeta = useMemo<DocumentHeaderMetaItem[]>(() => {
    const items: DocumentHeaderMetaItem[] = [
      { label: 'Emisión', value: formatDateDisplay(cotizacion.fechaEmision), mono: true },
    ];
    if (cotizacion.fechaVigencia) {
      items.push({
        label: 'Vigencia',
        value: formatDateDisplay(cotizacion.fechaVigencia),
        mono: true,
      });
    }
    return items;
  }, [cotizacion.fechaEmision, cotizacion.fechaVigencia]);

  const condicionesGenerales = esFlota
    ? empresa?.condicionesCotizacion?.trim() || DEFAULT_CONDICIONES_GENERALES
    : null;

  const itemsTercerizados = useMemo(
    () =>
      cotizacion.items.filter(
        (item) => item.proveedorAsignado !== null || item.tarifaProveedorPactada !== null,
      ),
    [cotizacion.items],
  );

  const requisitosOperacion = useMemo(() => {
    if (!cotizacion.operacion) return [];
    const reqs: string[] = [];
    if (cotizacion.operacion.requiereOc) reqs.push('OC');
    if (cotizacion.operacion.requiereHes) reqs.push('HES');
    if (cotizacion.operacion.requiereOs) reqs.push('OS');
    if (cotizacion.operacion.requiereFirmaVal) reqs.push('Firma');
    return reqs;
  }, [cotizacion.operacion]);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `Cotización ${cotizacion.codigoCotizacion} - ${cotizacion.cliente.razonSocial}`;
    return () => {
      document.title = previousTitle;
    };
  }, [cotizacion.codigoCotizacion, cotizacion.cliente.razonSocial]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <div className="detail-page quote-workspace">
        <div className="quote-workspace-bar no-print">
          <div className="quote-workspace-bar__left">
            <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
              ← Volver a Cotizaciones
            </button>
            <span className={`estado-cot estado-cot--${cotizacion.estado}`}>
              {ESTADO_COTIZACION_LABELS[cotizacion.estado]}
            </span>
          </div>

          <div className="quote-workspace-bar__actions">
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
              onClick={handlePrint}
              disabled={loading}
            >
              Imprimir / Guardar PDF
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
              <button
                type="button"
                className="btn btn--danger-outline btn--sm"
                onClick={onDeleteCotizacion}
                disabled={loading}
              >
                Eliminar
              </button>
            ) : null}
          </div>
        </div>

        {isLocked ? (
          <div className="alert alert--success no-print" role="status">
            Acuerdo comercial aprobado el{' '}
            <strong>
              {formatDateDisplay(cotizacion.fechaAprobacion ?? cotizacion.fechaEmision)}
            </strong>
            . Esta cotización está protegida contra ediciones y lista para respaldar la ejecución
            operativa y valorizaciones. Si requiere cambios, use <strong>Duplicar</strong>.
          </div>
        ) : null}

        {cotizacion.vigenciaVencida ? (
          <div className="alert alert--warning no-print" role="status">
            Atención: la fecha de vigencia ({formatDateDisplay(cotizacion.fechaVigencia)}) ya fue
            superada. Puede actualizar la vigencia o marcar la cotización como vencida.
          </div>
        ) : null}

        {cotizacion.estado === 'RECHAZADA' && cotizacion.motivoRechazo ? (
          <div className="alert alert--error no-print" role="status">
            <strong>Motivo de rechazo:</strong>{' '}
            <span className="multiline-text">{cotizacion.motivoRechazo}</span>
          </div>
        ) : null}

        <CotizacionDocumentSheet
          cotizacion={cotizacion}
          companyData={companyData}
          docMeta={docMeta}
          condicionesGenerales={condicionesGenerales}
          interactive
          isLocked={isLocked}
          tableCaptionId={itemsCaptionId}
          onEditCabecera={onEditCabecera}
          onEditCondiciones={onEditCondiciones}
          onCreateItem={onCreateItem}
          onEditItem={onEditItem}
          onDeleteItem={onDeleteItem}
          onOpenCliente={onOpenCliente}
        />

        <section
          className="quote-internal-panel no-print"
          aria-label="Control comercial interno (no visible al cliente)"
        >
          <header className="quote-internal-panel__head">
            <div>
              <h2>Control comercial interno</h2>
              <p className="panel-subtitle">
                Información de uso interno: costos de proveedores, margen y seguimiento. No aparece
                en el PDF ni en la impresión.
              </p>
            </div>
            <div className="quote-internal-panel__actions">
              <span className="quote-internal-pill">No visible al cliente</span>
              {!isLocked ? (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={onEditInterno}
                  disabled={loading}
                >
                  Editar control interno
                </button>
              ) : null}
            </div>
          </header>

          <div className="quote-internal-grid">
            <div className="quote-internal-card">
              <span className="detail-mini-label">Costos de proveedores y margen</span>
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
                <p className="text-muted" style={{ margin: '0.2rem 0 0' }}>
                  Registre proveedor y tarifa interna al editar los ítems tercerizados para
                  visualizar el costo y margen estimado.
                </p>
              )}

              {itemsTercerizados.length > 0 ? (
                <ul className="quote-internal-suppliers">
                  {itemsTercerizados.map((item) => (
                    <li key={item.idCotizacionItem}>
                      <div className="quote-internal-supplier-main">
                        <strong>{item.descripcion}</strong>
                        {item.proveedorAsignado ? (
                          onOpenProveedor ? (
                            <button
                              type="button"
                              className="breadcrumb-link"
                              onClick={() => onOpenProveedor(item.proveedorAsignado!.idProveedor)}
                            >
                              {item.proveedorAsignado.nomProveedor}
                            </button>
                          ) : (
                            <span>{item.proveedorAsignado.nomProveedor}</span>
                          )
                        ) : (
                          <span className="text-muted">Proveedor por asignar</span>
                        )}
                      </div>
                      {item.tarifaProveedorPactada !== null ? (
                        <span className="cell-sub mono">
                          Costo: {formatMoney(cotizacion.moneda, item.tarifaProveedorPactada)}
                          {item.margenLinea !== null
                            ? ` · Margen ${formatMoney(cotizacion.moneda, item.margenLinea)}`
                            : ''}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="quote-internal-card">
              <span className="detail-mini-label">Seguimiento y observaciones internas</span>
              <dl className="quote-internal-meta">
                <div>
                  <dt>Canal de solicitud</dt>
                  <dd>{CANAL_ORIGEN_COTIZACION_LABELS[cotizacion.canalOrigen]}</dd>
                </div>
                {cotizacion.fechaAprobacion ? (
                  <div>
                    <dt>Fecha de aprobación</dt>
                    <dd className="mono">{formatDateDisplay(cotizacion.fechaAprobacion)}</dd>
                  </div>
                ) : null}
                {requisitosOperacion.length > 0 ? (
                  <div>
                    <dt>Requisitos de sede</dt>
                    <dd>
                      <div className="req-list">
                        {requisitosOperacion.map((req) => (
                          <span key={req} className="req-badge">
                            {req}
                          </span>
                        ))}
                      </div>
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div className="notes-block">
                <div className="notes-item">
                  <strong>Observaciones internas:</strong>
                  {cotizacion.observaciones ? (
                    <p className="multiline-text">{cotizacion.observaciones}</p>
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
          <CotizacionDocumentSheet
            cotizacion={cotizacion}
            companyData={companyData}
            docMeta={docMeta}
            condicionesGenerales={condicionesGenerales}
            interactive={false}
            isLocked={isLocked}
          />
        </div>,
        document.body,
      )}
    </>
  );
}
