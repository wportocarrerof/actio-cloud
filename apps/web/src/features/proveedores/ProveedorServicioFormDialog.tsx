import {
  CATEGORIA_SERVICIO_LABELS,
  CATEGORIAS_SERVICIO,
  MONEDAS,
  UNIDAD_MEDIDA_LABELS,
  UNIDADES_MEDIDA,
  type CreateProveedorServicioInput,
  type Moneda,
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
  proveedorNombre: string;
  catalogoServicios: ServicioDto[];
  assignedServicioIds: string[];
  proveedorServicio: ProveedorServicioDto | null;
  onClose: () => void;
  onSubmit: (
    data: CreateProveedorServicioInput | UpdateProveedorServicioInput,
  ) => Promise<void>;
}

export function ProveedorServicioFormDialog({
  open,
  proveedorNombre,
  catalogoServicios,
  assignedServicioIds,
  proveedorServicio,
  onClose,
  onSubmit,
}: ProveedorServicioFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstSelectRef = useRef<HTMLSelectElement>(null);
  const monedaSelectRef = useRef<HTMLSelectElement>(null);
  const idPrefix = useId();

  const [idServicio, setIdServicio] = useState('');
  const [moneda, setMoneda] = useState<Moneda | ''>('');
  const [costoReferencial, setCostoReferencial] = useState('');
  const [unidadMedida, setUnidadMedida] = useState<UnidadMedida | ''>('');
  const [observaciones, setObservaciones] = useState('');
  const [activo, setActivo] = useState(true);

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  const availableByCategory = useMemo(() => {
    const assignedSet = new Set(assignedServicioIds);
    const filtered = catalogoServicios.filter(
      (s) => s.esTercerizable && (proveedorServicio?.idServicio === s.idServicio || !assignedSet.has(s.idServicio)),
    );
    return CATEGORIAS_SERVICIO.map((cat) => ({
      categoria: cat,
      label: CATEGORIA_SERVICIO_LABELS[cat],
      items: filtered.filter((s) => s.categoria === cat),
    })).filter((group) => group.items.length > 0);
  }, [catalogoServicios, assignedServicioIds, proveedorServicio]);

  const selectedServicio = useMemo(
    () => catalogoServicios.find((s) => s.idServicio === idServicio) ?? proveedorServicio?.servicio ?? null,
    [catalogoServicios, idServicio, proveedorServicio],
  );

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    monedaSelectRef.current?.setCustomValidity('');

    if (proveedorServicio) {
      setIdServicio(proveedorServicio.idServicio);
      setMoneda(proveedorServicio.moneda ?? '');
      setCostoReferencial(proveedorServicio.costoReferencial ?? '');
      setUnidadMedida(proveedorServicio.unidadMedida ?? '');
      setObservaciones(proveedorServicio.observaciones ?? '');
      setActivo(proveedorServicio.activo);
      requestAnimationFrame(() => monedaSelectRef.current?.focus());
    } else {
      setIdServicio('');
      setMoneda('');
      setCostoReferencial('');
      setUnidadMedida('');
      setObservaciones('');
      setActivo(true);
      requestAnimationFrame(() => firstSelectRef.current?.focus());
    }
  }, [open, proveedorServicio]);

  useEffect(() => {
    if (!open || !monedaSelectRef.current) return;
    if (costoReferencial.trim() !== '' && !moneda) {
      monedaSelectRef.current.setCustomValidity(
        'Seleccione la moneda cuando ingresa un precio unitario.',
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
        await onSubmit({
          moneda: nextMoneda,
          costoReferencial: nextCosto,
          unidadMedida: nextUnidadMedida,
          observaciones: observaciones.trim() || null,
          activo,
        });
      } else {
        await onSubmit({
          idServicio,
          moneda: nextMoneda,
          costoReferencial: nextCosto,
          unidadMedida: nextUnidadMedida,
          observaciones: observaciones.trim() || null,
          activo,
        });
      }
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No se pudo guardar el servicio del proveedor.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={proveedorServicio ? 'Editar servicio del proveedor' : 'Asignar servicio al proveedor'}
      subtitle={`Proveedor: ${proveedorNombre}`}
      onClose={onClose}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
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
                  El servicio asignado no se puede cambiar. Si corresponde a otro servicio, quítelo
                  y asigne uno nuevo.
                </span>
              </div>
            </>
          ) : (
            <>
              <label htmlFor={`${idPrefix}-srv`}>Servicio del catálogo *</label>
              <span id={`${idPrefix}-srv-hint`} className="field-hint">
                Catálogo único de conceptos tercerizables.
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

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-moneda`}>Moneda</label>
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
                  {m}
                </option>
              ))}
            </select>
            <div id={`${idPrefix}-moneda-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Seleccione una moneda (PEN o USD) para el precio unitario.
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-costo`}>Precio unitario</label>
            <input
              id={`${idPrefix}-costo`}
              name="costoReferencial"
              type="number"
              min={0}
              step="0.01"
              value={costoReferencial}
              onChange={(e) => setCostoReferencial(e.target.value)}
              data-error={`${idPrefix}-costo-err`}
              placeholder="Ej. 95.00"
            />
            <div id={`${idPrefix}-costo-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese un precio válido mayor o igual a 0.
            </div>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-um`}>Unidad de medida de compra</label>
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
            placeholder="Condiciones pactadas, sede de cobertura o notas..."
          />
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          <span>Servicio habilitado para este proveedor</span>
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
            {busy ? 'Guardando...' : proveedorServicio ? 'Guardar cambios' : 'Asignar servicio'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
