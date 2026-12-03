import {
  CATEGORIA_FOTO_UNIDAD_LABELS,
  CATEGORIAS_FOTO_UNIDAD,
  COMBUSTIBLE_LABELS,
  COMBUSTIBLES,
  ESTADO_UNIDAD_LABELS,
  ESTADOS_UNIDAD,
  FOTO_UNIDAD_MAX_BYTES,
  FOTO_UNIDAD_MIME_TYPES,
  MAX_FOTOS_POR_UNIDAD,
  TIPOS_UNIDAD_SUGERIDOS,
  type CategoriaFotoUnidad,
  type Combustible,
  type CreateUnidadInput,
  type EstadoUnidad,
  type ProveedorDto,
  type UnidadDto,
  type UnidadFotoDto,
  type UpdateUnidadInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError, api } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';
import type { FotoUploadDraftItem } from './UnidadFotoUploadDialog';

export interface UnidadFormFotosChanges {
  newPhotos: FotoUploadDraftItem[];
  deletePhotoIds: string[];
  setPortadaExistingId: string | null;
}

interface UnidadFormDialogProps {
  open: boolean;
  unidad: UnidadDto | null;
  proveedores: ProveedorDto[];
  onClose: () => void;
  onSubmit: (
    data: CreateUnidadInput | UpdateUnidadInput,
    fotosChanges: UnidadFormFotosChanges,
  ) => Promise<void>;
}

interface QueuedFormFoto {
  id: string;
  file: File;
  previewUrl: string;
  categoria: CategoriaFotoUnidad;
  descripcion: string;
}

const ALLOWED_FOTO_MIMES = new Set<string>(FOTO_UNIDAD_MIME_TYPES);

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type AvailabilityStatus = 'idle' | 'checking' | 'available' | 'taken';

const PLACA_REGEX = /^[A-Z0-9-]{5,15}$/;

function normalizePlacaClient(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function UnidadFormDialog({
  open,
  unidad,
  proveedores,
  onClose,
  onSubmit,
}: UnidadFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const placaInputRef = useRef<HTMLInputElement>(null);
  const fotoInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();
  const tiposDatalistId = `${idPrefix}-tipos-unidad`;

  const [placa, setPlaca] = useState('');
  const [esPropia, setEsPropia] = useState(true);
  const [idProveedor, setIdProveedor] = useState('');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [tipoUnidad, setTipoUnidad] = useState('');
  const [anio, setAnio] = useState('');
  const [combustible, setCombustible] = useState<Combustible>('DIESEL');
  const [color, setColor] = useState('');
  const [kilometraje, setKilometraje] = useState('0');
  const [intervaloMantKm, setIntervaloMantKm] = useState('5000');
  const [estado, setEstado] = useState<EstadoUnidad>('DISPONIBLE');
  const [activo, setActivo] = useState(true);

  const [existingFotos, setExistingFotos] = useState<UnidadFotoDto[]>([]);
  const [loadingExistingFotos, setLoadingExistingFotos] = useState(false);
  const [deletedFotoIds, setDeletedFotoIds] = useState<string[]>([]);
  const [queuedFotos, setQueuedFotos] = useState<QueuedFormFoto[]>([]);
  const [selectedPortadaKey, setSelectedPortadaKey] = useState<string | null>(null);
  const [fotoError, setFotoError] = useState<string | null>(null);

  const [placaStatus, setPlacaStatus] = useState<AvailabilityStatus>('idle');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) {
      setQueuedFotos((prev) => {
        for (const item of prev) URL.revokeObjectURL(item.previewUrl);
        return [];
      });
      setExistingFotos([]);
      setDeletedFotoIds([]);
      setSelectedPortadaKey(null);
      setFotoError(null);
      if (fotoInputRef.current) fotoInputRef.current.value = '';
      return;
    }

    setErrorMessage(null);
    setFotoError(null);
    setPlacaStatus('idle');
    setDeletedFotoIds([]);
    setQueuedFotos((prev) => {
      for (const item of prev) URL.revokeObjectURL(item.previewUrl);
      return [];
    });
    placaInputRef.current?.setCustomValidity('');

    if (unidad) {
      setPlaca(unidad.placa);
      setEsPropia(unidad.esPropia);
      setIdProveedor(unidad.idProveedor ?? '');
      setMarca(unidad.marca);
      setModelo(unidad.modelo);
      setTipoUnidad(unidad.tipoUnidad);
      setAnio(unidad.anio ? String(unidad.anio) : '');
      setCombustible(unidad.combustible);
      setColor(unidad.color ?? '');
      setKilometraje(String(unidad.kilometraje));
      setIntervaloMantKm(String(unidad.intervaloMantKm));
      setEstado(unidad.estado);
      setActivo(unidad.activo);

      const controller = new AbortController();
      setLoadingExistingFotos(true);
      api
        .listUnidadFotos(unidad.idUnidad, controller.signal)
        .then((fotos) => {
          setExistingFotos(fotos);
          const portada = fotos.find((f) => f.esPortada);
          setSelectedPortadaKey(portada ? `existing:${portada.idFotoUnidad}` : null);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingExistingFotos(false);
        });

      requestAnimationFrame(() => firstInputRef.current?.focus());
      return () => controller.abort();
    } else {
      setPlaca('');
      setEsPropia(true);
      setIdProveedor('');
      setMarca('');
      setModelo('');
      setTipoUnidad('Camioneta Pickup');
      setAnio('');
      setCombustible('DIESEL');
      setColor('');
      setKilometraje('0');
      setIntervaloMantKm('5000');
      setEstado('DISPONIBLE');
      setActivo(true);
      setExistingFotos([]);
      setSelectedPortadaKey(null);
      requestAnimationFrame(() => firstInputRef.current?.focus());
    }
  }, [open, unidad]);

  useEffect(() => {
    if (!open) return;
    const normalized = normalizePlacaClient(placa);

    if (!normalized || !PLACA_REGEX.test(normalized)) {
      setPlacaStatus('idle');
      placaInputRef.current?.setCustomValidity('');
      return;
    }

    if (unidad && normalized === unidad.placa) {
      setPlacaStatus('available');
      placaInputRef.current?.setCustomValidity('');
      return;
    }

    const controller = new AbortController();
    setPlacaStatus('checking');

    const timer = window.setTimeout(() => {
      api
        .checkUnidadDisponibilidad(
          { placa: normalized, excludeId: unidad?.idUnidad },
          controller.signal,
        )
        .then((res) => {
          const isAvailable = res.placaDisponible !== false;
          setPlacaStatus(isAvailable ? 'available' : 'taken');
          if (placaInputRef.current) {
            placaInputRef.current.setCustomValidity(
              isAvailable ? '' : 'Esta placa ya está registrada en otra unidad activa.',
            );
            placaInputRef.current.setAttribute('aria-invalid', isAvailable ? 'false' : 'true');
          }
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setPlacaStatus('idle');
          placaInputRef.current?.setCustomValidity('');
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, placa, unidad]);

  const activeExistingFotos = existingFotos.filter(
    (f) => !deletedFotoIds.includes(f.idFotoUnidad),
  );
  const totalSelectedFotos = activeExistingFotos.length + queuedFotos.length;
  const remainingFotoSlots = Math.max(0, MAX_FOTOS_POR_UNIDAD - totalSelectedFotos);

  const handleFotosPicked = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    if (picked.length === 0) return;

    const errors: string[] = [];
    const accepted: QueuedFormFoto[] = [];

    if (picked.length > remainingFotoSlots) {
      errors.push(
        remainingFotoSlots === 0
          ? `Esta unidad ya alcanzó el límite de ${MAX_FOTOS_POR_UNIDAD} fotografías.`
          : `Solo se pueden agregar ${remainingFotoSlots} foto(s) más (máximo ${MAX_FOTOS_POR_UNIDAD}).`,
      );
    }

    for (const file of picked.slice(0, remainingFotoSlots)) {
      if (!ALLOWED_FOTO_MIMES.has(file.type)) {
        errors.push(`"${file.name}": formato no admitido (solo JPG, PNG o WebP).`);
        continue;
      }
      if (file.size === 0 || file.size > FOTO_UNIDAD_MAX_BYTES) {
        errors.push(`"${file.name}": supera el límite de 8 MB o está vacío.`);
        continue;
      }
      const id = `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`;
      accepted.push({
        id,
        file,
        previewUrl: URL.createObjectURL(file),
        categoria: activeExistingFotos.length === 0 && queuedFotos.length === 0 && accepted.length === 0 ? 'FRONTAL' : 'OTRO',
        descripcion: '',
      });
    }

    if (accepted.length > 0) {
      setQueuedFotos((prev) => {
        const next = [...prev, ...accepted];
        if (!selectedPortadaKey && activeExistingFotos.length === 0 && next[0]) {
          setSelectedPortadaKey(`new:${next[0].id}`);
        }
        return next;
      });
    }

    setFotoError(errors.length > 0 ? errors.join(' ') : null);
    event.target.value = '';
  };

  const handleRemoveQueuedFoto = (id: string) => {
    setQueuedFotos((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((f) => f.id !== id);
      if (selectedPortadaKey === `new:${id}`) {
        const fallbackExisting = activeExistingFotos[0];
        const fallbackNew = next[0];
        setSelectedPortadaKey(
          fallbackExisting
            ? `existing:${fallbackExisting.idFotoUnidad}`
            : fallbackNew
              ? `new:${fallbackNew.id}`
              : null,
        );
      }
      return next;
    });
  };

  const handleToggleDeleteExisting = (idFotoUnidad: string) => {
    setDeletedFotoIds((prev) => {
      const isMarked = prev.includes(idFotoUnidad);
      if (isMarked) {
        return prev.filter((id) => id !== idFotoUnidad);
      }
      const next = [...prev, idFotoUnidad];
      if (selectedPortadaKey === `existing:${idFotoUnidad}`) {
        const remainingExisting = existingFotos.find((f) => !next.includes(f.idFotoUnidad));
        const fallbackNew = queuedFotos[0];
        setSelectedPortadaKey(
          remainingExisting
            ? `existing:${remainingExisting.idFotoUnidad}`
            : fallbackNew
              ? `new:${fallbackNew.id}`
              : null,
        );
      }
      return next;
    });
  };

  const updateQueuedFoto = (
    id: string,
    patch: Partial<Pick<QueuedFormFoto, 'categoria' | 'descripcion'>>,
  ) => {
    setQueuedFotos((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form) return;

    const normalizedPlaca = normalizePlacaClient(placa);

    if (PLACA_REGEX.test(normalizedPlaca) && placaStatus === 'checking') {
      try {
        const res = await api.checkUnidadDisponibilidad({
          placa: normalizedPlaca,
          excludeId: unidad?.idUnidad,
        });
        if (res.placaDisponible === false) {
          setPlacaStatus('taken');
          placaInputRef.current?.setCustomValidity(
            'Esta placa ya está registrada en otra unidad activa.',
          );
        }
      } catch {
        // El backend validará en el POST/PATCH
      }
    }

    if (!form.reportValidity()) return;

    const currentPortadaExisting = existingFotos.find((f) => f.esPortada)?.idFotoUnidad ?? null;
    const requestedPortadaExisting =
      selectedPortadaKey && selectedPortadaKey.startsWith('existing:')
        ? selectedPortadaKey.slice('existing:'.length)
        : null;
    const setPortadaExistingId =
      requestedPortadaExisting &&
      requestedPortadaExisting !== currentPortadaExisting &&
      !deletedFotoIds.includes(requestedPortadaExisting)
        ? requestedPortadaExisting
        : null;

    const today = todayIso();
    const newPhotos: FotoUploadDraftItem[] = queuedFotos.map((item) => ({
      file: item.file,
      categoria: item.categoria,
      descripcion: item.descripcion.trim(),
      fechaToma: today,
      esPortada: selectedPortadaKey === `new:${item.id}`,
    }));

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSubmit(
        {
          placa: normalizedPlaca,
          idProveedor: esPropia ? null : idProveedor || null,
          marca: marca.trim(),
          modelo: modelo.trim(),
          tipoUnidad: tipoUnidad.trim(),
          anio: anio.trim() ? Number(anio.trim()) : null,
          combustible,
          color: color.trim() || null,
          kilometraje: Number(kilometraje),
          intervaloMantKm: Number(intervaloMantKm),
          estado,
          activo,
        },
        {
          newPhotos,
          deletePhotoIds: deletedFotoIds,
          setPortadaExistingId,
        },
      );
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
        if (error.code === 'DUPLICATE_PLACA') {
          setPlacaStatus('taken');
          placaInputRef.current?.setCustomValidity(error.message);
          placaInputRef.current?.focus();
        }
      } else {
        setErrorMessage('No se pudo guardar la unidad.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={unidad ? 'Editar unidad' : 'Nueva unidad'}
      subtitle="Registro maestro de vehículo propio o subarrendado por placa."
      onClose={onClose}
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage ? (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-placa`}>Placa vehicular *</label>
            <span id={`${idPrefix}-placa-hint`} className="field-hint">
              Única entre unidades activas (ej. VFA-707).
            </span>
            <input
              ref={(el) => {
                firstInputRef.current = el;
                placaInputRef.current = el;
              }}
              id={`${idPrefix}-placa`}
              name="placa"
              type="text"
              required
              pattern="^[A-Za-z0-9\-]{5,15}$"
              maxLength={15}
              value={placa}
              onChange={(e) => {
                placaInputRef.current?.setCustomValidity('');
                setPlaca(e.target.value.toUpperCase());
              }}
              aria-describedby={`${idPrefix}-placa-hint`}
              data-error={`${idPrefix}-placa-err`}
              className={placaStatus === 'taken' ? 'input--taken' : undefined}
              placeholder="VFA-707"
            />
            <div id={`${idPrefix}-placa-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              {placaStatus === 'taken'
                ? 'Esta placa ya pertenece a otra unidad activa.'
                : 'Ingrese una placa válida (5 a 15 caracteres alfanuméricos o guion).'}
            </div>
            {placaStatus === 'taken' ? (
              <div className="field-status field-status--error" role="alert">
                ⚠ Esta placa ya está registrada en otra unidad activa.
              </div>
            ) : placaStatus === 'checking' ? (
              <span className="field-status field-status--muted">Verificando placa...</span>
            ) : placaStatus === 'available' ? (
              <span className="field-status field-status--ok">✓ Placa disponible</span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-estado`}>Estado operativo *</label>
            <span id={`${idPrefix}-estado-hint`} className="field-hint">
              Disponibilidad actual en operaciones.
            </span>
            <select
              id={`${idPrefix}-estado`}
              value={estado}
              onChange={(e) => setEstado(e.target.value as EstadoUnidad)}
              aria-describedby={`${idPrefix}-estado-hint`}
            >
              {ESTADOS_UNIDAD.map((est) => (
                <option key={est} value={est}>
                  {ESTADO_UNIDAD_LABELS[est]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="requirements-fieldset">
          <legend>Propiedad de la unidad *</legend>
          <div className="checkbox-grid">
            <label className="checkbox-card">
              <input
                type="radio"
                name={`${idPrefix}-origen`}
                checked={esPropia}
                onChange={() => {
                  setEsPropia(true);
                  setIdProveedor('');
                }}
              />
              <span>
                <strong>Flota propia (ACTIO)</strong>
                <small>Unidad de propiedad directa de ACTIO Perú.</small>
              </span>
            </label>
            <label className="checkbox-card">
              <input
                type="radio"
                name={`${idPrefix}-origen`}
                checked={!esPropia}
                onChange={() => setEsPropia(false)}
              />
              <span>
                <strong>Proveedor tercero</strong>
                <small>Unidad subarrendada a un proveedor registrado.</small>
              </span>
            </label>
          </div>

          {!esPropia ? (
            <div className="field" style={{ marginTop: '0.8rem' }}>
              <label htmlFor={`${idPrefix}-proveedor`}>Proveedor propietario *</label>
              <span id={`${idPrefix}-prov-hint`} className="field-hint">
                Seleccione la empresa o persona propietaria de esta unidad.
              </span>
              <select
                id={`${idPrefix}-proveedor`}
                name="idProveedor"
                required={!esPropia}
                value={idProveedor}
                onChange={(e) => setIdProveedor(e.target.value)}
                aria-describedby={`${idPrefix}-prov-hint`}
                data-error={`${idPrefix}-prov-err`}
              >
                <option value="" disabled>
                  Seleccione un proveedor...
                </option>
                {proveedores.map((p) => (
                  <option key={p.idProveedor} value={p.idProveedor}>
                    {p.nomProveedor} ({p.docProveedor})
                  </option>
                ))}
              </select>
              <div id={`${idPrefix}-prov-err`} className="error-msg">
                <span role="img" aria-label="Error">
                  ⚠
                </span>{' '}
                Debe seleccionar el proveedor propietario de la unidad.
              </div>
            </div>
          ) : null}
        </fieldset>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-marca`}>Marca *</label>
            <input
              id={`${idPrefix}-marca`}
              name="marca"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={marca}
              onChange={(e) => setMarca(e.target.value)}
              data-error={`${idPrefix}-marca-err`}
              placeholder="Toyota"
            />
            <div id={`${idPrefix}-marca-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese la marca del vehículo (mínimo 2 caracteres).
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-modelo`}>Modelo *</label>
            <input
              id={`${idPrefix}-modelo`}
              name="modelo"
              type="text"
              required
              minLength={1}
              maxLength={120}
              value={modelo}
              onChange={(e) => setModelo(e.target.value)}
              data-error={`${idPrefix}-modelo-err`}
              placeholder="Hilux 4x4"
            />
            <div id={`${idPrefix}-modelo-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese el modelo del vehículo.
            </div>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-tipo`}>Tipo de unidad *</label>
            <input
              id={`${idPrefix}-tipo`}
              name="tipoUnidad"
              type="text"
              required
              minLength={2}
              maxLength={50}
              list={tiposDatalistId}
              value={tipoUnidad}
              onChange={(e) => setTipoUnidad(e.target.value)}
              data-error={`${idPrefix}-tipo-err`}
              placeholder="Camioneta Pickup"
            />
            <datalist id={tiposDatalistId}>
              {TIPOS_UNIDAD_SUGERIDOS.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            <div id={`${idPrefix}-tipo-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Indique el tipo de carrocería o unidad.
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-combustible`}>Combustible *</label>
            <select
              id={`${idPrefix}-combustible`}
              value={combustible}
              onChange={(e) => setCombustible(e.target.value as Combustible)}
            >
              {COMBUSTIBLES.map((c) => (
                <option key={c} value={c}>
                  {COMBUSTIBLE_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-anio`}>Año de fabricación</label>
            <span id={`${idPrefix}-anio-hint`} className="field-hint">
              Opcional (útil para homologación minera).
            </span>
            <input
              id={`${idPrefix}-anio`}
              name="anio"
              type="number"
              min={1980}
              max={2100}
              value={anio}
              onChange={(e) => setAnio(e.target.value)}
              aria-describedby={`${idPrefix}-anio-hint`}
              data-error={`${idPrefix}-anio-err`}
              placeholder="2024"
            />
            <div id={`${idPrefix}-anio-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese un año válido entre 1980 y 2100.
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-color`}>Color</label>
            <span id={`${idPrefix}-color-hint`} className="field-hint">
              Opcional.
            </span>
            <input
              id={`${idPrefix}-color`}
              name="color"
              type="text"
              maxLength={40}
              value={color}
              onChange={(e) => setColor(e.target.value)}
              aria-describedby={`${idPrefix}-color-hint`}
              placeholder="Blanco"
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-km`}>Kilometraje actual *</label>
            <span id={`${idPrefix}-km-hint`} className="field-hint">
              Odómetro de referencia en km.
            </span>
            <input
              id={`${idPrefix}-km`}
              name="kilometraje"
              type="number"
              required
              min={0}
              max={9999999}
              value={kilometraje}
              onChange={(e) => setKilometraje(e.target.value)}
              aria-describedby={`${idPrefix}-km-hint`}
              data-error={`${idPrefix}-km-err`}
            />
            <div id={`${idPrefix}-km-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese un kilometraje entero mayor o igual a 0.
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-mant`}>Intervalo mantenimiento (km) *</label>
            <span id={`${idPrefix}-mant-hint`} className="field-hint">
              Frecuencia de alerta preventiva (estándar: 5,000 km).
            </span>
            <input
              id={`${idPrefix}-mant`}
              name="intervaloMantKm"
              type="number"
              required
              min={500}
              max={100000}
              value={intervaloMantKm}
              onChange={(e) => setIntervaloMantKm(e.target.value)}
              aria-describedby={`${idPrefix}-mant-hint`}
              data-error={`${idPrefix}-mant-err`}
            />
            <div id={`${idPrefix}-mant-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese un intervalo entre 500 y 100,000 km.
            </div>
          </div>
        </div>

        <div className="unidad-form-fotos-section">
          <div className="unidad-form-fotos-header">
            <div>
              <strong>Registro fotográfico</strong>
              <span className="field-hint">
                Opcional · JPG, PNG o WebP (máx. 8 MB por foto · {totalSelectedFotos}/
                {MAX_FOTOS_POR_UNIDAD})
              </span>
            </div>
            <div>
              <input
                ref={fotoInputRef}
                id={`${idPrefix}-fotos`}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="visually-hidden"
                onChange={handleFotosPicked}
                disabled={busy || remainingFotoSlots === 0}
              />
              <label
                htmlFor={`${idPrefix}-fotos`}
                className={`btn btn--secondary btn--xs${busy || remainingFotoSlots === 0 ? ' is-disabled' : ''}`}
              >
                + Adjuntar fotos
              </label>
            </div>
          </div>

          {fotoError ? (
            <div className="alert alert--error" role="alert">
              {fotoError}
            </div>
          ) : null}

          {loadingExistingFotos ? (
            <p className="cell-sub">Cargando fotografías registradas...</p>
          ) : existingFotos.length > 0 ? (
            <div className="unidad-form-fotos-existing" aria-label="Fotografías actuales">
              {existingFotos.map((foto) => {
                const markedDelete = deletedFotoIds.includes(foto.idFotoUnidad);
                const isSelectedPortada =
                  !markedDelete && selectedPortadaKey === `existing:${foto.idFotoUnidad}`;
                return (
                  <div
                    key={foto.idFotoUnidad}
                    className={`unidad-form-foto-tile${markedDelete ? ' unidad-form-foto-tile--deleted' : ''}`}
                  >
                    <img
                      src={foto.archivo.url}
                      alt={
                        foto.descripcion || CATEGORIA_FOTO_UNIDAD_LABELS[foto.categoria]
                      }
                      width={112}
                      height={78}
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="unidad-form-foto-tile-bar">
                      <span className="cell-sub">
                        {CATEGORIA_FOTO_UNIDAD_LABELS[foto.categoria]}
                      </span>
                      {isSelectedPortada ? (
                        <span className="foto-portada-badge">Portada</span>
                      ) : !markedDelete ? (
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() =>
                            setSelectedPortadaKey(`existing:${foto.idFotoUnidad}`)
                          }
                          disabled={busy}
                        >
                          Portada
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={
                          markedDelete
                            ? 'btn btn--secondary btn--xs'
                            : 'btn btn--danger-text btn--xs'
                        }
                        onClick={() => handleToggleDeleteExisting(foto.idFotoUnidad)}
                        disabled={busy}
                      >
                        {markedDelete ? 'Deshacer' : 'Quitar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {queuedFotos.length > 0 ? (
            <div className="foto-upload-list" aria-label="Nuevas fotografías por subir">
              {queuedFotos.map((item) => {
                const isPortada = selectedPortadaKey === `new:${item.id}`;
                return (
                  <div key={item.id} className="foto-upload-item">
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="foto-upload-thumb"
                      width={96}
                      height={72}
                    />
                    <div className="foto-upload-fields">
                      <div className="foto-upload-meta">
                        <strong className="foto-upload-name" title={item.file.name}>
                          {item.file.name}
                        </strong>
                        <span className="cell-sub">{formatFileSize(item.file.size)}</span>
                      </div>
                      <div className="foto-upload-controls">
                        <select
                          aria-label={`Vista de ${item.file.name}`}
                          value={item.categoria}
                          onChange={(e) =>
                            updateQueuedFoto(item.id, {
                              categoria: e.target.value as CategoriaFotoUnidad,
                            })
                          }
                          disabled={busy}
                        >
                          {CATEGORIAS_FOTO_UNIDAD.map((cat) => (
                            <option key={cat} value={cat}>
                              {CATEGORIA_FOTO_UNIDAD_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          aria-label={`Nota de ${item.file.name}`}
                          value={item.descripcion}
                          onChange={(e) =>
                            updateQueuedFoto(item.id, { descripcion: e.target.value })
                          }
                          placeholder="Nota opcional (ej. vista frontal)"
                          maxLength={300}
                          disabled={busy}
                        />
                      </div>
                      <div className="foto-upload-item-actions">
                        <label className="checkbox-inline">
                          <input
                            type="checkbox"
                            checked={isPortada}
                            onChange={(e) =>
                              setSelectedPortadaKey(e.target.checked ? `new:${item.id}` : null)
                            }
                            disabled={busy}
                          />
                          <span>Usar como foto de portada</span>
                        </label>
                        <button
                          type="button"
                          className="btn btn--danger-text btn--xs"
                          onClick={() => handleRemoveQueuedFoto(item.id)}
                          disabled={busy}
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : existingFotos.length === 0 && !loadingExistingFotos ? (
            <p className="cell-sub">
              Aún no se han adjuntado fotografías. También podrá gestionarlas desde la ficha de la
              unidad.
            </p>
          ) : null}
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
          <span>Unidad activa en el catálogo</span>
        </label>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || placaStatus === 'taken'}
          >
            {busy ? 'Guardando...' : unidad ? 'Guardar cambios' : 'Registrar unidad'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
