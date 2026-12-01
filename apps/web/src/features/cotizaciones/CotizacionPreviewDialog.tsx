import {
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  modalidadServicioUsaOperacion,
  UNIDAD_COBRO_TARIFA_LABELS,
  type CotizacionDetalleDto,
} from '@actio/shared';
import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  DocumentCompanyBankAccounts,
  DocumentCompanyFooter,
  DocumentCompanyHeader,
  type DocumentHeaderMetaItem,
} from '../../components/DocumentCompanyHeader';
import { ModalDialog } from '../../components/ModalDialog';
import { formatDateDisplay } from '../../lib/dates';
import { toDocumentCompanyData, useEmpresaConfig } from '../../lib/useEmpresaConfig';

interface CotizacionPreviewDialogProps {
  open: boolean;
  cotizacion: CotizacionDetalleDto;
  onClose: () => void;
}

const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const intFmt = new Intl.NumberFormat('es-PE');

const DEFAULT_CONDICIONES_GENERALES =
  'Incluye monitoreo GPS, SOAT vigente, póliza de seguro y mantenimiento preventivo cada 5,000 km. No incluye correctivos, siniestros ni desgastes prematuros imputables a la operación.';

export function CotizacionPreviewDialog({
  open,
  cotizacion,
  onClose,
}: CotizacionPreviewDialogProps) {
  const { empresa } = useEmpresaConfig(open);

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

  const esFlota = modalidadServicioUsaOperacion(cotizacion.modalidadServicio);
  const soloAlternativas =
    cotizacion.items.length > 0 && cotizacion.items.every((item) => item.esOpcional);
  const tieneAlternativas = cotizacion.items.some((item) => item.esOpcional);
  const condicionesGenerales = esFlota
    ? empresa?.condicionesCotizacion?.trim() || DEFAULT_CONDICIONES_GENERALES
    : null;

  const handlePrint = () => {
    window.print();
  };

  useEffect(() => {
    if (!open) return;
    const previousTitle = document.title;
    document.title = `Cotización ${cotizacion.codigoCotizacion} - ${cotizacion.cliente.razonSocial}`;
    return () => {
      document.title = previousTitle;
    };
  }, [open, cotizacion.codigoCotizacion, cotizacion.cliente.razonSocial]);

  const sheetContent = (
    <article className="cotizacion-print-sheet" aria-label="Documento formal de cotización">
        <DocumentCompanyHeader
          company={companyData}
          docTitle="COTIZACIÓN"
          docCode={cotizacion.codigoCotizacion}
          docMeta={docMeta}
        />

        <section className="print-client-block" aria-label="Datos del cliente y servicio">
          <div className="print-client-header">
            <div className="print-client-primary">
              <span className="print-label">Señores</span>
              <strong className="print-client-name">{cotizacion.cliente.razonSocial}</strong>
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
                {cotizacion.atencionNombre ?? cotizacion.contacto?.nombre ?? 'Área Comercial / Logística'}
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

        <h3 className="print-section-title">1.- DETALLE DEL SERVICIO</h3>

        <div className="print-table-wrapper">
          <table className="print-table">
            <thead>
              <tr>
                <th>Cant.</th>
                <th>Descripción del Servicio / Producto</th>
                <th>Cobro</th>
                <th className="num">
                  Tarifa ({cotizacion.moneda}
                  {cotizacion.incluyeIgv ? ' inc. IGV' : ''})
                </th>
                <th className="num">
                  {cotizacion.incluyeIgv ? 'Importe' : 'Subtotal'} ({cotizacion.moneda})
                </th>
              </tr>
            </thead>
            <tbody>
              {cotizacion.items.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center' }}>
                    Sin ítems registrados.
                  </td>
                </tr>
              ) : (
                cotizacion.items.map((item) => {
                  const metaParts = [
                    item.tipoUnidad ? `Unidad/Ref.: ${item.tipoUnidad}` : null,
                    item.rutaOSede ? `Sede/Ruta: ${item.rutaOSede}` : null,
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
                      <td className="num mono" data-label={`Subtotal (${cotizacion.moneda})`}>
                        {moneyFmt.format(Number(item.subtotalLinea))}
                        {item.esOpcional ? (
                          <div className="print-item-meta">Referencial</div>
                        ) : null}
                      </td>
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
                * Los ítems marcados como OPCIÓN ALTERNATIVA son referenciales y no se suman al
                total estimado.
              </p>
            ) : null}
          </>
        )}

        <h3 className="print-section-title">2.- FORMA DE PAGO Y CONDICIONES COMERCIALES</h3>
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
              Condición de crédito:{' '}
              <strong>
                {cotizacion.diasCredito === 0
                  ? 'Contado / Contra conformidad'
                  : `${cotizacion.diasCredito} días`}
              </strong>
              .
            </li>
          ) : null}
          {cotizacion.condicionesPago ? <li>{cotizacion.condicionesPago}</li> : null}
          {condicionesGenerales ? <li>{condicionesGenerales}</li> : null}
        </ul>

        <DocumentCompanyBankAccounts
          company={companyData}
          sectionTitle="3.- CUENTAS BANCARIAS PARA DEPÓSITO Y DETRACCIÓN"
        />

        <DocumentCompanyFooter
          company={companyData}
          fallbackSubtitle="Área Comercial — Propuesta emitida desde Actio Cloud"
        />
      </article>
  );

  return (
    <>
      <ModalDialog
        open={open}
        size="lg"
        title={`Propuesta Económica · ${cotizacion.codigoCotizacion}`}
        subtitle="Vista formal para el cliente (excluye costos y márgenes internos de proveedores)"
        onClose={onClose}
      >
        <div className="print-toolbar no-print">
          <span className="text-muted">
            Use «Imprimir / Guardar PDF» para generar el documento oficial para envío al cliente.
          </span>
          <button type="button" className="btn btn--primary btn--sm" onClick={handlePrint}>
            Imprimir / Guardar PDF
          </button>
        </div>

        {sheetContent}
      </ModalDialog>

      {open
        ? createPortal(
            <div className="print-portal-root" aria-hidden="true">
              {sheetContent}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
