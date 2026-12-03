import {
  CANAL_ORIGEN_COTIZACION_LABELS,
  CANALES_ORIGEN_COTIZACION,
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  MODALIDADES_OPERATIVA,
  MODALIDADES_SERVICIO,
  modalidadServicioRequiereOperacion,
  modalidadServicioUsaOperacion,
  MONEDAS,
  type CanalOrigenCotizacion,
  type ClienteDetalleDto,
  type ClienteDto,
  type CotizacionDto,
  type CreateCotizacionInput,
  type ModalidadOperativa,
  type ModalidadServicio,
  type Moneda,
  type UpdateCotizacionInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError, api } from '../../lib/api';
import { useEmpresaConfig } from '../../lib/useEmpresaConfig';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

export type CotizacionEditSection = 'all' | 'cabecera' | 'condiciones' | 'interno';

interface CotizacionFormDialogProps {
  open: boolean;
  cotizacion: CotizacionDto | null;
  section?: CotizacionEditSection;
  clientes: ClienteDto[];
  onClose: () => void;
  onSubmit: (
    data: CreateCotizacionInput | UpdateCotizacionInput,
    isEdit: boolean,
  ) => Promise<void>;
}

const DEFAULT_CONDICIONES_FLOTA =
  'Emisión de OC al iniciar el servicio. Plazo de aprobación de valorización: 48 h culminado el periodo. Tarifa no incluye IGV (18%).';

const DEFAULT_CONDICIONES_IMPLEMENTACION =
  'Emisión de OC al iniciar el servicio. Conformidad al finalizar la entrega / instalación. Tarifa no incluye IGV (18%).';

function swapIgvSentence(text: string, incluyeIgv: boolean): string {
  if (incluyeIgv) {
    return text.replace(/Tarifa no incluye IGV \(18%\)\./i, 'Tarifa incluye IGV (18%).');
  }
  return text.replace(/Tarifa incluye IGV \(18%\)\./i, 'Tarifa no incluye IGV (18%).');
}

function buildDefaultCondicionesFlota(
  condicionesEmpresa: string | null | undefined,
  incluyeIgv: boolean,
): string {
  const base = swapIgvSentence(DEFAULT_CONDICIONES_FLOTA, incluyeIgv);
  const extra = condicionesEmpresa?.trim();
  return extra ? `${base}\n\n${extra}` : base;
}

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function CotizacionFormDialog({
  open,
  cotizacion,
  section = 'all',
  clientes,
  onClose,
  onSubmit,
}: CotizacionFormDialogProps) {
  const isEdit = Boolean(cotizacion);
  const activeSection: CotizacionEditSection = isEdit ? section : 'all';
  const showCabecera = activeSection === 'all' || activeSection === 'cabecera';
  const showCondiciones = activeSection === 'all' || activeSection === 'condiciones';
  const showInterno = activeSection === 'all' || activeSection === 'interno';
  const showSectionHeadings = activeSection === 'all';

  const formRef = useRef<HTMLFormElement>(null);
  const condicionesTouchedRef = useRef(false);
  const { empresa } = useEmpresaConfig(open && !isEdit);

  const [codigoCotizacion, setCodigoCotizacion] = useState('');
  const [idCliente, setIdCliente] = useState('');
  const [idOperacion, setIdOperacion] = useState('');
  const [idContacto, setIdContacto] = useState('');
  const [atencionNombre, setAtencionNombre] = useState('');
  const [canalOrigen, setCanalOrigen] = useState<CanalOrigenCotizacion>('CORREO');
  const [modalidadServicio, setModalidadServicio] = useState<ModalidadServicio>('REGULAR');
  const [modalidadOperativa, setModalidadOperativa] = useState<ModalidadOperativa | ''>(
    'MAQUINA_SECA',
  );
  const [moneda, setMoneda] = useState<Moneda>('PEN');
  const [incluyeIgv, setIncluyeIgv] = useState(false);
  const [fechaEmision, setFechaEmision] = useState(todayIsoDate);
  const [fechaVigencia, setFechaVigencia] = useState(() => addDaysIsoDate(15));
  const [periodoServicio, setPeriodoServicio] = useState('');
  const [diasCredito, setDiasCredito] = useState('30');
  const [condicionesPago, setCondicionesPago] = useState(DEFAULT_CONDICIONES_FLOTA);
  const [observaciones, setObservaciones] = useState('');

  const [clienteDetalle, setClienteDetalle] = useState<ClienteDetalleDto | null>(null);
  const [loadingCliente, setLoadingCliente] = useState(false);

  const [codigoTaken, setCodigoTaken] = useState<boolean | null>(null);
  const [checkingCodigo, setCheckingCodigo] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const codigoId = useId();
  const clienteId = useId();
  const operacionId = useId();
  const contactoId = useId();
  const atencionId = useId();
  const canalId = useId();
  const modalidadServId = useId();
  const modalidadOpId = useId();
  const monedaId = useId();
  const incluyeIgvId = useId();
  const emisionId = useId();
  const vigenciaId = useId();
  const periodoId = useId();
  const creditoId = useId();
  const condicionesId = useId();
  const obsId = useId();

  useFormValidationAria(formRef, open);

  // Inicializar valores cuando se abre el modal
  useEffect(() => {
    if (!open) return;
    condicionesTouchedRef.current = false;
    setFormError(null);
    setCodigoTaken(null);

    if (cotizacion) {
      setCodigoCotizacion(cotizacion.codigoCotizacion);
      setIdCliente(cotizacion.idCliente);
      setIdOperacion(cotizacion.idOperacion ?? '');
      setIdContacto(cotizacion.idContacto ?? '');
      setAtencionNombre(cotizacion.atencionNombre ?? '');
      setCanalOrigen(cotizacion.canalOrigen);
      setModalidadServicio(cotizacion.modalidadServicio);
      setModalidadOperativa(cotizacion.modalidadOperativa ?? '');
      setMoneda(cotizacion.moneda);
      setIncluyeIgv(cotizacion.incluyeIgv);
      setFechaEmision(cotizacion.fechaEmision);
      setFechaVigencia(cotizacion.fechaVigencia ?? '');
      setPeriodoServicio(cotizacion.periodoServicio ?? '');
      setDiasCredito(cotizacion.diasCredito !== null ? String(cotizacion.diasCredito) : '');
      setCondicionesPago(cotizacion.condicionesPago ?? '');
      setObservaciones(cotizacion.observaciones ?? '');
    } else {
      setCodigoCotizacion('');
      setIdCliente(clientes[0]?.idCliente ?? '');
      setIdOperacion('');
      setIdContacto('');
      setAtencionNombre('');
      setCanalOrigen('CORREO');
      setModalidadServicio('REGULAR');
      setModalidadOperativa('MAQUINA_SECA');
      setMoneda('PEN');
      setIncluyeIgv(false);
      setFechaEmision(todayIsoDate());
      setFechaVigencia(addDaysIsoDate(15));
      setPeriodoServicio('');
      setDiasCredito('30');
      setCondicionesPago(DEFAULT_CONDICIONES_FLOTA);
      setObservaciones('');
    }
  }, [open, cotizacion, clientes]);

  // Prellenar condiciones generales desde Empresa al crear una nueva cotización de flota
  useEffect(() => {
    if (!open || isEdit || condicionesTouchedRef.current) return;
    if (!modalidadServicioUsaOperacion(modalidadServicio)) return;
    setCondicionesPago(buildDefaultCondicionesFlota(empresa?.condicionesCotizacion, incluyeIgv));
  }, [open, isEdit, empresa?.condicionesCotizacion, modalidadServicio, incluyeIgv]);

  // Cargar operaciones y contactos del cliente seleccionado solo cuando la cabecera es visible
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

  // Verificar disponibilidad de código si la cabecera es visible y el usuario escribió uno
  useEffect(() => {
    if (!open || !showCabecera) return;
    const trimmed = codigoCotizacion.trim().toUpperCase();
    if (trimmed.length < 3) {
      setCodigoTaken(null);
      setCheckingCodigo(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setCheckingCodigo(true);
      api
        .checkCotizacionDisponibilidad(
          {
            codigoCotizacion: trimmed,
            ...(cotizacion ? { excludeId: cotizacion.idCotizacion } : {}),
          },
          controller.signal,
        )
        .then((res) => {
          setCodigoTaken(!res.codigoCotizacion.disponible);
        })
        .catch(() => {
          setCodigoTaken(null);
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setCheckingCodigo(false);
          }
        });
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, showCabecera, codigoCotizacion, cotizacion]);

  const handleClienteChange = (nextClienteId: string) => {
    setIdCliente(nextClienteId);
    setIdOperacion('');
    setIdContacto('');
  };

  const handleContactoChange = (nextContactoId: string) => {
    setIdContacto(nextContactoId);
    if (nextContactoId && clienteDetalle) {
      const found = clienteDetalle.contactos.find((c) => c.idContacto === nextContactoId);
      if (found && !atencionNombre.trim()) {
        setAtencionNombre(found.nombre);
      }
    }
  };

  const usaOperacion = modalidadServicioUsaOperacion(modalidadServicio);
  const requiereOperacion = modalidadServicioRequiereOperacion(modalidadServicio);

  const handleModalidadServicioChange = (nextModalidad: ModalidadServicio) => {
    setModalidadServicio(nextModalidad);
    if (!modalidadServicioUsaOperacion(nextModalidad)) {
      setModalidadOperativa('');
      if (!isEdit && !condicionesTouchedRef.current) {
        setCondicionesPago(swapIgvSentence(DEFAULT_CONDICIONES_IMPLEMENTACION, incluyeIgv));
      }
    } else {
      if (modalidadServicioRequiereOperacion(nextModalidad) && !modalidadOperativa) {
        setModalidadOperativa('MAQUINA_SECA');
      }
      if (!isEdit && !condicionesTouchedRef.current) {
        setCondicionesPago(buildDefaultCondicionesFlota(empresa?.condicionesCotizacion, incluyeIgv));
      }
    }
  };

  const handleIncluyeIgvChange = (checked: boolean) => {
    setIncluyeIgv(checked);
    if (!isEdit) {
      setCondicionesPago((prev) => swapIgvSentence(prev, checked));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const form = formRef.current;
    if (form && !form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (showCabecera) {
      if (codigoTaken) {
        setFormError('El código de cotización ya está en uso. Ingrese otro o déjelo vacío.');
        return;
      }

      if (requiereOperacion && !modalidadOperativa) {
        setFormError(
          'Seleccione la modalidad operativa (Máquina Seca o Todo Costo) para Alquiler Regular.',
        );
        return;
      }

      if (fechaVigencia && fechaVigencia < fechaEmision) {
        setFormError('La vigencia no puede ser anterior a la fecha de emisión.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (!isEdit) {
        const createPayload: CreateCotizacionInput = {
          codigoCotizacion: codigoCotizacion.trim() || null,
          idCliente,
          idOperacion: idOperacion || null,
          idContacto: idContacto || null,
          atencionNombre: atencionNombre.trim() || null,
          canalOrigen,
          modalidadServicio,
          modalidadOperativa: usaOperacion ? (modalidadOperativa || null) : null,
          moneda,
          incluyeIgv,
          fechaEmision,
          fechaVigencia: fechaVigencia || null,
          periodoServicio: periodoServicio.trim() || null,
          diasCredito: diasCredito.trim() !== '' ? Number(diasCredito) : null,
          condicionesPago: condicionesPago.trim() || null,
          observaciones: observaciones.trim() || null,
        };
        await onSubmit(createPayload, false);
        return;
      }

      const updatePayload: UpdateCotizacionInput = {};

      if (showCabecera) {
        if (codigoCotizacion.trim()) {
          updatePayload.codigoCotizacion = codigoCotizacion.trim();
        }
        updatePayload.idCliente = idCliente;
        updatePayload.idOperacion = idOperacion || null;
        updatePayload.idContacto = idContacto || null;
        updatePayload.atencionNombre = atencionNombre.trim() || null;
        updatePayload.modalidadServicio = modalidadServicio;
        updatePayload.modalidadOperativa = usaOperacion ? (modalidadOperativa || null) : null;
        updatePayload.fechaEmision = fechaEmision;
        updatePayload.fechaVigencia = fechaVigencia || null;
        updatePayload.periodoServicio = periodoServicio.trim() || null;
      }

      if (showCondiciones) {
        updatePayload.moneda = moneda;
        updatePayload.incluyeIgv = incluyeIgv;
        updatePayload.diasCredito = diasCredito.trim() !== '' ? Number(diasCredito) : null;
        updatePayload.condicionesPago = condicionesPago.trim() || null;
      }

      if (showInterno) {
        updatePayload.canalOrigen = canalOrigen;
        updatePayload.observaciones = observaciones.trim() || null;
      }

      await onSubmit(updatePayload, true);
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'No se pudo guardar la cotización. Intente nuevamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle = !isEdit
    ? 'Nueva cotización'
    : activeSection === 'cabecera'
      ? `Editar cabecera · ${cotizacion?.codigoCotizacion ?? ''}`
      : activeSection === 'condiciones'
        ? `Editar forma de pago · ${cotizacion?.codigoCotizacion ?? ''}`
        : activeSection === 'interno'
          ? `Editar control interno · ${cotizacion?.codigoCotizacion ?? ''}`
          : `Editar cotización ${cotizacion?.codigoCotizacion ?? ''}`;

  const modalSubtitle = !isEdit
    ? 'Registre los datos comerciales y luego agregue los ítems de unidades o servicios desde el tarifario.'
    : activeSection === 'cabecera'
      ? 'Actualice el cliente, sede, contacto, modalidad, fechas y período / alcance de la propuesta.'
      : activeSection === 'condiciones'
        ? 'Actualice moneda, tratamiento de IGV, crédito y condiciones comerciales visibles al cliente.'
        : activeSection === 'interno'
          ? 'Actualice el canal de solicitud y las observaciones internas (no visibles al cliente).'
          : 'Actualice los datos comerciales de la propuesta.';

  const modalSize = activeSection === 'interno' ? 'md' : 'lg';

  return (
    <ModalDialog
      open={open}
      size={modalSize}
      title={modalTitle}
      subtitle={modalSubtitle}
      onClose={onClose}
    >
      <form ref={formRef} className="form-grid" onSubmit={(e) => void handleSubmit(e)} noValidate>
        {formError ? (
          <div className="alert alert--error" role="alert">
            {formError}
          </div>
        ) : null}

        {showCabecera ? (
          <>
            {showSectionHeadings ? (
              <h3 className="form-section-heading">Cabecera de la propuesta</h3>
            ) : null}

            <div className="form-row-2">
              <div className="field">
                <label htmlFor={clienteId}>
                  Cliente <span aria-hidden="true">*</span>
                </label>
                <select
                  id={clienteId}
                  name="idCliente"
                  value={idCliente}
                  onChange={(e) => handleClienteChange(e.target.value)}
                  required
                  data-error={`${clienteId}-err`}
                >
                  <option value="">Seleccione un cliente...</option>
                  {clientes.map((c) => (
                    <option key={c.idCliente} value={c.idCliente}>
                      [{c.codigoPrefijo}] {c.razonSocial}
                    </option>
                  ))}
                </select>
                <span id={`${clienteId}-err`} className="error-msg">
                  Seleccione el cliente que solicita la cotización.
                </span>
              </div>

              <div className="field">
                <label htmlFor={operacionId}>Operación / Sede</label>
                <select
                  id={operacionId}
                  name="idOperacion"
                  value={idOperacion}
                  onChange={(e) => setIdOperacion(e.target.value)}
                  disabled={!idCliente || loadingCliente}
                >
                  <option value="">
                    {loadingCliente ? 'Cargando sedes...' : 'Sin sede específica (general)'}
                  </option>
                  {(clienteDetalle?.operaciones ?? []).map((op) => (
                    <option key={op.idOperacion} value={op.idOperacion}>
                      {op.nombreOperacion} · {op.ciudadSede}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor={contactoId}>Contacto registrado</label>
                <select
                  id={contactoId}
                  name="idContacto"
                  value={idContacto}
                  onChange={(e) => handleContactoChange(e.target.value)}
                  disabled={!idCliente || loadingCliente}
                >
                  <option value="">Opcional / contacto externo</option>
                  {(clienteDetalle?.contactos ?? []).map((ct) => (
                    <option key={ct.idContacto} value={ct.idContacto}>
                      {ct.nombre} ({ct.tipoContacto})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={atencionId}>Atención</label>
                <input
                  id={atencionId}
                  name="atencionNombre"
                  type="text"
                  maxLength={150}
                  value={atencionNombre}
                  onChange={(e) => setAtencionNombre(e.target.value)}
                  placeholder="Ej. Srta. Fiorella Peña — Contratos"
                />
              </div>
            </div>

            <div className="form-row-3">
              <div className="field">
                <label htmlFor={codigoId}>Código de cotización</label>
                <input
                  id={codigoId}
                  name="codigoCotizacion"
                  type="text"
                  maxLength={40}
                  value={codigoCotizacion}
                  onChange={(e) => setCodigoCotizacion(e.target.value.toUpperCase())}
                  className={codigoTaken ? 'input--taken mono' : 'mono'}
                  placeholder="Autogenerado si se deja vacío"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  required={isEdit}
                  aria-describedby={`${codigoId}-hint`}
                  data-error={`${codigoId}-err`}
                />
                <span id={`${codigoId}-hint`} className="field-hint">
                  {isEdit
                    ? 'Código correlativo único.'
                    : 'Déjelo vacío para autogenerar (ej. 2026-G4S-COT-0002).'}
                </span>
                <span id={`${codigoId}-err`} className="error-msg">
                  Ingrese un código válido (letras, números y guiones).
                </span>
                {checkingCodigo ? (
                  <span className="field-status field-status--muted">
                    Verificando disponibilidad...
                  </span>
                ) : codigoTaken === true ? (
                  <span className="field-status field-status--error">
                    Este código ya pertenece a otra cotización activa.
                  </span>
                ) : codigoTaken === false && codigoCotizacion.trim().length >= 3 ? (
                  <span className="field-status field-status--ok">Código disponible.</span>
                ) : null}
              </div>

              <div className="field">
                <label htmlFor={emisionId}>
                  Emisión <span aria-hidden="true">*</span>
                </label>
                <input
                  id={emisionId}
                  name="fechaEmision"
                  type="date"
                  value={fechaEmision}
                  onChange={(e) => setFechaEmision(e.target.value)}
                  required
                  data-error={`${emisionId}-err`}
                />
                <span id={`${emisionId}-err`} className="error-msg">
                  Indique la fecha de emisión.
                </span>
              </div>

              <div className="field">
                <label htmlFor={vigenciaId}>Vigencia</label>
                <input
                  id={vigenciaId}
                  name="fechaVigencia"
                  type="date"
                  min={fechaEmision || undefined}
                  value={fechaVigencia}
                  onChange={(e) => setFechaVigencia(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor={modalidadServId}>
                  Modalidad <span aria-hidden="true">*</span>
                </label>
                <select
                  id={modalidadServId}
                  name="modalidadServicio"
                  value={modalidadServicio}
                  onChange={(e) =>
                    handleModalidadServicioChange(e.target.value as ModalidadServicio)
                  }
                  required
                >
                  {MODALIDADES_SERVICIO.map((m) => (
                    <option key={m} value={m}>
                      {MODALIDAD_SERVICIO_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={modalidadOpId}>
                  Modalidad operativa {requiereOperacion ? <span aria-hidden="true">*</span> : null}
                </label>
                <select
                  id={modalidadOpId}
                  name="modalidadOperativa"
                  value={usaOperacion ? modalidadOperativa : ''}
                  onChange={(e) => setModalidadOperativa(e.target.value as ModalidadOperativa | '')}
                  required={requiereOperacion}
                  disabled={!usaOperacion}
                  aria-describedby={`${modalidadOpId}-hint`}
                >
                  {!usaOperacion ? (
                    <option value="">No aplica</option>
                  ) : (
                    <>
                      {!requiereOperacion ? (
                        <option value="">No aplica (ej. traslado)</option>
                      ) : null}
                      {MODALIDADES_OPERATIVA.map((m) => (
                        <option key={m} value={m}>
                          {MODALIDAD_OPERATIVA_LABELS[m]}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                {!usaOperacion ? (
                  <span id={`${modalidadOpId}-hint`} className="field-hint">
                    No aplica para {MODALIDAD_SERVICIO_LABELS[modalidadServicio].toLowerCase()}.
                  </span>
                ) : null}
              </div>
            </div>

            <div className="field">
              <label htmlFor={periodoId}>Período / Alcance</label>
              <span className="field-hint">
                Referencia comercial visible en la propuesta (ej. JUNIO A DICIEMBRE – SEDE LIMA).
              </span>
              <input
                id={periodoId}
                name="periodoServicio"
                type="text"
                maxLength={160}
                value={periodoServicio}
                onChange={(e) => setPeriodoServicio(e.target.value)}
                placeholder="Ej. DICIEMBRE 2026 A MAYO 2027 — OPERACIÓN SUR"
              />
            </div>
          </>
        ) : null}

        {showCondiciones ? (
          <>
            {showSectionHeadings ? (
              <h3 className="form-section-heading">Forma de pago y condiciones comerciales</h3>
            ) : null}

            <div className="form-row-2">
              <div className="field">
                <label htmlFor={monedaId}>
                  Moneda <span aria-hidden="true">*</span>
                </label>
                <select
                  id={monedaId}
                  name="moneda"
                  value={moneda}
                  onChange={(e) => setMoneda(e.target.value as Moneda)}
                  required
                >
                  {MONEDAS.map((m) => (
                    <option key={m} value={m}>
                      {m === 'PEN' ? 'PEN (Soles)' : 'USD (Dólares)'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={creditoId}>Crédito (días)</label>
                <input
                  id={creditoId}
                  name="diasCredito"
                  type="number"
                  min={0}
                  max={365}
                  step={1}
                  value={diasCredito}
                  onChange={(e) => setDiasCredito(e.target.value)}
                  placeholder="Ej. 30"
                />
              </div>
            </div>

            <label className="checkbox-card" htmlFor={incluyeIgvId}>
              <input
                id={incluyeIgvId}
                name="incluyeIgv"
                type="checkbox"
                checked={incluyeIgv}
                onChange={(e) => handleIncluyeIgvChange(e.target.checked)}
              />
              <span>
                <strong>Las tarifas ingresadas ya incluyen IGV (18%)</strong>
                <span className="field-hint">
                  Desmarque si las tarifas se cotizan más IGV (estándar). Si se marca, el sistema
                  desglosa automáticamente la base imponible y el IGV.
                </span>
              </span>
            </label>

            <div className="field">
              <label htmlFor={condicionesId}>Forma de pago y condiciones comerciales</label>
              <textarea
                id={condicionesId}
                name="condicionesPago"
                className="textarea--lg"
                rows={8}
                maxLength={10000}
                value={condicionesPago}
                onChange={(e) => {
                  condicionesTouchedRef.current = true;
                  setCondicionesPago(e.target.value);
                }}
              />
            </div>
          </>
        ) : null}

        {showInterno ? (
          <>
            {showSectionHeadings ? (
              <h3 className="form-section-heading">Control comercial interno</h3>
            ) : null}

            <div className="field">
              <label htmlFor={canalId}>
                Canal de solicitud <span aria-hidden="true">*</span>
              </label>
              <select
                id={canalId}
                name="canalOrigen"
                value={canalOrigen}
                onChange={(e) => setCanalOrigen(e.target.value as CanalOrigenCotizacion)}
                required
              >
                {CANALES_ORIGEN_COTIZACION.map((ch) => (
                  <option key={ch} value={ch}>
                    {CANAL_ORIGEN_COTIZACION_LABELS[ch]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor={obsId}>Observaciones internas</label>
              <textarea
                id={obsId}
                name="observaciones"
                rows={4}
                maxLength={1500}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Notas de negociación, alcance o requisitos del cliente..."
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
          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting
              ? 'Guardando...'
              : isEdit
                ? 'Guardar cambios'
                : 'Crear cotización'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
