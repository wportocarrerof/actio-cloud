import {
  MONEDAS,
  TIPO_VALORIZACION_LABELS,
  TIPOS_VALORIZACION,
  type ClienteDetalleDto,
  type ClienteDto,
  type CotizacionDto,
  type CreateValorizacionInput,
  type ModalidadServicio,
  type Moneda,
  type TipoValorizacion,
  type UpdateValorizacionInput,
  type ValorizacionDto,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError, api } from '../../lib/api';
import { todayIsoDate } from '../../lib/dates';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

export type ValorizacionEditSection = 'all' | 'cabecera' | 'condiciones' | 'seguimiento';

interface ValorizacionFormDialogProps {
  open: boolean;
  valorizacion: ValorizacionDto | null;
  section?: ValorizacionEditSection;
  initialCotizacionId?: string | null;
  clientes: ClienteDto[];
  cotizaciones: CotizacionDto[];
  onClose: () => void;
  onSubmit: (
    data: CreateValorizacionInput | UpdateValorizacionInput,
    isEdit: boolean,
  ) => Promise<void>;
}

function monthStartIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

function monthEndIso(): string {
  const d = new Date();
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const y = last.getFullYear();
  const m = String(last.getMonth() + 1).padStart(2, '0');
  const day = String(last.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function calcDiasInclusivos(inicio: string, fin: string): number | null {
  if (!inicio || !fin) return null;
  const s = Date.parse(`${inicio}T00:00:00Z`);
  const e = Date.parse(`${fin}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return null;
  return Math.round((e - s) / 86_400_000) + 1;
}

function mapModalidadToTipo(modalidad: ModalidadServicio): TipoValorizacion {
  if (modalidad === 'REGULAR') return 'REG';
  if (modalidad === 'SPOT') return 'SPOT';
  return 'CORR';
}

export function ValorizacionFormDialog({
  open,
  valorizacion,
  section = 'all',
  initialCotizacionId = null,
  clientes,
  cotizaciones,
  onClose,
  onSubmit,
}: ValorizacionFormDialogProps) {
  const isEdit = Boolean(valorizacion);
  const activeSection: ValorizacionEditSection = isEdit ? section : 'all';
  const showCabecera = activeSection === 'all' || activeSection === 'cabecera';
  const showCondiciones = activeSection === 'all' || activeSection === 'condiciones';
  const showSeguimiento = activeSection === 'seguimiento';

  const formRef = useRef<HTMLFormElement>(null);

  const [idCotizacion, setIdCotizacion] = useState('');
  const [importarItems, setImportarItems] = useState(true);
  const [codigoValorizacion, setCodigoValorizacion] = useState('');
  const [idCliente, setIdCliente] = useState('');
  const [idOperacion, setIdOperacion] = useState('');
  const [fechaEmision, setFechaEmision] = useState(todayIsoDate);
  const [periodoInicio, setPeriodoInicio] = useState(monthStartIso);
  const [periodoFin, setPeriodoFin] = useState(monthEndIso);
  const [tipoValorizacion, setTipoValorizacion] = useState<TipoValorizacion>('REG');
  const [moneda, setMoneda] = useState<Moneda>('PEN');
  const [condiciones, setCondiciones] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [numOc, setNumOc] = useState('');
  const [numHes, setNumHes] = useState('');
  const [numOs, setNumOs] = useState('');
  const [firma, setFirma] = useState('');

  const [clienteDetalle, setClienteDetalle] = useState<ClienteDetalleDto | null>(null);
  const [loadingCliente, setLoadingCliente] = useState(false);

  const [codigoTaken, setCodigoTaken] = useState<boolean | null>(null);
  const [checkingCodigo, setCheckingCodigo] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const cotizacionId = useId();
  const importarId = useId();
  const codigoId = useId();
  const clienteId = useId();
  const operacionId = useId();
  const emisionId = useId();
  const inicioId = useId();
  const finId = useId();
  const tipoId = useId();
  const monedaId = useId();
  const condicionesId = useId();
  const obsId = useId();
  const ocId = useId();
  const hesId = useId();
  const osId = useId();
  const firmaId = useId();

  useFormValidationAria(formRef, open);

  // Cotización origen cuando se entra desde "+ Generar valorización" en una cotización
  const sourceCotizacion = useMemo(
    () =>
      !isEdit && initialCotizacionId
        ? (cotizaciones.find((c) => c.idCotizacion === initialCotizacionId) ?? null)
        : null,
    [isEdit, initialCotizacionId, cotizaciones],
  );
  const isFromCotizacion = !isEdit && Boolean(initialCotizacionId);

  // Cotizaciones sugeridas para precarga (priorizando aprobadas y enviadas)
  const cotizacionesDisponibles = useMemo(() => {
    const orderRank = (estado: string) =>
      estado === 'APROBADA' ? 0 : estado === 'ENVIADA' ? 1 : 2;
    return [...cotizaciones]
      .filter((c) => c.estado !== 'RECHAZADA' && c.estado !== 'VENCIDA')
      .sort((a, b) => orderRank(a.estado) - orderRank(b.estado));
  }, [cotizaciones]);

  const applyCotizacionSelection = (cotId: string) => {
    setIdCotizacion(cotId);
    if (!cotId) return;
    const cot = cotizaciones.find((c) => c.idCotizacion === cotId);
    if (!cot) return;
    setIdCliente(cot.idCliente);
    setIdOperacion(cot.idOperacion ?? '');
    setTipoValorizacion(mapModalidadToTipo(cot.modalidadServicio));
    setMoneda(cot.moneda);
    setImportarItems(true);
    if (cot.modalidadServicio === 'SPOT') {
      const today = todayIsoDate();
      setPeriodoInicio(today);
      setPeriodoFin(today);
    }
  };

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setCodigoTaken(null);

    if (valorizacion) {
      setIdCotizacion(valorizacion.idCotizacion ?? '');
      setImportarItems(false);
      setCodigoValorizacion(valorizacion.codigoValorizacion);
      setIdCliente(valorizacion.idCliente);
      setIdOperacion(valorizacion.idOperacion ?? '');
      setFechaEmision(valorizacion.fechaEmision);
      setPeriodoInicio(valorizacion.periodoInicio);
      setPeriodoFin(valorizacion.periodoFin);
      setTipoValorizacion(valorizacion.tipoValorizacion);
      setMoneda(valorizacion.moneda);
      setCondiciones(valorizacion.condiciones ?? '');
      setObservaciones(valorizacion.observaciones ?? '');
      setNumOc(valorizacion.numOc ?? '');
      setNumHes(valorizacion.numHes ?? '');
      setNumOs(valorizacion.numOs ?? '');
      setFirma(valorizacion.firma ?? '');
    } else {
      const preselectedCot = initialCotizacionId
        ? cotizaciones.find((c) => c.idCotizacion === initialCotizacionId)
        : null;

      setCodigoValorizacion('');
      setFechaEmision(todayIsoDate());
      setCondiciones('');
      setObservaciones('');
      setNumOc('');
      setNumHes('');
      setNumOs('');
      setFirma('');

      if (preselectedCot) {
        setIdCotizacion(preselectedCot.idCotizacion);
        setImportarItems(true);
        setIdCliente(preselectedCot.idCliente);
        setIdOperacion(preselectedCot.idOperacion ?? '');
        setTipoValorizacion(mapModalidadToTipo(preselectedCot.modalidadServicio));
        setMoneda(preselectedCot.moneda);
        if (preselectedCot.modalidadServicio === 'SPOT') {
          const today = todayIsoDate();
          setPeriodoInicio(today);
          setPeriodoFin(today);
        } else {
          setPeriodoInicio(monthStartIso());
          setPeriodoFin(monthEndIso());
        }
      } else {
        setIdCotizacion('');
        setImportarItems(true);
        setIdCliente(clientes[0]?.idCliente ?? '');
        setIdOperacion('');
        setTipoValorizacion('REG');
        setMoneda('PEN');
        setPeriodoInicio(monthStartIso());
        setPeriodoFin(monthEndIso());
      }
    }
  }, [open, valorizacion, initialCotizacionId, clientes, cotizaciones]);

  // Cargar operaciones/sedes del cliente seleccionado
  useEffect(() => {
    if (!open || !showCabecera || !idCliente) {
      setClienteDetalle(null);
      return;
    }

    const controller = new AbortController();
    setLoadingCliente(true);
    api
      .getClienteDetalle(idCliente, controller.signal)
      .then((detail) => {
        setClienteDetalle(detail);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setClienteDetalle(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingCliente(false);
        }
      });

    return () => controller.abort();
  }, [open, showCabecera, idCliente]);

  // Verificar disponibilidad del código si fue escrito manualmente
  useEffect(() => {
    if (!open || !showCabecera) return;
    const trimmed = codigoValorizacion.trim().toUpperCase();
    if (trimmed.length < 3) {
      setCodigoTaken(null);
      setCheckingCodigo(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setCheckingCodigo(true);
      api
        .checkValorizacionDisponibilidad(
          {
            codigoValorizacion: trimmed,
            ...(valorizacion ? { excludeId: valorizacion.idValorizacion } : {}),
          },
          controller.signal,
        )
        .then((res) => {
          setCodigoTaken(!res.codigoValorizacion.disponible);
        })
        .catch(() => {
          setCodigoTaken(null);
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setCheckingCodigo(false);
          }
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, showCabecera, codigoValorizacion, valorizacion]);

  const operacionesCliente = useMemo(
    () => (clienteDetalle?.operaciones ?? []).filter((o) => o.activo),
    [clienteDetalle],
  );

  const diasPeriodo = useMemo(
    () => calcDiasInclusivos(periodoInicio, periodoFin),
    [periodoInicio, periodoFin],
  );

  const dialogTitle = !isEdit
    ? isFromCotizacion
      ? sourceCotizacion
        ? `Generar valorización desde ${sourceCotizacion.codigoCotizacion}`
        : 'Generar valorización desde cotización'
      : 'Nueva valorización a cliente'
    : activeSection === 'condiciones'
      ? 'Editar condiciones del documento'
      : activeSection === 'seguimiento'
        ? 'Respaldo documental y notas internas'
        : 'Editar cabecera de valorización';

  const dialogSubtitle = !isEdit
    ? isFromCotizacion
      ? 'Confirme el período a valorizar. Los datos comerciales y los ítems se heredarán de la cotización.'
      : 'Elija una cotización aprobada para precargar los datos o cree una valorización directa.'
    : valorizacion?.codigoValorizacion;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!formRef.current?.reportValidity()) return;

    if (showCabecera) {
      if (!idCliente) {
        setFormError('Seleccione un cliente.');
        return;
      }
      if (periodoFin < periodoInicio) {
        setFormError('La fecha fin del periodo no puede ser anterior a la fecha inicio.');
        return;
      }
      if (codigoTaken) {
        setFormError('El código ingresado ya pertenece a otra valorización activa.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (!isEdit) {
        const payload: CreateValorizacionInput = {
          ...(codigoValorizacion.trim() ? { codigoValorizacion: codigoValorizacion.trim() } : {}),
          idCliente,
          idOperacion: idOperacion || null,
          idCotizacion: idCotizacion || null,
          fechaEmision,
          periodoInicio,
          periodoFin,
          tipoValorizacion,
          moneda,
          ...(condiciones.trim() ? { condiciones: condiciones.trim() } : {}),
          ...(observaciones.trim() ? { observaciones: observaciones.trim() } : {}),
          importarItemsCotizacion: Boolean(idCotizacion) && importarItems,
        };
        await onSubmit(payload, false);
      } else if (activeSection === 'condiciones') {
        const payload: UpdateValorizacionInput = {
          condiciones: condiciones.trim() || null,
        };
        await onSubmit(payload, true);
      } else if (activeSection === 'seguimiento') {
        const payload: UpdateValorizacionInput = {
          numOc: numOc.trim() || null,
          numHes: numHes.trim() || null,
          numOs: numOs.trim() || null,
          firma: firma.trim() || null,
          observaciones: observaciones.trim() || null,
        };
        await onSubmit(payload, true);
      } else {
        const payload: UpdateValorizacionInput = {
          ...(codigoValorizacion.trim() ? { codigoValorizacion: codigoValorizacion.trim() } : {}),
          idCliente,
          idOperacion: idOperacion || null,
          idCotizacion: idCotizacion || null,
          fechaEmision,
          periodoInicio,
          periodoFin,
          tipoValorizacion,
          moneda,
        };
        await onSubmit(payload, true);
      }
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('No se pudo guardar la valorización.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={dialogTitle}
      subtitle={dialogSubtitle}
      onClose={onClose}
      size={activeSection === 'condiciones' || isFromCotizacion ? 'md' : 'lg'}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {formError ? (
          <div className="alert alert--error" role="alert">
            {formError}
          </div>
        ) : null}

        {isFromCotizacion ? (
          <div className="val-quote-prefill-box">
            {sourceCotizacion ? (
              <>
                <dl className="val-quote-summary">
                  <div className="val-quote-summary__item">
                    <dt>Cliente</dt>
                    <dd>{sourceCotizacion.cliente.razonSocial}</dd>
                  </div>
                  <div className="val-quote-summary__item">
                    <dt>Operación / Sede</dt>
                    <dd>
                      {sourceCotizacion.operacion
                        ? `${sourceCotizacion.operacion.nombreOperacion} (${sourceCotizacion.operacion.ciudadSede})`
                        : 'General / sin sede específica'}
                    </dd>
                  </div>
                  <div className="val-quote-summary__item">
                    <dt>Tipo de valorización</dt>
                    <dd>{TIPO_VALORIZACION_LABELS[tipoValorizacion]}</dd>
                  </div>
                  <div className="val-quote-summary__item">
                    <dt>Moneda</dt>
                    <dd>{moneda === 'PEN' ? 'PEN — Soles' : 'USD — Dólares Americanos'}</dd>
                  </div>
                  {sourceCotizacion.periodoServicio ? (
                    <div className="val-quote-summary__item val-quote-summary__item--full">
                      <dt>Período / Alcance</dt>
                      <dd>{sourceCotizacion.periodoServicio}</dd>
                    </div>
                  ) : null}
                </dl>

                <label htmlFor={importarId} className="checkbox-inline" style={{ marginTop: '0.65rem' }}>
                  <input
                    id={importarId}
                    type="checkbox"
                    checked={importarItems}
                    onChange={(e) => setImportarItems(e.target.checked)}
                  />
                  <span>
                    Importar automáticamente los {sourceCotizacion.totalItems}{' '}
                    {sourceCotizacion.totalItems === 1 ? 'ítem' : 'ítems'} de la cotización con las
                    fechas del período
                  </span>
                </label>
              </>
            ) : (
              <p className="val-quote-summary__loading">Cargando datos de la cotización...</p>
            )}
          </div>
        ) : !isEdit && cotizacionesDisponibles.length > 0 ? (
          <div className="val-quote-prefill-box">
            <div className="field">
              <label htmlFor={cotizacionId} className="field-label">
                Partir desde una cotización (opcional)
              </label>
              <select
                id={cotizacionId}
                value={idCotizacion}
                onChange={(e) => applyCotizacionSelection(e.target.value)}
              >
                <option value="">Crear valorización directa (sin cotización)</option>
                {cotizacionesDisponibles.map((cot) => (
                  <option key={cot.idCotizacion} value={cot.idCotizacion}>
                    {cot.codigoCotizacion} · {cot.cliente.razonSocial} ({cot.moneda} {cot.totalEstimado})
                    {cot.estado === 'APROBADA' ? ' ★ Aprobada' : ` · ${cot.estado}`}
                  </option>
                ))}
              </select>
            </div>

            {idCotizacion ? (
              <label htmlFor={importarId} className="checkbox-inline" style={{ marginTop: '0.55rem' }}>
                <input
                  id={importarId}
                  type="checkbox"
                  checked={importarItems}
                  onChange={(e) => setImportarItems(e.target.checked)}
                />
                <span>
                  Importar automáticamente los ítems de la cotización con las fechas del período
                </span>
              </label>
            ) : null}
          </div>
        ) : null}

        {showCabecera ? (
          <>
            {!isFromCotizacion ? (
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={clienteId} className="field-label">
                    Cliente *
                  </label>
                  <select
                    id={clienteId}
                    required
                    value={idCliente}
                    onChange={(e) => {
                      setIdCliente(e.target.value);
                      setIdOperacion('');
                    }}
                  >
                    <option value="">Seleccione un cliente...</option>
                    {clientes
                      .filter((c) => c.activo || c.idCliente === idCliente)
                      .map((c) => (
                        <option key={c.idCliente} value={c.idCliente}>
                          {c.razonSocial} ({c.codigoPrefijo})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor={operacionId} className="field-label">
                    Operación / Sede (opcional)
                  </label>
                  <select
                    id={operacionId}
                    value={idOperacion}
                    disabled={!idCliente || loadingCliente}
                    onChange={(e) => setIdOperacion(e.target.value)}
                  >
                    <option value="">
                      {loadingCliente ? 'Cargando sedes...' : 'Sin sede específica (general / spot)'}
                    </option>
                    {operacionesCliente.map((op) => (
                      <option key={op.idOperacion} value={op.idOperacion}>
                        {op.nombreOperacion} — {op.ciudadSede}
                        {op.diaCorteMensual ? ` (corte día ${op.diaCorteMensual})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}

            <div className="form-row-2">
              <div className="field">
                <label htmlFor={inicioId} className="field-label">
                  Período desde *
                </label>
                <input
                  id={inicioId}
                  type="date"
                  required
                  value={periodoInicio}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPeriodoInicio(next);
                    if (periodoFin && next > periodoFin) {
                      setPeriodoFin(next);
                    }
                  }}
                />
              </div>

              <div className="field">
                <label htmlFor={finId} className="field-label">
                  Período hasta *{' '}
                  {diasPeriodo !== null ? (
                    <span className="field-hint-inline">
                      ({diasPeriodo} {diasPeriodo === 1 ? 'día' : 'días'})
                    </span>
                  ) : null}
                </label>
                <input
                  id={finId}
                  type="date"
                  required
                  min={periodoInicio || undefined}
                  value={periodoFin}
                  onChange={(e) => setPeriodoFin(e.target.value)}
                />
              </div>
            </div>

            {!isFromCotizacion ? (
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={tipoId} className="field-label">
                    Tipo de valorización *
                  </label>
                  <select
                    id={tipoId}
                    required
                    value={tipoValorizacion}
                    onChange={(e) => setTipoValorizacion(e.target.value as TipoValorizacion)}
                  >
                    {TIPOS_VALORIZACION.map((t) => (
                      <option key={t} value={t}>
                        {TIPO_VALORIZACION_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor={monedaId} className="field-label">
                    Moneda *
                  </label>
                  <select
                    id={monedaId}
                    required
                    value={moneda}
                    onChange={(e) => setMoneda(e.target.value as Moneda)}
                  >
                    {MONEDAS.map((m) => (
                      <option key={m} value={m}>
                        {m === 'PEN' ? 'PEN — Soles' : 'USD — Dólares Americanos'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}

            <div className="form-row-2">
              <div className="field">
                <label htmlFor={emisionId} className="field-label">
                  Fecha de emisión *
                </label>
                <input
                  id={emisionId}
                  type="date"
                  required
                  value={fechaEmision}
                  onChange={(e) => setFechaEmision(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={codigoId} className="field-label">
                  Código {isEdit ? '*' : '(opcional)'}
                </label>
                <input
                  id={codigoId}
                  type="text"
                  maxLength={50}
                  required={isEdit}
                  placeholder="Autogenerado (ej. 2026-VAL01-G4S)"
                  value={codigoValorizacion}
                  onChange={(e) => setCodigoValorizacion(e.target.value.toUpperCase())}
                />
                {checkingCodigo ? (
                  <span className="field-hint">Verificando disponibilidad...</span>
                ) : codigoTaken === true ? (
                  <span className="field-error">Ya existe una valorización con este código.</span>
                ) : !isEdit ? (
                  <span className="field-hint">Déjelo vacío para correlativo automático.</span>
                ) : null}
              </div>
            </div>
          </>
        ) : null}

        {!isEdit ? (
          <details className="val-collapsible">
            <summary>Condiciones y notas internas (opcional — se generan por defecto)</summary>
            <div className="form-grid">
              <div className="field">
                <label htmlFor={condicionesId} className="field-label">
                  Condiciones visibles en el PDF
                </label>
                <textarea
                  id={condicionesId}
                  rows={3}
                  maxLength={4000}
                  placeholder="Si se deja vacío, se aplican las condiciones estándar de ACTIO (moneda, forma de pago y plazo de 24 h para observaciones)."
                  value={condiciones}
                  onChange={(e) => setCondiciones(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={obsId} className="field-label">
                  Observaciones internas (no salen en el PDF)
                </label>
                <textarea
                  id={obsId}
                  rows={2}
                  maxLength={1500}
                  placeholder="Notas de seguimiento para Administración u Operaciones..."
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                />
              </div>
            </div>
          </details>
        ) : null}

        {isEdit && showCondiciones ? (
          <div className="field">
            <label htmlFor={condicionesId} className="field-label">
              Condiciones del documento (visibles en el PDF)
            </label>
            <textarea
              id={condicionesId}
              rows={6}
              maxLength={4000}
              placeholder="* Moneda: ...&#10;* Forma de pago: ...&#10;* Cualquier observación debe ser comunicada en un plazo de 24 h."
              value={condiciones}
              onChange={(e) => setCondiciones(e.target.value)}
            />
          </div>
        ) : null}

        {isEdit && showSeguimiento ? (
          <>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor={ocId} className="field-label">
                  N.° Orden de Compra (OC)
                  {valorizacion?.operacion?.requiereOc ? ' (Requerido por sede)' : ''}
                </label>
                <input
                  id={ocId}
                  type="text"
                  maxLength={60}
                  placeholder="Ej.: OC-2026-0145"
                  value={numOc}
                  onChange={(e) => setNumOc(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={hesId} className="field-label">
                  N.° Hoja de Entrada (HES)
                  {valorizacion?.operacion?.requiereHes ? ' (Requerido por sede)' : ''}
                </label>
                <input
                  id={hesId}
                  type="text"
                  maxLength={60}
                  placeholder="Ej.: HES-500124"
                  value={numHes}
                  onChange={(e) => setNumHes(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor={osId} className="field-label">
                  N.° Orden de Servicio (OS)
                  {valorizacion?.operacion?.requiereOs ? ' (Requerido por sede)' : ''}
                </label>
                <input
                  id={osId}
                  type="text"
                  maxLength={60}
                  placeholder="Ej.: OS-2026-088"
                  value={numOs}
                  onChange={(e) => setNumOs(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={firmaId} className="field-label">
                  Firma / Conformidad
                  {valorizacion?.operacion?.requiereFirmaVal ? ' (Requerido por sede)' : ''}
                </label>
                <input
                  id={firmaId}
                  type="text"
                  maxLength={60}
                  placeholder="Ej.: Aprobación por correo / Acta firmada"
                  value={firma}
                  onChange={(e) => setFirma(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor={obsId} className="field-label">
                Observaciones internas (no visibles al cliente)
              </label>
              <textarea
                id={obsId}
                rows={3}
                maxLength={1500}
                placeholder="Notas internas de seguimiento, correos o coordinaciones..."
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
              />
            </div>
          </>
        ) : null}

        <div className="form-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={submitting || codigoTaken === true || (isFromCotizacion && !sourceCotizacion)}
          >
            {submitting
              ? isFromCotizacion
                ? 'Generando...'
                : 'Guardando...'
              : isEdit
                ? 'Guardar cambios'
                : isFromCotizacion
                  ? 'Generar valorización'
                  : 'Crear valorización'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
