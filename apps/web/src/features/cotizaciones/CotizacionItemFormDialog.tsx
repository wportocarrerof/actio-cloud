import {
  CATEGORIA_CORRECTIVO_LABELS,
  MODALIDAD_OPERATIVA_LABELS,
  MODALIDAD_SERVICIO_LABELS,
  modalidadServicioUsaOperacion,
  TIPOS_UNIDAD_SUGERIDOS,
  UNIDAD_COBRO_TARIFA_LABELS,
  UNIDADES_COBRO_TARIFA,
  type CotizacionDetalleDto,
  type CotizacionItemDto,
  type CreateCotizacionItemInput,
  type ProveedorDto,
  type ServicioDto,
  type TarifarioCorrectivoDto,
  type TarifarioServicioDto,
  type UnidadCobroTarifa,
  type UpdateCotizacionItemInput,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface CotizacionItemFormDialogProps {
  open: boolean;
  cotizacion: CotizacionDetalleDto;
  item: CotizacionItemDto | null;
  tarifas: TarifarioServicioDto[];
  tarifasCorrectivos: TarifarioCorrectivoDto[];
  servicios: ServicioDto[];
  proveedores: ProveedorDto[];
  onClose: () => void;
  onSubmit: (
    data: CreateCotizacionItemInput | UpdateCotizacionItemInput,
    isEdit: boolean,
  ) => Promise<void>;
}

const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function CotizacionItemFormDialog({
  open,
  cotizacion,
  item,
  tarifas,
  tarifasCorrectivos,
  servicios,
  proveedores,
  onClose,
  onSubmit,
}: CotizacionItemFormDialogProps) {
  const isEdit = Boolean(item);
  const formRef = useRef<HTMLFormElement>(null);
  const esFlota = modalidadServicioUsaOperacion(cotizacion.modalidadServicio);

  const [idTarifaServicio, setIdTarifaServicio] = useState('');
  const [idTarifaCorrectivo, setIdTarifaCorrectivo] = useState('');
  const [idServicio, setIdServicio] = useState('');
  const [idProveedorAsignado, setIdProveedorAsignado] = useState('');
  const [tipoUnidad, setTipoUnidad] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [cantidadUnidades, setCantidadUnidades] = useState('1');
  const [cantidadPeriodos, setCantidadPeriodos] = useState('1');
  const [unidadCobro, setUnidadCobro] = useState<UnidadCobroTarifa>('MENSUAL');
  const [tarifaPactada, setTarifaPactada] = useState('');
  const [kmLibreIncluido, setKmLibreIncluido] = useState('');
  const [tarifaKmExcedente, setTarifaKmExcedente] = useState('');
  const [tarifaProveedorPactada, setTarifaProveedorPactada] = useState('');
  const [rutaOSede, setRutaOSede] = useState('');
  const [esOpcional, setEsOpcional] = useState(false);
  const [observaciones, setObservaciones] = useState('');
  const [currencyHint, setCurrencyHint] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const tarifaId = useId();
  const servicioId = useId();
  const tipoUnidadId = useId();
  const tipoUnidadListId = useId();
  const descripcionId = useId();
  const cantidadUnidId = useId();
  const cantidadPerId = useId();
  const unidadCobroId = useId();
  const tarifaPactadaId = useId();
  const kmLibreId = useId();
  const kmExcedenteId = useId();
  const rutaId = useId();
  const proveedorId = useId();
  const tarifaProvId = useId();
  const opcionalId = useId();
  const obsId = useId();

  useFormValidationAria(formRef, open);

  // Ordenar tarifas priorizando coincidencia con moneda y modalidad de la cotización
  const sortedTarifas = useMemo(() => {
    const activeTarifas = tarifas.filter((t) => t.activo);
    return [...activeTarifas].sort((a, b) => {
      const scoreA =
        (a.moneda === cotizacion.moneda ? 2 : 0) +
        (a.modalidadServicio === cotizacion.modalidadServicio ? 1 : 0);
      const scoreB =
        (b.moneda === cotizacion.moneda ? 2 : 0) +
        (b.modalidadServicio === cotizacion.modalidadServicio ? 1 : 0);
      return scoreB - scoreA;
    });
  }, [tarifas, cotizacion.moneda, cotizacion.modalidadServicio]);

  const sortedCorrectivos = useMemo(() => {
    const activeCorr = tarifasCorrectivos.filter((c) => c.activo);
    return [...activeCorr].sort((a, b) => {
      const scoreA = a.monedaCosto === cotizacion.moneda ? 1 : 0;
      const scoreB = b.monedaCosto === cotizacion.moneda ? 1 : 0;
      return scoreB - scoreA;
    });
  }, [tarifasCorrectivos, cotizacion.moneda]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setCurrencyHint(null);

    if (item) {
      setIdTarifaServicio(item.idTarifaServicio ?? '');
      setIdTarifaCorrectivo(item.idTarifaCorrectivo ?? '');
      setIdServicio(item.idServicio ?? '');
      setIdProveedorAsignado(item.idProveedorAsignado ?? '');
      setTipoUnidad(item.tipoUnidad ?? '');
      setDescripcion(item.descripcion);
      setCantidadUnidades(String(item.cantidadUnidades));
      setCantidadPeriodos(String(Number(item.cantidadPeriodos)));
      setUnidadCobro(item.unidadCobro);
      setTarifaPactada(item.tarifaPactada);
      setKmLibreIncluido(item.kmLibreIncluido !== null ? String(item.kmLibreIncluido) : '');
      setTarifaKmExcedente(item.tarifaKmExcedente ?? '');
      setTarifaProveedorPactada(item.tarifaProveedorPactada ?? '');
      setRutaOSede(item.rutaOSede ?? '');
      setEsOpcional(item.esOpcional);
      setObservaciones(item.observaciones ?? '');
    } else {
      setIdTarifaServicio('');
      setIdTarifaCorrectivo('');
      setIdServicio('');
      setIdProveedorAsignado('');
      setTipoUnidad('');
      setDescripcion('');
      setCantidadUnidades('1');
      setCantidadPeriodos('1');
      const defaultUnidad: UnidadCobroTarifa =
        cotizacion.modalidadServicio === 'IMPLEMENTACION' ||
        cotizacion.modalidadServicio === 'CORRECTIVO'
          ? 'SERVICIO'
          : cotizacion.modalidadServicio === 'SPOT'
            ? 'DIARIO'
            : 'MENSUAL';
      setUnidadCobro(defaultUnidad);
      setTarifaPactada('');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
      setTarifaProveedorPactada('');
      setRutaOSede(cotizacion.operacion?.ciudadSede ?? '');
      setEsOpcional(false);
      setObservaciones('');
    }
  }, [open, item, cotizacion.modalidadServicio, cotizacion.operacion?.ciudadSede]);

  const tarifaSelectValue = idTarifaServicio
    ? `srv:${idTarifaServicio}`
    : idTarifaCorrectivo
      ? `corr:${idTarifaCorrectivo}`
      : '';

  const handleTarifaSelect = (selectedVal: string) => {
    setCurrencyHint(null);
    if (!selectedVal) {
      setIdTarifaServicio('');
      setIdTarifaCorrectivo('');
      return;
    }

    if (selectedVal.startsWith('srv:')) {
      const selectedId = selectedVal.slice(4);
      setIdTarifaServicio(selectedId);
      setIdTarifaCorrectivo('');
      const found = tarifas.find((t) => t.idTarifaServicio === selectedId);
      if (!found) return;

      setTipoUnidad(found.tipoUnidad);
      setUnidadCobro(found.unidadCobro);
      setKmLibreIncluido(found.kmIncluido !== null ? String(found.kmIncluido) : '');
      setTarifaKmExcedente(found.tarifaKmAdicional ?? '');
      setRutaOSede(found.ciudadRuta);
      if (found.idServicio) {
        setIdServicio(found.idServicio);
      }
      const kmTxt = found.kmIncluido ? ` (${found.kmIncluido.toLocaleString('es-PE')} km libres)` : '';
      setDescripcion(
        `Alquiler ${found.tipoUnidad} — ${MODALIDAD_OPERATIVA_LABELS[found.modalidadOperativa]}${kmTxt}`,
      );
      if (found.moneda === cotizacion.moneda) {
        setTarifaPactada(found.tarifaBase);
      } else {
        setCurrencyHint(
          `La tarifa seleccionada está en ${found.moneda} (${found.tarifaBase}) y esta cotización está en ${cotizacion.moneda}. Ingrese el importe convertido manualmente.`,
        );
      }
      return;
    }

    if (selectedVal.startsWith('corr:')) {
      const selectedId = selectedVal.slice(5);
      setIdTarifaCorrectivo(selectedId);
      setIdTarifaServicio('');
      const found = tarifasCorrectivos.find((c) => c.idTarifaCorrectivo === selectedId);
      if (!found) return;

      setDescripcion(found.descripcion);
      setUnidadCobro('UNIDAD');
      setCantidadPeriodos('1');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
      if (found.monedaCosto === cotizacion.moneda) {
        setTarifaPactada(found.precioReferencialVenta);
        setTarifaProveedorPactada(found.costoReferencial);
      } else {
        setCurrencyHint(
          `El ítem del tarifario está en ${found.monedaCosto} (costo ${found.costoReferencial} → venta ref. ${found.precioReferencialVenta}) y la cotización está en ${cotizacion.moneda}. Ingrese los montos convertidos con el tipo de cambio acordado.`,
        );
      }
    }
  };

  // Previsualización en vivo (el cálculo autoritativo lo hace el backend)
  const preview = useMemo(() => {
    const unids = Number(cantidadUnidades);
    const periods = Number(cantidadPeriodos);
    const rate = Number(tarifaPactada);
    const provRate = tarifaProveedorPactada.trim() !== '' ? Number(tarifaProveedorPactada) : null;

    const validBase =
      Number.isFinite(unids) &&
      unids >= 1 &&
      Number.isFinite(periods) &&
      periods > 0 &&
      Number.isFinite(rate) &&
      rate >= 0;

    const subtotal = validBase ? Math.round(unids * periods * rate * 100) / 100 : null;
    const ventaNeta =
      subtotal !== null
        ? cotizacion.incluyeIgv
          ? Math.round((subtotal / 1.18) * 100) / 100
          : subtotal
        : null;
    const costoProv =
      validBase && provRate !== null && Number.isFinite(provRate) && provRate >= 0
        ? Math.round(unids * periods * provRate * 100) / 100
        : null;
    const margen =
      ventaNeta !== null && costoProv !== null ? Math.round((ventaNeta - costoProv) * 100) / 100 : null;

    return { subtotal, costoProv, margen };
  }, [cantidadUnidades, cantidadPeriodos, tarifaPactada, tarifaProveedorPactada, cotizacion.incluyeIgv]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const form = formRef.current;
    if (form && !form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setSubmitting(true);
    try {
      const payload: CreateCotizacionItemInput = {
        idTarifaServicio: idTarifaServicio || null,
        idTarifaCorrectivo: idTarifaCorrectivo || null,
        idServicio: idServicio || null,
        idProveedorAsignado: idProveedorAsignado || null,
        tipoUnidad: tipoUnidad.trim() || null,
        descripcion: descripcion.trim(),
        cantidadUnidades: Number(cantidadUnidades),
        cantidadPeriodos: Number(cantidadPeriodos),
        unidadCobro,
        tarifaPactada: Number(tarifaPactada),
        kmLibreIncluido: kmLibreIncluido.trim() !== '' ? Number(kmLibreIncluido) : null,
        tarifaKmExcedente: tarifaKmExcedente.trim() !== '' ? Number(tarifaKmExcedente) : null,
        tarifaProveedorPactada:
          tarifaProveedorPactada.trim() !== '' ? Number(tarifaProveedorPactada) : null,
        rutaOSede: rutaOSede.trim() || null,
        esOpcional,
        observaciones: observaciones.trim() || null,
      };

      await onSubmit(payload, isEdit);
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'No se pudo guardar el ítem de la cotización.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const esCobroPuntual = unidadCobro === 'SERVICIO' || unidadCobro === 'UNIDAD';
  const showKmFields = esFlota || kmLibreIncluido !== '' || tarifaKmExcedente !== '';

  const serviciosGroup = (
    <optgroup label="Tarifario de Servicios (Alquiler y Rutas)">
      {sortedTarifas.map((t) => (
        <option key={t.idTarifaServicio} value={`srv:${t.idTarifaServicio}`}>
          [{t.codigo}] {t.tipoUnidad} · {MODALIDAD_SERVICIO_LABELS[t.modalidadServicio]} ·{' '}
          {t.moneda} {t.tarifaBase}/{UNIDAD_COBRO_TARIFA_LABELS[t.unidadCobro]} ({t.ciudadRuta})
        </option>
      ))}
    </optgroup>
  );

  const correctivosGroup = (
    <optgroup label="Tarifario de Implementos y Correctivos">
      {sortedCorrectivos.map((c) => (
        <option key={c.idTarifaCorrectivo} value={`corr:${c.idTarifaCorrectivo}`}>
          [{c.codigo}] {CATEGORIA_CORRECTIVO_LABELS[c.categoria]} · {c.descripcion} ·{' '}
          {c.monedaCosto} {c.precioReferencialVenta} (costo {c.costoReferencial})
        </option>
      ))}
    </optgroup>
  );

  return (
    <ModalDialog
      open={open}
      size="lg"
      title={isEdit ? 'Editar ítem de cotización' : 'Agregar ítem a la cotización'}
      subtitle={`Cotización ${cotizacion.codigoCotizacion} · Moneda: ${cotizacion.moneda} (${cotizacion.incluyeIgv ? 'tarifas incluyen IGV' : 'tarifas sin IGV'})`}
      onClose={onClose}
    >
      <form ref={formRef} className="form-grid" onSubmit={(e) => void handleSubmit(e)} noValidate>
        {formError ? (
          <div className="alert alert--error" role="alert">
            {formError}
          </div>
        ) : null}

        {currencyHint ? (
          <div className="alert alert--warning" role="status">
            {currencyHint}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={tarifaId}>Autocompletar desde Tarifarios (opcional)</label>
          <span className="field-hint">
            Seleccione una tarifa de servicios o un ítem del tarifario de implementos/correctivos
            para prellenar descripción, tarifa de venta y costo interno.
          </span>
          <select
            id={tarifaId}
            name="tarifaReferencia"
            value={tarifaSelectValue}
            onChange={(e) => handleTarifaSelect(e.target.value)}
          >
            <option value="">Ingreso manual (sin tarifa referenciada)</option>
            {esFlota ? (
              <>
                {serviciosGroup}
                {correctivosGroup}
              </>
            ) : (
              <>
                {correctivosGroup}
                {serviciosGroup}
              </>
            )}
          </select>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={tipoUnidadId}>Unidad / Placa de referencia (opcional)</label>
            <input
              id={tipoUnidadId}
              name="tipoUnidad"
              type="text"
              list={tipoUnidadListId}
              maxLength={60}
              value={tipoUnidad}
              onChange={(e) => setTipoUnidad(e.target.value)}
              placeholder={
                esFlota
                  ? 'Ej. Camioneta Pickup · CBU-760'
                  : 'Ej. Mitsubishi L200 - CBU-760, Varias o vacío'
              }
            />
            <datalist id={tipoUnidadListId}>
              {TIPOS_UNIDAD_SUGERIDOS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </div>

          <div className="field">
            <label htmlFor={servicioId}>Servicio del catálogo</label>
            <select
              id={servicioId}
              name="idServicio"
              value={idServicio}
              onChange={(e) => setIdServicio(e.target.value)}
            >
              <option value="">Opcional</option>
              {servicios
                .filter((s) => s.activo)
                .map((s) => (
                  <option key={s.idServicio} value={s.idServicio}>
                    [{s.codigo}] {s.nombreServicio}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={descripcionId}>
            Descripción del producto / servicio <span aria-hidden="true">*</span>
          </label>
          <input
            id={descripcionId}
            name="descripcion"
            type="text"
            required
            minLength={3}
            maxLength={240}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder={
              esFlota
                ? 'Ej. Alquiler de unidad Toyota Hilux 4x4 — Máquina Seca (5,000 km mensuales)'
                : 'Ej. Equipo e instalación de radio móvil digital Motorola APX 2500 + antena + bracket'
            }
            data-error={`${descripcionId}-err`}
          />
          <span id={`${descripcionId}-err`} className="error-msg">
            Ingrese una descripción comercial clara (mínimo 3 caracteres).
          </span>
        </div>

        <div className="form-row-3">
          <div className="field">
            <label htmlFor={cantidadUnidId}>
              {esCobroPuntual ? 'Cantidad' : 'Unidades'} <span aria-hidden="true">*</span>
            </label>
            <input
              id={cantidadUnidId}
              name="cantidadUnidades"
              type="number"
              min={1}
              max={500}
              step={1}
              required
              value={cantidadUnidades}
              onChange={(e) => setCantidadUnidades(e.target.value)}
              data-error={`${cantidadUnidId}-err`}
            />
            <span id={`${cantidadUnidId}-err`} className="error-msg">
              Mínimo 1.
            </span>
          </div>

          <div className="field">
            <label htmlFor={cantidadPerId}>
              {esCobroPuntual ? 'Factor / Periodos' : 'Periodos'} <span aria-hidden="true">*</span>
            </label>
            <input
              id={cantidadPerId}
              name="cantidadPeriodos"
              type="number"
              min={0.01}
              max={1000}
              step="0.01"
              required
              value={cantidadPeriodos}
              onChange={(e) => setCantidadPeriodos(e.target.value)}
              aria-describedby={esCobroPuntual ? `${cantidadPerId}-hint` : undefined}
              data-error={`${cantidadPerId}-err`}
            />
            {esCobroPuntual ? (
              <span id={`${cantidadPerId}-hint`} className="field-hint">
                Deje 1 para cobro único.
              </span>
            ) : null}
            <span id={`${cantidadPerId}-err`} className="error-msg">
              Debe ser mayor a 0.
            </span>
          </div>

          <div className="field">
            <label htmlFor={unidadCobroId}>
              Unidad de cobro <span aria-hidden="true">*</span>
            </label>
            <select
              id={unidadCobroId}
              name="unidadCobro"
              value={unidadCobro}
              onChange={(e) => setUnidadCobro(e.target.value as UnidadCobroTarifa)}
              required
            >
              {UNIDADES_COBRO_TARIFA.map((u) => (
                <option key={u} value={u}>
                  {UNIDAD_COBRO_TARIFA_LABELS[u]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={showKmFields ? 'form-row-3' : 'form-row-2'}>
          <div className="field">
            <label htmlFor={tarifaPactadaId}>
              Tarifa pactada ({cotizacion.moneda}) <span aria-hidden="true">*</span>
            </label>
            <input
              id={tarifaPactadaId}
              name="tarifaPactada"
              type="number"
              min={0}
              step="0.01"
              required
              value={tarifaPactada}
              onChange={(e) => setTarifaPactada(e.target.value)}
              placeholder="0.00"
              data-error={`${tarifaPactadaId}-err`}
            />
            <span id={`${tarifaPactadaId}-err`} className="error-msg">
              Indique una tarifa válida mayor o igual a 0.
            </span>
          </div>

          {showKmFields ? (
            <>
              <div className="field">
                <label htmlFor={kmLibreId}>KM libre incluido</label>
                <input
                  id={kmLibreId}
                  name="kmLibreIncluido"
                  type="number"
                  min={0}
                  step={1}
                  value={kmLibreIncluido}
                  onChange={(e) => setKmLibreIncluido(e.target.value)}
                  placeholder="Ej. 5000"
                />
              </div>

              <div className="field">
                <label htmlFor={kmExcedenteId}>Tarifa KM adicional</label>
                <input
                  id={kmExcedenteId}
                  name="tarifaKmExcedente"
                  type="number"
                  min={0}
                  step="0.0001"
                  value={tarifaKmExcedente}
                  onChange={(e) => setTarifaKmExcedente(e.target.value)}
                  placeholder="Ej. 1.20"
                />
              </div>
            </>
          ) : (
            <div className="field">
              <label htmlFor={rutaId}>Sede / lugar de ejecución</label>
              <input
                id={rutaId}
                name="rutaOSede"
                type="text"
                maxLength={150}
                value={rutaOSede}
                onChange={(e) => setRutaOSede(e.target.value)}
                placeholder="Ej. Arequipa / Taller ACTIO"
              />
            </div>
          )}
        </div>

        {showKmFields ? (
          <div className="field">
            <label htmlFor={rutaId}>Ruta o sede de ejecución</label>
            <input
              id={rutaId}
              name="rutaOSede"
              type="text"
              maxLength={150}
              value={rutaOSede}
              onChange={(e) => setRutaOSede(e.target.value)}
              placeholder="Ej. Arequipa — Matarani / Sede Lima"
            />
          </div>
        ) : null}

        <label className="checkbox-card" htmlFor={opcionalId}>
          <input
            id={opcionalId}
            name="esOpcional"
            type="checkbox"
            checked={esOpcional}
            onChange={(e) => setEsOpcional(e.target.checked)}
          />
          <span>
            <strong>Ítem alternativo / opcional (no suma al total)</strong>
            <span className="field-hint">
              Útil para presentar opciones comparativas en la misma propuesta (ej. dos modelos de
              radio o alternativa Todo Costo vs. Máquina Seca).
            </span>
          </span>
        </label>

        <fieldset className="requirements-fieldset">
          <legend>Proveedor asignado y costo interno (no visible al cliente)</legend>
          <div className="form-row-2" style={{ marginTop: '0.45rem' }}>
            <div className="field">
              <label htmlFor={proveedorId}>Proveedor preasignado</label>
              <select
                id={proveedorId}
                name="idProveedorAsignado"
                value={idProveedorAsignado}
                onChange={(e) => setIdProveedorAsignado(e.target.value)}
              >
                <option value="">
                  {esFlota ? 'Flota propia / Por definir' : 'Ejecución interna / Por definir'}
                </option>
                {proveedores
                  .filter((p) => p.activo)
                  .map((p) => (
                    <option key={p.idProveedor} value={p.idProveedor}>
                      {p.nomProveedor} ({p.docProveedor})
                    </option>
                  ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor={tarifaProvId}>Costo interno / proveedor ({cotizacion.moneda}, sin IGV)</label>
              <input
                id={tarifaProvId}
                name="tarifaProveedorPactada"
                type="number"
                min={0}
                step="0.01"
                value={tarifaProveedorPactada}
                onChange={(e) => setTarifaProveedorPactada(e.target.value)}
                placeholder="Opcional"
              />
            </div>
          </div>
        </fieldset>

        {preview.subtotal !== null ? (
          <div className="calc-preview-bar" aria-live="polite">
            <div>
              <span className="detail-mini-label">
                Importe ítem ({cotizacion.incluyeIgv ? 'inc. IGV' : 'sin IGV'})
                {esOpcional ? ' · Alternativa' : ''}
              </span>
              <strong className="mono">
                {cotizacion.moneda} {moneyFmt.format(preview.subtotal)}
              </strong>
            </div>
            {preview.margen !== null ? (
              <div>
                <span className="detail-mini-label">Margen interno neto estimado</span>
                <strong className={`mono ${preview.margen < 0 ? 'text-danger' : ''}`}>
                  {cotizacion.moneda} {moneyFmt.format(preview.margen)}
                </strong>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={obsId}>Observaciones del ítem</label>
          <textarea
            id={obsId}
            name="observaciones"
            maxLength={600}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Equipamiento especial, horarios o notas de entrega..."
          />
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={submitting}>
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
