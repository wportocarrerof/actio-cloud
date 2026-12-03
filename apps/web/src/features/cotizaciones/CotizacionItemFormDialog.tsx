import {
  servicioUsaCamposFlota,
  TIPOS_UNIDAD_SUGERIDOS,
  UNIDAD_COBRO_TARIFA_LABELS,
  UNIDADES_COBRO_TARIFA,
  type CotizacionDetalleDto,
  type CotizacionItemDto,
  type CreateCotizacionItemInput,
  type ProveedorDto,
  type ServicioDto,
  type TarifarioServicioDto,
  type UnidadCobroTarifa,
  type UnidadDto,
  type UnidadMedida,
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
  servicios: ServicioDto[];
  unidades: UnidadDto[];
  proveedores: ProveedorDto[];
  onClose: () => void;
  onSubmit: (
    data: CreateCotizacionItemInput | UpdateCotizacionItemInput,
    isEdit: boolean,
  ) => Promise<void>;
}

const textCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function defaultUnidadCobroFromServicio(unidadMedida: UnidadMedida): UnidadCobroTarifa {
  switch (unidadMedida) {
    case 'MES':
      return 'MENSUAL';
    case 'DIA':
      return 'DIARIO';
    case 'UNIDAD':
      return 'UNIDAD';
    default:
      return 'SERVICIO';
  }
}

export function CotizacionItemFormDialog({
  open,
  cotizacion,
  item,
  tarifas,
  servicios,
  unidades,
  onClose,
  onSubmit,
}: CotizacionItemFormDialogProps) {
  const isEdit = Boolean(item);
  const formRef = useRef<HTMLFormElement>(null);
  const servicioSelectRef = useRef<HTMLSelectElement>(null);

  const [idServicio, setIdServicio] = useState('');
  const [idTarifaServicio, setIdTarifaServicio] = useState('');
  const [idProveedorAsignado, setIdProveedorAsignado] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [cantidadUnidades, setCantidadUnidades] = useState('1');
  const [cantidadPeriodos, setCantidadPeriodos] = useState('1');
  const [unidadCobro, setUnidadCobro] = useState<UnidadCobroTarifa>('DIARIO');
  const [tarifaPactada, setTarifaPactada] = useState('');
  const [tarifaProveedorPactada, setTarifaProveedorPactada] = useState('');

  // Campos exclusivos de vehículo (solo visibles si el servicio aplica a vehículo)
  const [idUnidad, setIdUnidad] = useState('');
  const [tipoUnidad, setTipoUnidad] = useState('');
  const [kmLibreIncluido, setKmLibreIncluido] = useState('');
  const [tarifaKmExcedente, setTarifaKmExcedente] = useState('');

  // Opcionales (colapsados por defecto)
  const [rutaOSede, setRutaOSede] = useState('');
  const [esOpcional, setEsOpcional] = useState(false);
  const [observaciones, setObservaciones] = useState('');

  const [currencyHint, setCurrencyHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const idPrefix = useId();

  useFormValidationAria(formRef, open);

  const serviciosVisibles = useMemo(
    () =>
      [...servicios.filter((s) => s.activo || s.idServicio === item?.idServicio)].sort((a, b) =>
        textCollator.compare(a.nombreServicio, b.nombreServicio),
      ),
    [servicios, item?.idServicio],
  );

  const selectedServicio = useMemo(
    () => servicios.find((s) => s.idServicio === idServicio) ?? null,
    [servicios, idServicio],
  );

  const esServicioVehiculo = useMemo(
    () => (selectedServicio ? servicioUsaCamposFlota(selectedServicio) : false),
    [selectedServicio],
  );

  // Tarifas disponibles filtradas estrictamente por el servicio seleccionado
  const tarifasDelServicio = useMemo(() => {
    if (!idServicio) return [];
    const matching = tarifas.filter(
      (t) =>
        t.idServicio === idServicio &&
        (t.activo || t.idTarifaServicio === item?.idTarifaServicio),
    );
    return [...matching].sort((a, b) => {
      const sameCurrA = a.moneda === cotizacion.moneda ? 1 : 0;
      const sameCurrB = b.moneda === cotizacion.moneda ? 1 : 0;
      if (sameCurrA !== sameCurrB) return sameCurrB - sameCurrA;
      const provA = a.proveedor?.nomProveedor ?? '0_ACTIO';
      const provB = b.proveedor?.nomProveedor ?? '0_ACTIO';
      const provCmp = textCollator.compare(provA, provB);
      if (provCmp !== 0) return provCmp;
      return textCollator.compare(a.descripcion, b.descripcion);
    });
  }, [tarifas, idServicio, item?.idTarifaServicio, cotizacion.moneda]);

  const unidadesAgrupadas = useMemo(() => {
    const visibles = unidades.filter((u) => u.activo || u.idUnidad === item?.idUnidad);
    return {
      propias: visibles.filter((u) => u.esPropia),
      terceros: visibles.filter((u) => !u.esPropia),
    };
  }, [unidades, item?.idUnidad]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setCurrencyHint(null);

    if (item) {
      const tarifaMatch = item.idTarifaServicio
        ? tarifas.find((t) => t.idTarifaServicio === item.idTarifaServicio) ?? null
        : null;
      const resolvedServicioId = item.idServicio ?? tarifaMatch?.idServicio ?? '';
      const tarifaConsistente =
        tarifaMatch && tarifaMatch.idServicio === resolvedServicioId
          ? tarifaMatch.idTarifaServicio
          : '';
      const srv = servicios.find((s) => s.idServicio === resolvedServicioId) ?? null;
      const usaVeh = srv ? servicioUsaCamposFlota(srv) : false;

      setIdServicio(resolvedServicioId);
      setIdTarifaServicio(tarifaConsistente);
      setIdProveedorAsignado(item.idProveedorAsignado ?? '');
      setDescripcion(item.descripcion);
      setCantidadUnidades(String(item.cantidadUnidades));
      setCantidadPeriodos(String(Number(item.cantidadPeriodos)));
      setUnidadCobro(item.unidadCobro);
      setTarifaPactada(item.tarifaPactada);
      setTarifaProveedorPactada(item.tarifaProveedorPactada ?? '');
      setIdUnidad(usaVeh ? (item.idUnidad ?? '') : '');
      setTipoUnidad(usaVeh ? (item.tipoUnidad ?? '') : '');
      setKmLibreIncluido(
        usaVeh && item.kmLibreIncluido !== null ? String(item.kmLibreIncluido) : '',
      );
      setTarifaKmExcedente(usaVeh ? (item.tarifaKmExcedente ?? '') : '');
      setRutaOSede(item.rutaOSede ?? '');
      setEsOpcional(item.esOpcional);
      setObservaciones(item.observaciones ?? '');
    } else {
      setIdServicio('');
      setIdTarifaServicio('');
      setIdProveedorAsignado('');
      setDescripcion('');
      setCantidadUnidades('1');
      setCantidadPeriodos('1');
      const defaultUnidad: UnidadCobroTarifa =
        cotizacion.modalidadServicio === 'REGULAR'
          ? 'MENSUAL'
          : cotizacion.modalidadServicio === 'SPOT'
            ? 'DIARIO'
            : 'SERVICIO';
      setUnidadCobro(defaultUnidad);
      setTarifaPactada('');
      setTarifaProveedorPactada('');
      setIdUnidad('');
      setTipoUnidad('');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
      setRutaOSede(cotizacion.operacion?.ciudadSede ?? '');
      setEsOpcional(false);
      setObservaciones('');
      requestAnimationFrame(() => servicioSelectRef.current?.focus());
    }
  }, [
    open,
    item,
    tarifas,
    servicios,
    cotizacion.modalidadServicio,
    cotizacion.operacion?.ciudadSede,
  ]);

  const handleServicioChange = (nextServicioId: string) => {
    setIdServicio(nextServicioId);
    setIdTarifaServicio('');
    setCurrencyHint(null);

    const srv = servicios.find((s) => s.idServicio === nextServicioId) ?? null;
    if (!srv) {
      setIdUnidad('');
      setTipoUnidad('');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
      return;
    }

    if (!servicioUsaCamposFlota(srv)) {
      setIdUnidad('');
      setTipoUnidad('');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
    }

    if (!isEdit) {
      const nextCobro = defaultUnidadCobroFromServicio(srv.unidadMedida);
      setUnidadCobro(nextCobro);
      if (nextCobro !== 'MENSUAL' && nextCobro !== 'DIARIO') {
        setCantidadPeriodos('1');
      }
    }
  };

  const handleTarifaSelect = (selectedId: string) => {
    setCurrencyHint(null);
    setIdTarifaServicio(selectedId);
    if (!selectedId) {
      setIdProveedorAsignado('');
      return;
    }

    const found = tarifasDelServicio.find((t) => t.idTarifaServicio === selectedId);
    if (!found) return;

    setDescripcion(found.descripcion);
    setUnidadCobro(found.unidadCobro);
    if (found.unidadCobro !== 'MENSUAL' && found.unidadCobro !== 'DIARIO') {
      setCantidadPeriodos('1');
    }
    setIdProveedorAsignado(found.idProveedor ?? '');

    if (esServicioVehiculo) {
      setTipoUnidad(found.tipoUnidad ?? '');
      setKmLibreIncluido(found.kmIncluido !== null ? String(found.kmIncluido) : '');
      setTarifaKmExcedente(found.tarifaKmAdicional ?? '');
    } else {
      setIdUnidad('');
      setTipoUnidad('');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
    }

    if (found.ciudadRuta) {
      setRutaOSede(found.ciudadRuta);
    }

    if (found.moneda === cotizacion.moneda) {
      setTarifaPactada(found.tarifaBase);
      if (
        found.costoReferencial &&
        (found.monedaCosto ?? found.moneda) === cotizacion.moneda
      ) {
        setTarifaProveedorPactada(found.costoReferencial);
      } else {
        setTarifaProveedorPactada('');
      }
    } else {
      setTarifaPactada('');
      setTarifaProveedorPactada('');
      setCurrencyHint(
        `Esta tarifa está en ${found.moneda} (${moneyFmt.format(Number(found.tarifaBase))}${found.costoReferencial ? ` · costo ${moneyFmt.format(Number(found.costoReferencial))}` : ''}) y la cotización está en ${cotizacion.moneda}. Ingresa el precio convertido a ${cotizacion.moneda}.`,
      );
    }
  };

  const handleUnidadSelect = (nextUnidadId: string) => {
    setIdUnidad(nextUnidadId);
    if (!nextUnidadId) return;
    const found = unidades.find((u) => u.idUnidad === nextUnidadId);
    if (!found) return;
    setTipoUnidad(found.tipoUnidad);
    if (found.idProveedor && !idProveedorAsignado) {
      setIdProveedorAsignado(found.idProveedor);
    }
  };

  const usaPeriodos = unidadCobro === 'MENSUAL' || unidadCobro === 'DIARIO';
  const periodoLabel = unidadCobro === 'MENSUAL' ? 'Meses' : 'Días';

  const preview = useMemo(() => {
    const unids = Number(cantidadUnidades);
    const periods = usaPeriodos ? Number(cantidadPeriodos) : 1;
    const rate = Number(tarifaPactada);
    const provRate = tarifaProveedorPactada.trim() !== '' ? Number(tarifaProveedorPactada) : null;

    const validBase =
      Number.isFinite(unids) &&
      unids >= 1 &&
      Number.isFinite(periods) &&
      periods > 0 &&
      tarifaPactada.trim() !== '' &&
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
      ventaNeta !== null && costoProv !== null
        ? Math.round((ventaNeta - costoProv) * 100) / 100
        : null;

    return { subtotal, margen };
  }, [
    cantidadUnidades,
    cantidadPeriodos,
    usaPeriodos,
    tarifaPactada,
    tarifaProveedorPactada,
    cotizacion.incluyeIgv,
  ]);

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
        idServicio: idServicio || null,
        idTarifaServicio: idTarifaServicio || null,
        idProveedorAsignado: idProveedorAsignado || null,
        idUnidad: esServicioVehiculo ? idUnidad || null : null,
        tipoUnidad: esServicioVehiculo ? tipoUnidad.trim() || null : null,
        descripcion: descripcion.trim(),
        cantidadUnidades: Number(cantidadUnidades),
        cantidadPeriodos: usaPeriodos ? Number(cantidadPeriodos) : 1,
        unidadCobro,
        tarifaPactada: Number(tarifaPactada),
        kmLibreIncluido:
          esServicioVehiculo && kmLibreIncluido.trim() !== '' ? Number(kmLibreIncluido) : null,
        tarifaKmExcedente:
          esServicioVehiculo && tarifaKmExcedente.trim() !== ''
            ? Number(tarifaKmExcedente)
            : null,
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

  const hasExtraOptions = Boolean(esOpcional || observaciones.trim());

  return (
    <ModalDialog
      open={open}
      size="lg"
      title={isEdit ? 'Editar ítem' : 'Agregar ítem a la cotización'}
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

        {/* PASO 1 Y 2: Servicio -> Proveedor / Tarifa de ese servicio */}
        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-srv`}>1. Servicio</label>
            <select
              ref={servicioSelectRef}
              id={`${idPrefix}-srv`}
              name="idServicio"
              value={idServicio}
              onChange={(e) => handleServicioChange(e.target.value)}
            >
              <option value="">Otro / Ítem libre (sin catálogo)</option>
              {serviciosVisibles.map((s) => (
                <option key={s.idServicio} value={s.idServicio}>
                  {s.nombreServicio}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-tar`}>
              2. Proveedor / Tarifa{' '}
              {idServicio ? `(${tarifasDelServicio.length} disp.)` : ''}
            </label>
            <select
              id={`${idPrefix}-tar`}
              name="idTarifaServicio"
              value={idTarifaServicio}
              disabled={!idServicio || tarifasDelServicio.length === 0}
              onChange={(e) => handleTarifaSelect(e.target.value)}
            >
              <option value="">
                {!idServicio
                  ? 'Elige primero un servicio...'
                  : tarifasDelServicio.length === 0
                    ? 'Sin tarifas registradas (ingreso manual)'
                    : 'Selecciona proveedor / tarifa o escribe manual...'}
              </option>
              {tarifasDelServicio.map((t) => {
                const provLabel = t.proveedor ? t.proveedor.nomProveedor : 'ACTIO Propio';
                const cobroLabel = UNIDAD_COBRO_TARIFA_LABELS[t.unidadCobro];
                const costoTxt = t.costoReferencial
                  ? ` · Costo ${moneyFmt.format(Number(t.costoReferencial))}`
                  : '';
                return (
                  <option key={t.idTarifaServicio} value={t.idTarifaServicio}>
                    {provLabel} — {t.descripcion} · {t.moneda}{' '}
                    {moneyFmt.format(Number(t.tarifaBase))}/{cobroLabel}
                    {costoTxt}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* PASO 3: Descripción y cantidades */}
        <div className="field">
          <label htmlFor={`${idPrefix}-desc`}>
            Descripción del servicio / producto <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${idPrefix}-desc`}
            name="descripcion"
            type="text"
            required
            minLength={3}
            maxLength={240}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder={
              esServicioVehiculo
                ? 'Ej. Alquiler Camioneta 4x4 mensual (4,500 km)'
                : 'Ej. Menú ejecutivo corporativo / Lavado completo'
            }
            data-error={`${idPrefix}-desc-err`}
          />
          <span id={`${idPrefix}-desc-err`} className="error-msg">
            Ingresa una descripción clara (mínimo 3 caracteres).
          </span>
        </div>

        <div className={usaPeriodos ? 'form-row-3' : 'form-row-2'}>
          <div className="field">
            <label htmlFor={`${idPrefix}-cant`}>
              {esServicioVehiculo ? 'Unidades' : 'Cantidad'} <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${idPrefix}-cant`}
              name="cantidadUnidades"
              type="number"
              min={1}
              max={500}
              step={1}
              inputMode="numeric"
              required
              value={cantidadUnidades}
              onChange={(e) => setCantidadUnidades(e.target.value)}
              data-error={`${idPrefix}-cant-err`}
            />
            <span id={`${idPrefix}-cant-err`} className="error-msg">
              Mínimo 1.
            </span>
          </div>

          {usaPeriodos ? (
            <div className="field">
              <label htmlFor={`${idPrefix}-per`}>
                {periodoLabel} <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${idPrefix}-per`}
                name="cantidadPeriodos"
                type="number"
                min={0.01}
                max={1000}
                step="0.01"
                inputMode="decimal"
                required
                value={cantidadPeriodos}
                onChange={(e) => setCantidadPeriodos(e.target.value)}
                data-error={`${idPrefix}-per-err`}
              />
              <span id={`${idPrefix}-per-err`} className="error-msg">
                Debe ser mayor a 0.
              </span>
            </div>
          ) : null}

          <div className="field">
            <label htmlFor={`${idPrefix}-cobro`}>
              Cobro <span aria-hidden="true">*</span>
            </label>
            <select
              id={`${idPrefix}-cobro`}
              name="unidadCobro"
              value={unidadCobro}
              onChange={(e) => {
                const next = e.target.value as UnidadCobroTarifa;
                setUnidadCobro(next);
                if (next !== 'MENSUAL' && next !== 'DIARIO') {
                  setCantidadPeriodos('1');
                }
              }}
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

        {/* Precio de venta y costo proveedor */}
        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-precio`}>
              Precio de venta ({cotizacion.moneda}) <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${idPrefix}-precio`}
              name="tarifaPactada"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              required
              value={tarifaPactada}
              onChange={(e) => setTarifaPactada(e.target.value)}
              placeholder="0.00"
              data-error={`${idPrefix}-precio-err`}
            />
            <span id={`${idPrefix}-precio-err`} className="error-msg">
              Indica un precio válido.
            </span>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-costo`}>Costo proveedor ({cotizacion.moneda})</label>
            <input
              id={`${idPrefix}-costo`}
              name="tarifaProveedorPactada"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={tarifaProveedorPactada}
              onChange={(e) => setTarifaProveedorPactada(e.target.value)}
              placeholder="Opcional"
            />
          </div>
        </div>

        {/* Datos de vehículo: SOLO si el servicio elegido aplica a vehículo */}
        {esServicioVehiculo ? (
          <fieldset className="requirements-fieldset">
            <legend>Datos del vehículo (opcionales)</legend>
            <div className="form-grid" style={{ marginTop: '0.45rem' }}>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-unidad`}>Unidad / Placa</label>
                  <select
                    id={`${idPrefix}-unidad`}
                    name="idUnidad"
                    value={idUnidad}
                    onChange={(e) => handleUnidadSelect(e.target.value)}
                  >
                    <option value="">Sin placa aún (se asigna en Operaciones)</option>
                    {unidadesAgrupadas.propias.length > 0 ? (
                      <optgroup label="Flota propia ACTIO">
                        {unidadesAgrupadas.propias.map((u) => (
                          <option key={u.idUnidad} value={u.idUnidad}>
                            {u.placa} · {u.marca} {u.modelo} ({u.tipoUnidad})
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                    {unidadesAgrupadas.terceros.length > 0 ? (
                      <optgroup label="Flota de proveedores">
                        {unidadesAgrupadas.terceros.map((u) => (
                          <option key={u.idUnidad} value={u.idUnidad}>
                            {u.placa} · {u.marca} {u.modelo}
                            {u.proveedor ? ` · ${u.proveedor.nomProveedor}` : ''}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-tipo-u`}>Tipo de unidad</label>
                  <input
                    id={`${idPrefix}-tipo-u`}
                    name="tipoUnidad"
                    type="text"
                    list={`${idPrefix}-tipos-u`}
                    maxLength={60}
                    value={tipoUnidad}
                    readOnly={Boolean(idUnidad)}
                    onChange={(e) => setTipoUnidad(e.target.value)}
                    placeholder="Ej. Camioneta Pickup, Sedán, Van"
                  />
                  <datalist id={`${idPrefix}-tipos-u`}>
                    {TIPOS_UNIDAD_SUGERIDOS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-km`}>KM libre</label>
                  <input
                    id={`${idPrefix}-km`}
                    name="kmLibreIncluido"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={kmLibreIncluido}
                    onChange={(e) => setKmLibreIncluido(e.target.value)}
                    placeholder="Ej. 4500"
                  />
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-km-ex`}>KM adicional</label>
                  <input
                    id={`${idPrefix}-km-ex`}
                    name="tarifaKmExcedente"
                    type="number"
                    min={0}
                    step="0.0001"
                    inputMode="decimal"
                    value={tarifaKmExcedente}
                    onChange={(e) => setTarifaKmExcedente(e.target.value)}
                    placeholder="Ej. 0.45"
                  />
                </div>
              </div>
            </div>
          </fieldset>
        ) : null}

        {preview.subtotal !== null ? (
          <div className="calc-preview-bar" aria-live="polite">
            <div>
              <span className="detail-mini-label">
                Subtotal ítem ({cotizacion.incluyeIgv ? 'inc. IGV' : 'sin IGV'})
                {esOpcional ? ' · Alternativa' : ''}
              </span>
              <strong className="mono">
                {cotizacion.moneda} {moneyFmt.format(preview.subtotal)}
              </strong>
            </div>
            {preview.margen !== null ? (
              <div>
                <span className="detail-mini-label">Margen interno estimado</span>
                <strong className={`mono ${preview.margen < 0 ? 'text-danger' : ''}`}>
                  {cotizacion.moneda} {moneyFmt.format(preview.margen)}
                </strong>
              </div>
            ) : null}
          </div>
        ) : null}

        <details className="advanced-section" open={hasExtraOptions}>
          <summary>Opciones adicionales (sede/ruta, alternativa, notas)</summary>
          <div className="form-grid" style={{ marginTop: '0.75rem' }}>
            <div className="field">
              <label htmlFor={`${idPrefix}-ruta`}>Sede / Ruta</label>
              <input
                id={`${idPrefix}-ruta`}
                name="rutaOSede"
                type="text"
                maxLength={150}
                value={rutaOSede}
                onChange={(e) => setRutaOSede(e.target.value)}
                placeholder="Ej. Arequipa / Matarani"
              />
            </div>

            <label className="checkbox-card" htmlFor={`${idPrefix}-opc`}>
              <input
                id={`${idPrefix}-opc`}
                name="esOpcional"
                type="checkbox"
                checked={esOpcional}
                onChange={(e) => setEsOpcional(e.target.checked)}
              />
              <span>
                <strong>Opción alternativa (no suma al total)</strong>
                <span className="field-hint">
                  Marca esto si solo es una propuesta comparativa referencial.
                </span>
              </span>
            </label>

            <div className="field">
              <label htmlFor={`${idPrefix}-obs`}>Observaciones</label>
              <textarea
                id={`${idPrefix}-obs`}
                name="observaciones"
                rows={2}
                maxLength={600}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Notas de entrega, horarios o equipamiento..."
              />
            </div>
          </div>
        </details>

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
