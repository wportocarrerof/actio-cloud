import {
  EMPRESA_LOGO_MAX_BYTES,
  EMPRESA_LOGO_MIME_TYPES,
  TIPO_CUENTA_BANCARIA_LABELS,
  type CreateCuentaBancariaEmpresaInput,
  type CuentaBancariaEmpresaDto,
  type EmpresaConfiguracionDto,
  type EmpresaLogoMimeType,
} from '@actio/shared';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DocumentCompanyHeader } from '../../components/DocumentCompanyHeader';
import { UbigeoCascadeSelect } from '../../components/UbigeoCascadeSelect';
import { api, ApiClientError } from '../../lib/api';
import { formatDateDisplay, todayIsoDate } from '../../lib/dates';
import {
  formatEmpresaUbicacion,
  setEmpresaCache,
  type DocumentCompanyPreviewData,
} from '../../lib/useEmpresaConfig';
import { useFormValidationAria } from '../../lib/useFormValidationAria';
import { CuentaBancariaEmpresaDialog } from './CuentaBancariaEmpresaDialog';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('No se pudo leer el archivo seleccionado.'));
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

function isAllowedMime(type: string): type is EmpresaLogoMimeType {
  return (EMPRESA_LOGO_MIME_TYPES as readonly string[]).includes(type);
}

export function EmpresaPage() {
  const idPrefix = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [empresa, setEmpresa] = useState<EmpresaConfiguracionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Campos del formulario principal
  const [razonSocial, setRazonSocial] = useState('');
  const [nombreComercial, setNombreComercial] = useState('');
  const [ruc, setRuc] = useState('');
  const [coberturaTexto, setCoberturaTexto] = useState('');
  const [correoFacturacion, setCorreoFacturacion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [sitioWeb, setSitioWeb] = useState('');
  const [direccion, setDireccion] = useState('');
  const [ubigeoDistInei, setUbigeoDistInei] = useState('');
  const [codigoPostal, setCodigoPostal] = useState('');
  const [cuentaDetraccionBn, setCuentaDetraccionBn] = useState('');
  const [pieDocumento, setPieDocumento] = useState('');
  const [condicionesCotizacion, setCondicionesCotizacion] = useState('');

  // Estados de guardado y mensajes
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Estados de logo
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoSuccess, setLogoSuccess] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [confirmRemoveLogo, setConfirmRemoveLogo] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);

  // Estados de cuentas bancarias
  const [cuentaDialogOpen, setCuentaDialogOpen] = useState(false);
  const [editingCuenta, setEditingCuenta] = useState<CuentaBancariaEmpresaDto | null>(null);
  const [deletingCuenta, setDeletingCuenta] = useState<CuentaBancariaEmpresaDto | null>(null);
  const [deletingCuentaBusy, setDeletingCuentaBusy] = useState(false);
  const [cuentaBanner, setCuentaBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  useFormValidationAria(formRef, !loading && Boolean(empresa));

  const hydrateForm = useCallback((data: EmpresaConfiguracionDto) => {
    setRazonSocial(data.razonSocial);
    setNombreComercial(data.nombreComercial ?? '');
    setRuc(data.ruc);
    setCoberturaTexto(data.coberturaTexto ?? '');
    setCorreoFacturacion(data.correoFacturacion ?? '');
    setTelefono(data.telefono ?? '');
    setSitioWeb(data.sitioWeb ?? '');
    setDireccion(data.direccion ?? '');
    setUbigeoDistInei(data.ubigeoDistInei);
    setCodigoPostal(data.codigoPostal ?? '');
    setCuentaDetraccionBn(data.cuentaDetraccionBn ?? '');
    setPieDocumento(data.pieDocumento ?? '');
    setCondicionesCotizacion(data.condicionesCotizacion ?? '');
  }, []);

  const loadEmpresa = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await api.getEmpresa(signal);
        setEmpresa(data);
        setEmpresaCache(data);
        hydrateForm(data);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoadError(
          err instanceof Error ? err.message : 'No se pudo cargar los datos de la empresa.',
        );
      } finally {
        setLoading(false);
      }
    },
    [hydrateForm],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadEmpresa(controller.signal);
    return () => controller.abort();
  }, [loadEmpresa]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    const form = e.currentTarget;
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector<HTMLElement>(':invalid');
      firstInvalid?.focus();
      form.reportValidity();
      return;
    }

    if (ubigeoDistInei.length !== 6) {
      setSaveError('Debe seleccionar una ubicación completa (Departamento, Provincia y Distrito).');
      return;
    }

    setSaving(true);
    try {
      const updated = await api.updateEmpresa({
        ruc: ruc.replace(/\s+/g, '').trim(),
        razonSocial: razonSocial.trim(),
        nombreComercial: nombreComercial.trim() || null,
        coberturaTexto: coberturaTexto.trim() || null,
        correoFacturacion: correoFacturacion.trim() || null,
        telefono: telefono.trim() || null,
        sitioWeb: sitioWeb.trim() || null,
        direccion: direccion.trim() || null,
        ubigeoDistInei,
        codigoPostal: codigoPostal.trim() || null,
        cuentaDetraccionBn: cuentaDetraccionBn.trim() || null,
        condicionesCotizacion: condicionesCotizacion.trim() || null,
        pieDocumento: pieDocumento.trim() || null,
      });
      setEmpresa(updated);
      setEmpresaCache(updated);
      hydrateForm(updated);
      setSaveSuccess(
        'Datos de la empresa guardados. Los cambios ya se reflejan en cotizaciones y documentos.',
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSaveError(err.message);
      } else {
        setSaveError('No se pudo actualizar los datos de la empresa.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetForm = () => {
    if (!empresa) return;
    hydrateForm(empresa);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const processLogoFile = async (file: File) => {
    setLogoError(null);
    setLogoSuccess(null);

    if (!isAllowedMime(file.type)) {
      setLogoError('Formato no permitido. Use una imagen PNG, JPG o WebP.');
      return;
    }
    if (file.size === 0) {
      setLogoError('El archivo seleccionado está vacío.');
      return;
    }
    if (file.size > EMPRESA_LOGO_MAX_BYTES) {
      setLogoError('La imagen supera el límite de 2 MB. Comprímela antes de subirla.');
      return;
    }

    setUploadingLogo(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const updated = await api.uploadEmpresaLogo({
        fileName: file.name,
        mimeType: file.type,
        dataBase64,
      });
      setEmpresa(updated);
      setEmpresaCache(updated);
      setLogoSuccess('Logo actualizado correctamente.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setLogoError(err.message);
      } else if (err instanceof Error) {
        setLogoError(err.message);
      } else {
        setLogoError('No se pudo subir el logo.');
      }
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processLogoFile(file);
    }
  };

  const handleLogoDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processLogoFile(file);
    }
  };

  const handleRemoveLogo = async () => {
    setRemovingLogo(true);
    setLogoError(null);
    setLogoSuccess(null);
    try {
      const updated = await api.deleteEmpresaLogo();
      setEmpresa(updated);
      setEmpresaCache(updated);
      setConfirmRemoveLogo(false);
      setLogoSuccess('Logo eliminado de la configuración.');
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'No se pudo quitar el logo.');
    } finally {
      setRemovingLogo(false);
    }
  };

  const handleSaveCuenta = async (input: CreateCuentaBancariaEmpresaInput) => {
    setCuentaBanner(null);
    if (editingCuenta) {
      await api.updateCuentaEmpresa(editingCuenta.idCuentaBancariaEmpresa, input);
      setCuentaBanner({ type: 'ok', text: 'Cuenta bancaria actualizada correctamente.' });
    } else {
      await api.createCuentaEmpresa(input);
      setCuentaBanner({ type: 'ok', text: 'Cuenta bancaria agregada a la empresa.' });
    }
    const refreshed = await api.getEmpresa();
    setEmpresa(refreshed);
    setEmpresaCache(refreshed);
  };

  const handleDeleteCuenta = async () => {
    if (!deletingCuenta) return;
    setDeletingCuentaBusy(true);
    setCuentaBanner(null);
    try {
      await api.deleteCuentaEmpresa(deletingCuenta.idCuentaBancariaEmpresa);
      setDeletingCuenta(null);
      const refreshed = await api.getEmpresa();
      setEmpresa(refreshed);
      setEmpresaCache(refreshed);
      setCuentaBanner({ type: 'ok', text: 'Cuenta bancaria eliminada.' });
    } catch (err) {
      setCuentaBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo eliminar la cuenta bancaria.',
      });
    } finally {
      setDeletingCuentaBusy(false);
    }
  };

  // Vista previa en vivo del membrete con los valores actuales del formulario
  const livePreviewData: DocumentCompanyPreviewData = useMemo(
    () => ({
      ruc: ruc.trim() || empresa?.ruc || '20609398974',
      razonSocial: razonSocial.trim() || empresa?.razonSocial || 'ACTIO PERÚ C&M E.I.R.L.',
      nombreComercial: nombreComercial.trim() || null,
      coberturaTexto: coberturaTexto.trim() || null,
      correoFacturacion: correoFacturacion.trim() || null,
      telefono: telefono.trim() || null,
      sitioWeb: sitioWeb.trim() || null,
      direccion: direccion.trim() || null,
      ubicacionTexto: empresa ? formatEmpresaUbicacion(empresa) : null,
      codigoPostal: codigoPostal.trim() || null,
      cuentaDetraccionBn: cuentaDetraccionBn.trim() || null,
      pieDocumento: pieDocumento.trim() || null,
      logoUrl: empresa?.logoUrl ?? null,
      cuentasBancarias: empresa?.cuentasBancarias ?? [],
    }),
    [
      ruc,
      razonSocial,
      nombreComercial,
      coberturaTexto,
      correoFacturacion,
      telefono,
      sitioWeb,
      direccion,
      codigoPostal,
      cuentaDetraccionBn,
      pieDocumento,
      empresa,
    ],
  );

  const cuentasVisiblesCount = useMemo(
    () => (empresa?.cuentasBancarias ?? []).filter((c) => c.activo && c.mostrarEnDocumentos).length,
    [empresa],
  );

  if (loading) {
    return (
      <section className="page-section" aria-busy="true">
        <div className="panel" style={{ padding: '2rem', textAlign: 'center' }}>
          Cargando configuración de la empresa emisora...
        </div>
      </section>
    );
  }

  if (loadError || !empresa) {
    return (
      <section className="page-section">
        <div className="alert alert--error" role="alert">
          {loadError ?? 'No se encontró la configuración de la empresa.'}
        </div>
        <div style={{ marginTop: '0.85rem' }}>
          <button type="button" className="btn btn--primary" onClick={() => void loadEmpresa()}>
            Reintentar
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page-section" aria-labelledby={`${idPrefix}-page-title`}>
      <div className="page-intro">
        <div>
          <h1 id={`${idPrefix}-page-title`}>Configuración · Datos de la Empresa</h1>
          <p className="page-subtitle">
            Administra el logo, los datos fiscales y las cuentas bancarias que aparecerán en
            cotizaciones, valorizaciones y documentos oficiales emitidos por Actio Cloud.
          </p>
        </div>
      </div>

      <div className="empresa-layout">
        {/* Columna izquierda: Logo y vista previa en vivo */}
        <aside className="empresa-sidebar" aria-label="Logo y vista previa de membrete">
          <div className="panel empresa-card">
            <div className="empresa-card-head">
              <h2>Logo de la Empresa</h2>
              <p className="text-muted">PNG, JPG o WebP de hasta 2 MB.</p>
            </div>

            <div
              className={`logo-dropzone ${dragOver ? 'logo-dropzone--over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleLogoDrop}
            >
              {empresa.logoUrl ? (
                <img
                  src={empresa.logoUrl}
                  alt={`Logo actual de ${empresa.razonSocial}`}
                  className="logo-preview-img"
                />
              ) : (
                <div className="logo-placeholder">
                  <span className="logo-placeholder-mark" aria-hidden="true">
                    AC
                  </span>
                  <span className="text-muted">Sin logo cargado</span>
                  <small>Arrastra una imagen aquí o usa el botón inferior</small>
                </div>
              )}
            </div>

            {empresa.tieneLogo && empresa.logoNombreArchivo ? (
              <p className="logo-file-meta">
                <span>{empresa.logoNombreArchivo}</span>
                {empresa.logoTamanoBytes ? (
                  <span> · {formatBytes(empresa.logoTamanoBytes)}</span>
                ) : null}
              </p>
            ) : null}

            <input
              ref={fileInputRef}
              id={`${idPrefix}-logo-input`}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="visually-hidden"
              onChange={handleFileInputChange}
            />

            <div className="logo-actions">
              <button
                type="button"
                className="btn btn--secondary"
                disabled={uploadingLogo}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingLogo
                  ? 'Subiendo...'
                  : empresa.tieneLogo
                    ? 'Cambiar logo'
                    : 'Cargar logo'}
              </button>

              {empresa.tieneLogo ? (
                <button
                  type="button"
                  className="btn btn--danger-outline"
                  disabled={uploadingLogo}
                  onClick={() => setConfirmRemoveLogo(true)}
                >
                  Quitar
                </button>
              ) : null}
            </div>

            {logoError ? (
              <div className="alert alert--error" role="alert">
                {logoError}
              </div>
            ) : null}
            {logoSuccess ? (
              <div className="alert alert--success" role="status" aria-live="polite">
                {logoSuccess}
              </div>
            ) : null}
          </div>

          <div className="panel empresa-card">
            <div className="empresa-card-head">
              <h2>Vista previa del membrete</h2>
              <p className="text-muted">
                Así se mostrará la cabecera en cotizaciones y valorizaciones.
              </p>
            </div>
            <div className="empresa-preview-frame">
              <DocumentCompanyHeader
                company={livePreviewData}
                docTitle="COTIZACIÓN"
                docCode="2026-DEMO-0001"
                docMeta={[{ label: 'Emisión', value: formatDateDisplay(todayIsoDate()), mono: true }]}
                compact
              />
            </div>
          </div>
        </aside>

        {/* Columna derecha: Formulario de Datos de la Empresa Emisora */}
        <div className="panel empresa-card">
          <div className="empresa-card-head">
            <h2 id={`${idPrefix}-form-title`}>Datos de la Empresa Emisora</h2>
            <p className="text-muted">
              Información fiscal, contacto, dirección y textos base para emisión documental.
            </p>
          </div>

          <form
            ref={formRef}
            className="form-grid"
            aria-labelledby={`${idPrefix}-form-title`}
            onSubmit={handleSubmit}
            noValidate
          >
            {saveError ? (
              <div className="alert alert--error" role="alert">
                {saveError}
              </div>
            ) : null}
            {saveSuccess ? (
              <div className="alert alert--success" role="status" aria-live="polite">
                {saveSuccess}
              </div>
            ) : null}

            <fieldset className="empresa-fieldset">
              <legend>Identidad fiscal</legend>

              <div className="field">
                <label htmlFor={`${idPrefix}-razon`}>Razón Social *</label>
                <input
                  id={`${idPrefix}-razon`}
                  name="razonSocial"
                  type="text"
                  required
                  minLength={2}
                  maxLength={200}
                  autoComplete="organization"
                  value={razonSocial}
                  onChange={(e) => setRazonSocial(e.target.value)}
                  placeholder="Ej. ACTIO PERÚ C&M E.I.R.L."
                  data-error={`${idPrefix}-razon-err`}
                />
                <span id={`${idPrefix}-razon-err`} className="error-msg">
                  La razón social es obligatoria (mínimo 2 caracteres).
                </span>
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-ruc`}>RUC *</label>
                  <input
                    id={`${idPrefix}-ruc`}
                    name="ruc"
                    type="text"
                    required
                    inputMode="numeric"
                    pattern="\d{11}"
                    maxLength={11}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={ruc}
                    onChange={(e) => setRuc(e.target.value.replace(/[^\d]/g, '').slice(0, 11))}
                    placeholder="11 dígitos numéricos"
                    data-error={`${idPrefix}-ruc-err`}
                  />
                  <span id={`${idPrefix}-ruc-err`} className="error-msg">
                    El RUC debe contener exactamente 11 dígitos numéricos.
                  </span>
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-comercial`}>Nombre comercial</label>
                  <input
                    id={`${idPrefix}-comercial`}
                    name="nombreComercial"
                    type="text"
                    maxLength={200}
                    value={nombreComercial}
                    onChange={(e) => setNombreComercial(e.target.value)}
                    placeholder="Ej. ACTIO PERÚ"
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor={`${idPrefix}-cobertura`}>Cobertura / subtítulo de membrete</label>
                <input
                  id={`${idPrefix}-cobertura`}
                  name="coberturaTexto"
                  type="text"
                  maxLength={200}
                  value={coberturaTexto}
                  onChange={(e) => setCoberturaTexto(e.target.value)}
                  placeholder="Ej. Arequipa, Lima y operaciones a nivel nacional"
                />
              </div>
            </fieldset>

            <fieldset className="empresa-fieldset">
              <legend>Contacto y presencia digital</legend>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-correo`}>Correo electrónico comercial / facturación</label>
                  <input
                    id={`${idPrefix}-correo`}
                    name="correoFacturacion"
                    type="email"
                    maxLength={150}
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={correoFacturacion}
                    onChange={(e) => setCorreoFacturacion(e.target.value)}
                    placeholder="informes@actioperu.com"
                    data-error={`${idPrefix}-correo-err`}
                  />
                  <span id={`${idPrefix}-correo-err`} className="error-msg">
                    Ingrese un correo electrónico válido.
                  </span>
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-telefono`}>Teléfono de contacto</label>
                  <input
                    id={`${idPrefix}-telefono`}
                    name="telefono"
                    type="tel"
                    maxLength={40}
                    autoComplete="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    placeholder="(+51) 993 403 610"
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor={`${idPrefix}-web`}>Página web</label>
                <input
                  id={`${idPrefix}-web`}
                  name="sitioWeb"
                  type="text"
                  inputMode="url"
                  maxLength={200}
                  pattern="\s*(?:[Hh][Tt][Tt][Pp][Ss]?://)?(?:[A-Za-z0-9](?:[A-Za-z0-9\-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}(?::\d{1,5})?(?:(?:/|\?|#)\S*)?\s*"
                  autoComplete="url"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={sitioWeb}
                  onChange={(e) => {
                    e.currentTarget.setCustomValidity('');
                    setSitioWeb(e.target.value);
                  }}
                  onInvalid={(e) => {
                    if (e.currentTarget.validity.patternMismatch) {
                      e.currentTarget.setCustomValidity(
                        'Ingrese una dirección web válida (ej. www.actioperu.com).',
                      );
                    }
                  }}
                  placeholder="www.actioperu.com"
                  data-error={`${idPrefix}-web-err`}
                />
                <span id={`${idPrefix}-web-err`} className="error-msg">
                  Ingrese una dirección web válida (ej. www.actioperu.com o https://actioperu.com).
                </span>
              </div>
            </fieldset>

            <fieldset className="empresa-fieldset">
              <legend>Dirección y ubicación</legend>

              <div className="field">
                <label htmlFor={`${idPrefix}-direccion`}>Dirección</label>
                <input
                  id={`${idPrefix}-direccion`}
                  name="direccion"
                  type="text"
                  maxLength={500}
                  autoComplete="street-address"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  placeholder="Ej. Juan Manuel Polar 513 M.M."
                />
              </div>

              <UbigeoCascadeSelect
                value={ubigeoDistInei}
                onChange={setUbigeoDistInei}
                label="Ubicación *"
                required
              />

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-postal`}>Código postal</label>
                  <input
                    id={`${idPrefix}-postal`}
                    name="codigoPostal"
                    type="text"
                    maxLength={20}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    value={codigoPostal}
                    onChange={(e) => setCodigoPostal(e.target.value)}
                    placeholder="Ej. 04002"
                  />
                </div>

                <div className="field">
                  <label htmlFor={`${idPrefix}-detraccion`}>
                    Cuenta de Detracción (Banco de la Nación)
                  </label>
                  <input
                    id={`${idPrefix}-detraccion`}
                    name="cuentaDetraccionBn"
                    type="text"
                    maxLength={50}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={cuentaDetraccionBn}
                    onChange={(e) => setCuentaDetraccionBn(e.target.value)}
                    placeholder="Ej. BN-00-111-222333"
                  />
                </div>
              </div>
            </fieldset>

            <fieldset className="empresa-fieldset">
              <legend>Textos predeterminados en documentos</legend>

              <div className="field">
                <label htmlFor={`${idPrefix}-condiciones`}>
                  Condiciones generales en propuestas de cotización
                </label>
                <span className="field-hint">
                  Se carga como plantilla inicial en «Forma de pago y condiciones comerciales» al
                  crear nuevas cotizaciones de flota (editable por cotización).
                </span>
                <textarea
                  id={`${idPrefix}-condiciones`}
                  name="condicionesCotizacion"
                  rows={3}
                  maxLength={2000}
                  value={condicionesCotizacion}
                  onChange={(e) => setCondicionesCotizacion(e.target.value)}
                  placeholder="Ej. Incluye monitoreo GPS, SOAT vigente, póliza de seguro y mantenimiento preventivo cada 5,000 km..."
                />
              </div>

              <div className="field">
                <label htmlFor={`${idPrefix}-pie`}>Pie de página documental</label>
                <input
                  id={`${idPrefix}-pie`}
                  name="pieDocumento"
                  type="text"
                  maxLength={250}
                  value={pieDocumento}
                  onChange={(e) => setPieDocumento(e.target.value)}
                  placeholder="Ej. Área Comercial — Documento emitido desde Actio Cloud"
                />
              </div>
            </fieldset>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn--secondary"
                disabled={saving}
                onClick={handleResetForm}
              >
                Restablecer
              </button>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? 'Guardando...' : 'Guardar cambios de la empresa'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Panel de Cuentas Bancarias de la Empresa Emisora */}
      <div className="panel" style={{ marginTop: '1.25rem' }}>
        <div className="empresa-bank-toolbar">
          <div>
            <h2>Cuentas Bancarias de la Empresa ({empresa.cuentasBancarias.length})</h2>
            <p className="text-muted">
              Cuentas en PEN y USD disponibles para mostrar en cotizaciones y valorizaciones (
              {cuentasVisiblesCount} visibles en documentos).
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setEditingCuenta(null);
              setCuentaDialogOpen(true);
            }}
          >
            + Nueva cuenta bancaria
          </button>
        </div>

        {cuentaBanner ? (
          <div
            className={`alert ${cuentaBanner.type === 'ok' ? 'alert--success' : 'alert--error'}`}
            role={cuentaBanner.type === 'err' ? 'alert' : 'status'}
            aria-live="polite"
            style={{ marginBottom: '0.9rem' }}
          >
            {cuentaBanner.text}
          </div>
        ) : null}

        {empresa.cuentasBancarias.length === 0 ? (
          <div className="empty-state">
            <p>Aún no has registrado cuentas bancarias de la empresa.</p>
            <p className="text-muted">
              Agrega tus cuentas en Soles (PEN) o Dólares (USD) para mostrarlas automáticamente al
              emitir cotizaciones y valorizaciones.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Banco</th>
                  <th>Tipo / Moneda</th>
                  <th>Número de cuenta / CCI</th>
                  <th>En documentos</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {empresa.cuentasBancarias.map((cuenta) => (
                  <tr key={cuenta.idCuentaBancariaEmpresa}>
                    <td data-label="Banco">
                      <strong>{cuenta.banco}</strong>
                      {cuenta.esPrincipal ? (
                        <span className="principal-badge">Principal</span>
                      ) : null}
                      {cuenta.titular ? (
                        <div className="text-muted">{cuenta.titular}</div>
                      ) : null}
                    </td>
                    <td data-label="Tipo / Moneda">
                      <span className="chip">{TIPO_CUENTA_BANCARIA_LABELS[cuenta.tipoCuenta]}</span>{' '}
                      <span className="mono">{cuenta.moneda}</span>
                    </td>
                    <td data-label="Número de cuenta / CCI">
                      <div className="mono">{cuenta.numeroCuenta}</div>
                      {cuenta.cci ? (
                        <div className="text-muted mono">CCI: {cuenta.cci}</div>
                      ) : null}
                    </td>
                    <td data-label="En documentos">
                      <span
                        className={`status-pill ${cuenta.mostrarEnDocumentos && cuenta.activo ? 'status-pill--active' : 'status-pill--inactive'}`}
                      >
                        {cuenta.mostrarEnDocumentos && cuenta.activo ? 'Visible' : 'Oculta'}
                      </span>
                    </td>
                    <td data-label="Estado">
                      <span
                        className={`status-pill ${cuenta.activo ? 'status-pill--active' : 'status-pill--inactive'}`}
                      >
                        {cuenta.activo ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td data-label="Acciones">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => {
                            setEditingCuenta(cuenta);
                            setCuentaDialogOpen(true);
                          }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger-text btn--xs"
                          onClick={() => setDeletingCuenta(cuenta)}
                        >
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CuentaBancariaEmpresaDialog
        open={cuentaDialogOpen}
        cuenta={editingCuenta}
        defaultTitular={empresa.razonSocial}
        onClose={() => {
          setCuentaDialogOpen(false);
          setEditingCuenta(null);
        }}
        onSave={handleSaveCuenta}
      />

      <ConfirmDialog
        open={confirmRemoveLogo}
        title="Quitar logo de la empresa"
        message="¿Seguro que deseas quitar el logo actual? Las cotizaciones y valorizaciones se mostrarán solo con texto hasta que subas uno nuevo."
        confirmLabel="Quitar logo"
        busy={removingLogo}
        onCancel={() => setConfirmRemoveLogo(false)}
        onConfirm={() => void handleRemoveLogo()}
      />

      <ConfirmDialog
        open={Boolean(deletingCuenta)}
        title="Eliminar cuenta bancaria"
        message={
          deletingCuenta
            ? `¿Seguro que deseas eliminar la cuenta ${deletingCuenta.banco} (${deletingCuenta.numeroCuenta})?`
            : ''
        }
        confirmLabel="Eliminar cuenta"
        busy={deletingCuentaBusy}
        onCancel={() => setDeletingCuenta(null)}
        onConfirm={() => void handleDeleteCuenta()}
      />
    </section>
  );
}
