import {
  MONEDAS,
  TIPO_CUENTA_BANCARIA_LABELS,
  TIPOS_CUENTA_BANCARIA,
  type CreateCuentaBancariaInput,
  type CuentaBancariaProveedorDto,
  type Moneda,
  type TipoCuentaBancaria,
  type UpdateCuentaBancariaInput,
} from '@actio/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError } from '../../lib/api';
import { useFormValidationAria } from '../../lib/useFormValidationAria';

interface CuentaBancariaFormDialogProps {
  open: boolean;
  proveedorNombre: string;
  cuenta: CuentaBancariaProveedorDto | null;
  onClose: () => void;
  onSubmit: (data: CreateCuentaBancariaInput | UpdateCuentaBancariaInput) => Promise<void>;
}

export function CuentaBancariaFormDialog({
  open,
  proveedorNombre,
  cuenta,
  onClose,
  onSubmit,
}: CuentaBancariaFormDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstInputRef = useRef<HTMLSelectElement>(null);
  const idPrefix = useId();

  const [tipoCuenta, setTipoCuenta] = useState<TipoCuentaBancaria>('CORRIENTE');
  const [moneda, setMoneda] = useState<Moneda>('PEN');
  const [banco, setBanco] = useState('');
  const [numeroCuenta, setNumeroCuenta] = useState('');
  const [cci, setCci] = useState('');
  const [titular, setTitular] = useState('');
  const [esPrincipal, setEsPrincipal] = useState(false);
  const [activo, setActivo] = useState(true);

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFormValidationAria(formRef, open);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    if (cuenta) {
      setTipoCuenta(cuenta.tipoCuenta);
      setMoneda(cuenta.moneda);
      setBanco(cuenta.banco);
      setNumeroCuenta(cuenta.numeroCuenta);
      setCci(cuenta.cci ?? '');
      setTitular(cuenta.titular ?? '');
      setEsPrincipal(cuenta.esPrincipal);
      setActivo(cuenta.activo);
    } else {
      setTipoCuenta('CORRIENTE');
      setMoneda('PEN');
      setBanco('');
      setNumeroCuenta('');
      setCci('');
      setTitular(proveedorNombre);
      setEsPrincipal(false);
      setActivo(true);
    }
    requestAnimationFrame(() => firstInputRef.current?.focus());
  }, [open, cuenta, proveedorNombre]);

  const handleTipoChange = (nextTipo: TipoCuentaBancaria) => {
    setTipoCuenta(nextTipo);
    if (nextTipo === 'DETRACCION_BN') {
      setMoneda('PEN');
      if (!banco.trim()) {
        setBanco('Banco de la Nación');
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSubmit({
        banco: banco.trim(),
        tipoCuenta,
        moneda,
        numeroCuenta: numeroCuenta.trim(),
        cci: cci.trim() || null,
        titular: titular.trim() || null,
        esPrincipal,
        activo,
      });
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No se pudo guardar la cuenta bancaria.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={cuenta ? 'Editar cuenta bancaria' : 'Nueva cuenta bancaria'}
      subtitle={`Proveedor: ${proveedorNombre}`}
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
            <label htmlFor={`${idPrefix}-tipo`}>Tipo de cuenta *</label>
            <span id={`${idPrefix}-tipo-hint`} className="field-hint">
              La detracción BN opera únicamente en PEN.
            </span>
            <select
              ref={firstInputRef}
              id={`${idPrefix}-tipo`}
              value={tipoCuenta}
              onChange={(e) => handleTipoChange(e.target.value as TipoCuentaBancaria)}
              aria-describedby={`${idPrefix}-tipo-hint`}
            >
              {TIPOS_CUENTA_BANCARIA.map((t) => (
                <option key={t} value={t}>
                  {TIPO_CUENTA_BANCARIA_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-moneda`}>Moneda *</label>
            <span id={`${idPrefix}-moneda-hint`} className="field-hint">
              Soles (PEN) o Dólares (USD).
            </span>
            <select
              id={`${idPrefix}-moneda`}
              value={moneda}
              disabled={tipoCuenta === 'DETRACCION_BN'}
              onChange={(e) => setMoneda(e.target.value as Moneda)}
              aria-describedby={`${idPrefix}-moneda-hint`}
            >
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-banco`}>Entidad bancaria *</label>
          <span id={`${idPrefix}-banco-hint`} className="field-hint">
            Ej. BCP, BBVA, Interbank, Scotiabank o Banco de la Nación.
          </span>
          <input
            id={`${idPrefix}-banco`}
            name="banco"
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={banco}
            onChange={(e) => setBanco(e.target.value)}
            aria-describedby={`${idPrefix}-banco-hint`}
            data-error={`${idPrefix}-banco-err`}
            placeholder="BCP"
          />
          <div id={`${idPrefix}-banco-err`} className="error-msg">
            <span role="img" aria-label="Error">
              ⚠
            </span>{' '}
            Ingrese el nombre del banco (mínimo 2 caracteres).
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-numero`}>Número de cuenta *</label>
            <span id={`${idPrefix}-numero-hint`} className="field-hint">
              Número único por proveedor.
            </span>
            <input
              id={`${idPrefix}-numero`}
              name="numeroCuenta"
              type="text"
              required
              minLength={4}
              maxLength={50}
              value={numeroCuenta}
              onChange={(e) => setNumeroCuenta(e.target.value)}
              aria-describedby={`${idPrefix}-numero-hint`}
              data-error={`${idPrefix}-numero-err`}
              placeholder="215-9001234-1-88"
            />
            <div id={`${idPrefix}-numero-err`} className="error-msg">
              <span role="img" aria-label="Error">
                ⚠
              </span>{' '}
              Ingrese el número de cuenta (mínimo 4 caracteres).
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-cci`}>Código interbancario (CCI)</label>
            <span id={`${idPrefix}-cci-hint`} className="field-hint">
              Opcional (transferencias interbancarias).
            </span>
            <input
              id={`${idPrefix}-cci`}
              name="cci"
              type="text"
              maxLength={30}
              value={cci}
              onChange={(e) => setCci(e.target.value)}
              aria-describedby={`${idPrefix}-cci-hint`}
              placeholder="002-215-009001234188-21"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-titular`}>Titular de la cuenta</label>
          <span id={`${idPrefix}-titular-hint`} className="field-hint">
            Opcional. Razón social o persona titular de la cuenta.
          </span>
          <input
            id={`${idPrefix}-titular`}
            name="titular"
            type="text"
            maxLength={200}
            value={titular}
            onChange={(e) => setTitular(e.target.value)}
            aria-describedby={`${idPrefix}-titular-hint`}
            placeholder="RENTA CAR DEL SUR S.A.C."
          />
        </div>

        <div className="form-row-2">
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={esPrincipal}
              onChange={(e) => setEsPrincipal(e.target.checked)}
            />
            <span>Cuenta principal en {moneda}</span>
          </label>

          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
            />
            <span>Cuenta activa</span>
          </label>
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Guardando...' : cuenta ? 'Guardar cambios' : 'Registrar cuenta'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
