import {
  ESTADO_COTIZACION_LABELS,
  type CambiarEstadoCotizacionInput,
  type CotizacionDetalleDto,
  type EstadoCotizacion,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';

interface CotizacionEstadoDialogProps {
  open: boolean;
  cotizacion: CotizacionDetalleDto;
  targetEstado: EstadoCotizacion | null;
  onClose: () => void;
  onConfirm: (input: CambiarEstadoCotizacionInput) => Promise<void>;
}

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const ACTION_COPY: Record<
  EstadoCotizacion,
  { title: string; message: string; buttonLabel: string; tone: 'primary' | 'danger' | 'secondary' }
> = {
  BORRADOR: {
    title: 'Reabrir como Borrador',
    message: 'La cotización volverá a estado Borrador para permitir editar cabecera e ítems.',
    buttonLabel: 'Volver a Borrador',
    tone: 'secondary',
  },
  ENVIADA: {
    title: 'Marcar como Enviada al Cliente',
    message:
      'Confirme que la propuesta económica ha sido remitida al cliente y entra en seguimiento comercial.',
    buttonLabel: 'Confirmar envío',
    tone: 'primary',
  },
  APROBADA: {
    title: 'Aprobar acuerdo comercial',
    message:
      'Al aprobarse, la cotización quedará bloqueada contra ediciones para resguardar la trazabilidad hacia Operaciones y Valorizaciones.',
    buttonLabel: 'Aprobar cotización',
    tone: 'primary',
  },
  RECHAZADA: {
    title: 'Registrar rechazo de cotización',
    message: 'Indique opcionalmente el motivo del rechazo para histórico comercial.',
    buttonLabel: 'Marcar rechazada',
    tone: 'danger',
  },
  VENCIDA: {
    title: 'Marcar cotización como Vencida',
    message: 'La cotización quedará marcada como vencida por superarse el plazo de vigencia.',
    buttonLabel: 'Marcar vencida',
    tone: 'secondary',
  },
};

export function CotizacionEstadoDialog({
  open,
  cotizacion,
  targetEstado,
  onClose,
  onConfirm,
}: CotizacionEstadoDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [fechaAprobacion, setFechaAprobacion] = useState(todayIsoDate);
  const [motivoRechazo, setMotivoRechazo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fechaId = useId();
  const motivoId = useId();

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFechaAprobacion(todayIsoDate());
    setMotivoRechazo(cotizacion.motivoRechazo ?? '');
  }, [open, targetEstado, cotizacion.motivoRechazo]);

  const copy = targetEstado ? ACTION_COPY[targetEstado] : ACTION_COPY.ENVIADA;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!targetEstado) return;
    setError(null);

    if (targetEstado === 'APROBADA' && fechaAprobacion < cotizacion.fechaEmision) {
      setError('La fecha de aprobación no puede ser anterior a la fecha de emisión.');
      return;
    }

    setBusy(true);
    try {
      await onConfirm({
        estado: targetEstado,
        ...(targetEstado === 'APROBADA' ? { fechaAprobacion } : {}),
        ...(targetEstado === 'RECHAZADA' ? { motivoRechazo: motivoRechazo.trim() || null } : {}),
      });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'No se pudo actualizar el estado de la cotización.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open && Boolean(targetEstado)}
      size="sm"
      title={copy.title}
      subtitle={`${cotizacion.codigoCotizacion} · Estado actual: ${ESTADO_COTIZACION_LABELS[cotizacion.estado]}`}
      onClose={onClose}
    >
      <form ref={formRef} className="form-grid" onSubmit={(e) => void handleSubmit(e)}>
        {error ? (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        ) : null}

        <p className="confirm-message" style={{ marginBottom: '0.25rem' }}>
          {copy.message}
        </p>

        {targetEstado === 'APROBADA' ? (
          <div className="field">
            <label htmlFor={fechaId}>
              Fecha de aprobación <span aria-hidden="true">*</span>
            </label>
            <input
              id={fechaId}
              type="date"
              min={cotizacion.fechaEmision}
              value={fechaAprobacion}
              onChange={(e) => setFechaAprobacion(e.target.value)}
              required
            />
          </div>
        ) : null}

        {targetEstado === 'RECHAZADA' ? (
          <div className="field">
            <label htmlFor={motivoId}>Motivo del rechazo (opcional)</label>
            <textarea
              id={motivoId}
              maxLength={600}
              value={motivoRechazo}
              onChange={(e) => setMotivoRechazo(e.target.value)}
              placeholder="Ej. Cliente optó por otra tarifa o postergó proyecto..."
            />
          </div>
        ) : null}

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button
            type="submit"
            className={`btn btn--${copy.tone}`}
            disabled={busy}
          >
            {busy ? 'Aplicando...' : copy.buttonLabel}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
