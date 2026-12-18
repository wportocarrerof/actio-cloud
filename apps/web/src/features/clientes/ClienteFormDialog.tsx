import type { ClienteDto, CreateClienteInput, UpdateClienteInput } from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { UbigeoCascadeSelect } from '../../components/UbigeoCascadeSelect';
import { ApiClientError, api } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface ClienteFormDialogProps {
  open: boolean;
  cliente: ClienteDto | null;
  onClose: () => void;
  onSubmit: (data: CreateClienteInput | UpdateClienteInput) => Promise<void>;
}

type AvailabilityStatus = 'idle' | 'checking' | 'available' | 'taken';

const PREFIJO_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,14}$/;
const RUC_DNI_REGEX = /^(\d{8}|\d{11})$/;

export function ClienteFormDialog({
  open,
  cliente,
  onClose,
  onSubmit,
}: ClienteFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const prefijoInputRef = useRef<HTMLInputElement>(null);
  const rucInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [rucDni, setRucDni] = useState('');
  const [codigoPrefijo, setCodigoPrefijo] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [ubigeoDistInei, setUbigeoDistInei] = useState('');
  const [direccion, setDireccion] = useState('');
  const [activo, setActivo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [prefijoStatus, setPrefijoStatus] = useState<AvailabilityStatus>('idle');
  const [rucStatus, setRucStatus] = useState<AvailabilityStatus>('idle');

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setPrefijoStatus('idle');
    setRucStatus('idle');
    prefijoInputRef.current?.setCustomValidity('');
    rucInputRef.current?.setCustomValidity('');

    if (cliente) {
      setRucDni(cliente.rucDni);
      setCodigoPrefijo(cliente.codigoPrefijo);
      setRazonSocial(cliente.razonSocial);
      setUbigeoDistInei(cliente.ubigeoDistInei);
      setDireccion(cliente.direccion ?? '');
      setActivo(cliente.activo);
    } else {
      setRucDni('');
      setCodigoPrefijo('');
      setRazonSocial('');
      setUbigeoDistInei('040101');
      setDireccion('');
      setActivo(true);
    }
    requestAnimationFrame(() => firstInputRef.current?.focus());
  }, [open, cliente]);

  // Validación en tiempo real de unicidad de código prefijo contra la API
  useEffect(() => {
    if (!open) return;
    const normalized = codigoPrefijo.trim().toUpperCase();

    if (!normalized || !PREFIJO_REGEX.test(normalized)) {
      setPrefijoStatus('idle');
      prefijoInputRef.current?.setCustomValidity('');
      return;
    }

    if (cliente && normalized === cliente.codigoPrefijo.toUpperCase()) {
      setPrefijoStatus('available');
      prefijoInputRef.current?.setCustomValidity('');
      return;
    }

    const controller = new AbortController();
    setPrefijoStatus('checking');

    const timer = window.setTimeout(() => {
      api
        .checkClienteDisponibilidad(
          { codigoPrefijo: normalized, excludeId: cliente?.idCliente },
          controller.signal,
        )
        .then((res) => {
          const isAvailable = res.codigoPrefijoDisponible !== false;
          setPrefijoStatus(isAvailable ? 'available' : 'taken');
          if (prefijoInputRef.current) {
            prefijoInputRef.current.setCustomValidity(
              isAvailable ? '' : 'Este código prefijo ya está registrado en otro cliente activo.',
            );
            prefijoInputRef.current.setAttribute('aria-invalid', isAvailable ? 'false' : 'true');
          }
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setPrefijoStatus('idle');
          prefijoInputRef.current?.setCustomValidity('');
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, codigoPrefijo, cliente]);

  // Validación en tiempo real de unicidad de RUC/DNI contra la API
  useEffect(() => {
    if (!open) return;
    const normalized = rucDni.trim();

    if (!normalized || !RUC_DNI_REGEX.test(normalized)) {
      setRucStatus('idle');
      rucInputRef.current?.setCustomValidity('');
      return;
    }

    if (cliente && normalized === cliente.rucDni) {
      setRucStatus('available');
      rucInputRef.current?.setCustomValidity('');
      return;
    }

    const controller = new AbortController();
    setRucStatus('checking');

    const timer = window.setTimeout(() => {
      api
        .checkClienteDisponibilidad(
          { rucDni: normalized, excludeId: cliente?.idCliente },
          controller.signal,
        )
        .then((res) => {
          const isAvailable = res.rucDniDisponible !== false;
          setRucStatus(isAvailable ? 'available' : 'taken');
          if (rucInputRef.current) {
            rucInputRef.current.setCustomValidity(
              isAvailable ? '' : 'Este RUC/DNI ya está registrado en otro cliente activo.',
            );
            rucInputRef.current.setAttribute('aria-invalid', isAvailable ? 'false' : 'true');
          }
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setRucStatus('idle');
          rucInputRef.current?.setCustomValidity('');
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, rucDni, cliente]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form) return;

    const normalizedPrefijo = codigoPrefijo.trim().toUpperCase();
    const normalizedRuc = rucDni.trim();

    // Garantizar verificación definitiva antes de enviar si aún estaba pendiente
    if (
      PREFIJO_REGEX.test(normalizedPrefijo) &&
      RUC_DNI_REGEX.test(normalizedRuc) &&
      (prefijoStatus === 'checking' || rucStatus === 'checking')
    ) {
      try {
        const res = await api.checkClienteDisponibilidad({
          codigoPrefijo: normalizedPrefijo,
          rucDni: normalizedRuc,
          excludeId: cliente?.idCliente,
        });
        if (res.codigoPrefijoDisponible === false) {
          setPrefijoStatus('taken');
          prefijoInputRef.current?.setCustomValidity(
            'Este código prefijo ya está registrado en otro cliente activo.',
          );
        }
        if (res.rucDniDisponible === false) {
          setRucStatus('taken');
          rucInputRef.current?.setCustomValidity(
            'Este RUC/DNI ya está registrado en otro cliente activo.',
          );
        }
      } catch {
        // El backend validará igualmente en el POST/PATCH
      }
    }

    if (!form.reportValidity()) return;

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSubmit({
        rucDni: normalizedRuc,
        codigoPrefijo: normalizedPrefijo,
        razonSocial: razonSocial.trim(),
        ubigeoDistInei,
        direccion: direccion.trim() || null,
        activo,
      });
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
        if (error.code === 'DUPLICATE_CODIGO_PREFIJO') {
          setPrefijoStatus('taken');
          prefijoInputRef.current?.setCustomValidity(error.message);
          prefijoInputRef.current?.focus();
        } else if (error.code === 'DUPLICATE_RUC_DNI') {
          setRucStatus('taken');
          rucInputRef.current?.setCustomValidity(error.message);
          rucInputRef.current?.focus();
        }
      } else {
        setErrorMessage('No se pudo guardar el cliente.');
      }
    } finally {
      setBusy(false);
    }
  };

  const hasDuplicateError = prefijoStatus === 'taken' || rucStatus === 'taken';

  return (
    <ModalDialog
      open={open}
      title={cliente ? 'Editar cliente' : 'Nuevo cliente'}
      subtitle="Registro maestro corporativo o Spot para cotizaciones y valorizaciones."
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
            <label htmlFor={`${idPrefix}-ruc`}>RUC / DNI *</label>
            <span id={`${idPrefix}-ruc-hint`} className="field-hint">
              8 dígitos (DNI) u 11 dígitos (RUC).
            </span>
            <input
              ref={(el) => {
                firstInputRef.current = el;
                rucInputRef.current = el;
              }}
              id={`${idPrefix}-ruc`}
              name="rucDni"
              type="text"
              inputMode="numeric"
              required
              pattern="^(\d{8}|\d{11})$"
              maxLength={11}
              value={rucDni}
              onChange={(e) => {
                rucInputRef.current?.setCustomValidity('');
                setRucDni(e.target.value);
              }}
              aria-describedby={`${idPrefix}-ruc-hint`}
              data-error={`${idPrefix}-ruc-err`}
              className={rucStatus === 'taken' ? 'input--taken' : undefined}
              placeholder="20100181167"
            />
            <div id={`${idPrefix}-ruc-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              {rucStatus === 'taken'
                ? 'Este RUC/DNI ya está registrado en otro cliente activo.'
                : 'Ingrese 8 dígitos para DNI o 11 dígitos para RUC.'}
            </div>
            {rucStatus === 'taken' ? (
              <div className="field-status field-status--error" role="alert">
                ⚠ Este RUC/DNI ya pertenece a otro cliente activo.
              </div>
            ) : rucStatus === 'checking' ? (
              <span className="field-status field-status--muted">Verificando RUC/DNI...</span>
            ) : rucStatus === 'available' ? (
              <span className="field-status field-status--ok">✓ RUC/DNI disponible</span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-prefijo`}>Código prefijo (único) *</label>
            <span id={`${idPrefix}-prefijo-hint`} className="field-hint">
              Identificador único para valorizaciones (ej. G4S, SDLA).
            </span>
            <input
              ref={prefijoInputRef}
              id={`${idPrefix}-prefijo`}
              name="codigoPrefijo"
              type="text"
              required
              pattern="^[A-Za-z0-9][A-Za-z0-9_\-]{1,14}$"
              maxLength={15}
              value={codigoPrefijo}
              onChange={(e) => {
                prefijoInputRef.current?.setCustomValidity('');
                setCodigoPrefijo(e.target.value.toUpperCase());
              }}
              aria-describedby={`${idPrefix}-prefijo-hint`}
              data-error={`${idPrefix}-prefijo-err`}
              className={prefijoStatus === 'taken' ? 'input--taken' : undefined}
              placeholder="G4S"
            />
            <div id={`${idPrefix}-prefijo-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              {prefijoStatus === 'taken'
                ? 'Este código prefijo ya está en uso. Debe elegir un código único.'
                : 'Use de 2 a 15 caracteres alfanuméricos sin espacios.'}
            </div>
            {prefijoStatus === 'taken' ? (
              <div className="field-status field-status--error" role="alert">
                ⚠ El prefijo &ldquo;{codigoPrefijo.trim().toUpperCase()}&rdquo; ya está registrado en otro cliente.
              </div>
            ) : prefijoStatus === 'checking' ? (
              <span className="field-status field-status--muted">Verificando unicidad...</span>
            ) : prefijoStatus === 'available' ? (
              <span className="field-status field-status--ok">✓ Código prefijo único disponible</span>
            ) : null}
          </div>
        </div>

        {cliente &&
        codigoPrefijo.trim().toUpperCase() !== cliente.codigoPrefijo.toUpperCase() ? (
          <div className="alert alert--warning" role="status">
            Cambiar el código prefijo solo aplicará a las nuevas cotizaciones y valorizaciones. Los
            documentos ya emitidos conservarán su código anterior.
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={`${idPrefix}-razon`}>Razón social / Nombre completo *</label>
          <span id={`${idPrefix}-razon-hint`} className="field-hint">
            Nombre legal tal como aparece en contratos y valorizaciones.
          </span>
          <input
            id={`${idPrefix}-razon`}
            name="razonSocial"
            type="text"
            required
            minLength={2}
            maxLength={200}
            value={razonSocial}
            onChange={(e) => setRazonSocial(e.target.value)}
            aria-describedby={`${idPrefix}-razon-hint`}
            data-error={`${idPrefix}-razon-err`}
            placeholder="G4S PERU S.A.C."
          />
          <div id={`${idPrefix}-razon-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Ingrese la razón social (mínimo 2 caracteres).
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-dir`}>Dirección fiscal / oficina</label>
          <span id={`${idPrefix}-dir-hint`} className="field-hint">
            Calle, avenida y referencia.
          </span>
          <input
            id={`${idPrefix}-dir`}
            name="direccion"
            type="text"
            maxLength={500}
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            aria-describedby={`${idPrefix}-dir-hint`}
            placeholder="Av. Ejército 710, Arequipa"
          />
        </div>

        <UbigeoCascadeSelect
          value={ubigeoDistInei}
          onChange={setUbigeoDistInei}
          label="Ubicación *"
          hint="Seleccione Departamento, Provincia y Distrito."
          required
          disabled={busy}
        />

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          <span>Cliente activo operativamente</span>
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || hasDuplicateError}
          >
            {busy ? 'Guardando...' : cliente ? 'Guardar cambios' : 'Crear cliente'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
