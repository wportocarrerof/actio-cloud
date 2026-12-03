import {
  ESTADO_VALORIZACION_LABELS,
  type CambiarEstadoValorizacionInput,
  type EstadoValorizacion,
  type ValorizacionDetalleDto,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface ValorizacionEstadoDialogProps {
  open: boolean;
  valorizacion: ValorizacionDetalleDto;
  targetEstado: EstadoValorizacion | null;
  onClose: () => void;
  onConfirm: (input: CambiarEstadoValorizacionInput) => Promise<void>;
}

const DIALOG_COPY: Record<EstadoValorizacion, { title: string; lead: string; confirmLabel: string }> =
  {
    BORR: {
      title: 'Reabrir valorización en borrador',
      lead: 'Podrá volver a editar cabecera e ítems antes de reenviarla al cliente.',
      confirmLabel: 'Reabrir borrador',
    },
    ENV: {
      title: 'Marcar valorización como enviada',
      lead: 'Confirme que el cuadro de valorización ha sido enviado al cliente para su revisión.',
      confirmLabel: 'Confirmar envío',
    },
    OBS: {
      title: 'Registrar observación del cliente',
      lead: 'Indique qué ajuste solicitó el cliente. La valorización volverá a ser editable para corregirla y reenviarla.',
      confirmLabel: 'Marcar como observada',
    },
    APROB: {
      title: 'Registrar conformidad / aprobación del cliente',
      lead: 'La valorización quedará aprobada comercialmente. Puede aprovechar para registrar la OC, HES, OS o firma si ya las recibió.',
      confirmLabel: 'Confirmar aprobación',
    },
    LISTA: {
      title: 'Marcar como Lista para Facturar',
      lead: 'Al pasar a este estado la valorización quedará protegida y lista para que Contabilidad emita la factura.',
      confirmLabel: 'Marcar Lista para Facturar',
    },
    POSP: {
      title: 'Posponer o marcar como no cobrable',
      lead: 'El servicio quedará pospuesto o asumido sin facturación. Podrá reabrirla a borrador más adelante si cambia la decisión.',
      confirmLabel: 'Confirmar estado pospuesto',
    },
  };

export function ValorizacionEstadoDialog({
  open,
  valorizacion,
  targetEstado,
  onClose,
  onConfirm,
}: ValorizacionEstadoDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [motivoObservacion, setMotivoObservacion] = useState('');
  const [numOc, setNumOc] = useState('');
  const [numHes, setNumHes] = useState('');
  const [numOs, setNumOs] = useState('');
  const [firma, setFirma] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const motivoId = useId();
  const ocId = useId();
  const hesId = useId();
  const osId = useId();
  const firmaId = useId();

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open || !targetEstado) return;
    setError(null);
    setMotivoObservacion(valorizacion.motivoObservacion ?? '');
    setNumOc(valorizacion.numOc ?? '');
    setNumHes(valorizacion.numHes ?? '');
    setNumOs(valorizacion.numOs ?? '');
    setFirma(valorizacion.firma ?? '');
  }, [open, targetEstado, valorizacion]);

  if (!targetEstado) return null;

  const copy = DIALOG_COPY[targetEstado];
  const needsReason = targetEstado === 'OBS' || targetEstado === 'POSP';
  const showDocs = targetEstado === 'APROB' || targetEstado === 'LISTA';
  const reqOc = Boolean(valorizacion.operacion?.requiereOc);
  const reqHes = Boolean(valorizacion.operacion?.requiereHes);
  const reqOs = Boolean(valorizacion.operacion?.requiereOs);
  const reqFirma = Boolean(valorizacion.operacion?.requiereFirmaVal);
  const enforceDocs = targetEstado === 'LISTA';

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!formRef.current?.reportValidity()) return;

    const payload: CambiarEstadoValorizacionInput = {
      estado: targetEstado,
    };

    if (needsReason) {
      payload.motivoObservacion = motivoObservacion.trim() || null;
    }

    if (showDocs) {
      payload.numOc = numOc.trim() || null;
      payload.numHes = numHes.trim() || null;
      payload.numOs = numOs.trim() || null;
      payload.firma = firma.trim() || null;
    }

    setSubmitting(true);
    try {
      await onConfirm(payload);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('No se pudo actualizar el estado de la valorización.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={copy.title}
      subtitle={`${valorizacion.codigoValorizacion} · ${ESTADO_VALORIZACION_LABELS[valorizacion.estado]} → ${ESTADO_VALORIZACION_LABELS[targetEstado]}`}
      onClose={onClose}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {error ? (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        ) : null}

        <p className="confirm-message">{copy.lead}</p>

        {needsReason ? (
          <div className="field">
            <label htmlFor={motivoId} className="field-label">
              {targetEstado === 'OBS'
                ? 'Detalle de la observación del cliente'
                : 'Motivo (opcional)'}
            </label>
            <textarea
              id={motivoId}
              rows={3}
              maxLength={1000}
              required={targetEstado === 'OBS'}
              placeholder={
                targetEstado === 'OBS'
                  ? 'Ej.: Cliente solicita adjuntar sustento de parking o corregir días.'
                  : 'Ej.: Servicio reprogramado o asumido por acuerdo comercial.'
              }
              value={motivoObservacion}
              onChange={(e) => setMotivoObservacion(e.target.value)}
            />
          </div>
        ) : null}

        {showDocs ? (
          <>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor={ocId} className="field-label">
                  N.° Orden de Compra (OC){reqOc ? ' *' : ''}
                </label>
                <input
                  id={ocId}
                  type="text"
                  maxLength={60}
                  required={enforceDocs && reqOc}
                  placeholder="Ej.: OC-2026-0145"
                  value={numOc}
                  onChange={(e) => setNumOc(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={hesId} className="field-label">
                  N.° Hoja de Entrada (HES){reqHes ? ' *' : ''}
                </label>
                <input
                  id={hesId}
                  type="text"
                  maxLength={60}
                  required={enforceDocs && reqHes}
                  placeholder="Ej.: HES-500124"
                  value={numHes}
                  onChange={(e) => setNumHes(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor={osId} className="field-label">
                  N.° Orden de Servicio (OS){reqOs ? ' *' : ''}
                </label>
                <input
                  id={osId}
                  type="text"
                  maxLength={60}
                  required={enforceDocs && reqOs}
                  placeholder="Ej.: OS-2026-088"
                  value={numOs}
                  onChange={(e) => setNumOs(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={firmaId} className="field-label">
                  Firma / Conformidad{reqFirma ? ' *' : ''}
                </label>
                <input
                  id={firmaId}
                  type="text"
                  maxLength={60}
                  required={enforceDocs && reqFirma}
                  placeholder="Ej.: Correo aprobado / Acta firmada"
                  value={firma}
                  onChange={(e) => setFirma(e.target.value)}
                />
              </div>
            </div>
          </>
        ) : null}

        <div className="form-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className={
              targetEstado === 'POSP' ? 'btn btn--danger' : 'btn btn--primary'
            }
            disabled={submitting}
          >
            {submitting ? 'Guardando...' : copy.confirmLabel}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
