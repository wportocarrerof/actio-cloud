import {
  CATEGORIA_SERVICIO_LABELS,
  CATEGORIAS_SERVICIO,
  UNIDAD_MEDIDA_LABELS,
  UNIDADES_MEDIDA,
  VINCULO_UNIDAD_LABELS,
  VINCULOS_UNIDAD,
  type CategoriaServicio,
  type CreateServicioInput,
  type ServicioDto,
  type UnidadMedida,
  type UpdateServicioInput,
  type VinculoUnidad,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { api, ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface ServicioFormDialogProps {
  open: boolean;
  servicio: ServicioDto | null;
  onClose: () => void;
  onSubmit: (data: CreateServicioInput | UpdateServicioInput) => Promise<void>;
}

type CheckState = 'idle' | 'checking' | 'available' | 'taken';

interface CategoriaPreset {
  unidadMedida: UnidadMedida;
  vinculoUnidad: VinculoUnidad;
  requiereKm: boolean;
  aplicaModalidad: boolean;
  esTercerizable: boolean;
}

function getDefaultsForCategoria(categoria: CategoriaServicio): CategoriaPreset {
  switch (categoria) {
    case 'FLOTA':
      return {
        unidadMedida: 'MES',
        vinculoUnidad: 'OBLIGATORIA',
        requiereKm: true,
        aplicaModalidad: true,
        esTercerizable: true,
      };
    case 'PERSONAL':
      return {
        unidadMedida: 'DIA',
        vinculoUnidad: 'OPCIONAL',
        requiereKm: false,
        aplicaModalidad: false,
        esTercerizable: true,
      };
    case 'VIATICOS':
      return {
        unidadMedida: 'DIA',
        vinculoUnidad: 'NO_APLICA',
        requiereKm: false,
        aplicaModalidad: false,
        esTercerizable: true,
      };
    case 'GENERAL':
      return {
        unidadMedida: 'SERVICIO',
        vinculoUnidad: 'NO_APLICA',
        requiereKm: false,
        aplicaModalidad: false,
        esTercerizable: true,
      };
    case 'CORRECTIVO':
    case 'ADICIONAL':
    default:
      return {
        unidadMedida: 'SERVICIO',
        vinculoUnidad: 'OPCIONAL',
        requiereKm: false,
        aplicaModalidad: false,
        esTercerizable: true,
      };
  }
}

export function ServicioFormDialog({
  open,
  servicio,
  onClose,
  onSubmit,
}: ServicioFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const nombreInputRef = useRef<HTMLInputElement>(null);
  const idPrefix = useId();

  const [nombreServicio, setNombreServicio] = useState('');
  const [categoria, setCategoria] = useState<CategoriaServicio>('ADICIONAL');
  const [unidadMedida, setUnidadMedida] = useState<UnidadMedida>('SERVICIO');
  const [vinculoUnidad, setVinculoUnidad] = useState<VinculoUnidad>('OPCIONAL');
  const [requiereKm, setRequiereKm] = useState(false);
  const [aplicaModalidad, setAplicaModalidad] = useState(false);
  const [esTercerizable, setEsTercerizable] = useState(true);
  const [descripcion, setDescripcion] = useState('');
  const [activo, setActivo] = useState(true);
  const [advancedTouched, setAdvancedTouched] = useState(false);

  const [nombreStatus, setNombreStatus] = useState<CheckState>('idle');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setNombreStatus('idle');
    setAdvancedTouched(false);
    nombreInputRef.current?.setCustomValidity('');

    if (servicio) {
      setNombreServicio(servicio.nombreServicio);
      setCategoria(servicio.categoria);
      setUnidadMedida(servicio.unidadMedida);
      setVinculoUnidad(servicio.vinculoUnidad);
      setRequiereKm(servicio.requiereKm);
      setAplicaModalidad(servicio.aplicaModalidad);
      setEsTercerizable(servicio.esTercerizable);
      setDescripcion(servicio.descripcion ?? '');
      setActivo(servicio.activo);
    } else {
      const defaults = getDefaultsForCategoria('ADICIONAL');
      setNombreServicio('');
      setCategoria('ADICIONAL');
      setUnidadMedida(defaults.unidadMedida);
      setVinculoUnidad(defaults.vinculoUnidad);
      setRequiereKm(defaults.requiereKm);
      setAplicaModalidad(defaults.aplicaModalidad);
      setEsTercerizable(defaults.esTercerizable);
      setDescripcion('');
      setActivo(true);
    }

    requestAnimationFrame(() => nombreInputRef.current?.focus());
  }, [open, servicio]);

  const handleCategoriaChange = (nextCategoria: CategoriaServicio) => {
    setCategoria(nextCategoria);
    if (!servicio && !advancedTouched) {
      const defaults = getDefaultsForCategoria(nextCategoria);
      setUnidadMedida(defaults.unidadMedida);
      setVinculoUnidad(defaults.vinculoUnidad);
      setRequiereKm(defaults.requiereKm);
      setAplicaModalidad(defaults.aplicaModalidad);
      setEsTercerizable(defaults.esTercerizable);
    }
  };

  useEffect(() => {
    if (!open) return;
    const trimmed = nombreServicio.trim();
    if (
      trimmed.length < 2 ||
      (servicio && trimmed.toLowerCase() === servicio.nombreServicio.toLowerCase())
    ) {
      setNombreStatus('idle');
      nombreInputRef.current?.setCustomValidity('');
      return;
    }

    const controller = new AbortController();
    setNombreStatus('checking');
    const timer = window.setTimeout(() => {
      api
        .checkServicioDisponibilidad(
          { nombreServicio: trimmed, excludeId: servicio?.idServicio },
          controller.signal,
        )
        .then((res) => {
          if (res.nombreDisponible) {
            setNombreStatus('available');
            nombreInputRef.current?.setCustomValidity('');
          } else {
            setNombreStatus('taken');
            nombreInputRef.current?.setCustomValidity('Ya existe otro servicio con este nombre.');
          }
        })
        .catch(() => setNombreStatus('idle'));
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, nombreServicio, servicio]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;

    const payload: CreateServicioInput = {
      nombreServicio: nombreServicio.trim(),
      categoria,
      unidadMedida,
      vinculoUnidad,
      requiereKm,
      aplicaModalidad,
      esTercerizable,
      descripcion: descripcion.trim() ? descripcion.trim() : null,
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
        setErrorMessage('No se pudo guardar el servicio en el catálogo.');
      }
    } finally {
      setBusy(false);
    }
  };

  const resumenConfig = [
    VINCULO_UNIDAD_LABELS[vinculoUnidad],
    ...(requiereKm ? ['Control KM'] : []),
    ...(aplicaModalidad ? ['Modalidad'] : []),
    ...(esTercerizable ? ['Tercerizable'] : ['Solo interno']),
    ...(!activo ? ['Inactivo'] : []),
  ].join(' · ');

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={servicio ? 'Editar servicio del catálogo' : 'Nuevo servicio en el catálogo'}
      subtitle={
        servicio
          ? `Código ${servicio.codigo} · Actualiza los datos básicos del servicio.`
          : 'El código y las reglas técnicas se configuran automáticamente según la categoría.'
      }
    >
      <form ref={formRef} onSubmit={handleSubmit} className="form-grid" noValidate>
        {errorMessage && (
          <div className="alert alert--error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="field">
          <label htmlFor={`${idPrefix}-nombre`}>Nombre del servicio *</label>
          <input
            ref={nombreInputRef}
            id={`${idPrefix}-nombre`}
            name="nombreServicio"
            type="text"
            value={nombreServicio}
            onChange={(e) => {
              setNombreServicio(e.target.value);
              e.target.setCustomValidity('');
            }}
            placeholder="Ej. Alquiler de vehículo, Alimentación, Lavado"
            required
            minLength={2}
            maxLength={120}
            className={nombreStatus === 'taken' ? 'input--taken' : undefined}
          />
          <span className="error-msg">
            {nombreStatus === 'taken'
              ? 'Ya existe otro servicio activo con este nombre.'
              : 'El nombre del servicio es obligatorio (mínimo 2 caracteres).'}
          </span>
          {nombreStatus === 'checking' && (
            <span className="field-status field-status--muted">Verificando nombre...</span>
          )}
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-categoria`}>Categoría *</label>
            <select
              id={`${idPrefix}-categoria`}
              name="categoria"
              value={categoria}
              onChange={(e) => handleCategoriaChange(e.target.value as CategoriaServicio)}
              required
            >
              {CATEGORIAS_SERVICIO.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORIA_SERVICIO_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-unidad`}>Unidad de medida base *</label>
            <select
              id={`${idPrefix}-unidad`}
              name="unidadMedida"
              value={unidadMedida}
              onChange={(e) => setUnidadMedida(e.target.value as UnidadMedida)}
              required
            >
              {UNIDADES_MEDIDA.map((um) => (
                <option key={um} value={um}>
                  {UNIDAD_MEDIDA_LABELS[um]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-descripcion`}>Descripción operativa</label>
          <textarea
            id={`${idPrefix}-descripcion`}
            name="descripcion"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            maxLength={500}
            placeholder="Alcance estándar del servicio, inclusiones o notas operativas..."
          />
        </div>

        <details className="advanced-disclosure">
          <summary>
            <span className="advanced-disclosure__title">Configuración avanzada (opcional)</span>
            <span className="advanced-disclosure__summary">{resumenConfig}</span>
          </summary>

          <div className="advanced-disclosure__body">
            <div className="field">
              <label htmlFor={`${idPrefix}-vinculo`}>Vínculo con unidad vehicular</label>
              <select
                id={`${idPrefix}-vinculo`}
                name="vinculoUnidad"
                value={vinculoUnidad}
                onChange={(e) => {
                  setVinculoUnidad(e.target.value as VinculoUnidad);
                  setAdvancedTouched(true);
                }}
                required
              >
                {VINCULOS_UNIDAD.map((vu) => (
                  <option key={vu} value={vu}>
                    {VINCULO_UNIDAD_LABELS[vu]}
                  </option>
                ))}
              </select>
            </div>

            <div className="checkbox-grid">
              <label className="checkbox-card" htmlFor={`${idPrefix}-tercerizable`}>
                <input
                  id={`${idPrefix}-tercerizable`}
                  type="checkbox"
                  checked={esTercerizable}
                  onChange={(e) => {
                    setEsTercerizable(e.target.checked);
                    setAdvancedTouched(true);
                  }}
                />
                <div>
                  <strong>Es tercerizable</strong>
                  <small>Permite asignarlo a proveedores.</small>
                </div>
              </label>

              <label className="checkbox-card" htmlFor={`${idPrefix}-requiere-km`}>
                <input
                  id={`${idPrefix}-requiere-km`}
                  type="checkbox"
                  checked={requiereKm}
                  onChange={(e) => {
                    setRequiereKm(e.target.checked);
                    setAdvancedTouched(true);
                  }}
                />
                <div>
                  <strong>Requiere control de KM</strong>
                  <small>Habilita odómetro y exceso de KM.</small>
                </div>
              </label>

              <label className="checkbox-card" htmlFor={`${idPrefix}-aplica-modalidad`}>
                <input
                  id={`${idPrefix}-aplica-modalidad`}
                  type="checkbox"
                  checked={aplicaModalidad}
                  onChange={(e) => {
                    setAplicaModalidad(e.target.checked);
                    setAdvancedTouched(true);
                  }}
                />
                <div>
                  <strong>Aplica modalidad</strong>
                  <small>Distingue Máquina Seca vs. Todo Costo.</small>
                </div>
              </label>

              <label className="checkbox-card" htmlFor={`${idPrefix}-activo`}>
                <input
                  id={`${idPrefix}-activo`}
                  type="checkbox"
                  checked={activo}
                  onChange={(e) => {
                    setActivo(e.target.checked);
                    setAdvancedTouched(true);
                  }}
                />
                <div>
                  <strong>Servicio activo</strong>
                  <small>Disponible para nuevas cotizaciones y tarifas.</small>
                </div>
              </label>
            </div>
          </div>
        </details>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : servicio ? 'Guardar cambios' : 'Crear servicio'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
