import {
  MONEDAS,
  TIPO_CUENTA_BANCARIA_LABELS,
  TIPOS_CUENTA_BANCARIA,
  type CreateCuentaBancariaEmpresaInput,
  type CuentaBancariaEmpresaDto,
  type Moneda,
  type TipoCuentaBancaria,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface CuentaBancariaEmpresaDialogProps {
  open: boolean;
  cuenta: CuentaBancariaEmpresaDto | null;
  defaultTitular: string;
  onClose: () => void;
  onSave: (input: CreateCuentaBancariaEmpresaInput) => Promise<void>;
}

export function CuentaBancariaEmpresaDialog({
  open,
  cuenta,
  defaultTitular,
  onClose,
  onSave,
}: CuentaBancariaEmpresaDialogProps) {
  const idPrefix = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  useFormValidationAria(formRef, open);

  const [banco, setBanco] = useState('');
  const [tipoCuenta, setTipoCuenta] = useState<TipoCuentaBancaria>('CORRIENTE');
  const [moneda, setMoneda] = useState<Moneda>('PEN');
  const [numeroCuenta, setNumeroCuenta] = useState('');
  const [cci, setCci] = useState('');
  const [titular, setTitular] = useState('');
  const [esPrincipal, setEsPrincipal] = useState(false);
  const [mostrarEnDocumentos, setMostrarEnDocumentos] = useState(true);
  const [activo, setActivo] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (cuenta) {
      setBanco(cuenta.banco);
      setTipoCuenta(cuenta.tipoCuenta);
      setMoneda(cuenta.moneda);
      setNumeroCuenta(cuenta.numeroCuenta);
      setCci(cuenta.cci ?? '');
      setTitular(cuenta.titular ?? defaultTitular);
      setEsPrincipal(cuenta.esPrincipal);
      setMostrarEnDocumentos(cuenta.mostrarEnDocumentos);
      setActivo(cuenta.activo);
    } else {
      setBanco('');
      setTipoCuenta('CORRIENTE');
      setMoneda('PEN');
      setNumeroCuenta('');
      setCci('');
      setTitular(defaultTitular);
      setEsPrincipal(false);
      setMostrarEnDocumentos(true);
      setActivo(true);
    }
  }, [open, cuenta, defaultTitular]);

  const handleTipoChange = (nextTipo: TipoCuentaBancaria) => {
    setTipoCuenta(nextTipo);
    if (nextTipo === 'DETRACCION_BN') {
      setMoneda('PEN');
      if (!banco.trim()) {
        setBanco('Banco de la Nación');
      }
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector<HTMLElement>(':invalid');
      firstInvalid?.focus();
      form.reportValidity();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        banco: banco.trim(),
        tipoCuenta,
        moneda,
        numeroCuenta: numeroCuenta.trim(),
        cci: cci.trim() || null,
        titular: titular.trim() || null,
        esPrincipal,
        mostrarEnDocumentos,
        activo,
      });
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('No se pudo guardar la cuenta bancaria.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={cuenta ? 'Editar cuenta bancaria de la empresa' : 'Nueva cuenta bancaria de la empresa'}
      subtitle="Las cuentas marcadas como visibles aparecerán en las propuestas y valorizaciones emitidas."
      onClose={onClose}
    >
      <form ref={formRef} className="form-grid" onSubmit={handleSubmit} noValidate>
        {error ? (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-banco`}>Banco *</label>
            <input
              id={`${idPrefix}-banco`}
              name="banco"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={banco}
              onChange={(e) => setBanco(e.target.value)}
              placeholder="Ej. BCP, BBVA, Interbank"
              data-error={`${idPrefix}-banco-err`}
            />
            <span id={`${idPrefix}-banco-err`} className="error-msg">
              Ingrese el nombre del banco (mínimo 2 caracteres).
            </span>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-tipo`}>Tipo de cuenta *</label>
            <select
              id={`${idPrefix}-tipo`}
              name="tipoCuenta"
              value={tipoCuenta}
              onChange={(e) => handleTipoChange(e.target.value as TipoCuentaBancaria)}
            >
              {TIPOS_CUENTA_BANCARIA.map((t) => (
                <option key={t} value={t}>
                  {TIPO_CUENTA_BANCARIA_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-moneda`}>Moneda *</label>
            <select
              id={`${idPrefix}-moneda`}
              name="moneda"
              value={moneda}
              disabled={tipoCuenta === 'DETRACCION_BN'}
              onChange={(e) => setMoneda(e.target.value as Moneda)}
            >
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {m === 'PEN' ? 'PEN — Soles' : 'USD — Dólares'}
                </option>
              ))}
            </select>
            {tipoCuenta === 'DETRACCION_BN' ? (
              <span className="field-hint">Las cuentas de detracción solo operan en PEN.</span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-numero`}>Número de cuenta *</label>
            <input
              id={`${idPrefix}-numero`}
              name="numeroCuenta"
              type="text"
              required
              minLength={4}
              maxLength={50}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={numeroCuenta}
              onChange={(e) => setNumeroCuenta(e.target.value)}
              placeholder="Ej. 215-1234567-0-89"
              data-error={`${idPrefix}-numero-err`}
            />
            <span id={`${idPrefix}-numero-err`} className="error-msg">
              Ingrese un número de cuenta válido (mínimo 4 caracteres).
            </span>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-cci`}>Código Interbancario (CCI)</label>
            <input
              id={`${idPrefix}-cci`}
              name="cci"
              type="text"
              maxLength={30}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={cci}
              onChange={(e) => setCci(e.target.value)}
              placeholder="20 dígitos (opcional)"
            />
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-titular`}>Titular de la cuenta</label>
            <input
              id={`${idPrefix}-titular`}
              name="titular"
              type="text"
              maxLength={200}
              value={titular}
              onChange={(e) => setTitular(e.target.value)}
              placeholder={defaultTitular}
            />
          </div>
        </div>

        <div className="checkbox-grid">
          <label className="checkbox-card">
            <input
              type="checkbox"
              checked={mostrarEnDocumentos}
              onChange={(e) => setMostrarEnDocumentos(e.target.checked)}
            />
            <span>
              <strong>Mostrar en documentos</strong>
              <small>Incluye esta cuenta en cotizaciones y valorizaciones.</small>
            </span>
          </label>

          <label className="checkbox-card">
            <input
              type="checkbox"
              checked={esPrincipal}
              onChange={(e) => setEsPrincipal(e.target.checked)}
            />
            <span>
              <strong>Cuenta principal ({moneda})</strong>
              <small>Destaca esta cuenta como prioritaria en su moneda.</small>
            </span>
          </label>
        </div>

        {cuenta ? (
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
            />
            <span>Cuenta activa</span>
          </label>
        ) : null}

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Guardando...' : cuenta ? 'Guardar cambios' : 'Agregar cuenta'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
