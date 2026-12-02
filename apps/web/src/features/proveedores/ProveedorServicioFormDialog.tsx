import {
  CATEGORIA_SERVICIO_LABELS,
  CATEGORIAS_SERVICIO,
  MONEDAS,
  UNIDAD_MEDIDA_LABELS,
  UNIDADES_MEDIDA,
  type CreateProveedorServicioInput,
  type Moneda,
  type ProveedorDto,
  type ProveedorServicioDto,
  type ServicioDto,
  type UnidadMedida,
  type UpdateProveedorServicioInput,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface ProveedorServicioFormDialogProps {
  open: boolean;
  proveedorNombre?: string;
  proveedores?: ProveedorDto[];
  defaultProveedorId?: string;
  defaultServicioId?: string;
  catalogoServicios: ServicioDto[];
  proveedorServicio: ProveedorServicioDto | null;
  onClose: () => void;
  onSubmit: (
    data: CreateProveedorServicioInput | UpdateProveedorServicioInput,
    selectedProveedorId?: string,
  ) => Promise<void>;
}

function getTarifaCompraPlaceholder(servicio: ServicioDto | null): string {
  if (!servicio) {
    return 'Ej. Alquiler diario sedán / Mantenimiento 10,000 km / Lavado completo';
  }
  switch (servicio.categoria) {
    case 'FLOTA':
      return 'Ej. Alquiler diario sedán / Alquiler semanal camioneta 4x4';
    case 'CORRECTIVO':
      return 'Ej. Mantenimiento preventivo 10,000 km / Planchado por paño';
    case 'VIATICOS':
      return 'Ej. Almuerzo ejecutivo corporativo / Habitación doble estándar';
    case 'ADICIONAL':
      return 'Ej. Lavado completo salón y chasis / Reposición botiquín MTC';
    default:
      return `Ej. Tarifa estándar de ${servicio.nombreServicio.toLowerCase()}`;
  }
}

export function ProveedorServicioFormDialog({
  open,
  proveedorNombre,
  proveedores,
  defaultProveedorId,
  defaultServicioId,
  catalogoServicios,
  proveedorServicio,
  onClose,
  onSubmit,
}: ProveedorServicioFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const proveedorSelectRef = useRef<HTMLSelectElement>(null);
  const firstSelectRef = useRef<HTMLSelectElement>(null);
  const descInputRef = useRef<HTMLInputElement>(null);
  const monedaSelectRef = useRef<HTMLSelectElement>(null);
  const idPrefix = useId();

  const needsProveedorPicker = Boolean(proveedores) && !proveedorServicio;

  const [idProveedor, setIdProveedor] = useState('');
  const [idServicio, setIdServicio] = useState('');
  const [descripcionTarifa, setDescripcionTarifa] = useState('');
  const [moneda, setMoneda] = useState<Moneda | ''>('');
  const [costoReferencial, setCostoReferencial] = useState('');
  const [unidadMedida, setUnidadMedida] = useState<UnidadMedida | ''>('');
  const [observaciones, setObservaciones] = useState('');
  const [activo, setActivo] = useState(true);

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  const proveedoresActivos = useMemo(
    () => (proveedores ?? []).filter((p) => p.activo || p.idProveedor === defaultProveedorId),
    [proveedores, defaultProveedorId],
  );

  const availableByCategory = useMemo(() => {
    const filtered = catalogoServicios.filter((s) => s.esTercerizable);
    return CATEGORIAS_SERVICIO.map((cat) => ({
      categoria: cat,
      label: CATEGORIA_SERVICIO_LABELS[cat],
      items: filtered.filter((s) => s.categoria === cat),
    })).filter((group) => group.items.length > 0);
  }, [catalogoServicios]);

  const selectedServicio = useMemo(
    () =>
      catalogoServicios.find((s) => s.idServicio === idServicio) ??
      proveedorServicio?.servicio ??
      null,
    [catalogoServicios, idServicio, proveedorServicio],
  );

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    monedaSelectRef.current?.setCustomValidity('');

    if (proveedorServicio) {
      setIdProveedor(proveedorServicio.idProveedor);
      setIdServicio(proveedorServicio.idServicio);
      setDescripcionTarifa(proveedorServicio.descripcionTarifa);
      setMoneda(proveedorServicio.moneda ?? '');
      setCostoReferencial(proveedorServicio.costoReferencial ?? '');
      setUnidadMedida(proveedorServicio.unidadMedida ?? '');
      setObservaciones(proveedorServicio.observaciones ?? '');
      setActivo(proveedorServicio.activo);
      requestAnimationFrame(() => descInputRef.current?.focus());
    } else {
      setIdProveedor(defaultProveedorId ?? '');
      setIdServicio(defaultServicioId ?? '');
      setDescripcionTarifa('');
      setMoneda('PEN');
      setCostoReferencial('');
      setUnidadMedida('');
      setObservaciones('');
      setActivo(true);
      requestAnimationFrame(() => {
        if (needsProveedorPicker) {
          proveedorSelectRef.current?.focus();
        } else {
          firstSelectRef.current?.focus();
        }
      });
    }
  }, [open, proveedorServicio, defaultProveedorId, defaultServicioId, needsProveedorPicker]);

  useEffect(() => {
    if (!open || !monedaSelectRef.current) return;
    if (costoReferencial.trim() !== '' && !moneda) {
      monedaSelectRef.current.setCustomValidity(
        'Seleccione la moneda cuando ingresa un costo de compra.',
      );
    } else {
      monedaSelectRef.current.setCustomValidity('');
    }
  }, [open, costoReferencial, moneda]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;

    const trimmedCosto = costoReferencial.trim();
    const nextMoneda: Moneda | null = moneda ? moneda : null;
    const nextCosto = trimmedCosto !== '' ? Number(trimmedCosto) : null;
    const nextUnidadMedida: UnidadMedida | null = unidadMedida ? unidadMedida : null;

    setBusy(true);
    setErrorMessage(null);
    try {
      if (proveedorServicio) {
        await onSubmit(
          {
            descripcionTarifa: descripcionTarifa.trim(),
            moneda: nextMoneda,
            costoReferencial: nextCosto,
            unidadMedida: nextUnidadMedida,
            observaciones: observaciones.trim() || null,
            activo,
          },
          proveedorServicio.idProveedor,
        );
      } else {
        await onSubmit(
          {
            idServicio,
            descripcionTarifa: descripcionTarifa.trim(),
            moneda: nextMoneda,
            costoReferencial: nextCosto,
            unidadMedida: nextUnidadMedida,
            observaciones: observaciones.trim() || null,
            activo,
          },
          idProveedor || undefined,
        );
      }
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No se pudo guardar la tarifa de compra del proveedor.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={
        proveedorServicio ? 'Editar tarifa de compra' : 'Nueva tarifa de compra del proveedor'
      }
      subtitle={
        proveedorNombre
          ? `Proveedor: ${proveedorNombre} · Costo al que te factura este proveedor (uso interno y valorización de proveedores).`
          : 'Registra el costo al que te factura el proveedor por un servicio del catálogo.'
      }
      onClose={onClose}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        {needsProveedorPicker ? (
          <div className="field">
            <label htmlFor={`${idPrefix}-prov`}>Proveedor *</label>
            <select
              ref={proveedorSelectRef}
              id={`${idPrefix}-prov`}
              name="idProveedor"
              required
              value={idProveedor}
              onChange={(e) => setIdProveedor(e.target.value)}
              data-error={`${idPrefix}-prov-err`}
            >
              <option value="" disabled>
                Seleccione un proveedor...
              </option>
              {proveedoresActivos.map((p) => (
                <option key={p.idProveedor} value={p.idProveedor}>
                  {p.nomProveedor} ({p.docProveedor})
                </option>
              ))}
            </select>
            <div id={`${idPrefix}-prov-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Debe seleccionar un proveedor.
            </div>
          </div>
        ) : null}

        <div className="field">
          {proveedorServicio ? (
            <>
              <span className="field-label">Servicio del catálogo</span>
              <div className="field-static">
                <div className="field-static__row">
                  <strong className="field-static__title">
                    {proveedorServicio.servicio.nombreServicio}
                  </strong>
                  <span
                    className={`categoria-badge categoria-badge--${proveedorServicio.servicio.categoria}`}
                  >
                    {CATEGORIA_SERVICIO_LABELS[proveedorServicio.servicio.categoria]}
                  </span>
                </div>
                <span className="field-hint">
                  El servicio base no se cambia al editar; si corresponde a otro servicio, quita
                  esta tarifa y registra una nueva.
                </span>
              </div>
            </>
          ) : (
            <>
              <label htmlFor={`${idPrefix}-srv`}>Servicio del catálogo *</label>
              <span id={`${idPrefix}-srv-hint`} className="field-hint">
                Puedes registrar varias tarifas de compra para el mismo servicio (ej. Sedán vs. 4x4,
                o Mant. 10k vs. 20k).
              </span>
              <select
                ref={firstSelectRef}
                id={`${idPrefix}-srv`}
                name="idServicio"
                required
                value={idServicio}
                onChange={(e) => setIdServicio(e.target.value)}
                aria-describedby={`${idPrefix}-srv-hint`}
                data-error={`${idPrefix}-srv-err`}
              >
                <option value="" disabled>
                  Seleccione un servicio...
                </option>
                {availableByCategory.map((group) => (
                  <optgroup key={group.categoria} label={group.label}>
                    {group.items.map((srv) => (
                      <option key={srv.idServicio} value={srv.idServicio}>
                        {srv.nombreServicio} ({UNIDAD_MEDIDA_LABELS[srv.unidadMedida]})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <div id={`${idPrefix}-srv-err`} className="error-msg">
                <span role="img" aria-label="Error">
                  ⚠
                </span>{' '}
                Debe seleccionar un servicio del catálogo.
              </div>
            </>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-desc`}>Descripción de la tarifa de compra *</label>
          <input
            ref={descInputRef}
            id={`${idPrefix}-desc`}
            name="descripcionTarifa"
            type="text"
            required
            minLength={2}
            maxLength={200}
            value={descripcionTarifa}
            onChange={(e) => setDescripcionTarifa(e.target.value)}
            placeholder={getTarifaCompraPlaceholder(selectedServicio)}
            data-error={`${idPrefix}-desc-err`}
          />
          <div id={`${idPrefix}-desc-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Ingrese una descripción clara de esta tarifa de compra (mín. 2 caracteres).
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-moneda`}>Moneda de compra</label>
            <select
              ref={monedaSelectRef}
              id={`${idPrefix}-moneda`}
              name="moneda"
              value={moneda}
              onChange={(e) => setMoneda(e.target.value as Moneda | '')}
              data-error={`${idPrefix}-moneda-err`}
            >
              <option value="">Sin moneda definida</option>
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {m === 'PEN' ? 'PEN (Soles S/)' : 'USD (Dólares $)'}
                </option>
              ))}
            </select>
            <div id={`${idPrefix}-moneda-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Seleccione una moneda (PEN o USD) para el costo de compra.
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-costo`}>Costo unitario de compra</label>
            <input
              id={`${idPrefix}-costo`}
              name="costoReferencial"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={costoReferencial}
              onChange={(e) => setCostoReferencial(e.target.value)}
              data-error={`${idPrefix}-costo-err`}
              placeholder="Ej. 120.00 (vacío si es a cotizar)"
            />
            <div id={`${idPrefix}-costo-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese un costo válido mayor o igual a 0.
            </div>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-um`}>Unidad de cobro / medida</label>
          <span id={`${idPrefix}-um-hint`} className="field-hint">
            {selectedServicio
              ? `Por defecto hereda del servicio (${UNIDAD_MEDIDA_LABELS[selectedServicio.unidadMedida]}).`
              : 'Opcional; si se deja vacío hereda la unidad del servicio.'}
          </span>
          <select
            id={`${idPrefix}-um`}
            name="unidadMedida"
            value={unidadMedida}
            onChange={(e) => setUnidadMedida(e.target.value as UnidadMedida | '')}
            aria-describedby={`${idPrefix}-um-hint`}
          >
            <option value="">
              Heredar del servicio
              {selectedServicio ? ` (${UNIDAD_MEDIDA_LABELS[selectedServicio.unidadMedida]})` : ''}
            </option>
            {UNIDADES_MEDIDA.map((u) => (
              <option key={u} value={u}>
                {UNIDAD_MEDIDA_LABELS[u]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-obs`}>Observaciones / condiciones</label>
          <textarea
            id={`${idPrefix}-obs`}
            name="observaciones"
            rows={3}
            maxLength={500}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Condiciones pactadas, sede de cobertura, inclusiones o notas..."
          />
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          <span>Tarifa de compra habilitada para este proveedor</span>
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || (!proveedorServicio && availableByCategory.length === 0)}
          >
            {busy ? 'Guardando...' : proveedorServicio ? 'Guardar cambios' : 'Guardar tarifa de compra'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
