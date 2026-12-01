import {
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  TIPOS_UNIDAD_SUGERIDOS,
  UNIDAD_COBRO_TARIFA_LABELS,
  UNIDADES_COBRO_TARIFA,
  type CotizacionDetalleDto,
  type CotizacionItemDto,
  type CreateCotizacionItemInput,
  type ProveedorDto,
  type ServicioDto,
  type TarifarioServicioDto,
  type UnidadCobroTarifa,
  type UpdateCotizacionItemInput,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface CotizacionItemFormDialogProps {
  open: boolean;
  cotizacion: CotizacionDetalleDto;
  item: CotizacionItemDto | null;
  tarifas: TarifarioServicioDto[];
  servicios: ServicioDto[];
  proveedores: ProveedorDto[];
  onClose: () => void;
  onSubmit: (
    data: CreateCotizacionItemInput | UpdateCotizacionItemInput,
    isEdit: boolean,
  ) => Promise<void>;
}

const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function CotizacionItemFormDialog({
  open,
  cotizacion,
  item,
  tarifas,
  servicios,
  proveedores,
  onClose,
  onSubmit,
}: CotizacionItemFormDialogProps) {
  const isEdit = Boolean(item);
  const formRef = useRef<HTMLFormElement>(null);

  const [idTarifaServicio, setIdTarifaServicio] = useState('');
  const [idServicio, setIdServicio] = useState('');
  const [idProveedorAsignado, setIdProveedorAsignado] = useState('');
  const [tipoUnidad, setTipoUnidad] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [cantidadUnidades, setCantidadUnidades] = useState('1');
  const [cantidadPeriodos, setCantidadPeriodos] = useState('1');
  const [unidadCobro, setUnidadCobro] = useState<UnidadCobroTarifa>('MENSUAL');
  const [tarifaPactada, setTarifaPactada] = useState('');
  const [kmLibreIncluido, setKmLibreIncluido] = useState('');
  const [tarifaKmExcedente, setTarifaKmExcedente] = useState('');
  const [tarifaProveedorPactada, setTarifaProveedorPactada] = useState('');
  const [rutaOSede, setRutaOSede] = useState('');
  const [observaciones, setObservaciones] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const tarifaId = useId();
  const servicioId = useId();
  const tipoUnidadId = useId();
  const tipoUnidadListId = useId();
  const descripcionId = useId();
  const cantidadUnidId = useId();
  const cantidadPerId = useId();
  const unidadCobroId = useId();
  const tarifaPactadaId = useId();
  const kmLibreId = useId();
  const kmExcedenteId = useId();
  const rutaId = useId();
  const proveedorId = useId();
  const tarifaProvId = useId();
  const obsId = useId();

  useFormValidationAria(formRef, open);

  // Ordenar tarifas priorizando coincidencia con moneda y modalidad de la cotización
  const sortedTarifas = useMemo(() => {
    const activeTarifas = tarifas.filter((t) => t.activo);
    return [...activeTarifas].sort((a, b) => {
      const scoreA =
        (a.moneda === cotizacion.moneda ? 2 : 0) +
        (a.modalidadServicio === cotizacion.modalidadServicio ? 1 : 0);
      const scoreB =
        (b.moneda === cotizacion.moneda ? 2 : 0) +
        (b.modalidadServicio === cotizacion.modalidadServicio ? 1 : 0);
      return scoreB - scoreA;
    });
  }, [tarifas, cotizacion.moneda, cotizacion.modalidadServicio]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);

    if (item) {
      setIdTarifaServicio(item.idTarifaServicio ?? '');
      setIdServicio(item.idServicio ?? '');
      setIdProveedorAsignado(item.idProveedorAsignado ?? '');
      setTipoUnidad(item.tipoUnidad);
      setDescripcion(item.descripcion);
      setCantidadUnidades(String(item.cantidadUnidades));
      setCantidadPeriodos(String(Number(item.cantidadPeriodos)));
      setUnidadCobro(item.unidadCobro);
      setTarifaPactada(item.tarifaPactada);
      setKmLibreIncluido(item.kmLibreIncluido !== null ? String(item.kmLibreIncluido) : '');
      setTarifaKmExcedente(item.tarifaKmExcedente ?? '');
      setTarifaProveedorPactada(item.tarifaProveedorPactada ?? '');
      setRutaOSede(item.rutaOSede ?? '');
      setObservaciones(item.observaciones ?? '');
    } else {
      setIdTarifaServicio('');
      setIdServicio('');
      setIdProveedorAsignado('');
      setTipoUnidad('');
      setDescripcion('');
      setCantidadUnidades('1');
      setCantidadPeriodos('1');
      setUnidadCobro(cotizacion.modalidadServicio === 'SPOT' ? 'DIARIO' : 'MENSUAL');
      setTarifaPactada('');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
      setTarifaProveedorPactada('');
      setRutaOSede(cotizacion.operacion?.ciudadSede ?? '');
      setObservaciones('');
    }
  }, [open, item, cotizacion.modalidadServicio, cotizacion.operacion?.ciudadSede]);

  const handleTarifaSelect = (selectedId: string) => {
    setIdTarifaServicio(selectedId);
    if (!selectedId) return;
    const found = tarifas.find((t) => t.idTarifaServicio === selectedId);
    if (!found) return;

    setTipoUnidad(found.tipoUnidad);
    setUnidadCobro(found.unidadCobro);
    setTarifaPactada(found.tarifaBase);
    setKmLibreIncluido(found.kmIncluido !== null ? String(found.kmIncluido) : '');
    setTarifaKmExcedente(found.tarifaKmAdicional ?? '');
    setRutaOSede(found.ciudadRuta);
    if (found.idServicio) {
      setIdServicio(found.idServicio);
    }
    const kmTxt = found.kmIncluido ? ` (${found.kmIncluido.toLocaleString('es-PE')} km libres)` : '';
    setDescripcion(
      `Alquiler ${found.tipoUnidad} — ${MODALIDAD_OPERATIVA_LABELS[found.modalidadOperativa]}${kmTxt}`,
    );
  };

  // Previsualización en vivo (el cálculo autoritativo lo hace el backend)
  const preview = useMemo(() => {
    const unids = Number(cantidadUnidades);
    const periods = Number(cantidadPeriodos);
    const rate = Number(tarifaPactada);
    const provRate = tarifaProveedorPactada.trim() !== '' ? Number(tarifaProveedorPactada) : null;

    const validBase =
      Number.isFinite(unids) &&
      unids >= 1 &&
      Number.isFinite(periods) &&
      periods > 0 &&
      Number.isFinite(rate) &&
      rate >= 0;

    const subtotal = validBase ? Math.round(unids * periods * rate * 100) / 100 : null;
    const costoProv =
      validBase && provRate !== null && Number.isFinite(provRate) && provRate >= 0
        ? Math.round(unids * periods * provRate * 100) / 100
        : null;
    const margen =
      subtotal !== null && costoProv !== null ? Math.round((subtotal - costoProv) * 100) / 100 : null;

    return { subtotal, costoProv, margen };
  }, [cantidadUnidades, cantidadPeriodos, tarifaPactada, tarifaProveedorPactada]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const form = formRef.current;
    if (form && !form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setSubmitting(true);
    try {
      const payload: CreateCotizacionItemInput = {
        idTarifaServicio: idTarifaServicio || null,
        idServicio: idServicio || null,
        idProveedorAsignado: idProveedorAsignado || null,
        tipoUnidad: tipoUnidad.trim(),
        descripcion: descripcion.trim(),
        cantidadUnidades: Number(cantidadUnidades),
        cantidadPeriodos: Number(cantidadPeriodos),
        unidadCobro,
        tarifaPactada: Number(tarifaPactada),
        kmLibreIncluido: kmLibreIncluido.trim() !== '' ? Number(kmLibreIncluido) : null,
        tarifaKmExcedente: tarifaKmExcedente.trim() !== '' ? Number(tarifaKmExcedente) : null,
        tarifaProveedorPactada:
          tarifaProveedorPactada.trim() !== '' ? Number(tarifaProveedorPactada) : null,
        rutaOSede: rutaOSede.trim() || null,
        observaciones: observaciones.trim() || null,
      };

      await onSubmit(payload, isEdit);
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'No se pudo guardar el ítem de la cotización.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={isEdit ? 'Editar ítem de cotización' : 'Agregar ítem a la cotización'}
      subtitle={`Cotización ${cotizacion.codigoCotizacion} · Moneda: ${cotizacion.moneda} (tarifas sin IGV)`}
      onClose={onClose}
    >
      <form ref={formRef} className="form-grid" onSubmit={(e) => void handleSubmit(e)} noValidate>
        {formError ? (
          <div className="alert alert--error" role="alert">
            {formError}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={tarifaId}>Autocompletar desde Tarifario de Servicios (opcional)</label>
          <span className="field-hint">
            Seleccione una tarifa vigente para prellenar unidad, precio base, KM libre y ruta.
          </span>
          <select
            id={tarifaId}
            name="idTarifaServicio"
            value={idTarifaServicio}
            onChange={(e) => handleTarifaSelect(e.target.value)}
          >
            <option value="">Ingreso manual (sin tarifa referenciada)</option>
            {sortedTarifas.map((t) => (
              <option key={t.idTarifaServicio} value={t.idTarifaServicio}>
                [{t.codigo}] {t.tipoUnidad} · {MODALIDAD_SERVICIO_LABELS[t.modalidadServicio]} ·{' '}
                {t.moneda} {t.tarifaBase}/{UNIDAD_COBRO_TARIFA_LABELS[t.unidadCobro]} ({t.ciudadRuta}
                )
              </option>
            ))}
          </select>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={tipoUnidadId}>
              Tipo de unidad <span aria-hidden="true">*</span>
            </label>
            <input
              id={tipoUnidadId}
              name="tipoUnidad"
              type="text"
              list={tipoUnidadListId}
              required
              minLength={2}
              maxLength={60}
              value={tipoUnidad}
              onChange={(e) => setTipoUnidad(e.target.value)}
              placeholder="Ej. Camioneta Pickup"
              data-error={`${tipoUnidadId}-err`}
            />
            <datalist id={tipoUnidadListId}>
              {TIPOS_UNIDAD_SUGERIDOS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
            <span id={`${tipoUnidadId}-err`} className="error-msg">
              Indique el tipo de unidad (mínimo 2 caracteres).
            </span>
          </div>

          <div className="field">
            <label htmlFor={servicioId}>Servicio del catálogo</label>
            <select
              id={servicioId}
              name="idServicio"
              value={idServicio}
              onChange={(e) => setIdServicio(e.target.value)}
            >
              <option value="">Opcional</option>
              {servicios
                .filter((s) => s.activo)
                .map((s) => (
                  <option key={s.idServicio} value={s.idServicio}>
                    [{s.codigo}] {s.nombreServicio}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={descripcionId}>
            Descripción del producto / servicio <span aria-hidden="true">*</span>
          </label>
          <input
            id={descripcionId}
            name="descripcion"
            type="text"
            required
            minLength={3}
            maxLength={240}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Ej. Alquiler de unidad Toyota Hilux 4x4 — Máquina Seca (5,000 km mensuales)"
            data-error={`${descripcionId}-err`}
          />
          <span id={`${descripcionId}-err`} className="error-msg">
            Ingrese una descripción comercial clara (mínimo 3 caracteres).
          </span>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label htmlFor={cantidadUnidId}>
              Unidades <span aria-hidden="true">*</span>
            </label>
            <input
              id={cantidadUnidId}
              name="cantidadUnidades"
              type="number"
              min={1}
              max={500}
              step={1}
              required
              value={cantidadUnidades}
              onChange={(e) => setCantidadUnidades(e.target.value)}
              data-error={`${cantidadUnidId}-err`}
            />
            <span id={`${cantidadUnidId}-err`} className="error-msg">
              Mínimo 1 unidad.
            </span>
          </div>

          <div className="field">
            <label htmlFor={cantidadPerId}>
              Periodos <span aria-hidden="true">*</span>
            </label>
            <input
              id={cantidadPerId}
              name="cantidadPeriodos"
              type="number"
              min={0.01}
              max={1000}
              step="0.01"
              required
              value={cantidadPeriodos}
              onChange={(e) => setCantidadPeriodos(e.target.value)}
              data-error={`${cantidadPerId}-err`}
            />
            <span id={`${cantidadPerId}-err`} className="error-msg">
              Debe ser mayor a 0.
            </span>
          </div>

          <div className="field">
            <label htmlFor={unidadCobroId}>
              Unidad de cobro <span aria-hidden="true">*</span>
            </label>
            <select
              id={unidadCobroId}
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
        </div>

        <div className="form-row-3">
          <div className="field">
            <label htmlFor={tarifaPactadaId}>
              Tarifa pactada ({cotizacion.moneda}) <span aria-hidden="true">*</span>
            </label>
            <input
              id={tarifaPactadaId}
              name="tarifaPactada"
              type="number"
              min={0}
              step="0.01"
              required
              value={tarifaPactada}
              onChange={(e) => setTarifaPactada(e.target.value)}
              placeholder="0.00"
              data-error={`${tarifaPactadaId}-err`}
            />
            <span id={`${tarifaPactadaId}-err`} className="error-msg">
              Indique una tarifa válida mayor o igual a 0.
            </span>
          </div>

          <div className="field">
            <label htmlFor={kmLibreId}>KM libre incluido</label>
            <input
              id={kmLibreId}
              name="kmLibreIncluido"
              type="number"
              min={0}
              step={1}
              value={kmLibreIncluido}
              onChange={(e) => setKmLibreIncluido(e.target.value)}
              placeholder="Ej. 5000"
            />
          </div>

          <div className="field">
            <label htmlFor={kmExcedenteId}>Tarifa KM adicional</label>
            <input
              id={kmExcedenteId}
              name="tarifaKmExcedente"
              type="number"
              min={0}
              step="0.0001"
              value={tarifaKmExcedente}
              onChange={(e) => setTarifaKmExcedente(e.target.value)}
              placeholder="Ej. 1.20"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor={rutaId}>Ruta o sede de ejecución</label>
          <input
            id={rutaId}
            name="rutaOSede"
            type="text"
            maxLength={150}
            value={rutaOSede}
            onChange={(e) => setRutaOSede(e.target.value)}
            placeholder="Ej. Arequipa — Matarani / Sede Lima"
          />
        </div>

        <fieldset className="requirements-fieldset">
          <legend>Proveedor asignado y costo interno (no visible al cliente)</legend>
          <div className="form-row-2" style={{ marginTop: '0.45rem' }}>
            <div className="field">
              <label htmlFor={proveedorId}>Proveedor preasignado</label>
              <select
                id={proveedorId}
                name="idProveedorAsignado"
                value={idProveedorAsignado}
                onChange={(e) => setIdProveedorAsignado(e.target.value)}
              >
                <option value="">Flota propia / Por definir</option>
                {proveedores
                  .filter((p) => p.activo)
                  .map((p) => (
                    <option key={p.idProveedor} value={p.idProveedor}>
                      {p.nomProveedor} ({p.docProveedor})
                    </option>
                  ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor={tarifaProvId}>Tarifa proveedor ({cotizacion.moneda})</label>
              <input
                id={tarifaProvId}
                name="tarifaProveedorPactada"
                type="number"
                min={0}
                step="0.01"
                value={tarifaProveedorPactada}
                onChange={(e) => setTarifaProveedorPactada(e.target.value)}
                placeholder="Opcional"
              />
            </div>
          </div>
        </fieldset>

        {preview.subtotal !== null ? (
          <div className="calc-preview-bar" aria-live="polite">
            <div>
              <span className="detail-mini-label">Subtotal ítem (sin IGV)</span>
              <strong className="mono">
                {cotizacion.moneda} {moneyFmt.format(preview.subtotal)}
              </strong>
            </div>
            {preview.margen !== null ? (
              <div>
                <span className="detail-mini-label">Margen interno estimado</span>
                <strong className={`mono ${preview.margen < 0 ? 'text-danger' : ''}`}>
                  {cotizacion.moneda} {moneyFmt.format(preview.margen)}
                </strong>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={obsId}>Observaciones del ítem</label>
          <textarea
            id={obsId}
            name="observaciones"
            maxLength={600}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Equipamiento especial, horarios o notas de entrega..."
          />
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={submitting}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : isEdit ? 'Guardar ítem' : 'Agregar ítem'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
