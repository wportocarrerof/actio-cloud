import { useEffect, useId, useRef } from 'react';
import { ModalDialog } from './ModalDialog';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  warningMessage?: string | null;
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
  warningMessage = null,
  confirmLabel = 'Eliminar',
  busy = false,
  errorMessage = null,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const warningId = useId();

  useEffect(() => {
    if (open) {
      cancelButtonRef.current?.focus();
    }
  }, [open]);

  return (
    <ModalDialog open={open} title={title} onClose={onCancel} size="sm">
      <p className="confirm-message">{message}</p>
      {warningMessage ? (
        <div id={warningId} className="alert alert--warning confirm-alert" role="note">
          {warningMessage}
        </div>
      ) : null}
      {errorMessage ? (
        <div className="alert alert--error confirm-alert" role="alert">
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
        <button
          type="button"
          className="btn btn--danger"
          aria-describedby={warningMessage ? warningId : undefined}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Procesando...' : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
