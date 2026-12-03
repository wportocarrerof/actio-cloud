import {
  MONEDAS,
  servicioUsaCamposFlota,
  TIPOS_UNIDAD_SUGERIDOS,
  UNIDAD_COBRO_TARIFA_LABELS,
  UNIDADES_COBRO_TARIFA,
  type CreateTarifarioServicioInput,
  type Moneda,
  type ProveedorDto,
  type ServicioDto,
  type TarifarioServicioDto,
  type UnidadCobroTarifa,
  type UnidadMedida,
  type UpdateTarifarioServicioInput,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface TarifarioServicioFormDialogProps {
  open: boolean;
  servicios: ServicioDto[];
  proveedores: ProveedorDto[];
  tarifa: TarifarioServicioDto | null;
  defaultServicioId?: string;
  defaultProveedorId?: string;
  lockProveedor?: boolean;
  onClose: () => void;
  onSubmit: (
    data: CreateTarifarioServicioInput | UpdateTarifarioServicioInput,
  ) => Promise<void>;
}

const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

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

export function TarifarioServicioFormDialog({
  open,
  servicios,
  proveedores,
  tarifa,
  defaultServicioId,
  defaultProveedorId,
  lockProveedor = false,
  onClose,
  onSubmit,
}: TarifarioServicioFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const servicioSelectRef = useRef<HTMLSelectElement>(null);
  const descripcionInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [idServicio, setIdServicio] = useState('');
  const [idProveedor, setIdProveedor] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [unidadCobro, setUnidadCobro] = useState<UnidadCobroTarifa>('MENSUAL');
  const [moneda, setMoneda] = useState<Moneda>('PEN');
  const [costoReferencial, setCostoReferencial] = useState('');
  const [tarifaBase, setTarifaBase] = useState('');

  // Campos opcionales (colapsados por defecto)
  const [tipoUnidad, setTipoUnidad] = useState('');
  const [kmIncluido, setKmIncluido] = useState('');
  const [tarifaKmAdicional, setTarifaKmAdicional] = useState('');
  const [ciudadRuta, setCiudadRuta] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [activo, setActivo] = useState(true);

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  const serviciosVisibles = useMemo(
    () =>
      [...servicios.filter((s) => s.activo || s.idServicio === tarifa?.idServicio)].sort((a, b) =>
        textCollator.compare(a.nombreServicio, b.nombreServicio),
      ),
    [servicios, tarifa?.idServicio],
  );

  const proveedoresVisibles = useMemo(
    () =>
      [...proveedores.filter((p) => p.activo || p.idProveedor === tarifa?.idProveedor)].sort(
        (a, b) => textCollator.compare(a.nomProveedor, b.nomProveedor),
      ),
    [proveedores, tarifa?.idProveedor],
  );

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

    if (tarifa) {
      setIdServicio(tarifa.idServicio);
      setIdProveedor(tarifa.idProveedor ?? '');
      setDescripcion(tarifa.descripcion);
      setUnidadCobro(tarifa.unidadCobro);
      setMoneda(tarifa.moneda);
      setCostoReferencial(tarifa.costoReferencial ?? '');
      setTarifaBase(tarifa.tarifaBase);
      setTipoUnidad(tarifa.tipoUnidad ?? '');
      setKmIncluido(tarifa.kmIncluido !== null ? String(tarifa.kmIncluido) : '');
      setTarifaKmAdicional(tarifa.tarifaKmAdicional ?? '');
      setCiudadRuta(tarifa.ciudadRuta ?? '');
      setObservaciones(tarifa.observaciones ?? '');
      setActivo(tarifa.activo);
      requestAnimationFrame(() => descripcionInputRef.current?.focus());
    } else {
      const preselected = defaultServicioId
        ? servicios.find((s) => s.idServicio === defaultServicioId) ?? null
        : null;
      const preFlota = preselected ? servicioUsaCamposFlota(preselected) : false;

      setIdServicio(preselected?.idServicio ?? '');
      setIdProveedor(defaultProveedorId ?? '');
      setDescripcion('');
      setUnidadCobro(
        preselected ? defaultUnidadCobroFromServicio(preselected.unidadMedida) : 'DIARIO',
      );
      setMoneda(preFlota ? 'USD' : 'PEN');
      setCostoReferencial('');
      setTarifaBase('');
      setTipoUnidad('');
      setKmIncluido('');
      setTarifaKmAdicional('');
      setCiudadRuta('');
      setObservaciones('');
      setActivo(true);
      requestAnimationFrame(() => {
        if (preselected) descripcionInputRef.current?.focus();
        else servicioSelectRef.current?.focus();
      });
    }
  }, [open, tarifa, defaultServicioId, defaultProveedorId, servicios]);

  const handleServicioChange = (nextId: string) => {
    setIdServicio(nextId);
    const srv = servicios.find((s) => s.idServicio === nextId);
    if (!srv) return;
    if (!tarifa) {
      setUnidadCobro(defaultUnidadCobroFromServicio(srv.unidadMedida));
      setMoneda(servicioUsaCamposFlota(srv) ? 'USD' : 'PEN');
    }
    if (!servicioUsaCamposFlota(srv)) {
      setTipoUnidad('');
      setKmIncluido('');
      setTarifaKmAdicional('');
    }
  };

  const margenPreview = useMemo(() => {
    const costo = costoReferencial.trim() !== '' ? Number(costoReferencial) : null;
    const venta = tarifaBase.trim() !== '' ? Number(tarifaBase) : null;
    if (costo === null || venta === null || !Number.isFinite(costo) || !Number.isFinite(venta)) {
      return null;
    }
    const diff = venta - costo;
    const pct = costo > 0 ? (diff / costo) * 100 : null;
    return { diff, pct };
  }, [costoReferencial, tarifaBase]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const form = formRef.current;
    if (form && !form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setBusy(true);
    try {
      const hasCosto = costoReferencial.trim() !== '';
      const payload: CreateTarifarioServicioInput = {
        idServicio,
        idProveedor: idProveedor || null,
        descripcion: descripcion.trim(),
        unidadCobro,
        moneda,
        tarifaBase: Number(tarifaBase),
        costoReferencial: hasCosto ? Number(costoReferencial) : null,
        monedaCosto: hasCosto ? moneda : null,
        tipoUnidad: usaFlota && tipoUnidad.trim() ? tipoUnidad.trim() : null,
        kmIncluido: usaFlota && kmIncluido.trim() !== '' ? Number(kmIncluido) : null,
        tarifaKmAdicional:
          usaFlota && tarifaKmAdicional.trim() !== '' ? Number(tarifaKmAdicional) : null,
        ciudadRuta: ciudadRuta.trim() || null,
        observaciones: observaciones.trim() || null,
        activo,
      };

      await onSubmit(payload);
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'No se pudo guardar la tarifa.',
      );
    } finally {
      setBusy(false);
    }
  };

  const hasOptionalDetails = Boolean(
    tipoUnidad || kmIncluido || tarifaKmAdicional || ciudadRuta || observaciones,
  );

  return (
    <ModalDialog
      open={open}
      title={tarifa ? 'Editar tarifa' : 'Nueva tarifa'}
      subtitle="Asocia un servicio con su proveedor (o ACTIO Propio), costo y precio de venta."
      onClose={onClose}
      size="md"
    >
      <form ref={formRef} className="form-grid" onSubmit={(e) => void handleSubmit(e)} noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-srv`}>
              Servicio <span aria-hidden="true">*</span>
            </label>
            <select
              ref={servicioSelectRef}
              id={`${idPrefix}-srv`}
              name="idServicio"
              required
              value={idServicio}
              onChange={(e) => handleServicioChange(e.target.value)}
              data-error={`${idPrefix}-srv-err`}
            >
              <option value="">Selecciona un servicio...</option>
              {serviciosVisibles.map((s) => (
                <option key={s.idServicio} value={s.idServicio}>
                  {s.nombreServicio}
                </option>
              ))}
            </select>
            <span id={`${idPrefix}-srv-err`} className="error-msg">
              Selecciona un servicio.
            </span>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-prov`}>Proveedor</label>
            <select
              id={`${idPrefix}-prov`}
              name="idProveedor"
              value={idProveedor}
              disabled={lockProveedor}
              onChange={(e) => setIdProveedor(e.target.value)}
            >
              <option value="">ACTIO (Propio)</option>
              {proveedoresVisibles.map((p) => (
                <option key={p.idProveedor} value={p.idProveedor}>
                  {p.nomProveedor}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-desc`}>
            Descripción de la tarifa <span aria-hidden="true">*</span>
          </label>
          <input
            ref={descripcionInputRef}
            id={`${idPrefix}-desc`}
            name="descripcion"
            type="text"
            required
            minLength={2}
            maxLength={200}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder={
              usaFlota
                ? 'Ej. Alquiler Camioneta 4x4 mensual / Alquiler Sedán diario'
                : 'Ej. Habitación doble corporativa / Lavado completo'
            }
            data-error={`${idPrefix}-desc-err`}
          />
          <span id={`${idPrefix}-desc-err`} className="error-msg">
            Ingresa una descripción clara (mínimo 2 caracteres).
          </span>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-cobro`}>
              Cobro <span aria-hidden="true">*</span>
            </label>
            <select
              id={`${idPrefix}-cobro`}
              name="unidadCobro"
              required
              value={unidadCobro}
              onChange={(e) => setUnidadCobro(e.target.value as UnidadCobroTarifa)}
            >
              {UNIDADES_COBRO_TARIFA.map((u) => (
                <option key={u} value={u}>
                  {UNIDAD_COBRO_TARIFA_LABELS[u]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-moneda`}>
              Moneda <span aria-hidden="true">*</span>
            </label>
            <select
              id={`${idPrefix}-moneda`}
              name="moneda"
              required
              value={moneda}
              onChange={(e) => setMoneda(e.target.value as Moneda)}
            >
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {m === 'PEN' ? 'Soles (PEN)' : 'Dólares (USD)'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-costo`}>Costo proveedor ({moneda})</label>
            <input
              id={`${idPrefix}-costo`}
              name="costoReferencial"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={costoReferencial}
              onChange={(e) => setCostoReferencial(e.target.value)}
              placeholder="Opcional (ej. 140.00)"
            />
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-venta`}>
              Precio de venta ({moneda}) <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${idPrefix}-venta`}
              name="tarifaBase"
              type="number"
              required
              min={0}
              step="0.01"
              inputMode="decimal"
              value={tarifaBase}
              onChange={(e) => setTarifaBase(e.target.value)}
              placeholder="Ej. 165.00"
              data-error={`${idPrefix}-venta-err`}
            />
            <span id={`${idPrefix}-venta-err`} className="error-msg">
              Ingresa un precio de venta válido.
            </span>
          </div>
        </div>

        {margenPreview ? (
          <div className="calc-preview-bar" aria-live="polite">
            <div>
              <span className="detail-mini-label">Margen estimado (venta − costo)</span>
              <strong className={`mono ${margenPreview.diff < 0 ? 'text-danger' : ''}`}>
                {moneda} {moneyFmt.format(margenPreview.diff)}
                {margenPreview.pct !== null
                  ? ` (${margenPreview.pct >= 0 ? '+' : ''}${margenPreview.pct.toFixed(1)}%)`
                  : ''}
              </strong>
            </div>
          </div>
        ) : null}

        <details className="advanced-section" open={hasOptionalDetails}>
          <summary>Detalles opcionales {usaFlota ? '(tipo de unidad, KM, ruta)' : '(ruta, notas)'}</summary>
          <div className="form-grid" style={{ marginTop: '0.75rem' }}>
            {usaFlota ? (
              <div className="form-row-3">
                <div className="field">
                  <label htmlFor={`${idPrefix}-tipo-u`}>Tipo de unidad</label>
                  <input
                    id={`${idPrefix}-tipo-u`}
                    name="tipoUnidad"
                    type="text"
                    list={`${idPrefix}-tipos-list`}
                    maxLength={50}
                    value={tipoUnidad}
                    onChange={(e) => setTipoUnidad(e.target.value)}
                    placeholder="Ej. Camioneta Pickup"
                  />
                  <datalist id={`${idPrefix}-tipos-list`}>
                    {TIPOS_UNIDAD_SUGERIDOS.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-km`}>KM libre</label>
                  <input
                    id={`${idPrefix}-km`}
                    name="kmIncluido"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={kmIncluido}
                    onChange={(e) => setKmIncluido(e.target.value)}
                    placeholder="Ej. 4500"
                  />
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-km-ad`}>KM adicional</label>
                  <input
                    id={`${idPrefix}-km-ad`}
                    name="tarifaKmAdicional"
                    type="number"
                    min={0}
                    step="0.0001"
                    inputMode="decimal"
                    value={tarifaKmAdicional}
                    onChange={(e) => setTarifaKmAdicional(e.target.value)}
                    placeholder="Ej. 0.45"
                  />
                </div>
              </div>
            ) : null}

            <div className="field">
              <label htmlFor={`${idPrefix}-ruta`}>Sede / Ruta</label>
              <input
                id={`${idPrefix}-ruta`}
                name="ciudadRuta"
                type="text"
                maxLength={120}
                value={ciudadRuta}
                onChange={(e) => setCiudadRuta(e.target.value)}
                placeholder="Ej. Arequipa / Lima"
              />
            </div>

            <div className="field">
              <label htmlFor={`${idPrefix}-obs`}>Observaciones</label>
              <textarea
                id={`${idPrefix}-obs`}
                name="observaciones"
                rows={2}
                maxLength={500}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Condiciones o notas adicionales..."
              />
            </div>
          </div>
        </details>

        {tarifa ? (
          <div className="checkbox-field">
            <input
              id={`${idPrefix}-activo`}
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
            />
            <label htmlFor={`${idPrefix}-activo`}>Tarifa activa</label>
          </div>
        ) : null}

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
