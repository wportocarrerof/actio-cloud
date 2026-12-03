import {
  TIPO_CONCEPTO_VALORIZACION_LABELS,
  TIPOS_CONCEPTO_VALORIZACION,
  type CreateValorizacionItemInput,
  type Moneda,
  type TarifarioServicioDto,
  type TipoConceptoValorizacion,
  type TipoValorizacion,
  type UnidadDto,
  type UpdateValorizacionItemInput,
  type ValorizacionItemDto,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface ValorizacionItemFormDialogProps {
  open: boolean;
  item: ValorizacionItemDto | null;
  moneda: Moneda;
  tipoValorizacion: TipoValorizacion;
  periodoInicio: string;
  periodoFin: string;
  unidades: UnidadDto[];
  tarifas: TarifarioServicioDto[];
  onClose: () => void;
  onSubmit: (
    data: CreateValorizacionItemInput | UpdateValorizacionItemInput,
    isEdit: boolean,
  ) => Promise<void>;
}

const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function calcDiasInclusivos(inicio: string, fin: string): number | null {
  if (!inicio || !fin) return null;
  const s = Date.parse(`${inicio}T00:00:00Z`);
  const e = Date.parse(`${fin}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return null;
  return Math.round((e - s) / 86_400_000) + 1;
}

export function ValorizacionItemFormDialog({
  open,
  item,
  moneda,
  tipoValorizacion,
  periodoInicio,
  periodoFin,
  unidades,
  tarifas,
  onClose,
  onSubmit,
}: ValorizacionItemFormDialogProps) {
  const isEdit = Boolean(item);
  const formRef = useRef<HTMLFormElement>(null);

  const [idTarifaServicio, setIdTarifaServicio] = useState('');
  const [idServicio, setIdServicio] = useState('');
  const [idUnidad, setIdUnidad] = useState('');
  const [tipoConcepto, setTipoConcepto] = useState<TipoConceptoValorizacion>('REG');
  const [descripcion, setDescripcion] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [precioUnit, setPrecioUnit] = useState('');
  const [descripcionAdicional, setDescripcionAdicional] = useState('');
  const [adicional, setAdicional] = useState('0');
  const [esCobrado, setEsCobrado] = useState(true);
  const [observaciones, setObservaciones] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const tarifaId = useId();
  const conceptoId = useId();
  const descId = useId();
  const unidadId = useId();
  const fInicioId = useId();
  const fFinId = useId();
  const cantId = useId();
  const precioId = useId();
  const descAdicId = useId();
  const adicId = useId();
  const cobradoId = useId();
  const obsId = useId();

  useFormValidationAria(formRef, open);

  const tarifasMoneda = useMemo(
    () =>
      tarifas.filter(
        (t) => (t.activo && t.moneda === moneda) || t.idTarifaServicio === idTarifaServicio,
      ),
    [tarifas, moneda, idTarifaServicio],
  );

  const unidadesActivas = useMemo(
    () => unidades.filter((u) => u.activo || u.idUnidad === idUnidad),
    [unidades, idUnidad],
  );

  useEffect(() => {
    if (!open) return;
    setFormError(null);

    if (item) {
      setIdTarifaServicio(item.idTarifaServicio ?? '');
      setIdServicio(item.idServicio ?? '');
      setIdUnidad(item.idUnidad ?? '');
      setTipoConcepto(item.tipoConcepto);
      setDescripcion(item.descripcion);
      setFechaInicio(item.fechaInicio ?? '');
      setFechaFin(item.fechaFin ?? '');
      setCantidad(String(Number(item.cantidad)));
      setPrecioUnit(String(Number(item.precioUnit)));
      setDescripcionAdicional(item.descripcionAdicional ?? '');
      setAdicional(String(Number(item.adicional)));
      setEsCobrado(item.esCobrado);
      setObservaciones(item.observaciones ?? '');
    } else {
      const diasDefault = calcDiasInclusivos(periodoInicio, periodoFin);
      setIdTarifaServicio('');
      setIdServicio('');
      setIdUnidad('');
      setTipoConcepto(tipoValorizacion);
      setDescripcion('');
      setFechaInicio(periodoInicio);
      setFechaFin(periodoFin);
      setCantidad(diasDefault && tipoValorizacion === 'SPOT' ? String(diasDefault) : '1');
      setPrecioUnit('');
      setDescripcionAdicional('');
      setAdicional('0');
      setEsCobrado(true);
      setObservaciones('');
    }
  }, [open, item, tipoValorizacion, periodoInicio, periodoFin]);

  const handleSelectTarifa = (tarifaIdValue: string) => {
    setIdTarifaServicio(tarifaIdValue);
    if (!tarifaIdValue) return;
    const found = tarifas.find((t) => t.idTarifaServicio === tarifaIdValue);
    if (!found) return;
    setIdServicio(found.idServicio);
    if (!descripcion.trim()) {
      setDescripcion(found.descripcion);
    }
    setPrecioUnit(String(Number(found.tarifaBase)));
    if (found.unidadCobro === 'DIARIO') {
      const dias = calcDiasInclusivos(fechaInicio, fechaFin);
      if (dias) setCantidad(String(dias));
    }
  };

  const diasCalculados = useMemo(
    () => calcDiasInclusivos(fechaInicio, fechaFin),
    [fechaInicio, fechaFin],
  );

  const previewTotal = useMemo(() => {
    if (!esCobrado) return 0;
    const c = Number(cantidad) || 0;
    const p = Number(precioUnit) || 0;
    const a = Number(adicional) || 0;
    return Math.round((c * p + a) * 100) / 100;
  }, [cantidad, precioUnit, adicional, esCobrado]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!formRef.current?.reportValidity()) return;

    if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
      setFormError('La fecha de fin no puede ser anterior a la fecha de inicio.');
      return;
    }

    const cantNum = Number(cantidad);
    const precioNum = Number(precioUnit);
    const adicNum = adicional.trim() === '' ? 0 : Number(adicional);

    if (!Number.isFinite(cantNum) || cantNum < 0) {
      setFormError('Ingrese una cantidad válida.');
      return;
    }
    if (!Number.isFinite(precioNum) || precioNum < 0) {
      setFormError('Ingrese un precio unitario válido.');
      return;
    }
    if (!Number.isFinite(adicNum) || adicNum < 0) {
      setFormError('Ingrese un monto adicional válido.');
      return;
    }

    const payload: CreateValorizacionItemInput = {
      idTarifaServicio: idTarifaServicio || null,
      idServicio: idServicio || null,
      idUnidad: idUnidad || null,
      tipoConcepto,
      descripcion: descripcion.trim(),
      fechaInicio: fechaInicio || null,
      fechaFin: fechaFin || null,
      cantidad: cantNum,
      precioUnit: precioNum,
      descripcionAdicional: descripcionAdicional.trim() || null,
      adicional: adicNum,
      esCobrado,
      observaciones: observaciones.trim() || null,
    };

    setSubmitting(true);
    try {
      await onSubmit(payload, isEdit);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('No se pudo guardar el ítem.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={isEdit ? 'Editar ítem de valorización' : 'Agregar ítem a la valorización'}
      subtitle={`Moneda del documento: ${moneda} (montos sin IGV)`}
      onClose={onClose}
      size="lg"
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {formError ? (
          <div className="alert alert--error" role="alert">
            {formError}
          </div>
        ) : null}

        {tarifasMoneda.length > 0 ? (
          <div className="field">
            <label htmlFor={tarifaId} className="field-label">
              Traer desde tarifario en {moneda} (opcional)
            </label>
            <select
              id={tarifaId}
              value={idTarifaServicio}
              onChange={(e) => handleSelectTarifa(e.target.value)}
            >
              <option value="">Ingreso manual / sin tarifa predefinida</option>
              {tarifasMoneda.map((t) => (
                <option key={t.idTarifaServicio} value={t.idTarifaServicio}>
                  {t.codigo} · {t.descripcion} ({t.moneda} {t.tarifaBase})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={conceptoId} className="field-label">
              Tipo de concepto *
            </label>
            <select
              id={conceptoId}
              required
              value={tipoConcepto}
              onChange={(e) => {
                const next = e.target.value as TipoConceptoValorizacion;
                setTipoConcepto(next);
                if (next === 'RETEN' && !isEdit) {
                  setEsCobrado(false);
                }
              }}
            >
              {TIPOS_CONCEPTO_VALORIZACION.map((tc) => (
                <option key={tc} value={tc}>
                  {TIPO_CONCEPTO_VALORIZACION_LABELS[tc]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={unidadId} className="field-label">
              Unidad / Placa (opcional)
            </label>
            <select
              id={unidadId}
              value={idUnidad}
              onChange={(e) => setIdUnidad(e.target.value)}
            >
              <option value="">Sin placa específica</option>
              {unidadesActivas.map((u) => (
                <option key={u.idUnidad} value={u.idUnidad}>
                  {u.placa} · {u.marca} {u.modelo} ({u.tipoUnidad})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={descId} className="field-label">
            Servicio / Concepto *
          </label>
          <input
            id={descId}
            type="text"
            required
            minLength={3}
            maxLength={240}
            placeholder="Ej.: Transporte de personal a todo costo Arequipa / Exceso de KM (699 km)"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={fInicioId} className="field-label">
              Fecha inicio (opcional)
            </label>
            <input
              id={fInicioId}
              type="date"
              value={fechaInicio}
              onChange={(e) => {
                const next = e.target.value;
                setFechaInicio(next);
                if (fechaFin && next > fechaFin) {
                  setFechaFin(next);
                }
              }}
            />
          </div>

          <div className="field">
            <label htmlFor={fFinId} className="field-label">
              Fecha fin (opcional)
              {diasCalculados !== null ? (
                <button
                  type="button"
                  className="breadcrumb-link"
                  style={{ marginLeft: '0.45rem', fontSize: '0.78rem' }}
                  onClick={() => setCantidad(String(diasCalculados))}
                >
                  Usar {diasCalculados} {diasCalculados === 1 ? 'día' : 'días'}
                </button>
              ) : null}
            </label>
            <input
              id={fFinId}
              type="date"
              min={fechaInicio || undefined}
              value={fechaFin}
              onChange={(e) => setFechaFin(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={cantId} className="field-label">
              Cantidad (días / km / und.) *
            </label>
            <input
              id={cantId}
              type="number"
              required
              min="0"
              step="any"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={precioId} className="field-label">
              Tarifa unitaria ({moneda} sin IGV) *
            </label>
            <input
              id={precioId}
              type="number"
              required
              min="0"
              step="0.01"
              placeholder="0.00"
              value={precioUnit}
              onChange={(e) => setPrecioUnit(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={descAdicId} className="field-label">
              Concepto adicional (opcional)
            </label>
            <input
              id={descAdicId}
              type="text"
              maxLength={240}
              placeholder="Ej.: Parking aeropuerto, lavado, combustible..."
              value={descripcionAdicional}
              onChange={(e) => setDescripcionAdicional(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={adicId} className="field-label">
              Monto adicional ({moneda} sin IGV)
            </label>
            <input
              id={adicId}
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={adicional}
              onChange={(e) => setAdicional(e.target.value)}
            />
          </div>
        </div>

        <label htmlFor={cobradoId} className="checkbox-inline">
          <input
            id={cobradoId}
            type="checkbox"
            checked={esCobrado}
            onChange={(e) => setEsCobrado(e.target.checked)}
          />
          <span>
            <strong>Se cobra al cliente</strong> — desmarque si es una unidad retén o reemplazo
            asumido por ACTIO (quedará visible en el historial con total 0.00)
          </span>
        </label>

        <div className="field">
          <label htmlFor={obsId} className="field-label">
            Detalle / observación del ítem (opcional)
          </label>
          <input
            id={obsId}
            type="text"
            maxLength={600}
            placeholder="Ej.: KM inicial 15,003 / KM final 15,624"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
          />
        </div>

        <div className="val-preview-bar" aria-live="polite">
          <span className="val-preview-bar__label">
            {esCobrado ? 'Total línea estimado (sin IGV):' : 'Ítem informativo sin cobro al cliente:'}
          </span>
          <strong className="val-preview-bar__total mono">
            {moneda} {moneyFmt.format(previewTotal)}
          </strong>
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : isEdit ? 'Guardar ítem' : 'Agregar ítem'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
