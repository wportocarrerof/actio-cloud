import { useEffect, useRef } from 'react';
import { ModalDialog } from './ModalDialog';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  busy?: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Eliminar',
  busy = false,
  errorMessage = null,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      cancelButtonRef.current?.focus();
    }
  }, [open]);

  return (
    <ModalDialog open={open} title={title} onClose={onCancel} size="sm">
      <p className="confirm-message">{message}</p>
      {errorMessage ? (
        <div className="alert alert--error" role="alert">
          {errorMessage}
        </div>
      ) : null}
      <div className="form-actions">
        <button
          ref={cancelButtonRef}
          type="button"
          className="btn btn--secondary"
          onClick={onCancel}
          disabled={busy}
        >
          Cancelar
        </button>
        <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={busy}>
          {busy ? 'Procesando...' : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
