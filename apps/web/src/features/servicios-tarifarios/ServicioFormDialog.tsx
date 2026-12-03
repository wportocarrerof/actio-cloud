import {
  servicioUsaCamposFlota,
  type CreateServicioInput,
  type ServicioDto,
  type UpdateServicioInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { api, ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface ServicioFormDialogProps {
  open: boolean;
  servicio: ServicioDto | null;
  onClose: () => void;
  onSubmit: (data: CreateServicioInput | UpdateServicioInput) => Promise<void>;
}

type CheckState = 'idle' | 'checking' | 'available' | 'taken';

export function ServicioFormDialog({
  open,
  servicio,
  onClose,
  onSubmit,
}: ServicioFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const nombreInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [nombreServicio, setNombreServicio] = useState('');
  const [aplicaVehiculo, setAplicaVehiculo] = useState(false);
  const [descripcion, setDescripcion] = useState('');
  const [activo, setActivo] = useState(true);

  const [nombreStatus, setNombreStatus] = useState<CheckState>('idle');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setNombreStatus('idle');
    nombreInputRef.current?.setCustomValidity('');

    if (servicio) {
      setNombreServicio(servicio.nombreServicio);
      setAplicaVehiculo(servicioUsaCamposFlota(servicio));
      setDescripcion(servicio.descripcion ?? '');
      setActivo(servicio.activo);
    } else {
      setNombreServicio('');
      setAplicaVehiculo(false);
      setDescripcion('');
      setActivo(true);
    }

    requestAnimationFrame(() => nombreInputRef.current?.focus());
  }, [open, servicio]);

  useEffect(() => {
    if (!open) return;
    const trimmed = nombreServicio.trim();
    if (
      trimmed.length < 2 ||
      (servicio && trimmed.toLowerCase() === servicio.nombreServicio.toLowerCase())
    ) {
      setNombreStatus('idle');
      nombreInputRef.current?.setCustomValidity('');
      return;
    }

    const controller = new AbortController();
    setNombreStatus('checking');
    const timer = window.setTimeout(() => {
      api
        .checkServicioDisponibilidad(
          { nombreServicio: trimmed, excludeId: servicio?.idServicio },
          controller.signal,
        )
        .then((res) => {
          if (res.nombreDisponible) {
            setNombreStatus('available');
            nombreInputRef.current?.setCustomValidity('');
          } else {
            setNombreStatus('taken');
            nombreInputRef.current?.setCustomValidity(
              'Ya existe otro servicio activo con este nombre.',
            );
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setNombreStatus('idle');
        });
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, nombreServicio, servicio]);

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
      const prevAplicaVehiculo = servicio ? servicioUsaCamposFlota(servicio) : null;
      const vehiculoChanged = prevAplicaVehiculo === null || prevAplicaVehiculo !== aplicaVehiculo;

      const payload: CreateServicioInput | UpdateServicioInput = {
        nombreServicio: nombreServicio.trim(),
        descripcion: descripcion.trim() ? descripcion.trim() : null,
        activo,
        ...(vehiculoChanged
          ? aplicaVehiculo
            ? {
                categoria: 'FLOTA',
                unidadMedida: 'MES',
                vinculoUnidad: 'OBLIGATORIA',
                requiereKm: true,
                aplicaModalidad: true,
                esTercerizable: true,
              }
            : {
                categoria: 'GENERAL',
                unidadMedida: 'SERVICIO',
                vinculoUnidad: 'NO_APLICA',
                requiereKm: false,
                aplicaModalidad: false,
                esTercerizable: true,
              }
          : {}),
      };

      await onSubmit(payload);
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : 'No se pudo guardar el servicio.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={servicio ? 'Editar servicio' : 'Nuevo servicio'}
      subtitle="Registra el nombre del servicio base para agrupar tus tarifas."
      onClose={onClose}
      size="md"
    >
      <form ref={formRef} className="form-grid" onSubmit={(e) => void handleSubmit(e)} noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={`${idPrefix}-nombre`}>
            Nombre del servicio <span aria-hidden="true">*</span>
          </label>
          <input
            ref={nombreInputRef}
            id={`${idPrefix}-nombre`}
            name="nombreServicio"
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={nombreServicio}
            onChange={(e) => setNombreServicio(e.target.value)}
            placeholder="Ej. Alquiler de vehículo, Lavado, Combustible, Hospedaje..."
            data-error={`${idPrefix}-nombre-err`}
            aria-describedby={`${idPrefix}-nombre-hint`}
          />
          <span id={`${idPrefix}-nombre-hint`} className="field-hint">
            {nombreStatus === 'checking'
              ? 'Verificando disponibilidad...'
              : nombreStatus === 'available'
                ? 'Nombre disponible.'
                : 'Se mostrará en el tarifario y al agregar ítems en cotizaciones.'}
          </span>
          <span id={`${idPrefix}-nombre-err`} className="error-msg">
            {nombreStatus === 'taken'
              ? 'Ya existe otro servicio activo con este nombre.'
              : 'Ingresa un nombre válido (mínimo 2 caracteres).'}
          </span>
        </div>

        <label className="checkbox-card" htmlFor={`${idPrefix}-vehiculo`}>
          <input
            id={`${idPrefix}-vehiculo`}
            name="aplicaVehiculo"
            type="checkbox"
            checked={aplicaVehiculo}
            onChange={(e) => setAplicaVehiculo(e.target.checked)}
          />
          <span>
            <strong>¿Aplica a vehículo / unidad?</strong>
            <span className="field-hint">
              Actívalo si este servicio lleva placa/unidad y kilometraje al cotizar (ej. Alquiler de
              vehículo o Traslado). Déjalo desmarcado para servicios generales como Lavado,
              Alimentación, Hospedaje o Combustible.
            </span>
          </span>
        </label>

        <div className="field">
          <label htmlFor={`${idPrefix}-desc`}>Descripción breve (opcional)</label>
          <textarea
            id={`${idPrefix}-desc`}
            name="descripcion"
            rows={2}
            maxLength={500}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Alcance breve o nota interna del servicio..."
          />
        </div>

        {servicio ? (
          <div className="checkbox-field">
            <input
              id={`${idPrefix}-activo`}
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
            />
            <label htmlFor={`${idPrefix}-activo`}>Servicio activo</label>
          </div>
        ) : null}

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : servicio ? 'Guardar cambios' : 'Crear servicio'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
