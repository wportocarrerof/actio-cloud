import type {
  CreateOperacionInput,
  OperacionClienteDto,
  UpdateOperacionInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { UbigeoCascadeSelect } from '../../components/UbigeoCascadeSelect';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface OperacionFormDialogProps {
  open: boolean;
  clienteNombre: string;
  operacion: OperacionClienteDto | null;
  defaultUbigeo: string;
  onClose: () => void;
  onSubmit: (data: CreateOperacionInput | UpdateOperacionInput) => Promise<void>;
}

export function OperacionFormDialog({
  open,
  clienteNombre,
  operacion,
  defaultUbigeo,
  onClose,
  onSubmit,
}: OperacionFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [nombreOperacion, setNombreOperacion] = useState('');
  const [ciudadSede, setCiudadSede] = useState('');
  const [ubigeoDistInei, setUbigeoDistInei] = useState('');
  const [diaCorteMensual, setDiaCorteMensual] = useState('');
  const [requiereOc, setRequiereOc] = useState(false);
  const [requiereHes, setRequiereHes] = useState(false);
  const [requiereOs, setRequiereOs] = useState(false);
  const [requiereFirmaVal, setRequiereFirmaVal] = useState(false);
  const [activo, setActivo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    if (operacion) {
      setNombreOperacion(operacion.nombreOperacion);
      setCiudadSede(operacion.ciudadSede);
      setUbigeoDistInei(operacion.ubigeoDistInei);
      setDiaCorteMensual(
        operacion.diaCorteMensual !== null ? String(operacion.diaCorteMensual) : '',
      );
      setRequiereOc(operacion.requiereOc);
      setRequiereHes(operacion.requiereHes);
      setRequiereOs(operacion.requiereOs);
      setRequiereFirmaVal(operacion.requiereFirmaVal);
      setActivo(operacion.activo);
    } else {
      setNombreOperacion('');
      setCiudadSede('');
      setUbigeoDistInei(defaultUbigeo || '040101');
      setDiaCorteMensual('');
      setRequiereOc(false);
      setRequiereHes(false);
      setRequiereOs(false);
      setRequiereFirmaVal(false);
      setActivo(true);
    }
    requestAnimationFrame(() => firstInputRef.current?.focus());
  }, [open, operacion, defaultUbigeo]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;

    setBusy(true);
    setErrorMessage(null);
    try {
      const parsedCorte = diaCorteMensual.trim() ? Number.parseInt(diaCorteMensual, 10) : null;
      await onSubmit({
        nombreOperacion: nombreOperacion.trim(),
        ciudadSede: ciudadSede.trim(),
        ubigeoDistInei,
        diaCorteMensual: parsedCorte,
        requiereOc,
        requiereHes,
        requiereOs,
        requiereFirmaVal,
        activo,
      });
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No se pudo guardar la operación/sede.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={operacion ? 'Editar operación / sede' : 'Nueva operación / sede'}
      subtitle={`Cliente: ${clienteNombre}`}
      onClose={onClose}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-nombre`}>Nombre de operación / proyecto *</label>
            <span id={`${idPrefix}-nombre-hint`} className="field-hint">
              Ej. TALMA LIMA, SEDE AREQUIPA, OPERACION SUR.
            </span>
            <input
              ref={firstInputRef}
              id={`${idPrefix}-nombre`}
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={nombreOperacion}
              onChange={(e) => setNombreOperacion(e.target.value)}
              aria-describedby={`${idPrefix}-nombre-hint`}
              data-error={`${idPrefix}-nombre-err`}
              placeholder="TALMA LIMA"
            />
            <div id={`${idPrefix}-nombre-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese un nombre de operación (mínimo 2 caracteres).
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-ciudad`}>Ciudad / sede *</label>
            <span id={`${idPrefix}-ciudad-hint`} className="field-hint">
              Ciudad principal donde se presta el servicio.
            </span>
            <input
              id={`${idPrefix}-ciudad`}
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={ciudadSede}
              onChange={(e) => setCiudadSede(e.target.value)}
              aria-describedby={`${idPrefix}-ciudad-hint`}
              data-error={`${idPrefix}-ciudad-err`}
              placeholder="Callao"
            />
            <div id={`${idPrefix}-ciudad-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese la ciudad o sede (mínimo 2 caracteres).
            </div>
          </div>
        </div>

        <UbigeoCascadeSelect
          value={ubigeoDistInei}
          onChange={setUbigeoDistInei}
          label="Ubigeo de operación (INEI) *"
          hint="Elija Departamento, Provincia y Distrito donde opera esta sede."
          disabled={busy}
        />

        <div className="field">
          <label htmlFor={`${idPrefix}-corte`}>Día de corte mensual</label>
          <span id={`${idPrefix}-corte-hint`} className="field-hint">
            Del 1 al 31. Déjelo vacío si es servicio Spot.
          </span>
          <input
            id={`${idPrefix}-corte`}
            type="number"
            min={1}
            max={31}
            step={1}
            value={diaCorteMensual}
            onChange={(e) => setDiaCorteMensual(e.target.value)}
            aria-describedby={`${idPrefix}-corte-hint`}
            data-error={`${idPrefix}-corte-err`}
            placeholder="28"
          />
          <div id={`${idPrefix}-corte-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Ingrese un número entero entre 1 y 31.
          </div>
        </div>

        <fieldset className="requirements-fieldset">
          <legend>Requisitos para aprobar valorizaciones</legend>
          <p className="field-hint">
            Definen qué documentos o conformidades exigirá el Módulo 5 antes de pasar a Lista para
            Facturar.
          </p>
          <div className="checkbox-grid">
            <label className="checkbox-card">
              <input
                type="checkbox"
                checked={requiereOc}
                onChange={(e) => setRequiereOc(e.target.checked)}
              />
              <span>
                <strong>Orden de Compra (OC)</strong>
                <small>Ej. G4S — Talma</small>
              </span>
            </label>
            <label className="checkbox-card">
              <input
                type="checkbox"
                checked={requiereHes}
                onChange={(e) => setRequiereHes(e.target.checked)}
              />
              <span>
                <strong>Hoja de Entrada (HES)</strong>
                <small>Confirmación previa a factura</small>
              </span>
            </label>
            <label className="checkbox-card">
              <input
                type="checkbox"
                checked={requiereOs}
                onChange={(e) => setRequiereOs(e.target.checked)}
              />
              <span>
                <strong>Orden de Servicio (OS)</strong>
                <small>Ej. GMI / SDLA</small>
              </span>
            </label>
            <label className="checkbox-card">
              <input
                type="checkbox"
                checked={requiereFirmaVal}
                onChange={(e) => setRequiereFirmaVal(e.target.checked)}
              />
              <span>
                <strong>Firma de Conformidad</strong>
                <small>Valorización firmada por cliente</small>
              </span>
            </label>
          </div>
        </fieldset>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          <span>Operación activa</span>
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : operacion ? 'Guardar cambios' : 'Crear operación'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
