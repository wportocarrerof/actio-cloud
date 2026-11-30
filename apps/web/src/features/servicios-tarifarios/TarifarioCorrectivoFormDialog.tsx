import {
  CATEGORIA_CORRECTIVO_LABELS,
  CATEGORIAS_CORRECTIVO,
  MONEDAS,
  type CategoriaCorrectivo,
  type CreateTarifarioCorrectivoInput,
  type Moneda,
  type TarifarioCorrectivoDto,
  type UpdateTarifarioCorrectivoInput,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { api, ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface TarifarioCorrectivoFormDialogProps {
  open: boolean;
  item: TarifarioCorrectivoDto | null;
  onClose: () => void;
  onSubmit: (
    data: CreateTarifarioCorrectivoInput | UpdateTarifarioCorrectivoInput,
  ) => Promise<void>;
}

type CheckState = 'idle' | 'checking' | 'available' | 'taken';

const CODIGO_REGEX = /^[A-Z0-9][A-Z0-9-]{1,29}$/;

export function TarifarioCorrectivoFormDialog({
  open,
  item,
  onClose,
  onSubmit,
}: TarifarioCorrectivoFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const codigoInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [codigo, setCodigo] = useState('');
  const [categoria, setCategoria] = useState<CategoriaCorrectivo>('IMPLEMENTO');
  const [descripcion, setDescripcion] = useState('');
  const [monedaCosto, setMonedaCosto] = useState<Moneda>('PEN');
  const [costoReferencial, setCostoReferencial] = useState('');
  const [margenMarkupPct, setMargenMarkupPct] = useState('125.00');
  const [observaciones, setObservaciones] = useState('');
  const [activo, setActivo] = useState(true);

  const [codigoStatus, setCodigoStatus] = useState<CheckState>('idle');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setCodigoStatus('idle');
    codigoInputRef.current?.setCustomValidity('');

    if (item) {
      setCodigo(item.codigo);
      setCategoria(item.categoria);
      setDescripcion(item.descripcion);
      setMonedaCosto(item.monedaCosto);
      setCostoReferencial(item.costoReferencial);
      setMargenMarkupPct(item.margenMarkupPct);
      setObservaciones(item.observaciones ?? '');
      setActivo(item.activo);
    } else {
      setCodigo('');
      setCategoria('IMPLEMENTO');
      setDescripcion('');
      setMonedaCosto('PEN');
      setCostoReferencial('');
      setMargenMarkupPct('125.00');
      setObservaciones('');
      setActivo(true);
    }

    requestAnimationFrame(() => codigoInputRef.current?.focus());
  }, [open, item]);

  useEffect(() => {
    if (!open) return;
    const normalized = codigo.trim().toUpperCase().replace(/\s+/g, '-');
    if (!CODIGO_REGEX.test(normalized) || (item && normalized === item.codigo)) {
      setCodigoStatus('idle');
      codigoInputRef.current?.setCustomValidity('');
      return;
    }

    const controller = new AbortController();
    setCodigoStatus('checking');
    const timer = window.setTimeout(() => {
      api
        .checkTarifarioCorrectivoDisponibilidad(
          { codigo: normalized, excludeId: item?.idTarifaCorrectivo },
          controller.signal,
        )
        .then((res) => {
          if (res.codigoDisponible) {
            setCodigoStatus('available');
            codigoInputRef.current?.setCustomValidity('');
          } else {
            setCodigoStatus('taken');
            codigoInputRef.current?.setCustomValidity('Este código ya está registrado.');
          }
        })
        .catch(() => setCodigoStatus('idle'));
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, codigo, item]);

  const precioPreview = useMemo(() => {
    const costo = Number(costoReferencial);
    const markup = Number(margenMarkupPct);
    if (!Number.isFinite(costo) || !Number.isFinite(markup) || costo < 0 || markup < 0) {
      return null;
    }
    return ((Math.round(costo * (markup / 100) * 100 + 1e-9)) / 100).toFixed(2);
  }, [costoReferencial, margenMarkupPct]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;

    const payload: CreateTarifarioCorrectivoInput = {
      codigo: codigo.trim().toUpperCase().replace(/\s+/g, '-'),
      categoria,
      descripcion: descripcion.trim(),
      monedaCosto,
      costoReferencial: Number(costoReferencial),
      margenMarkupPct: Number(margenMarkupPct),
      observaciones: observaciones.trim() ? observaciones.trim() : null,
      activo,
    };

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSubmit(payload);
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No se pudo guardar el ítem en el tarifario correctivo.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={item ? 'Editar implemento / correctivo' : 'Nuevo implemento / correctivo'}
      subtitle="Estándar de costos referenciales y margen comercial (markup) para incidencias y reposiciones."
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage && (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-codigo`}>Código *</label>
            <input
              ref={codigoInputRef}
              id={`${idPrefix}-codigo`}
              name="codigo"
              type="text"
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value.toUpperCase());
                e.target.setCustomValidity('');
              }}
              placeholder="Ej. IMP-BOT-01, REP-PAR-4X4"
              required
              minLength={2}
              maxLength={30}
              pattern="[A-Za-z0-9][A-Za-z0-9\-\s]{1,29}"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              className={codigoStatus === 'taken' ? 'input--taken' : undefined}
            />
            <span className="error-msg">
              {codigoStatus === 'taken'
                ? 'Este código ya está registrado en otro ítem activo.'
                : 'Ingrese entre 2 y 30 caracteres alfanuméricos o guion.'}
            </span>
            {codigoStatus === 'checking' && (
              <span className="field-status field-status--muted">Verificando código...</span>
            )}
            {codigoStatus === 'available' && (
              <span className="field-status field-status--ok">Código disponible</span>
            )}
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-categoria`}>Categoría *</label>
            <select
              id={`${idPrefix}-categoria`}
              name="categoria"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as CategoriaCorrectivo)}
              required
            >
              {CATEGORIAS_CORRECTIVO.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORIA_CORRECTIVO_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-descripcion`}>Descripción del implemento o reparación *</label>
          <input
            id={`${idPrefix}-descripcion`}
            name="descripcion"
            type="text"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Ej. Botiquín de primeros auxilios normado MTC"
            required
            minLength={2}
            maxLength={200}
          />
          <span className="error-msg">La descripción es obligatoria (mínimo 2 caracteres).</span>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-moneda`}>Moneda de costo *</label>
            <select
              id={`${idPrefix}-moneda`}
              name="monedaCosto"
              value={monedaCosto}
              onChange={(e) => setMonedaCosto(e.target.value as Moneda)}
              required
            >
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {m === 'PEN' ? 'PEN (Soles S/)' : 'USD (Dólares $)'}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-costo`}>Costo referencial ({monedaCosto}) *</label>
            <input
              id={`${idPrefix}-costo`}
              name="costoReferencial"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={costoReferencial}
              onChange={(e) => setCostoReferencial(e.target.value)}
              placeholder="Ej. 65.00"
              required
            />
            <span className="error-msg">Ingrese un costo referencial válido (≥ 0).</span>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-markup`}>Margen markup (%) *</label>
            <input
              id={`${idPrefix}-markup`}
              name="margenMarkupPct"
              type="number"
              inputMode="decimal"
              min={0}
              max={1000}
              step="0.01"
              value={margenMarkupPct}
              onChange={(e) => setMargenMarkupPct(e.target.value)}
              required
            />
            <span className="field-hint">125% equivale a multiplicar el costo base por 1.25.</span>
            <span className="error-msg">Ingrese un porcentaje entre 0 y 1000.</span>
          </div>

          <div className="field-static">
            <span className="field-label">Precio referencial de venta</span>
            <div className="field-static__row">
              <span className={`moneda-badge moneda-badge--${monedaCosto}`}>{monedaCosto}</span>
              <strong className="field-static__title">
                {precioPreview !== null ? precioPreview : '—'}
              </strong>
            </div>
            <span className="field-hint">Calculado automáticamente con el markup comercial.</span>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-obs`}>Observaciones</label>
          <textarea
            id={`${idPrefix}-obs`}
            name="observaciones"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            maxLength={500}
            placeholder="Criterios de reposición, marca homologada o notas de taller..."
          />
        </div>

        <label className="checkbox-inline" htmlFor={`${idPrefix}-activo`}>
          <input
            id={`${idPrefix}-activo`}
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          Ítem activo en el tarifario
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : item ? 'Guardar cambios' : 'Crear ítem'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
