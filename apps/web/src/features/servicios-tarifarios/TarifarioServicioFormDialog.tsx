import {
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  MODALIDADES_OPERATIVA,
  MODALIDADES_SERVICIO,
  MONEDAS,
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
  type UpdateTarifarioServicioInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { api, ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface TarifarioServicioFormDialogProps {
  open: boolean;
  servicios: ServicioDto[];
  tarifa: TarifarioServicioDto | null;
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

export function TarifarioServicioFormDialog({
  open,
  servicios,
  tarifa,
  onClose,
  onSubmit,
}: TarifarioServicioFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const codigoInputRef = useRef<HTMLInputElement>(null);
  const vigenteHastaRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [codigo, setCodigo] = useState('');
  const [idServicio, setIdServicio] = useState('');
  const [tipoUnidad, setTipoUnidad] = useState('');
  const [modalidadServicio, setModalidadServicio] = useState<ModalidadServicio>('REGULAR');
  const [modalidadOperativa, setModalidadOperativa] = useState<ModalidadOperativa>('MAQUINA_SECA');
  const [unidadCobro, setUnidadCobro] = useState<UnidadCobroTarifa>('MENSUAL');
  const [ciudadRuta, setCiudadRuta] = useState('');
  const [kmIncluido, setKmIncluido] = useState('');
  const [moneda, setMoneda] = useState<Moneda>('USD');
  const [tarifaBase, setTarifaBase] = useState('');
  const [tarifaKmAdicional, setTarifaKmAdicional] = useState('');
  const [vigenteDesde, setVigenteDesde] = useState(todayIsoLocal);
  const [vigenteHasta, setVigenteHasta] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [activo, setActivo] = useState(true);

  const [codigoStatus, setCodigoStatus] = useState<CheckState>('idle');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setCodigoStatus('idle');
    codigoInputRef.current?.setCustomValidity('');
    vigenteHastaRef.current?.setCustomValidity('');

    if (tarifa) {
      setCodigo(tarifa.codigo);
      setIdServicio(tarifa.idServicio ?? '');
      setTipoUnidad(tarifa.tipoUnidad);
      setModalidadServicio(tarifa.modalidadServicio);
      setModalidadOperativa(tarifa.modalidadOperativa);
      setUnidadCobro(tarifa.unidadCobro);
      setCiudadRuta(tarifa.ciudadRuta);
      setKmIncluido(tarifa.kmIncluido !== null ? String(tarifa.kmIncluido) : '');
      setMoneda(tarifa.moneda);
      setTarifaBase(tarifa.tarifaBase);
      setTarifaKmAdicional(tarifa.tarifaKmAdicional ?? '');
      setVigenteDesde(tarifa.vigenteDesde);
      setVigenteHasta(tarifa.vigenteHasta ?? '');
      setObservaciones(tarifa.observaciones ?? '');
      setActivo(tarifa.activo);
    } else {
      setCodigo('');
      setIdServicio('');
      setTipoUnidad('Camioneta Pickup');
      setModalidadServicio('REGULAR');
      setModalidadOperativa('MAQUINA_SECA');
      setUnidadCobro('MENSUAL');
      setCiudadRuta('');
      setKmIncluido('');
      setMoneda('USD');
      setTarifaBase('');
      setTarifaKmAdicional('');
      setVigenteDesde(todayIsoLocal());
      setVigenteHasta('');
      setObservaciones('');
      setActivo(true);
    }

    requestAnimationFrame(() => codigoInputRef.current?.focus());
  }, [open, tarifa]);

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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;

    const payload: CreateTarifarioServicioInput = {
      codigo: codigo.trim().toUpperCase().replace(/\s+/g, '-'),
      idServicio: idServicio || null,
      tipoUnidad: tipoUnidad.trim(),
      modalidadServicio,
      modalidadOperativa,
      unidadCobro,
      ciudadRuta: ciudadRuta.trim(),
      kmIncluido: kmIncluido.trim() !== '' ? Number(kmIncluido.trim()) : null,
      moneda,
      tarifaBase: Number(tarifaBase),
      tarifaKmAdicional:
        tarifaKmAdicional.trim() !== '' ? Number(tarifaKmAdicional.trim()) : null,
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
        setErrorMessage('No se pudo guardar la tarifa de servicio.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={tarifa ? 'Editar tarifa comercial de servicio' : 'Nueva tarifa comercial de servicio'}
      subtitle="Tarifas base de venta al cliente según tipo de unidad, modalidad, ruta y KM incluido."
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage && (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="form-row-2">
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
              placeholder="Ej. TAR-REG-PKP-AQP"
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

          <div className="field">
            <label htmlFor={`${idPrefix}-servicio`}>Servicio del catálogo</label>
            <select
              id={`${idPrefix}-servicio`}
              name="idServicio"
              value={idServicio}
              onChange={(e) => setIdServicio(e.target.value)}
            >
              <option value="">Sin vínculo específico (general)</option>
              {servicios
                .filter((s) => s.activo || s.idServicio === tarifa?.idServicio)
                .map((s) => (
                  <option key={s.idServicio} value={s.idServicio}>
                    {s.codigo} · {s.nombreServicio}
                  </option>
                ))}
            </select>
          </div>
        </div>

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
              placeholder="Ej. Camioneta Pickup, SUV, Van"
              required
              minLength={2}
              maxLength={50}
            />
            <datalist id={`${idPrefix}-tipos-unidad`}>
              {TIPOS_UNIDAD_SUGERIDOS.map((tipo) => (
                <option key={tipo} value={tipo} />
              ))}
            </datalist>
            <span className="error-msg">Indique el tipo de unidad (mínimo 2 caracteres).</span>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-ciudad-ruta`}>Ciudad o ruta *</label>
            <input
              id={`${idPrefix}-ciudad-ruta`}
              name="ciudadRuta"
              type="text"
              value={ciudadRuta}
              onChange={(e) => setCiudadRuta(e.target.value)}
              placeholder="Ej. Arequipa Metropolitana, Lima - Cusco"
              required
              minLength={2}
              maxLength={120}
            />
            <span className="error-msg">La ciudad o ruta es obligatoria.</span>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-mod-serv`}>Modalidad comercial *</label>
            <select
              id={`${idPrefix}-mod-serv`}
              name="modalidadServicio"
              value={modalidadServicio}
              onChange={(e) => setModalidadServicio(e.target.value as ModalidadServicio)}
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
            <label htmlFor={`${idPrefix}-mod-op`}>Modalidad operativa *</label>
            <select
              id={`${idPrefix}-mod-op`}
              name="modalidadOperativa"
              value={modalidadOperativa}
              onChange={(e) => setModalidadOperativa(e.target.value as ModalidadOperativa)}
              required
            >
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
            <label htmlFor={`${idPrefix}-km-incluido`}>Kilometraje incluido (km)</label>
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
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-moneda`}>Moneda *</label>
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
            <label htmlFor={`${idPrefix}-tarifa-base`}>Tarifa base ({moneda}) *</label>
            <input
              id={`${idPrefix}-tarifa-base`}
              name="tarifaBase"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={tarifaBase}
              onChange={(e) => setTarifaBase(e.target.value)}
              placeholder="Ej. 2200.00"
              required
            />
            <span className="error-msg">Ingrese una tarifa base válida (≥ 0).</span>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-tarifa-km`}>Tarifa por KM adicional ({moneda})</label>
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
        </div>

        <div className="form-row-2">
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

          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <label className="checkbox-inline" htmlFor={`${idPrefix}-activo`}>
              <input
                id={`${idPrefix}-activo`}
                type="checkbox"
                checked={activo}
                onChange={(e) => setActivo(e.target.checked)}
              />
              Tarifa activa para nuevas cotizaciones
            </label>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-obs`}>Observaciones comerciales</label>
          <textarea
            id={`${idPrefix}-obs`}
            name="observaciones"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            maxLength={500}
            placeholder="Condiciones especiales, exclusiones de peajes o combustible, etc."
          />
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : tarifa ? 'Guardar cambios' : 'Crear tarifa'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
