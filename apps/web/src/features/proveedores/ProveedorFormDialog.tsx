import type { CreateProveedorInput, ProveedorDto, UpdateProveedorInput } from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { UbigeoCascadeSelect } from '../../components/UbigeoCascadeSelect';
import { ApiClientError, api } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface ProveedorFormDialogProps {
  open: boolean;
  proveedor: ProveedorDto | null;
  onClose: () => void;
  onSubmit: (data: CreateProveedorInput | UpdateProveedorInput) => Promise<void>;
}

type AvailabilityStatus = 'idle' | 'checking' | 'available' | 'taken';

const RUC_DNI_REGEX = /^(\d{8}|\d{11})$/;

export function ProveedorFormDialog({
  open,
  proveedor,
  onClose,
  onSubmit,
}: ProveedorFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [docProveedor, setDocProveedor] = useState('');
  const [nomProveedor, setNomProveedor] = useState('');
  const [nomContacto, setNomContacto] = useState('');
  const [telefProveedor, setTelefProveedor] = useState('');
  const [emailProveedor, setEmailProveedor] = useState('');
  const [ubigeoDistInei, setUbigeoDistInei] = useState('');
  const [dirProveedor, setDirProveedor] = useState('');
  const [activo, setActivo] = useState(true);

  const [docStatus, setDocStatus] = useState<AvailabilityStatus>('idle');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setDocStatus('idle');
    docInputRef.current?.setCustomValidity('');

    if (proveedor) {
      setDocProveedor(proveedor.docProveedor);
      setNomProveedor(proveedor.nomProveedor);
      setNomContacto(proveedor.nomContacto ?? '');
      setTelefProveedor(proveedor.telefProveedor ?? '');
      setEmailProveedor(proveedor.emailProveedor ?? '');
      setUbigeoDistInei(proveedor.ubigeoDistInei ?? '040101');
      setDirProveedor(proveedor.dirProveedor ?? '');
      setActivo(proveedor.activo);
    } else {
      setDocProveedor('');
      setNomProveedor('');
      setNomContacto('');
      setTelefProveedor('');
      setEmailProveedor('');
      setUbigeoDistInei('040101');
      setDirProveedor('');
      setActivo(true);
    }
    requestAnimationFrame(() => firstInputRef.current?.focus());
  }, [open, proveedor]);

  useEffect(() => {
    if (!open) return;
    const normalized = docProveedor.trim();

    if (!normalized || !RUC_DNI_REGEX.test(normalized)) {
      setDocStatus('idle');
      docInputRef.current?.setCustomValidity('');
      return;
    }

    if (proveedor && normalized === proveedor.docProveedor) {
      setDocStatus('available');
      docInputRef.current?.setCustomValidity('');
      return;
    }

    const controller = new AbortController();
    setDocStatus('checking');

    const timer = window.setTimeout(() => {
      api
        .checkProveedorDisponibilidad(
          { docProveedor: normalized, excludeId: proveedor?.idProveedor },
          controller.signal,
        )
        .then((res) => {
          const isAvailable = res.docProveedorDisponible !== false;
          setDocStatus(isAvailable ? 'available' : 'taken');
          if (docInputRef.current) {
            docInputRef.current.setCustomValidity(
              isAvailable ? '' : 'Este RUC/DNI ya está registrado en otro proveedor activo.',
            );
            docInputRef.current.setAttribute('aria-invalid', isAvailable ? 'false' : 'true');
          }
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setDocStatus('idle');
          docInputRef.current?.setCustomValidity('');
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, docProveedor, proveedor]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form) return;

    const normalizedDoc = docProveedor.trim();

    if (RUC_DNI_REGEX.test(normalizedDoc) && docStatus === 'checking') {
      try {
        const res = await api.checkProveedorDisponibilidad({
          docProveedor: normalizedDoc,
          excludeId: proveedor?.idProveedor,
        });
        if (res.docProveedorDisponible === false) {
          setDocStatus('taken');
          docInputRef.current?.setCustomValidity(
            'Este RUC/DNI ya está registrado en otro proveedor activo.',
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
        docProveedor: normalizedDoc,
        nomProveedor: nomProveedor.trim(),
        nomContacto: nomContacto.trim() || null,
        telefProveedor: telefProveedor.trim() || null,
        emailProveedor: emailProveedor.trim() || null,
        ubigeoDistInei,
        dirProveedor: dirProveedor.trim() || null,
        activo,
      });
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
        if (error.code === 'DUPLICATE_DOC_PROVEEDOR') {
          setDocStatus('taken');
          docInputRef.current?.setCustomValidity(error.message);
          docInputRef.current?.focus();
        }
      } else {
        setErrorMessage('No se pudo guardar el proveedor.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={proveedor ? 'Editar proveedor' : 'Nuevo proveedor'}
      subtitle="Registro maestro de subarrendador de flota, taller mecánico o proveedor de servicios."
      onClose={onClose}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={`${idPrefix}-nom`}>Razón social / Nombre completo *</label>
          <span id={`${idPrefix}-nom-hint`} className="field-hint">
            Nombre legal del proveedor para órdenes y valorizaciones.
          </span>
          <input
            ref={firstInputRef}
            id={`${idPrefix}-nom`}
            name="nomProveedor"
            type="text"
            required
            minLength={2}
            maxLength={200}
            value={nomProveedor}
            onChange={(e) => setNomProveedor(e.target.value)}
            aria-describedby={`${idPrefix}-nom-hint`}
            data-error={`${idPrefix}-nom-err`}
            placeholder="RENTA CAR DEL SUR S.A.C."
          />
          <div id={`${idPrefix}-nom-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Ingrese el nombre o razón social (mínimo 2 caracteres).
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-doc`}>RUC / DNI *</label>
            <span id={`${idPrefix}-doc-hint`} className="field-hint">
              8 dígitos (DNI) u 11 dígitos (RUC).
            </span>
            <input
              ref={docInputRef}
              id={`${idPrefix}-doc`}
              name="docProveedor"
              type="text"
              inputMode="numeric"
              required
              pattern="^(\d{8}|\d{11})$"
              maxLength={11}
              value={docProveedor}
              onChange={(e) => {
                docInputRef.current?.setCustomValidity('');
                setDocProveedor(e.target.value);
              }}
              aria-describedby={`${idPrefix}-doc-hint`}
              data-error={`${idPrefix}-doc-err`}
              className={docStatus === 'taken' ? 'input--taken' : undefined}
              placeholder="20558123456"
            />
            <div id={`${idPrefix}-doc-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              {docStatus === 'taken'
                ? 'Este RUC/DNI ya está registrado en otro proveedor activo.'
                : 'Ingrese 8 dígitos para DNI o 11 dígitos para RUC.'}
            </div>
            {docStatus === 'taken' ? (
              <div className="field-status field-status--error" role="alert">
                ⚠ Este RUC/DNI ya pertenece a otro proveedor activo.
              </div>
            ) : docStatus === 'checking' ? (
              <span className="field-status field-status--muted">Verificando RUC/DNI...</span>
            ) : docStatus === 'available' ? (
              <span className="field-status field-status--ok">✓ RUC/DNI disponible</span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-contacto`}>Nombre de contacto</label>
            <span id={`${idPrefix}-contacto-hint`} className="field-hint">
              Responsable comercial u operativo.
            </span>
            <input
              id={`${idPrefix}-contacto`}
              name="nomContacto"
              type="text"
              maxLength={120}
              value={nomContacto}
              onChange={(e) => setNomContacto(e.target.value)}
              aria-describedby={`${idPrefix}-contacto-hint`}
              placeholder="Carlos Paredes"
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-tel`}>Teléfono</label>
            <span id={`${idPrefix}-tel-hint`} className="field-hint">
              Celular o fijo de coordinación.
            </span>
            <input
              id={`${idPrefix}-tel`}
              name="telefProveedor"
              type="tel"
              maxLength={30}
              value={telefProveedor}
              onChange={(e) => setTelefProveedor(e.target.value)}
              aria-describedby={`${idPrefix}-tel-hint`}
              placeholder="+51 959 222 333"
            />
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-email`}>Correo electrónico</label>
            <span id={`${idPrefix}-email-hint`} className="field-hint">
              Para valorizaciones y pagos.
            </span>
            <input
              id={`${idPrefix}-email`}
              name="emailProveedor"
              type="email"
              maxLength={150}
              value={emailProveedor}
              onChange={(e) => setEmailProveedor(e.target.value)}
              aria-describedby={`${idPrefix}-email-hint`}
              data-error={`${idPrefix}-email-err`}
              placeholder="operaciones@proveedor.pe"
            />
            <div id={`${idPrefix}-email-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese un correo electrónico válido.
            </div>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-dir`}>Dirección fiscal / taller</label>
          <span id={`${idPrefix}-dir-hint`} className="field-hint">
            Calle, avenida y referencia.
          </span>
          <input
            id={`${idPrefix}-dir`}
            name="dirProveedor"
            type="text"
            maxLength={500}
            value={dirProveedor}
            onChange={(e) => setDirProveedor(e.target.value)}
            aria-describedby={`${idPrefix}-dir-hint`}
            placeholder="Av. Aviación 450, Cerro Colorado, Arequipa"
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
          <span>Proveedor activo operativamente</span>
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || docStatus === 'taken'}
          >
            {busy ? 'Guardando...' : proveedor ? 'Guardar cambios' : 'Crear proveedor'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
