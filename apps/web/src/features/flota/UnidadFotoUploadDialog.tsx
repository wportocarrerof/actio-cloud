import {
  CATEGORIA_FOTO_UNIDAD_LABELS,
  CATEGORIAS_FOTO_UNIDAD,
  FOTO_UNIDAD_MAX_BYTES,
  FOTO_UNIDAD_MIME_TYPES,
  MAX_FOTOS_POR_UNIDAD,
  type CategoriaFotoUnidad,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';

export interface FotoUploadDraftItem {
  file: File;
  categoria: CategoriaFotoUnidad;
  descripcion: string;
  fechaToma: string;
  esPortada: boolean;
}

interface UnidadFotoUploadDialogProps {
  open: boolean;
  unidadPlaca: string;
  existingPhotosCount: number;
  onClose: () => void;
  onUploadBatch: (
    items: FotoUploadDraftItem[],
    onProgress: (completed: number, total: number) => void,
  ) => Promise<void>;
}

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string;
  categoria: CategoriaFotoUnidad;
  descripcion: string;
}

const ALLOWED_SET = new Set<string>(FOTO_UNIDAD_MIME_TYPES);

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UnidadFotoUploadDialog({
  open,
  unidadPlaca,
  existingPhotosCount,
  onClose,
  onUploadBatch,
}: UnidadFotoUploadDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [defaultCategoria, setDefaultCategoria] = useState<CategoriaFotoUnidad>('FRONTAL');
  const [fechaToma, setFechaToma] = useState(todayIso());
  const [portadaId, setPortadaId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const remainingSlots = Math.max(0, MAX_FOTOS_POR_UNIDAD - existingPhotosCount);

  useEffect(() => {
    if (!open) {
      setQueue((prev) => {
        for (const item of prev) URL.revokeObjectURL(item.previewUrl);
        return [];
      });
      setPortadaId(null);
      setErrorMessage(null);
      setProgressText(null);
      setFechaToma(todayIso());
      setDefaultCategoria('FRONTAL');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [open]);

  const handleFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length === 0) return;

    const errors: string[] = [];
    const accepted: QueuedFile[] = [];
    const available = Math.max(0, remainingSlots - queue.length);

    if (selected.length > available) {
      errors.push(
        available === 0
          ? `Esta unidad ya alcanzó el límite de ${MAX_FOTOS_POR_UNIDAD} fotografías.`
          : `Solo se pueden agregar ${available} foto(s) más (máximo ${MAX_FOTOS_POR_UNIDAD} por unidad).`,
      );
    }

    for (const file of selected.slice(0, available)) {
      if (!ALLOWED_SET.has(file.type)) {
        errors.push(`"${file.name}": formato no admitido (use JPG, PNG o WebP).`);
        continue;
      }
      if (file.size === 0 || file.size > FOTO_UNIDAD_MAX_BYTES) {
        errors.push(`"${file.name}": supera el límite de 8 MB o está vacío.`);
        continue;
      }

      const id = `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`;
      accepted.push({
        id,
        file,
        previewUrl: URL.createObjectURL(file),
        categoria: defaultCategoria,
        descripcion: '',
      });
    }

    if (accepted.length > 0) {
      setQueue((prev) => {
        const next = [...prev, ...accepted];
        if (existingPhotosCount === 0 && !portadaId && next[0]) {
          setPortadaId(next[0].id);
        }
        return next;
      });
    }

    setErrorMessage(errors.length > 0 ? errors.join(' ') : null);
    event.target.value = '';
  };

  const handleRemoveQueued = (id: string) => {
    setQueue((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((item) => item.id !== id);
      if (portadaId === id) {
        setPortadaId(existingPhotosCount === 0 ? (next[0]?.id ?? null) : null);
      }
      return next;
    });
  };

  const updateItem = (id: string, patch: Partial<Pick<QueuedFile, 'categoria' | 'descripcion'>>) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (queue.length === 0) {
      setErrorMessage('Seleccione al menos una fotografía para subir.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setProgressText(`Subiendo 1 de ${queue.length}...`);

    try {
      const batch: FotoUploadDraftItem[] = queue.map((item) => ({
        file: item.file,
        categoria: item.categoria,
        descripcion: item.descripcion.trim(),
        fechaToma,
        esPortada: portadaId === item.id,
      }));

      await onUploadBatch(batch, (completed, total) => {
        if (completed < total) {
          setProgressText(`Subiendo ${completed + 1} de ${total}...`);
        } else {
          setProgressText('Finalizando...');
        }
      });

      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Ocurrió un error al subir las fotografías.');
      }
    } finally {
      setBusy(false);
      setProgressText(null);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Subir registro fotográfico"
      subtitle={`Unidad ${unidadPlaca} · JPG, PNG o WebP (máx. 8 MB por foto)`}
      onClose={busy ? () => undefined : onClose}
      size="lg"
    >
      <form className="form-grid" onSubmit={handleSubmit} noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-default-cat`}>Vista predeterminada</label>
            <select
              id={`${idPrefix}-default-cat`}
              value={defaultCategoria}
              onChange={(e) => setDefaultCategoria(e.target.value as CategoriaFotoUnidad)}
              disabled={busy}
            >
              {CATEGORIAS_FOTO_UNIDAD.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORIA_FOTO_UNIDAD_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-fecha`}>Fecha de toma</label>
            <input
              id={`${idPrefix}-fecha`}
              type="date"
              value={fechaToma}
              onChange={(e) => setFechaToma(e.target.value)}
              disabled={busy}
            />
          </div>
        </div>

        <div className="foto-dropzone">
          <input
            ref={fileInputRef}
            id={`${idPrefix}-files`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="visually-hidden"
            onChange={handleFilesSelected}
            disabled={busy || remainingSlots === 0}
          />
          <label htmlFor={`${idPrefix}-files`} className="foto-dropzone-label">
            <strong>+ Seleccionar fotografías</strong>
            <span>
              Puede elegir varias fotos a la vez ({remainingSlots - queue.length} espacios
              disponibles)
            </span>
          </label>
        </div>

        {queue.length > 0 ? (
          <div className="foto-upload-list" aria-label="Fotografías listas para subir">
            {queue.map((item) => {
              const isPortada = portadaId === item.id;
              return (
                <div key={item.id} className="foto-upload-item">
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="foto-upload-thumb"
                    width={96}
                    height={72}
                  />
                  <div className="foto-upload-fields">
                    <div className="foto-upload-meta">
                      <strong className="foto-upload-name" title={item.file.name}>
                        {item.file.name}
                      </strong>
                      <span className="cell-sub">{formatFileSize(item.file.size)}</span>
                    </div>

                    <div className="foto-upload-controls">
                      <select
                        aria-label={`Categoría de ${item.file.name}`}
                        value={item.categoria}
                        onChange={(e) =>
                          updateItem(item.id, {
                            categoria: e.target.value as CategoriaFotoUnidad,
                          })
                        }
                        disabled={busy}
                      >
                        {CATEGORIAS_FOTO_UNIDAD.map((cat) => (
                          <option key={cat} value={cat}>
                            {CATEGORIA_FOTO_UNIDAD_LABELS[cat]}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        aria-label={`Nota de ${item.file.name}`}
                        value={item.descripcion}
                        onChange={(e) => updateItem(item.id, { descripcion: e.target.value })}
                        placeholder="Nota opcional (ej. sin rayones, odómetro inicial)"
                        maxLength={300}
                        disabled={busy}
                      />
                    </div>

                    <div className="foto-upload-item-actions">
                      <label className="checkbox-inline">
                        <input
                          type="checkbox"
                          checked={isPortada}
                          onChange={(e) => setPortadaId(e.target.checked ? item.id : null)}
                          disabled={busy}
                        />
                        <span>Usar como foto de portada</span>
                      </label>
                      <button
                        type="button"
                        className="btn btn--danger-text btn--xs"
                        onClick={() => handleRemoveQueued(item.id)}
                        disabled={busy}
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        <div className="form-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || queue.length === 0}
          >
            {busy
              ? (progressText ?? 'Subiendo...')
              : queue.length <= 1
                ? 'Subir fotografía'
                : `Subir ${queue.length} fotografías`}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
