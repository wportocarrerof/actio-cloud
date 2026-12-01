import { TIPO_CUENTA_BANCARIA_LABELS } from '@actio/shared';
import type { DocumentCompanyPreviewData } from '../lib/useEmpresaConfig';

function formatDisplayWeb(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export interface DocumentHeaderMetaItem {
  label: string;
  value: string;
  mono?: boolean;
}

interface DocumentCompanyHeaderProps {
  company: DocumentCompanyPreviewData | null;
  docTitle: string;
  docCode: string;
  docMeta?: DocumentHeaderMetaItem[];
  docLines?: string[];
  compact?: boolean;
}

export function DocumentCompanyHeader({
  company,
  docTitle,
  docCode,
  docMeta,
  docLines,
  compact = false,
}: DocumentCompanyHeaderProps) {
  const razonSocial = company?.razonSocial || 'ACTIO PERÚ C&M E.I.R.L.';
  const ruc = company?.ruc || '20609398974';
  const cobertura = company?.coberturaTexto?.trim() || null;

  const addressParts = [
    company?.direccion?.trim() || null,
    company?.ubicacionTexto?.trim() || null,
    company?.codigoPostal?.trim() ? `C.P. ${company.codigoPostal.trim()}` : null,
  ].filter((v): v is string => Boolean(v));

  const telefono = company?.telefono?.trim() || null;
  const correo = company?.correoFacturacion?.trim() || null;
  const sitioWeb = company?.sitioWeb?.trim() ? formatDisplayWeb(company.sitioWeb.trim()) : null;

  const normalizedMeta: DocumentHeaderMetaItem[] =
    docMeta && docMeta.length > 0
      ? docMeta
      : (docLines ?? []).map((line) => {
          const separatorIdx = line.indexOf(':');
          if (separatorIdx > 0) {
            return {
              label: line.slice(0, separatorIdx).trim(),
              value: line.slice(separatorIdx + 1).trim(),
              mono: true,
            };
          }
          return { label: '', value: line };
        });

  return (
    <header className={`print-sheet-header ${compact ? 'print-sheet-header--compact' : ''}`}>
      <div className="print-company-info">
        <strong className="print-company">{razonSocial}</strong>
        <div className="print-company-lines">
          {cobertura ? <p className="print-company-line">{cobertura}</p> : null}
          {addressParts.length > 0 ? (
            <p className="print-company-line">{addressParts.join(' — ')}</p>
          ) : null}
          <div className="print-company-row">
            <span>
              <strong>RUC N.°</strong> <span className="mono">{ruc}</span>
            </span>
            {telefono ? (
              <span>
                <strong>Tel.:</strong> {telefono}
              </span>
            ) : null}
          </div>
          {correo || sitioWeb ? (
            <div className="print-company-row">
              {correo ? <span>{correo}</span> : null}
              {sitioWeb ? <span className="print-company-web">{sitioWeb}</span> : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="print-brand-doc">
        {company?.logoUrl ? (
          <img
            src={company.logoUrl}
            alt={`Logo de ${razonSocial}`}
            className="print-company-logo"
          />
        ) : null}

        <div className="print-doc-box">
          <span className="print-doc-title">{docTitle}</span>
          <dl className="print-doc-meta">
            <div>
              <dt>Nro.:</dt>
              <dd className="mono print-doc-code">{docCode}</dd>
            </div>
            {normalizedMeta.map((item, idx) => (
              <div key={`${item.label}-${item.value}-${idx}`}>
                {item.label ? <dt>{item.label}:</dt> : <dt className="visually-hidden">Dato</dt>}
                <dd className={item.mono ? 'mono' : undefined}>{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </header>
  );
}

interface DocumentCompanyBankAccountsProps {
  company: DocumentCompanyPreviewData | null;
  sectionTitle?: string;
}

export function DocumentCompanyBankAccounts({
  company,
  sectionTitle = 'CUENTAS BANCARIAS PARA DEPÓSITO Y DETRACCIÓN',
}: DocumentCompanyBankAccountsProps) {
  const cuentasVisibles = (company?.cuentasBancarias ?? []).filter(
    (c) => c.activo && c.mostrarEnDocumentos,
  );
  const detraccion = company?.cuentaDetraccionBn?.trim() || null;

  if (cuentasVisibles.length === 0 && !detraccion) {
    return null;
  }

  return (
    <section className="print-bank-section" aria-label="Cuentas bancarias de la empresa">
      <h3 className="print-section-title">{sectionTitle}</h3>
      <div className="print-bank-grid">
        {cuentasVisibles.map((cuenta) => (
          <div key={cuenta.idCuentaBancariaEmpresa} className="print-bank-card">
            <div className="print-bank-head">
              <strong>{cuenta.banco}</strong>
              <span className="print-bank-currency">
                {TIPO_CUENTA_BANCARIA_LABELS[cuenta.tipoCuenta]} · {cuenta.moneda}
              </span>
            </div>
            <div className="print-bank-row">
              <span>N.° Cuenta:</span>
              <strong className="mono">{cuenta.numeroCuenta}</strong>
            </div>
            {cuenta.cci ? (
              <div className="print-bank-row">
                <span>CCI:</span>
                <span className="mono">{cuenta.cci}</span>
              </div>
            ) : null}
            {cuenta.titular ? (
              <div className="print-bank-holder">Titular: {cuenta.titular}</div>
            ) : null}
          </div>
        ))}

        {detraccion ? (
          <div className="print-bank-card print-bank-card--detraccion">
            <div className="print-bank-head">
              <strong>Banco de la Nación</strong>
              <span className="print-bank-currency">Detracción · PEN</span>
            </div>
            <div className="print-bank-row">
              <span>N.° Cuenta:</span>
              <strong className="mono">{detraccion}</strong>
            </div>
            <div className="print-bank-holder">
              Titular: {company?.razonSocial || 'ACTIO PERÚ C&M E.I.R.L.'}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

interface DocumentCompanyFooterProps {
  company: DocumentCompanyPreviewData | null;
  fallbackSubtitle?: string;
}

export function DocumentCompanyFooter({
  company,
  fallbackSubtitle = 'Área Comercial — Documento emitido desde Actio Cloud',
}: DocumentCompanyFooterProps) {
  const razonSocial = company?.razonSocial || 'ACTIO PERÚ C&M E.I.R.L.';
  const subtitle = company?.pieDocumento?.trim() || fallbackSubtitle;

  return (
    <footer className="print-footer">
      <div>
        <strong>{razonSocial}</strong>
        <br />
        <span>{subtitle}</span>
      </div>
    </footer>
  );
}
