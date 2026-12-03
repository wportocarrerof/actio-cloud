import {
  CATEGORIA_FOTO_UNIDAD_LABELS,
  CATEGORIAS_FOTO_UNIDAD,
  type CategoriaFotoUnidad,
  type UnidadFotoDto,
  type UpdateUnidadFotoInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';

interface UnidadFotoEditDialogProps {
  open: boolean;
  unidadPlaca: string;
  foto: UnidadFotoDto | null;
  onClose: () => void;
  onSubmit: (idFotoUnidad: string, data: UpdateUnidadFotoInput) => Promise<void>;
}

export function UnidadFotoEditDialog({
  open,
  unidadPlaca,
  foto,
  onClose,
  onSubmit,
}: UnidadFotoEditDialogProps) {
  const firstInputRef = useRef<HTMLSelectElement>(null);
  const idPrefix = useId();

  const [categoria, setCategoria] = useState<CategoriaFotoUnidad>('OTRO');
  const [fechaToma, setFechaToma] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [esPortada, setEsPortada] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !foto) return;
    setCategoria(foto.categoria);
    setFechaToma(foto.fechaToma ?? '');
    setDescripcion(foto.descripcion ?? '');
    setEsPortada(foto.esPortada);
    setErrorMessage(null);
    requestAnimationFrame(() => firstInputRef.current?.focus());
  }, [open, foto]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!foto) return;

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSubmit(foto.idFotoUnidad, {
        categoria,
        fechaToma: fechaToma || null,
        descripcion: descripcion.trim() || null,
        esPortada,
      });
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : 'No se pudo actualizar los datos de la fotografía.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Editar fotografía"
      subtitle={`Unidad ${unidadPlaca}${foto ? ` · ${foto.archivo.nombreOriginal}` : ''}`}
      onClose={onClose}
      size="sm"
    >
      <form className="form-grid" onSubmit={handleSubmit} noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        {foto ? (
          <div className="foto-edit-preview">
            <img
              src={foto.archivo.url}
              alt={foto.descripcion || CATEGORIA_FOTO_UNIDAD_LABELS[foto.categoria]}
              width={320}
              height={180}
            />
          </div>
        ) : null}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-categoria`}>Vista / categoría</label>
            <select
              ref={firstInputRef}
              id={`${idPrefix}-categoria`}
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as CategoriaFotoUnidad)}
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
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-desc`}>Descripción / nota</label>
          <textarea
            id={`${idPrefix}-desc`}
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Ej. Lateral derecho al momento de recepción en sede Arequipa"
            maxLength={300}
          />
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={esPortada}
            onChange={(e) => setEsPortada(e.target.checked)}
          />
          <span>Marcar como fotografía principal (portada) de la unidad</span>
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
