import {
  CATEGORIA_SERVICIO_LABELS,
  CATEGORIAS_SERVICIO,
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  MODALIDADES_OPERATIVA,
  MODALIDADES_SERVICIO,
  MONEDAS,
  servicioUsaCamposFlota,
  TIPOS_UNIDAD_SUGERIDOS,
  UNIDAD_COBRO_TARIFA_LABELS,
  UNIDADES_COBRO_TARIFA,
  type CreateTarifarioServicioInput,
  type ModalidadOperativa,
  type ModalidadServicio,
  type Moneda,
  type ServicioDto,
  type TarifarioServicioDto,
  type UnidadCobroTarifa,
  type UnidadMedida,
  type UpdateTarifarioServicioInput,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { api, ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface TarifarioServicioFormDialogProps {
  open: boolean;
  servicios: ServicioDto[];
  tarifa: TarifarioServicioDto | null;
  defaultServicioId?: string;
  onClose: () => void;
  onSubmit: (
    data: CreateTarifarioServicioInput | UpdateTarifarioServicioInput,
  ) => Promise<void>;
}

type CheckState = 'idle' | 'checking' | 'available' | 'taken';

const CODIGO_REGEX = /^[A-Z0-9][A-Z0-9-]{1,29}$/;

function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function defaultUnidadCobroFromServicio(unidadMedida: UnidadMedida): UnidadCobroTarifa {
  switch (unidadMedida) {
    case 'MES':
      return 'MENSUAL';
    case 'DIA':
      return 'DIARIO';
    case 'UNIDAD':
      return 'UNIDAD';
    default:
      return 'SERVICIO';
  }
}

function getDescripcionPlaceholder(servicio: ServicioDto | null): string {
  if (!servicio) return 'Ej. Alquiler mensual Pickup 4x4, Almuerzo ejecutivo, Botiquín MTC...';
  switch (servicio.categoria) {
    case 'FLOTA':
      return 'Ej. Camioneta Pickup 4x4 — Máquina Seca (Arequipa Metropolitana)';
    case 'VIATICOS':
      return 'Ej. Almuerzo ejecutivo corporativo en mina / Hospedaje habitación doble';
    case 'CORRECTIVO':
      return 'Ej. Planchado y pintura de paño / Mantenimiento 10,000 km';
    case 'PERSONAL':
      return 'Ej. Conductor profesional relevo con licencia A-IIb';
    case 'ADICIONAL':
      return 'Ej. Botiquín normado MTC / Lavado completo salón y chasis';
    default:
      return 'Ej. Descripción comercial clara del servicio a cotizar';
  }
}

export function TarifarioServicioFormDialog({
  open,
  servicios,
  tarifa,
  defaultServicioId,
  onClose,
  onSubmit,
}: TarifarioServicioFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const servicioSelectRef = useRef<HTMLSelectElement>(null);
  const codigoInputRef = useRef<HTMLInputElement>(null);
  const vigenteHastaRef = useRef<HTMLInputElement>(null);
  const monedaCostoRef = useRef<HTMLSelectElement>(null);
  const idPrefix = useId();

  const [idServicio, setIdServicio] = useState('');
  const [codigo, setCodigo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [unidadCobro, setUnidadCobro] = useState<UnidadCobroTarifa>('MENSUAL');
  const [moneda, setMoneda] = useState<Moneda>('PEN');
  const [tarifaBase, setTarifaBase] = useState('');

  // Campos opcionales de Flota (solo visibles cuando el servicio es de Flota)
  const [tipoUnidad, setTipoUnidad] = useState('');
  const [modalidadServicio, setModalidadServicio] = useState<ModalidadServicio | ''>('');
  const [modalidadOperativa, setModalidadOperativa] = useState<ModalidadOperativa | ''>('');
  const [ciudadRuta, setCiudadRuta] = useState('');
  const [kmIncluido, setKmIncluido] = useState('');
  const [tarifaKmAdicional, setTarifaKmAdicional] = useState('');

  // Referencia de costo y markup (opcional, ej. implementos / correctivos / tercerizados)
  const [usarCostoMarkup, setUsarCostoMarkup] = useState(false);
  const [monedaCosto, setMonedaCosto] = useState<Moneda | ''>('PEN');
  const [costoReferencial, setCostoReferencial] = useState('');
  const [margenMarkupPct, setMargenMarkupPct] = useState('125');

  const [vigenteDesde, setVigenteDesde] = useState(todayIsoLocal);
  const [vigenteHasta, setVigenteHasta] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [activo, setActivo] = useState(true);

  const [codigoStatus, setCodigoStatus] = useState<CheckState>('idle');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  const serviciosByCategory = useMemo(() => {
    const visible = servicios.filter((s) => s.activo || s.idServicio === tarifa?.idServicio);
    return CATEGORIAS_SERVICIO.map((cat) => ({
      categoria: cat,
      label: CATEGORIA_SERVICIO_LABELS[cat],
      items: visible.filter((s) => s.categoria === cat),
    })).filter((g) => g.items.length > 0);
  }, [servicios, tarifa?.idServicio]);

  const selectedServicio = useMemo(
    () => servicios.find((s) => s.idServicio === idServicio) ?? null,
    [servicios, idServicio],
  );

  const usaFlota = useMemo(() => {
    if (selectedServicio) return servicioUsaCamposFlota(selectedServicio);
    if (tarifa) return servicioUsaCamposFlota(tarifa.servicio);
    return false;
  }, [selectedServicio, tarifa]);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setCodigoStatus('idle');
    codigoInputRef.current?.setCustomValidity('');
    vigenteHastaRef.current?.setCustomValidity('');
    monedaCostoRef.current?.setCustomValidity('');

    if (tarifa) {
      setIdServicio(tarifa.idServicio);
      setCodigo(tarifa.codigo);
      setDescripcion(tarifa.descripcion);
      setUnidadCobro(tarifa.unidadCobro);
      setMoneda(tarifa.moneda);
      setTarifaBase(tarifa.tarifaBase);
      setTipoUnidad(tarifa.tipoUnidad ?? '');
      setModalidadServicio(tarifa.modalidadServicio ?? '');
      setModalidadOperativa(tarifa.modalidadOperativa ?? '');
      setCiudadRuta(tarifa.ciudadRuta ?? '');
      setKmIncluido(tarifa.kmIncluido !== null ? String(tarifa.kmIncluido) : '');
      setTarifaKmAdicional(tarifa.tarifaKmAdicional ?? '');
      const hasCostRef = tarifa.costoReferencial !== null || tarifa.margenMarkupPct !== null;
      setUsarCostoMarkup(hasCostRef);
      setMonedaCosto(tarifa.monedaCosto ?? tarifa.moneda);
      setCostoReferencial(tarifa.costoReferencial ?? '');
      setMargenMarkupPct(tarifa.margenMarkupPct ?? '125');
      setVigenteDesde(tarifa.vigenteDesde);
      setVigenteHasta(tarifa.vigenteHasta ?? '');
      setObservaciones(tarifa.observaciones ?? '');
      setActivo(tarifa.activo);
      requestAnimationFrame(() => codigoInputRef.current?.focus());
    } else {
      const preselected = defaultServicioId
        ? servicios.find((s) => s.idServicio === defaultServicioId) ?? null
        : null;
      const preFlota = preselected ? servicioUsaCamposFlota(preselected) : false;
      const preCostMode =
        preselected?.categoria === 'CORRECTIVO' || preselected?.codigo === 'IMPL';

      setIdServicio(preselected?.idServicio ?? '');
      setCodigo('');
      setDescripcion('');
      setUnidadCobro(
        preselected ? defaultUnidadCobroFromServicio(preselected.unidadMedida) : 'SERVICIO',
      );
      setMoneda(preFlota ? 'USD' : 'PEN');
      setTarifaBase('');
      setTipoUnidad(preFlota ? 'Camioneta Pickup' : '');
      setModalidadServicio(preFlota ? 'REGULAR' : '');
      setModalidadOperativa(preFlota ? 'MAQUINA_SECA' : '');
      setCiudadRuta('');
      setKmIncluido('');
      setTarifaKmAdicional('');
      setUsarCostoMarkup(preCostMode);
      setMonedaCosto('PEN');
      setCostoReferencial('');
      setMargenMarkupPct('125');
      setVigenteDesde(todayIsoLocal());
      setVigenteHasta('');
      setObservaciones('');
      setActivo(true);
      requestAnimationFrame(() => servicioSelectRef.current?.focus());
    }
  }, [open, tarifa, defaultServicioId, servicios]);

  const handleServicioChange = (nextId: string) => {
    setIdServicio(nextId);
    const srv = servicios.find((s) => s.idServicio === nextId) ?? null;
    if (!srv || tarifa) return;

    const nextFlota = servicioUsaCamposFlota(srv);
    setUnidadCobro(defaultUnidadCobroFromServicio(srv.unidadMedida));
    if (nextFlota) {
      if (!tipoUnidad) setTipoUnidad('Camioneta Pickup');
      if (!modalidadServicio) {
        setModalidadServicio(srv.codigo === 'ALQ-SPOT' ? 'SPOT' : 'REGULAR');
      }
      if (!modalidadOperativa) setModalidadOperativa('MAQUINA_SECA');
    } else {
      setTipoUnidad('');
      setModalidadServicio('');
      setModalidadOperativa('');
      setKmIncluido('');
      setTarifaKmAdicional('');
    }
    if (srv.categoria === 'CORRECTIVO' || srv.codigo === 'IMPL') {
      setUsarCostoMarkup(true);
    }
  };

  useEffect(() => {
    if (!open) return;
    const normalized = codigo.trim().toUpperCase().replace(/\s+/g, '-');
    if (!CODIGO_REGEX.test(normalized) || (tarifa && normalized === tarifa.codigo)) {
      setCodigoStatus('idle');
      codigoInputRef.current?.setCustomValidity('');
      return;
    }

    const controller = new AbortController();
    setCodigoStatus('checking');
    const timer = window.setTimeout(() => {
      api
        .checkTarifarioServicioDisponibilidad(
          { codigo: normalized, excludeId: tarifa?.idTarifaServicio },
          controller.signal,
        )
        .then((res) => {
          if (res.codigoDisponible) {
            setCodigoStatus('available');
            codigoInputRef.current?.setCustomValidity('');
          } else {
            setCodigoStatus('taken');
            codigoInputRef.current?.setCustomValidity('Este código de tarifa ya existe.');
          }
        })
        .catch(() => setCodigoStatus('idle'));
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, codigo, tarifa]);

  useEffect(() => {
    if (!open || !vigenteHastaRef.current) return;
    if (vigenteDesde && vigenteHasta && vigenteHasta < vigenteDesde) {
      vigenteHastaRef.current.setCustomValidity(
        'La fecha fin de vigencia no puede ser anterior a la fecha de inicio.',
      );
    } else {
      vigenteHastaRef.current.setCustomValidity('');
    }
  }, [open, vigenteDesde, vigenteHasta]);

  useEffect(() => {
    if (!open || !monedaCostoRef.current) return;
    if (usarCostoMarkup && costoReferencial.trim() !== '' && !monedaCosto) {
      monedaCostoRef.current.setCustomValidity(
        'Seleccione la moneda de costo cuando registra un costo referencial.',
      );
    } else {
      monedaCostoRef.current.setCustomValidity('');
    }
  }, [open, usarCostoMarkup, costoReferencial, monedaCosto]);

  const precioSugerido = useMemo(() => {
    if (!usarCostoMarkup) return null;
    const c = Number(costoReferencial);
    const m = Number(margenMarkupPct);
    if (!costoReferencial.trim() || !margenMarkupPct.trim()) return null;
    if (!Number.isFinite(c) || !Number.isFinite(m) || c < 0 || m < 0) return null;
    return (Math.round(c * (m / 100) * 100) / 100).toFixed(2);
  }, [usarCostoMarkup, costoReferencial, margenMarkupPct]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;

    const payload: CreateTarifarioServicioInput = {
      codigo: codigo.trim().toUpperCase().replace(/\s+/g, '-'),
      idServicio,
      descripcion: descripcion.trim(),
      unidadCobro,
      moneda,
      tarifaBase: Number(tarifaBase),
      monedaCosto:
        usarCostoMarkup && costoReferencial.trim() !== '' ? (monedaCosto || null) : null,
      costoReferencial:
        usarCostoMarkup && costoReferencial.trim() !== ''
          ? Number(costoReferencial.trim())
          : null,
      margenMarkupPct:
        usarCostoMarkup && margenMarkupPct.trim() !== ''
          ? Number(margenMarkupPct.trim())
          : null,
      tipoUnidad: usaFlota ? tipoUnidad.trim() || null : null,
      modalidadServicio: usaFlota ? modalidadServicio || null : null,
      modalidadOperativa: usaFlota ? modalidadOperativa || null : null,
      ciudadRuta: ciudadRuta.trim() || null,
      kmIncluido: usaFlota && kmIncluido.trim() !== '' ? Number(kmIncluido.trim()) : null,
      tarifaKmAdicional:
        usaFlota && tarifaKmAdicional.trim() !== '' ? Number(tarifaKmAdicional.trim()) : null,
      vigenteDesde,
      vigenteHasta: vigenteHasta.trim() !== '' ? vigenteHasta.trim() : null,
      observaciones: observaciones.trim() ? observaciones.trim() : null,
      activo,
    };

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSubmit(payload);
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No se pudo guardar la tarifa de venta.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      size="lg"
      onClose={onClose}
      title={tarifa ? 'Editar tarifa de venta' : 'Nueva tarifa de venta al cliente'}
      subtitle="Elige primero el servicio base; el formulario mostrará automáticamente solo los campos que corresponden a ese servicio."
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage && (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-servicio`}>Servicio del catálogo *</label>
            <select
              ref={servicioSelectRef}
              id={`${idPrefix}-servicio`}
              name="idServicio"
              value={idServicio}
              onChange={(e) => handleServicioChange(e.target.value)}
              required
              aria-describedby={`${idPrefix}-srv-hint`}
            >
              <option value="" disabled>
                Seleccione un servicio...
              </option>
              {serviciosByCategory.map((group) => (
                <optgroup key={group.categoria} label={group.label}>
                  {group.items.map((s) => (
                    <option key={s.idServicio} value={s.idServicio}>
                      {s.nombreServicio} ({s.codigo})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <span id={`${idPrefix}-srv-hint`} className="field-hint">
              {selectedServicio
                ? usaFlota
                  ? 'Servicio de flota: habilita tipo de vehículo, modalidad y kilometraje.'
                  : 'Servicio estándar: solo requiere descripción comercial y precio de venta.'
                : 'Define qué tipo de tarifa vas a crear.'}
            </span>
            <span className="error-msg">Debe seleccionar un servicio del catálogo.</span>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-codigo`}>Código de tarifa *</label>
            <input
              ref={codigoInputRef}
              id={`${idPrefix}-codigo`}
              name="codigo"
              type="text"
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value.toUpperCase());
                e.target.setCustomValidity('');
              }}
              placeholder={usaFlota ? 'Ej. TAR-REG-PKP-AQP' : 'Ej. TAR-ALIM-01, IMP-BOT-01'}
              required
              minLength={2}
              maxLength={30}
              pattern="[A-Za-z0-9][A-Za-z0-9\-\s]{1,29}"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              className={codigoStatus === 'taken' ? 'input--taken' : undefined}
            />
            <span className="error-msg">
              {codigoStatus === 'taken'
                ? 'Este código ya está registrado en otra tarifa activa.'
                : 'Ingrese entre 2 y 30 caracteres alfanuméricos o guion.'}
            </span>
            {codigoStatus === 'checking' && (
              <span className="field-status field-status--muted">Verificando código...</span>
            )}
            {codigoStatus === 'available' && (
              <span className="field-status field-status--ok">Código disponible</span>
            )}
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-descripcion`}>Descripción comercial de la tarifa *</label>
          <input
            id={`${idPrefix}-descripcion`}
            name="descripcion"
            type="text"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder={getDescripcionPlaceholder(selectedServicio)}
            required
            minLength={2}
            maxLength={200}
          />
          <span className="error-msg">
            Ingrese una descripción clara para identificar la tarifa al cotizar (mín. 2 caracteres).
          </span>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label htmlFor={`${idPrefix}-unidad-cobro`}>Unidad de cobro *</label>
            <select
              id={`${idPrefix}-unidad-cobro`}
              name="unidadCobro"
              value={unidadCobro}
              onChange={(e) => setUnidadCobro(e.target.value as UnidadCobroTarifa)}
              required
            >
              {UNIDADES_COBRO_TARIFA.map((u) => (
                <option key={u} value={u}>
                  {UNIDAD_COBRO_TARIFA_LABELS[u]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-moneda`}>Moneda de venta *</label>
            <select
              id={`${idPrefix}-moneda`}
              name="moneda"
              value={moneda}
              onChange={(e) => setMoneda(e.target.value as Moneda)}
              required
            >
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {m === 'PEN' ? 'PEN (Soles S/)' : 'USD (Dólares $)'}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-tarifa-base`}>Precio de venta ({moneda}) *</label>
            <input
              id={`${idPrefix}-tarifa-base`}
              name="tarifaBase"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={tarifaBase}
              onChange={(e) => setTarifaBase(e.target.value)}
              placeholder="Ej. 140.00"
              required
            />
            <span className="error-msg">Ingrese un precio de venta válido (≥ 0).</span>
          </div>
        </div>

        {usaFlota ? (
          <fieldset className="requirements-fieldset">
            <legend>Datos de Flota, Modalidad y Kilometraje</legend>
            <div className="form-grid" style={{ marginTop: '0.5rem' }}>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-tipo-unidad`}>Tipo de unidad *</label>
                  <input
                    id={`${idPrefix}-tipo-unidad`}
                    name="tipoUnidad"
                    type="text"
                    list={`${idPrefix}-tipos-unidad`}
                    value={tipoUnidad}
                    onChange={(e) => setTipoUnidad(e.target.value)}
                    placeholder="Ej. Camioneta Pickup, SUV, Sedán"
                    required
                    minLength={2}
                    maxLength={50}
                  />
                  <datalist id={`${idPrefix}-tipos-unidad`}>
                    {TIPOS_UNIDAD_SUGERIDOS.map((tipo) => (
                      <option key={tipo} value={tipo} />
                    ))}
                  </datalist>
                  <span className="error-msg">
                    Indique el tipo de unidad (sin placa; la placa entra al cotizar u operar).
                  </span>
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-ciudad-ruta`}>Ciudad o ruta</label>
                  <input
                    id={`${idPrefix}-ciudad-ruta`}
                    name="ciudadRuta"
                    type="text"
                    value={ciudadRuta}
                    onChange={(e) => setCiudadRuta(e.target.value)}
                    placeholder="Ej. Arequipa Metropolitana, Lima - Cusco"
                    maxLength={120}
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-mod-serv`}>Modalidad</label>
                  <select
                    id={`${idPrefix}-mod-serv`}
                    name="modalidadServicio"
                    value={modalidadServicio}
                    onChange={(e) =>
                      setModalidadServicio(e.target.value as ModalidadServicio | '')
                    }
                  >
                    <option value="">Opcional / General</option>
                    {MODALIDADES_SERVICIO.map((m) => (
                      <option key={m} value={m}>
                        {MODALIDAD_SERVICIO_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-mod-op`}>Operación</label>
                  <select
                    id={`${idPrefix}-mod-op`}
                    name="modalidadOperativa"
                    value={modalidadOperativa}
                    onChange={(e) =>
                      setModalidadOperativa(e.target.value as ModalidadOperativa | '')
                    }
                  >
                    <option value="">Opcional / No aplica</option>
                    {MODALIDADES_OPERATIVA.map((m) => (
                      <option key={m} value={m}>
                        {MODALIDAD_OPERATIVA_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-km-incluido`}>KM libre incluido</label>
                  <input
                    id={`${idPrefix}-km-incluido`}
                    name="kmIncluido"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={999999}
                    step={1}
                    value={kmIncluido}
                    onChange={(e) => setKmIncluido(e.target.value)}
                    placeholder="Ej. 4500 (vacío si ilimitado)"
                  />
                  <span className="error-msg">Ingrese un entero mayor o igual a 0.</span>
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-tarifa-km`}>KM adicional ({moneda})</label>
                  <input
                    id={`${idPrefix}-tarifa-km`}
                    name="tarifaKmAdicional"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.0001"
                    value={tarifaKmAdicional}
                    onChange={(e) => setTarifaKmAdicional(e.target.value)}
                    placeholder="Ej. 0.45"
                  />
                  <span className="error-msg">Ingrese un monto válido (≥ 0, hasta 4 decimales).</span>
                </div>
              </div>
            </div>
          </fieldset>
        ) : (
          <div className="field">
            <label htmlFor={`${idPrefix}-ciudad-ruta-gen`}>Sede o cobertura (opcional)</label>
            <input
              id={`${idPrefix}-ciudad-ruta-gen`}
              name="ciudadRuta"
              type="text"
              value={ciudadRuta}
              onChange={(e) => setCiudadRuta(e.target.value)}
              placeholder="Ej. Arequipa, Mina Cerro Verde o vacío si aplica a todas las sedes"
              maxLength={120}
            />
          </div>
        )}

        <fieldset className="requirements-fieldset">
          <legend>Referencia de costo y margen (opcional)</legend>
          <label
            className="checkbox-inline"
            htmlFor={`${idPrefix}-usar-costo`}
            style={{ marginTop: '0.35rem' }}
          >
            <input
              id={`${idPrefix}-usar-costo`}
              type="checkbox"
              checked={usarCostoMarkup}
              onChange={(e) => setUsarCostoMarkup(e.target.checked)}
            />
            <span>Registrar costo referencial y margen (útil para implementos y correctivos)</span>
          </label>

          {usarCostoMarkup ? (
            <div className="form-grid" style={{ marginTop: '0.6rem' }}>
              <div className="form-row-3">
                <div className="field">
                  <label htmlFor={`${idPrefix}-moneda-costo`}>Moneda de costo</label>
                  <select
                    ref={monedaCostoRef}
                    id={`${idPrefix}-moneda-costo`}
                    name="monedaCosto"
                    value={monedaCosto}
                    onChange={(e) => setMonedaCosto(e.target.value as Moneda | '')}
                  >
                    <option value="">Seleccione...</option>
                    {MONEDAS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <span className="error-msg">Seleccione moneda de costo (PEN o USD).</span>
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-costo-ref`}>Costo referencial</label>
                  <input
                    id={`${idPrefix}-costo-ref`}
                    name="costoReferencial"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={costoReferencial}
                    onChange={(e) => setCostoReferencial(e.target.value)}
                    placeholder="Ej. 65.00"
                  />
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-markup`}>Margen / Markup (%)</label>
                  <input
                    id={`${idPrefix}-markup`}
                    name="margenMarkupPct"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={1000}
                    step="0.01"
                    value={margenMarkupPct}
                    onChange={(e) => setMargenMarkupPct(e.target.value)}
                    placeholder="Ej. 125"
                  />
                </div>
              </div>

              {precioSugerido !== null ? (
                <div className="calc-preview-bar" aria-live="polite">
                  <div>
                    <span className="detail-mini-label">
                      Precio sugerido ({monedaCosto || moneda})
                    </span>
                    <strong className="mono">
                      {monedaCosto || moneda} {precioSugerido}
                    </strong>
                  </div>
                  {monedaCosto === moneda ? (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => setTarifaBase(precioSugerido)}
                    >
                      Usar como precio de venta
                    </button>
                  ) : (
                    <span className="field-hint">
                      Moneda de costo ({monedaCosto}) distinta a venta ({moneda}): aplique tipo de
                      cambio en el precio de venta.
                    </span>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
        </fieldset>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-vigente-desde`}>Vigente desde *</label>
            <input
              id={`${idPrefix}-vigente-desde`}
              name="vigenteDesde"
              type="date"
              value={vigenteDesde}
              onChange={(e) => setVigenteDesde(e.target.value)}
              required
            />
            <span className="error-msg">Indique la fecha de inicio de vigencia.</span>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-vigente-hasta`}>Vigente hasta</label>
            <input
              ref={vigenteHastaRef}
              id={`${idPrefix}-vigente-hasta`}
              name="vigenteHasta"
              type="date"
              value={vigenteHasta}
              onChange={(e) => {
                setVigenteHasta(e.target.value);
                e.target.setCustomValidity('');
              }}
            />
            <span className="error-msg">
              La fecha fin de vigencia no puede ser anterior a la fecha de inicio.
            </span>
          </div>
        </div>

        <label className="checkbox-inline" htmlFor={`${idPrefix}-activo`}>
          <input
            id={`${idPrefix}-activo`}
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          Tarifa activa para nuevas cotizaciones
        </label>

        <div className="field">
          <label htmlFor={`${idPrefix}-obs`}>Observaciones comerciales</label>
          <textarea
            id={`${idPrefix}-obs`}
            name="observaciones"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            maxLength={500}
            placeholder="Condiciones especiales, inclusiones o notas para comercial..."
          />
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : tarifa ? 'Guardar cambios' : 'Crear tarifa de venta'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
