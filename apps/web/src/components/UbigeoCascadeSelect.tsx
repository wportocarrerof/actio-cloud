import type { UbigeoDepartamentoDto, UbigeoDto, UbigeoProvinciaDto } from '@actio/shared';
import { useEffect, useId, useState } from 'react';
import { api } from '../lib/api';

interface UbigeoCascadeSelectProps {
  value: string;
  onChange: (ubigeoDistInei: string) => void;
  label?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
}

// Caché ligero en memoria durante la sesión para respuesta instantánea en cascada
let cachedDepartamentos: UbigeoDepartamentoDto[] | null = null;
const provinciasCache = new Map<string, UbigeoProvinciaDto[]>();
const distritosCache = new Map<string, UbigeoDto[]>();

export function UbigeoCascadeSelect({
  value,
  onChange,
  label = 'Ubigeo (INEI) *',
  hint = 'Seleccione Departamento, Provincia y Distrito.',
  required = true,
  disabled = false,
}: UbigeoCascadeSelectProps) {
  const idPrefix = useId();
  const [departamentos, setDepartamentos] = useState<UbigeoDepartamentoDto[]>(
    () => cachedDepartamentos ?? [],
  );
  const [provincias, setProvincias] = useState<UbigeoProvinciaDto[]>([]);
  const [distritos, setDistritos] = useState<UbigeoDto[]>([]);

  const [selectedDept, setSelectedDept] = useState(() => (value.length === 6 ? value.slice(0, 2) : ''));
  const [selectedProv, setSelectedProv] = useState(() => (value.length === 6 ? value.slice(0, 4) : ''));

  const [loadingProv, setLoadingProv] = useState(false);
  const [loadingDist, setLoadingDist] = useState(false);

  // Sincronizar departamento y provincia si el valor externo cambia (ej. abrir diálogo en modo editar)
  useEffect(() => {
    if (value.length === 6) {
      setSelectedDept(value.slice(0, 2));
      setSelectedProv(value.slice(0, 4));
    } else if (value === '') {
      // Si el padre limpió el valor completamente, respetamos la selección actual salvo que no haya dept
    }
  }, [value]);

  // Cargar departamentos una sola vez
  useEffect(() => {
    if (cachedDepartamentos) {
      setDepartamentos(cachedDepartamentos);
      return;
    }
    const controller = new AbortController();
    api
      .listUbigeoDepartamentos(controller.signal)
      .then((rows) => {
        cachedDepartamentos = rows;
        setDepartamentos(rows);
      })
      .catch(() => {
        // Silencioso si se abortó
      });
    return () => controller.abort();
  }, []);

  // Cargar provincias al cambiar departamento
  useEffect(() => {
    if (!selectedDept) {
      setProvincias([]);
      setDistritos([]);
      return;
    }

    const cached = provinciasCache.get(selectedDept);
    if (cached) {
      setProvincias(cached);
      return;
    }

    const controller = new AbortController();
    setLoadingProv(true);
    api
      .listUbigeoProvincias(selectedDept, controller.signal)
      .then((rows) => {
        provinciasCache.set(selectedDept, rows);
        setProvincias(rows);
      })
      .catch(() => {
        // Silencioso si se abortó
      })
      .finally(() => setLoadingProv(false));

    return () => controller.abort();
  }, [selectedDept]);

  // Cargar distritos al cambiar provincia
  useEffect(() => {
    if (!selectedProv) {
      setDistritos([]);
      return;
    }

    const cached = distritosCache.get(selectedProv);
    if (cached) {
      setDistritos(cached);
      return;
    }

    const controller = new AbortController();
    setLoadingDist(true);
    api
      .listUbigeoDistritos(selectedProv, controller.signal)
      .then((rows) => {
        distritosCache.set(selectedProv, rows);
        setDistritos(rows);
      })
      .catch(() => {
        // Silencioso si se abortó
      })
      .finally(() => setLoadingDist(false));

    return () => controller.abort();
  }, [selectedProv]);

  const handleDeptChange = async (nextDept: string) => {
    setSelectedDept(nextDept);
    setSelectedProv('');
    setDistritos([]);
    onChange('');

    if (!nextDept) return;

    const cached = provinciasCache.get(nextDept);
    const list = cached ?? (await api.listUbigeoProvincias(nextDept));
    provinciasCache.set(nextDept, list);
    setProvincias(list);

    // Si el departamento tiene una sola provincia (ej. Callao), preseleccionarla automáticamente
    if (list.length === 1 && list[0]) {
      const onlyProv = list[0].ubigeoProvInei;
      setSelectedProv(onlyProv);
      const distList = distritosCache.get(onlyProv) ?? (await api.listUbigeoDistritos(onlyProv));
      distritosCache.set(onlyProv, distList);
      setDistritos(distList);
      if (distList.length === 1 && distList[0]) {
        onChange(distList[0].ubigeoDistInei);
      }
    }
  };

  const handleProvChange = async (nextProv: string) => {
    setSelectedProv(nextProv);
    onChange('');

    if (!nextProv) {
      setDistritos([]);
      return;
    }

    const cached = distritosCache.get(nextProv);
    const list = cached ?? (await api.listUbigeoDistritos(nextProv));
    distritosCache.set(nextProv, list);
    setDistritos(list);

    // Si la provincia tiene un único distrito en catálogo, seleccionarlo automáticamente
    if (list.length === 1 && list[0]) {
      onChange(list[0].ubigeoDistInei);
    }
  };

  return (
    <fieldset className="ubigeo-fieldset" disabled={disabled}>
      <div className="ubigeo-legend-row">
        <legend>{label}</legend>
        {value ? <span className="ubigeo-code-badge mono">INEI {value}</span> : null}
      </div>
      <p id={`${idPrefix}-hint`} className="field-hint">
        {hint}
      </p>

      <div className="ubigeo-grid">
        <div className="field">
          <label htmlFor={`${idPrefix}-dept`}>Departamento</label>
          <select
            id={`${idPrefix}-dept`}
            required={required}
            value={selectedDept}
            onChange={(e) => void handleDeptChange(e.target.value)}
            aria-describedby={`${idPrefix}-hint`}
            data-error={`${idPrefix}-dept-err`}
          >
            <option value="">Seleccione...</option>
            {departamentos.map((d) => (
              <option key={d.ubigeoDeptInei} value={d.ubigeoDeptInei}>
                {d.departamentoRegion}
              </option>
            ))}
          </select>
          <div id={`${idPrefix}-dept-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Seleccione un departamento.
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-prov`}>Provincia</label>
          <select
            id={`${idPrefix}-prov`}
            required={required}
            disabled={!selectedDept || loadingProv}
            value={selectedProv}
            onChange={(e) => void handleProvChange(e.target.value)}
            data-error={`${idPrefix}-prov-err`}
          >
            <option value="">
              {!selectedDept
                ? 'Primero elija departamento'
                : loadingProv
                  ? 'Cargando...'
                  : 'Seleccione...'}
            </option>
            {provincias.map((p) => (
              <option key={p.ubigeoProvInei} value={p.ubigeoProvInei}>
                {p.provincia}
              </option>
            ))}
          </select>
          <div id={`${idPrefix}-prov-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Seleccione una provincia.
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-dist`}>Distrito</label>
          <select
            id={`${idPrefix}-dist`}
            name="ubigeoDistInei"
            required={required}
            disabled={!selectedProv || loadingDist}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            data-error={`${idPrefix}-dist-err`}
          >
            <option value="">
              {!selectedProv
                ? 'Primero elija provincia'
                : loadingDist
                  ? 'Cargando...'
                  : 'Seleccione...'}
            </option>
            {distritos.map((dist) => (
              <option key={dist.ubigeoDistInei} value={dist.ubigeoDistInei}>
                {dist.distrito}
              </option>
            ))}
          </select>
          <div id={`${idPrefix}-dist-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Seleccione un distrito.
          </div>
        </div>
      </div>
    </fieldset>
  );
}
