import {
  DOCUMENTO_ADJUNTO_MAX_BYTES,
  DOCUMENTO_ADJUNTO_MIME_TYPES,
  TIPO_DOCUMENTO_UNIDAD_LABELS,
  TIPOS_DOCUMENTO_UNIDAD,
  type CreateUnidadDocumentoInput,
  type TipoDocumentoUnidad,
  type UnidadDocumentoDto,
  type UpdateUnidadDocumentoInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

export interface DocumentoAttachmentChange {
  file?: File | null;
  removeExisting?: boolean;
}

interface UnidadDocumentoFormDialogProps {
  open: boolean;
  unidadPlaca: string;
  documento: UnidadDocumentoDto | null;
  onClose: () => void;
  onSubmit: (
    data: CreateUnidadDocumentoInput | UpdateUnidadDocumentoInput,
    attachment: DocumentoAttachmentChange,
  ) => Promise<void>;
}

const ALLOWED_DOC_MIMES = new Set<string>(DOCUMENTO_ADJUNTO_MIME_TYPES);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UnidadDocumentoFormDialog({
  open,
  unidadPlaca,
  documento,
  onClose,
  onSubmit,
}: UnidadDocumentoFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstInputRef = useRef<HTMLSelectElement>(null);
  const fechaVencRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [tipoDocumento, setTipoDocumento] = useState<TipoDocumentoUnidad | ''>('');
  const [numeroDocumento, setNumeroDocumento] = useState('');
  const [entidadEmisora, setEntidadEmisora] = useState('');
  const [fechaEmision, setFechaEmision] = useState('');
  const [fechaVencimiento, setFechaVencimiento] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [activo, setActivo] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removeExistingArchivo, setRemoveExistingArchivo] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    fechaVencRef.current?.setCustomValidity('');
    setSelectedFile(null);
    setRemoveExistingArchivo(false);
    if (fileInputRef.current) fileInputRef.current.value = '';

    if (documento) {
      setTipoDocumento(documento.tipoDocumento);
      setNumeroDocumento(documento.numeroDocumento ?? '');
      setEntidadEmisora(documento.entidadEmisora ?? '');
      setFechaEmision(documento.fechaEmision ?? '');
      setFechaVencimiento(documento.fechaVencimiento ?? '');
      setObservaciones(documento.observaciones ?? '');
      setActivo(documento.activo);
    } else {
      setTipoDocumento('');
      setNumeroDocumento('');
      setEntidadEmisora('');
      setFechaEmision('');
      setFechaVencimiento('');
      setObservaciones('');
      setActivo(true);
    }
    requestAnimationFrame(() => firstInputRef.current?.focus());
  }, [open, documento]);

  useEffect(() => {
    if (!open || !fechaVencRef.current) return;
    if (fechaEmision && fechaVencimiento && fechaVencimiento < fechaEmision) {
      fechaVencRef.current.setCustomValidity(
        'La fecha de vencimiento no puede ser anterior a la fecha de emisión.',
      );
    } else {
      fechaVencRef.current.setCustomValidity('');
    }
  }, [open, fechaEmision, fechaVencimiento]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;

    if (!ALLOWED_DOC_MIMES.has(file.type)) {
      setErrorMessage('Formato no válido. Adjunte un archivo PDF, JPG, PNG o WebP.');
      event.target.value = '';
      return;
    }

    if (file.size === 0 || file.size > DOCUMENTO_ADJUNTO_MAX_BYTES) {
      setErrorMessage('El archivo adjunto excede el límite permitido de 10 MB o está vacío.');
      event.target.value = '';
      return;
    }

    setErrorMessage(null);
    setSelectedFile(file);
    setRemoveExistingArchivo(false);
    event.target.value = '';
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity() || !tipoDocumento) return;

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSubmit(
        {
          tipoDocumento,
          numeroDocumento: numeroDocumento.trim() || null,
          entidadEmisora: entidadEmisora.trim() || null,
          fechaEmision: fechaEmision || null,
          fechaVencimiento: fechaVencimiento || null,
          observaciones: observaciones.trim() || null,
          activo,
        },
        {
          file: selectedFile,
          removeExisting: removeExistingArchivo,
        },
      );
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No se pudo guardar el documento vehicular.');
      }
    } finally {
      setBusy(false);
    }
  };

  const currentArchivo = !removeExistingArchivo ? (documento?.archivo ?? null) : null;

  return (
    <ModalDialog
      open={open}
      title={documento ? 'Editar documento vehicular' : 'Nuevo documento vehicular'}
      subtitle={`Unidad: ${unidadPlaca}`}
      onClose={onClose}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={`${idPrefix}-tipo`}>Tipo de documento *</label>
          <span id={`${idPrefix}-tipo-hint`} className="field-hint">
            SOAT, Revisión Técnica, Póliza de Seguro, Homologación o Tarjeta de Propiedad.
          </span>
          <select
            ref={firstInputRef}
            id={`${idPrefix}-tipo`}
            name="tipoDocumento"
            required
            value={tipoDocumento}
            onChange={(e) => setTipoDocumento(e.target.value as TipoDocumentoUnidad)}
            aria-describedby={`${idPrefix}-tipo-hint`}
            data-error={`${idPrefix}-tipo-err`}
          >
            <option value="" disabled>
              Seleccione un tipo de documento...
            </option>
            {TIPOS_DOCUMENTO_UNIDAD.map((t) => (
              <option key={t} value={t}>
                {TIPO_DOCUMENTO_UNIDAD_LABELS[t]}
              </option>
            ))}
          </select>
          <div id={`${idPrefix}-tipo-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Seleccione el tipo de documento vehicular.
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-num`}>Número de documento / póliza</label>
            <input
              id={`${idPrefix}-num`}
              name="numeroDocumento"
              type="text"
              maxLength={80}
              value={numeroDocumento}
              onChange={(e) => setNumeroDocumento(e.target.value)}
              placeholder="SOAT-2026-VFA707"
            />
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-emisor`}>Entidad emisora / aseguradora</label>
            <input
              id={`${idPrefix}-emisor`}
              name="entidadEmisora"
              type="text"
              maxLength={120}
              value={entidadEmisora}
              onChange={(e) => setEntidadEmisora(e.target.value)}
              placeholder="Rímac Seguros / Farenet"
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-emision`}>Fecha de emisión</label>
            <input
              id={`${idPrefix}-emision`}
              name="fechaEmision"
              type="date"
              value={fechaEmision}
              onChange={(e) => setFechaEmision(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-venc`}>Fecha de vencimiento</label>
            <input
              ref={fechaVencRef}
              id={`${idPrefix}-venc`}
              name="fechaVencimiento"
              type="date"
              value={fechaVencimiento}
              onChange={(e) => setFechaVencimiento(e.target.value)}
              data-error={`${idPrefix}-venc-err`}
            />
            <div id={`${idPrefix}-venc-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              La fecha de vencimiento no puede ser anterior a la emisión.
            </div>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-archivo`}>Archivo de respaldo (PDF o imagen)</label>
          <span className="field-hint">
            Opcional · PDF, JPG, PNG o WebP (máximo 10 MB).
          </span>

          <div className="doc-archivo-box">
            {selectedFile ? (
              <div className="doc-archivo-selected">
                <div className="contact-lines">
                  <strong>{selectedFile.name}</strong>
                  <span className="cell-sub">
                    Nuevo archivo ({formatFileSize(selectedFile.size)}) · se guardará al confirmar
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn--danger-text btn--xs"
                  onClick={() => setSelectedFile(null)}
                  disabled={busy}
                >
                  Quitar
                </button>
              </div>
            ) : currentArchivo ? (
              <div className="doc-archivo-selected">
                <div className="contact-lines">
                  <strong>{currentArchivo.nombreOriginal}</strong>
                  <span className="cell-sub">
                    {currentArchivo.mimeType === 'application/pdf' ? 'Documento PDF' : 'Imagen'} ·{' '}
                    {formatFileSize(currentArchivo.tamanoBytes)}
                  </span>
                </div>
                <div className="row-actions">
                  <a
                    href={currentArchivo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--secondary btn--xs"
                  >
                    Ver
                  </a>
                  <button
                    type="button"
                    className="btn btn--danger-text btn--xs"
                    onClick={() => setRemoveExistingArchivo(true)}
                    disabled={busy}
                  >
                    Quitar adjunto
                  </button>
                </div>
              </div>
            ) : (
              <span className="cell-sub">
                {removeExistingArchivo
                  ? 'El archivo actual se eliminará al guardar.'
                  : 'Sin archivo adjunto.'}
              </span>
            )}

            <div className="doc-archivo-picker">
              <input
                ref={fileInputRef}
                id={`${idPrefix}-archivo`}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="visually-hidden"
                onChange={handleFileChange}
                disabled={busy}
              />
              <label htmlFor={`${idPrefix}-archivo`} className="btn btn--secondary btn--xs">
                {selectedFile || currentArchivo ? 'Reemplazar archivo' : '+ Adjuntar archivo'}
              </label>
            </div>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-obs`}>Observaciones</label>
          <textarea
            id={`${idPrefix}-obs`}
            name="observaciones"
            rows={3}
            maxLength={500}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Notas de cobertura, sede homologada o renovación..."
          />
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          <span>Documento vigente en control operativo</span>
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : documento ? 'Guardar cambios' : 'Registrar documento'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
