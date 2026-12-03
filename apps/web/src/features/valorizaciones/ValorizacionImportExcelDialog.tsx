import type {
  Moneda,
  UnidadDto,
  ValorizacionExcelImportResponseDto,
  ValorizacionExcelPreviewResponseDto,
} from '@actio/shared';
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ApiClientError, api } from '../../lib/api';

interface ValorizacionImportExcelDialogProps {
  open: boolean;
  idValorizacion: string;
  codigoValorizacion: string;
  moneda: Moneda;
  unidades: UnidadDto[];
  onClose: () => void;
  onImported: (result: ValorizacionExcelImportResponseDto) => void;
}

const moneyFmt = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function ValorizacionImportExcelDialog({
  open,
  idValorizacion,
  codigoValorizacion,
  moneda,
  unidades,
  onClose,
  onImported,
}: ValorizacionImportExcelDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [idUnidadDefault, setIdUnidadDefault] = useState('');
  const [preview, setPreview] = useState<ValorizacionExcelPreviewResponseDto | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();
  const unidadId = useId();

  const unidadesActivas = useMemo(
    () => unidades.filter((u) => u.activo),
    [unidades],
  );

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setIdUnidadDefault('');
    setPreview(null);
    setLoadingPreview(false);
    setImporting(false);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [open]);

  const runPreview = async (selectedFile: File, defaultUnidad: string) => {
    setLoadingPreview(true);
    setError(null);
    setPreview(null);
    try {
      const res = await api.previewValorizacionExcel(
        idValorizacion,
        selectedFile,
        defaultUnidad || undefined,
      );
      setPreview(res);
    } catch (err: unknown) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'No se pudo leer el archivo Excel seleccionado.',
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
    if (!selected) {
      setPreview(null);
      setError(null);
      return;
    }
    void runPreview(selected, idUnidadDefault);
  };

  const handleUnidadDefaultChange = (nextUnidadId: string) => {
    setIdUnidadDefault(nextUnidadId);
    if (file) {
      void runPreview(file, nextUnidadId);
    }
  };

  const handleConfirmImport = async () => {
    if (!file || !preview || preview.errores.length > 0 || preview.items.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const result = await api.importValorizacionExcel(
        idValorizacion,
        file,
        idUnidadDefault || undefined,
      );
      onImported(result);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'No se pudieron importar los ítems del archivo Excel.',
      );
    } finally {
      setImporting(false);
    }
  };

  const canImport =
    Boolean(file) &&
    Boolean(preview) &&
    !loadingPreview &&
    !importing &&
    (preview?.errores.length ?? 0) === 0 &&
    (preview?.items.length ?? 0) > 0;

  return (
    <ModalDialog
      open={open}
      title="Cargar ítems desde Excel"
      subtitle={`${codigoValorizacion} · Moneda del documento: ${moneda} (montos sin IGV)`}
      onClose={onClose}
      size="lg"
    >
      <div className="form-grid">
        <div className="val-excel-template-bar">
          <div>
            <strong>¿No tiene la plantilla?</strong>
            <p className="val-excel-template-bar__text">
              Descargue la plantilla oficial en <code>.xlsx</code> con fórmulas listas para tipo de
              cambio y factor cliente, o suba directamente su cuadro de correctivos.
            </p>
          </div>
          <a
            href={api.getValorizacionExcelTemplateUrl(idValorizacion)}
            download
            className="btn btn--secondary btn--sm"
          >
            Descargar plantilla (.xlsx)
          </a>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={fileInputId} className="field-label">
              Archivo Excel (.xlsx) *
            </label>
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleFileChange}
              disabled={importing}
            />
            <span className="field-hint">
              Los ítems se cargarán como Correctivo / Adicional en {moneda}.
            </span>
          </div>

          <div className="field">
            <label htmlFor={unidadId} className="field-label">
              Unidad / Placa por defecto (opcional)
            </label>
            <select
              id={unidadId}
              value={idUnidadDefault}
              onChange={(e) => handleUnidadDefaultChange(e.target.value)}
              disabled={importing}
            >
              <option value="">Sin placa por defecto (usar solo columna PLACA)</option>
              {unidadesActivas.map((u) => (
                <option key={u.idUnidad} value={u.idUnidad}>
                  {u.placa} · {u.marca} {u.modelo}
                </option>
              ))}
            </select>
            <span className="field-hint">
              Útil cuando todo el cuadro de correctivos pertenece a una misma unidad.
            </span>
          </div>
        </div>

        {error ? (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        ) : null}

        {loadingPreview ? (
          <div className="val-excel-status">Analizando archivo Excel...</div>
        ) : null}

        {preview ? (
          <div className="val-excel-preview">
            <div className="val-excel-meta">
              <span>
                Hoja: <strong>{preview.hojaUsada}</strong>
              </span>
              {preview.tipoCambio !== null ? (
                <span>
                  Tipo de cambio: <strong>{preview.tipoCambio.toFixed(2)}</strong>
                </span>
              ) : null}
              {preview.markupPorcentaje !== null ? (
                <span>
                  Factor cliente: <strong>{preview.markupPorcentaje}%</strong>
                </span>
              ) : null}
              <span>
                Ítems detectados: <strong>{preview.items.length}</strong>
              </span>
              {preview.filasOmitidas > 0 ? (
                <span>
                  Filas omitidas (títulos/totales): <strong>{preview.filasOmitidas}</strong>
                </span>
              ) : null}
            </div>

            {preview.errores.length > 0 ? (
              <div className="alert alert--error" role="alert">
                <strong>Corrija estos errores antes de importar:</strong>
                <ul className="val-excel-issue-list">
                  {preview.errores.map((issue, idx) => (
                    <li key={`${issue.fila}-${idx}`}>
                      Fila {issue.fila}: {issue.mensaje}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {preview.advertencias.length > 0 ? (
              <div className="alert alert--warning" role="status">
                <strong>Advertencias ({preview.advertencias.length}):</strong>
                <ul className="val-excel-issue-list">
                  {preview.advertencias.map((issue, idx) => (
                    <li key={`${issue.fila}-${idx}`}>
                      Fila {issue.fila}: {issue.mensaje}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {preview.items.length > 0 ? (
              <>
                <div className="val-excel-preview-scroll">
                  <table className="val-excel-preview-table">
                    <thead>
                      <tr>
                        <th scope="col">Fila</th>
                        <th scope="col">Descripción</th>
                        <th scope="col">Placa</th>
                        <th scope="col" className="num">
                          Cant.
                        </th>
                        <th scope="col" className="num">
                          Tarifa ({moneda})
                        </th>
                        <th scope="col" className="num">
                          Total ({moneda})
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.items.map((row) => (
                        <tr key={row.fila}>
                          <td className="mono">{row.fila}</td>
                          <td>
                            <div className="val-excel-desc">{row.descripcion}</div>
                            {row.observaciones ? (
                              <div className="val-excel-obs">{row.observaciones}</div>
                            ) : null}
                          </td>
                          <td className="mono">
                            {row.placa ?? '—'}
                            {row.placaNoEncontrada ? (
                              <span className="val-excel-placa-warn"> (no registrada)</span>
                            ) : null}
                          </td>
                          <td className="num mono">{row.cantidad}</td>
                          <td className="num mono">{moneyFmt.format(row.precioUnit)}</td>
                          <td className="num mono">{moneyFmt.format(row.totalLinea)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="val-item-preview">
                  <span>Total a sumar a la valorización (sin IGV):</span>
                  <strong className="mono">
                    {moneda} {moneyFmt.format(Number(preview.totalEstimadoSinIgv))}
                  </strong>
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        <div className="form-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={importing}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void handleConfirmImport()}
            disabled={!canImport}
          >
            {importing
              ? 'Importando...'
              : preview && preview.items.length > 0
                ? `Importar ${preview.items.length} ${preview.items.length === 1 ? 'ítem' : 'ítems'}`
                : 'Importar ítems'}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
