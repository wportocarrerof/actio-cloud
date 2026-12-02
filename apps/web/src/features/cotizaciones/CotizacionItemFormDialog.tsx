import {
  CATEGORIA_SERVICIO_LABELS,
  CATEGORIAS_SERVICIO,
  modalidadServicioUsaOperacion,
  servicioUsaCamposFlota,
  TIPOS_UNIDAD_SUGERIDOS,
  UNIDAD_COBRO_TARIFA_LABELS,
  UNIDAD_MEDIDA_LABELS,
  UNIDADES_COBRO_TARIFA,
  type CotizacionDetalleDto,
  type CotizacionItemDto,
  type CreateCotizacionItemInput,
  type ProveedorDto,
  type ProveedorServicioDto,
  type ServicioDto,
  type TarifarioServicioDto,
  type UnidadCobroTarifa,
  type UnidadDto,
  type UpdateCotizacionItemInput,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { api, ApiClientError } from '../../lib/api';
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

const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function CotizacionItemFormDialog({
  open,
  cotizacion,
  item,
  tarifas,
  servicios,
  unidades,
  proveedores,
  onClose,
  onSubmit,
}: CotizacionItemFormDialogProps) {
  const isEdit = Boolean(item);
  const formRef = useRef<HTMLFormElement>(null);
  const esFlotaCotizacion = modalidadServicioUsaOperacion(cotizacion.modalidadServicio);

  const [idTarifaServicio, setIdTarifaServicio] = useState('');
  const [idServicio, setIdServicio] = useState('');
  const [idUnidad, setIdUnidad] = useState('');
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
  const [provCurrencyHint, setProvCurrencyHint] = useState<string | null>(null);

  const [provTarifas, setProvTarifas] = useState<ProveedorServicioDto[]>([]);
  const [loadingProvTarifas, setLoadingProvTarifas] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const tarifaId = useId();
  const servicioId = useId();
  const unidadId = useId();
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
  const provTarifaSelectId = useId();
  const tarifaProvId = useId();
  const opcionalId = useId();
  const obsId = useId();

  useFormValidationAria(formRef, open);

  // Agrupar tarifas activas del Tarifario Único de Venta por categoría de servicio,
  // priorizando coincidencia con la moneda y modalidad de la cotización
  const tarifasGrouped = useMemo(() => {
    const activeTarifas = tarifas.filter((t) => t.activo || t.idTarifaServicio === item?.idTarifaServicio);
    const sorted = [...activeTarifas].sort((a, b) => {
      const scoreA =
        (a.moneda === cotizacion.moneda ? 2 : 0) +
        (a.modalidadServicio === cotizacion.modalidadServicio ? 1 : 0);
      const scoreB =
        (b.moneda === cotizacion.moneda ? 2 : 0) +
        (b.modalidadServicio === cotizacion.modalidadServicio ? 1 : 0);
      return scoreB - scoreA;
    });

    const catOrder = esFlotaCotizacion
      ? CATEGORIAS_SERVICIO
      : (['CORRECTIVO', 'ADICIONAL', 'GENERAL', 'PERSONAL', 'VIATICOS', 'FLOTA'] as const);

    return catOrder
      .map((cat) => ({
        categoria: cat,
        label: CATEGORIA_SERVICIO_LABELS[cat],
        items: sorted.filter((t) => t.servicio.categoria === cat),
      }))
      .filter((g) => g.items.length > 0);
  }, [tarifas, item?.idTarifaServicio, cotizacion.moneda, cotizacion.modalidadServicio, esFlotaCotizacion]);

  const unidadesAgrupadas = useMemo(() => {
    const visibles = unidades.filter((u) => u.activo || u.idUnidad === item?.idUnidad);
    return {
      propias: visibles.filter((u) => u.esPropia),
      terceros: visibles.filter((u) => !u.esPropia),
    };
  }, [unidades, item?.idUnidad]);

  const selectedServicio = useMemo(
    () => servicios.find((s) => s.idServicio === idServicio) ?? null,
    [servicios, idServicio],
  );

  // Cargar tarifas de compra del proveedor seleccionado para facilitar el costo interno
  useEffect(() => {
    if (!open || !idProveedorAsignado) {
      setProvTarifas([]);
      setProvCurrencyHint(null);
      return;
    }
    const controller = new AbortController();
    setLoadingProvTarifas(true);
    api
      .listServiciosProveedor(idProveedorAsignado, controller.signal)
      .then((rows) => {
        const activas = rows.filter((r) => r.activo);
        activas.sort((a, b) => {
          const matchA = idServicio && a.idServicio === idServicio ? 1 : 0;
          const matchB = idServicio && b.idServicio === idServicio ? 1 : 0;
          return matchB - matchA;
        });
        setProvTarifas(activas);
      })
      .catch(() => {
        if (!controller.signal.aborted) setProvTarifas([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingProvTarifas(false);
      });
    return () => controller.abort();
  }, [open, idProveedorAsignado, idServicio]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setCurrencyHint(null);
    setProvCurrencyHint(null);

    if (item) {
      setIdTarifaServicio(item.idTarifaServicio ?? '');
      setIdServicio(item.idServicio ?? '');
      setIdUnidad(item.idUnidad ?? '');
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
      setIdServicio('');
      setIdUnidad('');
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

  const handleTarifaSelect = (selectedId: string) => {
    setCurrencyHint(null);
    setIdTarifaServicio(selectedId);
    if (!selectedId) return;

    const found = tarifas.find((t) => t.idTarifaServicio === selectedId);
    if (!found) return;

    const sinUnidad = found.servicio.vinculoUnidad === 'NO_APLICA';
    setIdServicio(found.idServicio);
    setDescripcion(found.descripcion);
    setUnidadCobro(found.unidadCobro);

    if (sinUnidad) {
      setIdUnidad('');
      setTipoUnidad('');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
    } else if (servicioUsaCamposFlota(found.servicio)) {
      setTipoUnidad(found.tipoUnidad ?? '');
      setKmLibreIncluido(found.kmIncluido !== null ? String(found.kmIncluido) : '');
      setTarifaKmExcedente(found.tarifaKmAdicional ?? '');
    } else {
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
    }

    if (found.ciudadRuta) {
      setRutaOSede(found.ciudadRuta);
    }

    if (found.moneda === cotizacion.moneda) {
      setTarifaPactada(found.tarifaBase);
    } else {
      setCurrencyHint(
        `La tarifa seleccionada está en ${found.moneda} (${found.tarifaBase}) y esta cotización está en ${cotizacion.moneda}. Ingrese el importe convertido manualmente.`,
      );
    }

    if (found.costoReferencial && found.monedaCosto === cotizacion.moneda) {
      setTarifaProveedorPactada(found.costoReferencial);
    }
  };

  const handleServicioSelect = (nextServicioId: string) => {
    setIdServicio(nextServicioId);
    if (!nextServicioId) return;
    const srv = servicios.find((s) => s.idServicio === nextServicioId) ?? null;
    if (!srv) return;
    if (srv.vinculoUnidad === 'NO_APLICA') {
      setIdUnidad('');
      setTipoUnidad('');
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
    } else if (!servicioUsaCamposFlota(srv)) {
      setKmLibreIncluido('');
      setTarifaKmExcedente('');
    }
  };

  const handleUnidadSelect = (nextUnidadId: string) => {
    setIdUnidad(nextUnidadId);
    if (!nextUnidadId) return;
    const found = unidades.find((u) => u.idUnidad === nextUnidadId);
    if (!found) return;
    if (!tipoUnidad.trim()) {
      setTipoUnidad(found.tipoUnidad);
    }
    if (found.idProveedor && !idProveedorAsignado) {
      setIdProveedorAsignado(found.idProveedor);
    }
  };

  const handleProvTarifaApply = (psId: string) => {
    setProvCurrencyHint(null);
    if (!psId) return;
    const found = provTarifas.find((p) => p.idProveedorServicio === psId);
    if (!found) return;
    if (!found.costoReferencial || !found.moneda) {
      setProvCurrencyHint(
        `La tarifa "${found.descripcionTarifa}" está registrada como "a cotizar" sin monto fijo.`,
      );
      return;
    }
    if (found.moneda === cotizacion.moneda) {
      setTarifaProveedorPactada(found.costoReferencial);
    } else {
      setProvCurrencyHint(
        `El proveedor cobra ${found.moneda} ${found.costoReferencial} (${found.descripcionTarifa}) y la cotización está en ${cotizacion.moneda}. Ingrese el costo convertido.`,
      );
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

  const esCobroPuntual = unidadCobro === 'SERVICIO' || unidadCobro === 'UNIDAD';
  const servicioSinUnidad = selectedServicio !== null && selectedServicio.vinculoUnidad === 'NO_APLICA';
  const showTipoUnidadField = !servicioSinUnidad;
  const showKmFields =
    !servicioSinUnidad &&
    (selectedServicio !== null
      ? servicioUsaCamposFlota(selectedServicio)
      : esFlotaCotizacion || kmLibreIncluido !== '' || tarifaKmExcedente !== '');
  const showUnidadField =
    !servicioSinUnidad &&
    (esFlotaCotizacion ||
      idUnidad !== '' ||
      (selectedServicio !== null && selectedServicio.vinculoUnidad !== 'NO_APLICA'));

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
        idServicio: idServicio || null,
        idUnidad: servicioSinUnidad ? null : idUnidad || null,
        idProveedorAsignado: idProveedorAsignado || null,
        tipoUnidad: servicioSinUnidad ? null : tipoUnidad.trim() || null,
        descripcion: descripcion.trim(),
        cantidadUnidades: Number(cantidadUnidades),
        cantidadPeriodos: Number(cantidadPeriodos),
        unidadCobro,
        tarifaPactada: Number(tarifaPactada),
        kmLibreIncluido:
          showKmFields && kmLibreIncluido.trim() !== '' ? Number(kmLibreIncluido) : null,
        tarifaKmExcedente:
          showKmFields && tarifaKmExcedente.trim() !== '' ? Number(tarifaKmExcedente) : null,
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
          <label htmlFor={tarifaId}>Autocompletar desde Tarifario de Venta (opcional)</label>
          <span className="field-hint">
            Selecciona una tarifa vigente del tarifario único (flota, lavado, alimentación,
            implementos o correctivos) para prellenar descripción, precio y condiciones.
          </span>
          <select
            id={tarifaId}
            name="idTarifaServicio"
            value={idTarifaServicio}
            onChange={(e) => handleTarifaSelect(e.target.value)}
          >
            <option value="">Ingreso manual (sin tarifa referenciada)</option>
            {tarifasGrouped.map((group) => (
              <optgroup key={group.categoria} label={group.label}>
                {group.items.map((t) => (
                  <option key={t.idTarifaServicio} value={t.idTarifaServicio}>
                    [{t.codigo}] {t.descripcion} · {t.moneda} {t.tarifaBase}/
                    {UNIDAD_COBRO_TARIFA_LABELS[t.unidadCobro]}
                    {t.ciudadRuta ? ` (${t.ciudadRuta})` : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className={showTipoUnidadField ? 'form-row-2' : undefined}>
          <div className="field">
            <label htmlFor={servicioId}>Servicio del catálogo</label>
            <select
              id={servicioId}
              name="idServicio"
              value={idServicio}
              onChange={(e) => handleServicioSelect(e.target.value)}
            >
              <option value="">Opcional</option>
              {servicios
                .filter((s) => s.activo || s.idServicio === idServicio)
                .map((s) => (
                  <option key={s.idServicio} value={s.idServicio}>
                    [{s.codigo}] {s.nombreServicio}
                  </option>
                ))}
            </select>
          </div>

          {showTipoUnidadField ? (
            <div className="field">
              <label htmlFor={tipoUnidadId}>Tipo de unidad / Referencia</label>
              <input
                id={tipoUnidadId}
                name="tipoUnidad"
                type="text"
                list={tipoUnidadListId}
                maxLength={60}
                value={tipoUnidad}
                onChange={(e) => setTipoUnidad(e.target.value)}
                placeholder={
                  esFlotaCotizacion
                    ? 'Ej. Camioneta Pickup, SUV, Van'
                    : 'Ej. Mitsubishi L200, Varias o vacío'
                }
              />
              <datalist id={tipoUnidadListId}>
                {TIPOS_UNIDAD_SUGERIDOS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
          ) : null}
        </div>

        {showUnidadField ? (
          <div className="field">
            <label htmlFor={unidadId}>Unidad / Placa asignada (opcional)</label>
            <span id={`${unidadId}-hint`} className="field-hint">
              Si ya sabes qué vehículo atenderá el servicio, elige su placa para mostrarla en la
              cotización; si aún no está definida, déjalo vacío y Operaciones la asignará después.
            </span>
            <select
              id={unidadId}
              name="idUnidad"
              value={idUnidad}
              onChange={(e) => handleUnidadSelect(e.target.value)}
              aria-describedby={`${unidadId}-hint`}
            >
              <option value="">Sin placa definida aún (se asigna en Operaciones)</option>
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
                      {u.placa} · {u.marca} {u.modelo} ({u.tipoUnidad}
                      {u.proveedor ? ` · ${u.proveedor.nomProveedor}` : ''})
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={descripcionId}>
            Descripción del servicio / producto <span aria-hidden="true">*</span>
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
              esFlotaCotizacion
                ? 'Ej. Alquiler de unidad Toyota Hilux 4x4 — Máquina Seca (5,000 km mensuales)'
                : 'Ej. Equipo e instalación de radio móvil digital Motorola APX 2500 + antena'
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
              {esCobroPuntual || servicioSinUnidad ? 'Cantidad' : 'Unidades'}{' '}
              <span aria-hidden="true">*</span>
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
              Cobro <span aria-hidden="true">*</span>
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
              Tarifa ({cotizacion.moneda}
              {cotizacion.incluyeIgv ? ' inc. IGV' : ''}) <span aria-hidden="true">*</span>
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
                <label htmlFor={kmLibreId}>KM libre</label>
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
                <label htmlFor={kmExcedenteId}>KM adicional</label>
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
              <label htmlFor={rutaId}>Sede / Ruta</label>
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
            <label htmlFor={rutaId}>Sede / Ruta</label>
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
            <strong>Opción alternativa (no suma al total)</strong>
            <span className="field-hint">
              Útil para presentar opciones comparativas en la misma propuesta (ej. dos modelos de
              radio o alternativa Todo Costo vs. Máquina Seca).
            </span>
          </span>
        </label>

        <fieldset className="requirements-fieldset">
          <legend>Proveedor sugerido y costo interno (no visible al cliente)</legend>
          <div className="form-grid" style={{ marginTop: '0.45rem' }}>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor={proveedorId}>Proveedor preasignado</label>
                <select
                  id={proveedorId}
                  name="idProveedorAsignado"
                  value={idProveedorAsignado}
                  onChange={(e) => {
                    setIdProveedorAsignado(e.target.value);
                    setProvCurrencyHint(null);
                  }}
                >
                  <option value="">
                    {esFlotaCotizacion
                      ? 'Flota propia / Por definir'
                      : 'Ejecución interna / Por definir'}
                  </option>
                  {proveedores
                    .filter((p) => p.activo || p.idProveedor === idProveedorAsignado)
                    .map((p) => (
                      <option key={p.idProveedor} value={p.idProveedor}>
                        {p.nomProveedor} ({p.docProveedor})
                      </option>
                    ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={tarifaProvId}>
                  Costo interno / proveedor ({cotizacion.moneda}, sin IGV)
                </label>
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

            {idProveedorAsignado && (loadingProvTarifas || provTarifas.length > 0) ? (
              <div className="field">
                <label htmlFor={provTarifaSelectId}>
                  Consultar tarifa de compra del proveedor (opcional)
                </label>
                <select
                  id={provTarifaSelectId}
                  defaultValue=""
                  disabled={loadingProvTarifas}
                  onChange={(e) => handleProvTarifaApply(e.target.value)}
                >
                  <option value="">
                    {loadingProvTarifas
                      ? 'Cargando tarifas de compra...'
                      : 'Seleccione una tarifa de compra para prellenar el costo...'}
                  </option>
                  {provTarifas.map((ps) => (
                    <option key={ps.idProveedorServicio} value={ps.idProveedorServicio}>
                      {ps.descripcionTarifa} ({ps.servicio.nombreServicio}) ·{' '}
                      {ps.costoReferencial && ps.moneda
                        ? `${ps.moneda} ${ps.costoReferencial}/${UNIDAD_MEDIDA_LABELS[ps.unidadMedidaEfectiva]}`
                        : 'A cotizar'}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {provCurrencyHint ? (
              <div className="alert alert--warning" role="status">
                {provCurrencyHint}
              </div>
            ) : null}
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
