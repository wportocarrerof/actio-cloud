import { CATEGORIA_FOTO_UNIDAD_LABELS, type UnidadFotoDto } from '@actio/shared';
import { useEffect } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { formatDateDisplay } from '../../lib/dates';

interface UnidadFotoLightboxDialogProps {
  open: boolean;
  unidadPlaca: string;
  fotos: UnidadFotoDto[];
  activeIndex: number;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
  onSetPortada: (foto: UnidadFotoDto) => void;
  onEditFoto: (foto: UnidadFotoDto) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UnidadFotoLightboxDialog({
  open,
  unidadPlaca,
  fotos,
  activeIndex,
  onChangeIndex,
  onClose,
  onSetPortada,
  onEditFoto,
}: UnidadFotoLightboxDialogProps) {
  const safeIndex = fotos.length > 0 ? Math.min(Math.max(0, activeIndex), fotos.length - 1) : -1;
  const current = safeIndex >= 0 ? (fotos[safeIndex] ?? null) : null;

  useEffect(() => {
    if (!open || fotos.length <= 1) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onChangeIndex((safeIndex + 1) % fotos.length);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onChangeIndex((safeIndex - 1 + fotos.length) % fotos.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, fotos.length, safeIndex, onChangeIndex]);

  return (
    <ModalDialog
      open={open && current !== null}
      title={
        current
          ? `${CATEGORIA_FOTO_UNIDAD_LABELS[current.categoria]} · ${unidadPlaca}`
          : `Fotografía · ${unidadPlaca}`
      }
      subtitle={
        current
          ? `Foto ${safeIndex + 1} de ${fotos.length} · ${current.archivo.nombreOriginal} (${formatFileSize(current.archivo.tamanoBytes)})`
          : undefined
      }
      onClose={onClose}
      size="lg"
    >
      {current ? (
        <div className="lightbox-content">
          <div className="lightbox-stage">
            {fotos.length > 1 ? (
              <button
                type="button"
                className="lightbox-nav lightbox-nav--prev"
                aria-label="Fotografía anterior"
                onClick={() => onChangeIndex((safeIndex - 1 + fotos.length) % fotos.length)}
              >
                ‹
              </button>
            ) : null}

            <img
              src={current.archivo.url}
              alt={current.descripcion || `${CATEGORIA_FOTO_UNIDAD_LABELS[current.categoria]} de ${unidadPlaca}`}
              className="lightbox-image"
            />

            {fotos.length > 1 ? (
              <button
                type="button"
                className="lightbox-nav lightbox-nav--next"
                aria-label="Siguiente fotografía"
                onClick={() => onChangeIndex((safeIndex + 1) % fotos.length)}
              >
                ›
              </button>
            ) : null}
          </div>

          <div className="lightbox-meta-bar">
            <div className="lightbox-meta-info">
              <div className="detail-badges">
                <span className="foto-cat-badge">
                  {CATEGORIA_FOTO_UNIDAD_LABELS[current.categoria]}
                </span>
                {current.esPortada ? <span className="foto-portada-badge">Portada</span> : null}
                {current.fechaToma ? (
                  <span className="cell-sub">Tomada: {formatDateDisplay(current.fechaToma)}</span>
                ) : null}
              </div>
              {current.descripcion ? <p className="lightbox-desc">{current.descripcion}</p> : null}
            </div>

            <div className="row-actions">
              {!current.esPortada ? (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => onSetPortada(current)}
                >
                  Usar como portada
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  onClose();
                  onEditFoto(current);
                }}
              >
                Editar
              </button>
              <a
                href={current.archivo.urlDescarga}
                className="btn btn--primary btn--sm"
                download={current.archivo.nombreOriginal}
              >
                Descargar
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
