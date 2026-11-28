import {
  TIPO_CONTACTO_LABELS,
  TIPOS_CONTACTO,
  type ContactoClienteDto,
  type CreateContactoInput,
  type OperacionClienteDto,
  type TipoContacto,
  type UpdateContactoInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface ContactoFormDialogProps {
  open: boolean;
  clienteNombre: string;
  contacto: ContactoClienteDto | null;
  operaciones: OperacionClienteDto[];
  onClose: () => void;
  onSubmit: (data: CreateContactoInput | UpdateContactoInput) => Promise<void>;
}

export function ContactoFormDialog({
  open,
  clienteNombre,
  contacto,
  operaciones,
  onClose,
  onSubmit,
}: ContactoFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [nombre, setNombre] = useState('');
  const [tipoContacto, setTipoContacto] = useState<TipoContacto>('VAL');
  const [idOperacion, setIdOperacion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [activo, setActivo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    if (contacto) {
      setNombre(contacto.nombre);
      setTipoContacto(contacto.tipoContacto);
      setIdOperacion(contacto.idOperacion ?? '');
      setTelefono(contacto.telefono ?? '');
      setEmail(contacto.email ?? '');
      setActivo(contacto.activo);
    } else {
      setNombre('');
      setTipoContacto('VAL');
      setIdOperacion('');
      setTelefono('');
      setEmail('');
      setActivo(true);
    }
    requestAnimationFrame(() => firstInputRef.current?.focus());
  }, [open, contacto]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSubmit({
        nombre: nombre.trim(),
        tipoContacto,
        idOperacion: idOperacion || null,
        telefono: telefono.trim() || null,
        email: email.trim() || null,
        activo,
      });
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No se pudo guardar el contacto.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={contacto ? 'Editar contacto' : 'Nuevo contacto'}
      subtitle={`Cliente: ${clienteNombre}`}
      onClose={onClose}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={`${idPrefix}-nombre`}>Nombre del contacto *</label>
          <span id={`${idPrefix}-nombre-hint`} className="field-hint">
            Persona o área responsable (ej. Coordinación Valorizaciones G4S).
          </span>
          <input
            ref={firstInputRef}
            id={`${idPrefix}-nombre`}
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            aria-describedby={`${idPrefix}-nombre-hint`}
            data-error={`${idPrefix}-nombre-err`}
            placeholder="María Fernández"
          />
          <div id={`${idPrefix}-nombre-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Ingrese el nombre del contacto (mínimo 2 caracteres).
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-tipo`}>Área / tipo de contacto *</label>
            <span id={`${idPrefix}-tipo-hint`} className="field-hint">
              Rol que coordina con Actio Perú.
            </span>
            <select
              id={`${idPrefix}-tipo`}
              required
              value={tipoContacto}
              onChange={(e) => setTipoContacto(e.target.value as TipoContacto)}
              aria-describedby={`${idPrefix}-tipo-hint`}
            >
              {TIPOS_CONTACTO.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo} — {TIPO_CONTACTO_LABELS[tipo]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-operacion`}>Operación / sede vinculada</label>
            <span id={`${idPrefix}-operacion-hint`} className="field-hint">
              Déjelo general si aplica a todo el cliente.
            </span>
            <select
              id={`${idPrefix}-operacion`}
              value={idOperacion}
              onChange={(e) => setIdOperacion(e.target.value)}
              aria-describedby={`${idPrefix}-operacion-hint`}
            >
              <option value="">General (todo el cliente)</option>
              {operaciones.map((op) => (
                <option key={op.idOperacion} value={op.idOperacion}>
                  {op.nombreOperacion} ({op.ciudadSede})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-tel`}>Teléfono / WhatsApp</label>
            <span id={`${idPrefix}-tel-hint`} className="field-hint">
              Opcional. Ej. +51 999 111 222.
            </span>
            <input
              id={`${idPrefix}-tel`}
              type="tel"
              maxLength={30}
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              aria-describedby={`${idPrefix}-tel-hint`}
              placeholder="+51 999 111 222"
            />
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-email`}>Correo electrónico</label>
            <span id={`${idPrefix}-email-hint`} className="field-hint">
              Formato: contacto@empresa.pe
            </span>
            <input
              id={`${idPrefix}-email`}
              type="email"
              maxLength={150}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-describedby={`${idPrefix}-email-hint`}
              data-error={`${idPrefix}-email-err`}
              placeholder="valorizaciones@empresa.pe"
            />
            <div id={`${idPrefix}-email-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese un correo electrónico válido (ej. nombre@empresa.pe).
            </div>
          </div>
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          <span>Contacto activo</span>
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : contacto ? 'Guardar cambios' : 'Crear contacto'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
