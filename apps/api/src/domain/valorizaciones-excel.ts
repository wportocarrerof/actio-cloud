import type { Moneda, ValorizacionExcelRowIssueDto } from '@actio/shared';
import { Prisma } from '@prisma/client';
import ExcelJS from 'exceljs';
import { roundMoney } from './finanzas.js';

const Decimal = Prisma.Decimal;

export interface ParsedValorizacionExcelRow {
  fila: number;
  descripcion: string;
  placa: string | null;
  cantidad: number;
  costoPen: number | null;
  costoUsd: number | null;
  precioUnit: number;
  totalLinea: number;
  observaciones: string | null;
}

export interface ParsedValorizacionExcelResult {
  hojaUsada: string;
  moneda: Moneda;
  tipoCambio: number | null;
  markupPorcentaje: number | null;
  items: ParsedValorizacionExcelRow[];
  filasOmitidas: number;
  errores: ValorizacionExcelRowIssueDto[];
  advertencias: ValorizacionExcelRowIssueDto[];
  totalEstimadoSinIgv: number;
}

interface ColumnMap {
  item: number | null;
  descripcion: number;
  placa: number | null;
  cantidad: number | null;
  costoPen: number | null;
  costoUsd: number | null;
  precioCliente: number | null;
  observacion: number | null;
}

const DEFAULT_TIPO_CAMBIO = 3.25;
const DEFAULT_MARKUP_FACTOR = 1.25;
const MAX_IMPORT_ROWS = 500;
const MAX_SCANNED_ROWS = 3000;
const MAX_ZIP_ENTRIES = 200;
const MAX_UNCOMPRESSED_XLSX_BYTES = 25 * 1024 * 1024;

export type ValidateSafeXlsxResult =
  | { ok: true }
  | { ok: false; code: 'INVALID_EXCEL_FILE' | 'EXCEL_UNSAFE_ARCHIVE'; message: string };

/**
 * Inspecciona la estructura ZIP (firma local, EOCD y Central Directory) antes de entregar
 * el buffer a `exceljs`, rechazando archivos no-ZIP, Zip64, exceso de entradas o Zip Bombs.
 */
export function validateSafeXlsxBuffer(buffer: Buffer): ValidateSafeXlsxResult {
  if (
    buffer.length < 22 ||
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    return {
      ok: false,
      code: 'INVALID_EXCEL_FILE',
      message: 'El archivo no tiene una estructura .xlsx válida.',
    };
  }

  // Buscar firma End of Central Directory (0x06054b50) en los últimos 65,557 bytes
  const searchStart = Math.max(0, buffer.length - 65_557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= searchStart; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    return {
      ok: false,
      code: 'INVALID_EXCEL_FILE',
      message: 'El archivo .xlsx está dañado o incompleto.',
    };
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (
    totalEntries === 0xffff ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff ||
    totalEntries === 0 ||
    totalEntries > MAX_ZIP_ENTRIES
  ) {
    return {
      ok: false,
      code: 'EXCEL_UNSAFE_ARCHIVE',
      message: 'El archivo Excel excede los límites de seguridad de descompresión.',
    };
  }

  if (cdOffset + cdSize > eocdOffset) {
    return {
      ok: false,
      code: 'INVALID_EXCEL_FILE',
      message: 'La estructura interna del archivo .xlsx es inválida.',
    };
  }

  let cursor = cdOffset;
  let totalUncompressedBytes = 0;

  for (let entry = 0; entry < totalEntries; entry += 1) {
    if (cursor + 46 > cdOffset + cdSize || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      return {
        ok: false,
        code: 'INVALID_EXCEL_FILE',
        message: 'La estructura interna del archivo .xlsx es inválida.',
      };
    }

    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);

    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
      return {
        ok: false,
        code: 'EXCEL_UNSAFE_ARCHIVE',
        message: 'El archivo Excel excede los límites de seguridad de descompresión.',
      };
    }

    totalUncompressedBytes += uncompressedSize;
    if (totalUncompressedBytes > MAX_UNCOMPRESSED_XLSX_BYTES) {
      return {
        ok: false,
        code: 'EXCEL_UNSAFE_ARCHIVE',
        message: 'El archivo Excel excede los límites de seguridad de descompresión.',
      };
    }

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return { ok: true };
}

function toMoneyDecimalNumber(value: Prisma.Decimal): number {
  const rounded = value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
  return Object.is(rounded, -0) ? 0 : rounded;
}

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function extractCellRawValue(cell: ExcelJS.Cell): unknown {
  const val = cell.value;
  if (val === null || val === undefined) return null;
  if (typeof val === 'object') {
    if ('result' in val) {
      const res = (val as { result?: unknown }).result;
      if (res && typeof res === 'object' && 'error' in res) {
        return null;
      }
      return res ?? null;
    }
    if ('richText' in val && Array.isArray((val as { richText?: unknown }).richText)) {
      return (val as { richText: Array<{ text?: string }> }).richText
        .map((chunk) => chunk.text ?? '')
        .join('');
    }
    if ('text' in val && typeof (val as { text?: unknown }).text === 'string') {
      return (val as { text: string }).text;
    }
  }
  return val;
}

function extractCellString(cell: ExcelJS.Cell): string {
  const raw = extractCellRawValue(cell);
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw).trim();
  return '';
}

function extractCellNumber(cell: ExcelJS.Cell): { value: number | null; invalid: boolean } {
  const raw = extractCellRawValue(cell);
  if (raw === null || raw === undefined) return { value: null, invalid: false };
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? { value: raw, invalid: false } : { value: null, invalid: true };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '-' || trimmed === '—') {
      return { value: null, invalid: false };
    }
    const cleaned = trimmed
      .replace(/^(S\/\.?|PEN|USD|US\$|\$)\s*/i, '')
      .replace(/%$/, '')
      .replace(/\s+/g, '')
      .replace(/,/g, '');
    if (!cleaned || cleaned === '-') {
      return { value: null, invalid: false };
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
      return { value: null, invalid: true };
    }
    return { value: parsed, invalid: false };
  }
  return { value: null, invalid: true };
}

function detectHeaderRow(
  sheet: ExcelJS.Worksheet,
): { headerRowNumber: number; columns: ColumnMap } | null {
  const maxScan = Math.min(sheet.rowCount, 15);
  for (let r = 1; r <= maxScan; r += 1) {
    const row = sheet.getRow(r);
    let itemCol: number | null = null;
    let descCol: number | null = null;
    let placaCol: number | null = null;
    let cantCol: number | null = null;
    let costoPenCol: number | null = null;
    let costoUsdCol: number | null = null;
    let precioClienteCol: number | null = null;
    let obsCol: number | null = null;

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const h = normalizeHeader(extractCellString(cell));
      if (!h) return;

      if (itemCol === null && (h === 'ITEM' || h === 'N' || h === 'NRO' || h === 'NUM')) {
        itemCol = colNumber;
      } else if (
        descCol === null &&
        (h.includes('DESCRIPCION') || h.includes('CONCEPTO') || h.includes('DETALLE') || h === 'CORRECTIVO')
      ) {
        descCol = colNumber;
      } else if (placaCol === null && (h.includes('PLACA') || h.includes('UNIDAD'))) {
        placaCol = colNumber;
      } else if (cantCol === null && (h.includes('CANTIDAD') || h === 'CANT' || h === 'QTY')) {
        cantCol = colNumber;
      } else if (
        costoPenCol === null &&
        (h.includes('COSTO PEN') || h.includes('COSTO SOLES') || h === 'PEN' || h === 'SOLES')
      ) {
        costoPenCol = colNumber;
      } else if (
        costoUsdCol === null &&
        (h.includes('COSTO USD') || h.includes('COSTO DOLAR') || h === 'USD' || h === 'DOLARES')
      ) {
        costoUsdCol = colNumber;
      } else if (
        precioClienteCol === null &&
        (h.includes('PRECIO CLIENTE') ||
          h.includes('PRECIO UNIT') ||
          h.includes('TARIFA') ||
          h.includes('MONTO CLIENTE') ||
          h === 'PRECIO')
      ) {
        precioClienteCol = colNumber;
      } else if (obsCol === null && (h.includes('OBSERVACION') || h.includes('NOTA') || h.includes('COMENTARIO'))) {
        obsCol = colNumber;
      }
    });

    if (
      descCol !== null &&
      (costoPenCol !== null || costoUsdCol !== null || precioClienteCol !== null)
    ) {
      return {
        headerRowNumber: r,
        columns: {
          item: itemCol,
          descripcion: descCol,
          placa: placaCol,
          cantidad: cantCol,
          costoPen: costoPenCol,
          costoUsd: costoUsdCol,
          precioCliente: precioClienteCol,
          observacion: obsCol,
        },
      };
    }
  }
  return null;
}

function detectParameters(
  sheet: ExcelJS.Worksheet,
  headerRowNumber: number,
  columns: ColumnMap,
): { tipoCambio: number | null; markupFactor: number | null } {
  let tipoCambio: number | null = null;
  let markupFactor: number | null = null;

  for (let r = 1; r < headerRowNumber; r += 1) {
    const row = sheet.getRow(r);
    const maxCol = Math.min(Math.max(row.cellCount, 12), 30);

    for (let c = 1; c <= maxCol; c += 1) {
      const text = normalizeHeader(extractCellString(row.getCell(c)));
      if (!text) continue;

      if (
        tipoCambio === null &&
        (text.includes('TIPO DE CAMBIO') || text === 'TC' || text.startsWith('TC '))
      ) {
        const nextNum = extractCellNumber(row.getCell(c + 1));
        if (nextNum.value !== null && nextNum.value > 0) {
          tipoCambio = nextNum.value;
        }
      }

      if (
        markupFactor === null &&
        (text.includes('MARKUP') || text.includes('FACTOR') || text.includes('MARGEN'))
      ) {
        const nextCell = row.getCell(c + 1);
        const nextNum = extractCellNumber(nextCell);
        if (nextNum.value !== null && nextNum.value > 0) {
          markupFactor = nextNum.value > 10 ? nextNum.value / 100 : nextNum.value;
        }
      }
    }

    // Compatibilidad con la plantilla original de ACTIO (ej. F1 = 3.25 sobre COSTO USD, G1 = 125% sobre PRECIO CLIENTE)
    if (tipoCambio === null && columns.costoUsd !== null) {
      const candidate = extractCellNumber(row.getCell(columns.costoUsd));
      if (candidate.value !== null && candidate.value >= 1.5 && candidate.value <= 10) {
        tipoCambio = candidate.value;
      }
    }

    if (markupFactor === null && columns.precioCliente !== null) {
      const cell = row.getCell(columns.precioCliente);
      const rawText = extractCellString(cell);
      const candidate = extractCellNumber(cell);
      if (candidate.value !== null && candidate.value > 0) {
        if (rawText.includes('%')) {
          markupFactor = candidate.value > 10 ? candidate.value / 100 : candidate.value;
        } else if (candidate.value >= 1 && candidate.value <= 5) {
          markupFactor = candidate.value;
        } else if (candidate.value >= 100 && candidate.value <= 500) {
          markupFactor = candidate.value / 100;
        }
      }
    }
  }

  return { tipoCambio, markupFactor };
}

function isSummaryOrTotalLabel(normalizedDesc: string): boolean {
  return (
    normalizedDesc === 'TOTAL' ||
    normalizedDesc.startsWith('TOTAL ') ||
    normalizedDesc === 'SUBTOTAL' ||
    normalizedDesc.startsWith('SUBTOTAL ') ||
    normalizedDesc === 'IGV' ||
    normalizedDesc.startsWith('IGV ')
  );
}

export async function parseValorizacionExcelBuffer(
  buffer: Buffer,
  moneda: Moneda,
): Promise<ParsedValorizacionExcelResult> {
  const safeCheck = validateSafeXlsxBuffer(buffer);
  if (!safeCheck.ok) {
    return {
      hojaUsada: '',
      moneda,
      tipoCambio: null,
      markupPorcentaje: null,
      items: [],
      filasOmitidas: 0,
      errores: [{ fila: 1, mensaje: safeCheck.message }],
      advertencias: [],
      totalEstimadoSinIgv: 0,
    };
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);

  if (workbook.worksheets.length === 0) {
    return {
      hojaUsada: '',
      moneda,
      tipoCambio: null,
      markupPorcentaje: null,
      items: [],
      filasOmitidas: 0,
      errores: [{ fila: 1, mensaje: 'El archivo Excel no contiene hojas.' }],
      advertencias: [],
      totalEstimadoSinIgv: 0,
    };
  }

  let matchedSheet: ExcelJS.Worksheet | null = null;
  let headerInfo: { headerRowNumber: number; columns: ColumnMap } | null = null;

  for (const ws of workbook.worksheets) {
    const found = detectHeaderRow(ws);
    if (found) {
      matchedSheet = ws;
      headerInfo = found;
      break;
    }
  }

  if (!matchedSheet || !headerInfo) {
    return {
      hojaUsada: workbook.worksheets[0]?.name ?? '',
      moneda,
      tipoCambio: null,
      markupPorcentaje: null,
      items: [],
      filasOmitidas: 0,
      errores: [
        {
          fila: 1,
          mensaje:
            'No se encontraron encabezados válidos. Descargue la plantilla oficial o verifique que existan columnas como DESCRIPCIÓN y COSTO PEN / COSTO USD / PRECIO CLIENTE.',
        },
      ],
      advertencias: [],
      totalEstimadoSinIgv: 0,
    };
  }

  const { headerRowNumber, columns } = headerInfo;
  const { tipoCambio, markupFactor } = detectParameters(matchedSheet, headerRowNumber, columns);
  const effectiveMarkup = markupFactor ?? 1;
  const effectiveMarkupDec = new Decimal(effectiveMarkup);
  const tipoCambioDec = tipoCambio !== null && tipoCambio > 0 ? new Decimal(tipoCambio) : null;

  const items: ParsedValorizacionExcelRow[] = [];
  const errores: ValorizacionExcelRowIssueDto[] = [];
  const advertencias: ValorizacionExcelRowIssueDto[] = [];
  let filasOmitidas = 0;

  let scannedRows = 0;
  let maxItemsErrorAdded = false;
  let maxScanWarnAdded = false;

  matchedSheet.eachRow({ includeEmpty: false }, (row, r) => {
    if (r <= headerRowNumber || maxItemsErrorAdded) {
      return;
    }

    if (scannedRows >= MAX_SCANNED_ROWS) {
      if (!maxScanWarnAdded && items.length < MAX_IMPORT_ROWS) {
        maxScanWarnAdded = true;
        advertencias.push({
          fila: r,
          mensaje: `Se alcanzó el límite de seguridad de ${MAX_SCANNED_ROWS} filas con contenido inspeccionadas.`,
        });
      }
      return;
    }
    scannedRows += 1;

    const desc = extractCellString(row.getCell(columns.descripcion));
    const placaRaw = columns.placa ? extractCellString(row.getCell(columns.placa)) : '';
    const obsRaw = columns.observacion ? extractCellString(row.getCell(columns.observacion)) : '';

    const cantParsed = columns.cantidad
      ? extractCellNumber(row.getCell(columns.cantidad))
      : { value: null, invalid: false };
    const penParsed = columns.costoPen
      ? extractCellNumber(row.getCell(columns.costoPen))
      : { value: null, invalid: false };
    const usdParsed = columns.costoUsd
      ? extractCellNumber(row.getCell(columns.costoUsd))
      : { value: null, invalid: false };
    const precioParsed = columns.precioCliente
      ? extractCellNumber(row.getCell(columns.precioCliente))
      : { value: null, invalid: false };

    const hasAnyMoney =
      (penParsed.value !== null && penParsed.value !== 0) ||
      (usdParsed.value !== null && usdParsed.value !== 0) ||
      (precioParsed.value !== null && precioParsed.value !== 0);

    // Fila sin descripción (ej. fila vacía, fila numerada vacía o fila de total)
    if (!desc) {
      if (hasAnyMoney) {
        // Probablemente fila de TOTAL sin texto en descripción (como G20 en la plantilla original)
        filasOmitidas += 1;
      }
      return;
    }

    const normalizedDesc = normalizeHeader(desc);
    if (isSummaryOrTotalLabel(normalizedDesc)) {
      filasOmitidas += 1;
      return;
    }

    // Fila de subtítulo de sección (ej. "CORRECTIVOS", "REPOSICIONES") sin montos ni errores numéricos
    if (!hasAnyMoney && !penParsed.invalid && !usdParsed.invalid && !precioParsed.invalid) {
      filasOmitidas += 1;
      return;
    }

    if (cantParsed.invalid) {
      errores.push({ fila: r, mensaje: `Cantidad inválida en "${desc}".` });
      return;
    }
    if (penParsed.invalid || usdParsed.invalid || precioParsed.invalid) {
      errores.push({ fila: r, mensaje: `Monto numérico inválido en "${desc}".` });
      return;
    }

    const cantidad = cantParsed.value !== null ? cantParsed.value : 1;
    if (cantidad <= 0) {
      errores.push({ fila: r, mensaje: `La cantidad debe ser mayor a 0 en "${desc}".` });
      return;
    }

    const costoPen = penParsed.value !== null && penParsed.value > 0 ? roundMoney(penParsed.value) : null;
    const costoUsd = usdParsed.value !== null && usdParsed.value > 0 ? roundMoney(usdParsed.value) : null;
    const precioDirecto =
      precioParsed.value !== null && precioParsed.value > 0 ? roundMoney(precioParsed.value) : null;

    if (
      (penParsed.value !== null && penParsed.value < 0) ||
      (usdParsed.value !== null && usdParsed.value < 0) ||
      (precioParsed.value !== null && precioParsed.value < 0)
    ) {
      errores.push({ fila: r, mensaje: `No se permiten montos negativos en "${desc}".` });
      return;
    }

    let precioUnit: number | null = null;
    let resolvedCostoUsd = costoUsd;
    let resolvedCostoPen = costoPen;

    if (precioDirecto !== null) {
      precioUnit = precioDirecto;
    } else if (moneda === 'USD') {
      if (costoUsd !== null) {
        precioUnit = toMoneyDecimalNumber(new Decimal(costoUsd).mul(effectiveMarkupDec));
      } else if (costoPen !== null) {
        if (!tipoCambioDec) {
          errores.push({
            fila: r,
            mensaje: `Se requiere Tipo de Cambio en la hoja para convertir COSTO PEN a USD en "${desc}".`,
          });
          return;
        }
        const costoUsdExact = new Decimal(costoPen).div(tipoCambioDec);
        resolvedCostoUsd = toMoneyDecimalNumber(costoUsdExact);
        precioUnit = toMoneyDecimalNumber(costoUsdExact.mul(effectiveMarkupDec));
      }
    } else {
      // moneda === 'PEN'
      if (costoPen !== null) {
        precioUnit = toMoneyDecimalNumber(new Decimal(costoPen).mul(effectiveMarkupDec));
      } else if (costoUsd !== null) {
        if (!tipoCambioDec) {
          errores.push({
            fila: r,
            mensaje: `Se requiere Tipo de Cambio en la hoja para convertir COSTO USD a PEN en "${desc}".`,
          });
          return;
        }
        const costoPenExact = new Decimal(costoUsd).mul(tipoCambioDec);
        resolvedCostoPen = toMoneyDecimalNumber(costoPenExact);
        precioUnit = toMoneyDecimalNumber(costoPenExact.mul(effectiveMarkupDec));
      }
    }

    if (precioUnit === null || precioUnit <= 0) {
      errores.push({
        fila: r,
        mensaje: `No se pudo determinar el precio unitario en ${moneda} para "${desc}".`,
      });
      return;
    }

    if (items.length >= MAX_IMPORT_ROWS) {
      maxItemsErrorAdded = true;
      errores.push({
        fila: r,
        mensaje: `El archivo supera el máximo permitido de ${MAX_IMPORT_ROWS} ítems por importación.`,
      });
      return;
    }

    const placaNormalized = placaRaw
      ? placaRaw.toUpperCase().replace(/\s+/g, '')
      : null;

    const cantidadRounded = roundMoney(cantidad);
    const totalLinea = toMoneyDecimalNumber(new Decimal(cantidadRounded).mul(new Decimal(precioUnit)));

    items.push({
      fila: r,
      descripcion: desc.slice(0, 200),
      placa: placaNormalized,
      cantidad: cantidadRounded,
      costoPen: resolvedCostoPen,
      costoUsd: resolvedCostoUsd,
      precioUnit,
      totalLinea,
      observaciones: obsRaw ? obsRaw.slice(0, 500) : null,
    });
  });

  if (items.length === 0 && errores.length === 0) {
    errores.push({
      fila: headerRowNumber + 1,
      mensaje: 'No se encontraron ítems con montos válidos para importar.',
    });
  }

  const totalEstimadoSinIgv = toMoneyDecimalNumber(
    items.reduce((acc, item) => acc.plus(new Decimal(item.totalLinea)), new Decimal(0)),
  );

  return {
    hojaUsada: matchedSheet.name,
    moneda,
    tipoCambio: tipoCambio !== null ? roundMoney(tipoCambio) : null,
    markupPorcentaje:
      markupFactor !== null ? toMoneyDecimalNumber(new Decimal(markupFactor).mul(100)) : null,
    items,
    filasOmitidas,
    errores,
    advertencias,
    totalEstimadoSinIgv,
  };
}

export async function buildValorizacionCorrectivosTemplate(moneda: Moneda): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Actio Cloud';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Correctivos', {
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  sheet.columns = [
    { key: 'item', width: 8 },
    { key: 'descripcion', width: 48 },
    { key: 'placa', width: 14 },
    { key: 'cantidad', width: 12 },
    { key: 'costoPen', width: 16 },
    { key: 'costoUsd', width: 16 },
    { key: 'precioCliente', width: 22 },
    { key: 'observacion', width: 32 },
  ];

  // Fila 1: parámetros de cálculo (TC y Factor Cliente)
  sheet.mergeCells('A1:C1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = `PLANTILLA DE CORRECTIVOS (${moneda}) — ACTIO CLOUD`;
  titleCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF14532D' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  const tcLabel = sheet.getCell('D1');
  tcLabel.value = 'TIPO DE CAMBIO';
  tcLabel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF334155' } };
  tcLabel.alignment = { vertical: 'middle', horizontal: 'right' };

  const tcValue = sheet.getCell('E1');
  tcValue.value = DEFAULT_TIPO_CAMBIO;
  tcValue.numFmt = '0.000';
  tcValue.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  tcValue.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
  tcValue.border = {
    top: { style: 'thin', color: { argb: 'FF94A3B8' } },
    bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
    left: { style: 'thin', color: { argb: 'FF94A3B8' } },
    right: { style: 'thin', color: { argb: 'FF94A3B8' } },
  };
  tcValue.alignment = { vertical: 'middle', horizontal: 'right' };

  const mkLabel = sheet.getCell('F1');
  mkLabel.value = 'FACTOR CLIENTE';
  mkLabel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF334155' } };
  mkLabel.alignment = { vertical: 'middle', horizontal: 'right' };

  const mkValue = sheet.getCell('G1');
  mkValue.value = DEFAULT_MARKUP_FACTOR;
  mkValue.numFmt = '0%';
  mkValue.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  mkValue.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
  mkValue.border = {
    top: { style: 'thin', color: { argb: 'FF94A3B8' } },
    bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
    left: { style: 'thin', color: { argb: 'FF94A3B8' } },
    right: { style: 'thin', color: { argb: 'FF94A3B8' } },
  };
  mkValue.alignment = { vertical: 'middle', horizontal: 'right' };

  const hintCell = sheet.getCell('H1');
  hintCell.value = 'Edite las celdas amarillas (TC y %)';
  hintCell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };
  hintCell.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(1).height = 24;

  // Fila 2: encabezados de tabla
  const headers = [
    'ITEM',
    'DESCRIPCIÓN',
    'PLACA',
    'CANTIDAD',
    'COSTO PEN',
    'COSTO USD',
    `PRECIO CLIENTE (${moneda})`,
    'OBSERVACIÓN',
  ];
  const headerRow = sheet.getRow(2);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF86EFAC' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF166534' } },
      bottom: { style: 'medium', color: { argb: 'FF166534' } },
      left: { style: 'thin', color: { argb: 'FF166534' } },
      right: { style: 'thin', color: { argb: 'FF166534' } },
    };
  });

  // Fila 3: subtítulo de sección (ejemplo)
  const sectionRow = sheet.getRow(3);
  sectionRow.getCell(2).value = 'CORRECTIVOS';
  sectionRow.height = 20;
  for (let c = 1; c <= 8; c += 1) {
    const cell = sectionRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF14532D' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  }

  const examples: Array<{ desc: string; costoPen: number; obs: string }> = [
    {
      desc: 'REEMPLAZO DE LOS 2 DISCOS DE FRENO DELANTEROS',
      costoPen: 1250,
      obs: 'Fila de ejemplo — edite o elimine',
    },
    {
      desc: 'REEMPLAZO DE LAS 4 PASTILLAS DELANTERAS',
      costoPen: 205,
      obs: '',
    },
    {
      desc: 'REEMPLAZO DE 1 EXTINTOR',
      costoPen: 120,
      obs: '',
    },
  ];

  const totalDataRows = 22;
  const penFmt = '"S/." #,##0.00';
  const usdFmt = '"$" #,##0.00';
  const clientFmt = moneda === 'USD' ? usdFmt : penFmt;

  for (let i = 0; i < totalDataRows; i += 1) {
    const r = 4 + i;
    const row = sheet.getRow(r);
    const ex = examples[i];

    row.getCell(1).value = i + 1;
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBBF7D0' } };
    row.getCell(1).font = { name: 'Calibri', size: 10, bold: true };

    if (ex) {
      row.getCell(2).value = ex.desc;
      row.getCell(4).value = 1;
      row.getCell(5).value = ex.costoPen;
      row.getCell(8).value = ex.obs;
    }

    const costoPenDec = ex ? new Decimal(ex.costoPen) : undefined;
    const costoUsdExact = costoPenDec ? costoPenDec.div(DEFAULT_TIPO_CAMBIO) : undefined;
    const costoUsdResult = costoUsdExact ? toMoneyDecimalNumber(costoUsdExact) : undefined;
    const precioClienteResult = costoPenDec
      ? toMoneyDecimalNumber(
          (moneda === 'USD' ? (costoUsdExact ?? new Decimal(0)) : costoPenDec).mul(
            DEFAULT_MARKUP_FACTOR,
          ),
        )
      : undefined;

    row.getCell(6).value = {
      formula: `IF(E${r}="","",E${r}/$E$1)`,
      ...(costoUsdResult !== undefined ? { result: costoUsdResult } : {}),
    };

    row.getCell(7).value = {
      formula:
        moneda === 'USD'
          ? `IF(F${r}="","",ROUND(F${r}*$G$1,2))`
          : `IF(E${r}="","",ROUND(E${r}*$G$1,2))`,
      ...(precioClienteResult !== undefined ? { result: precioClienteResult } : {}),
    };

    row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(4).numFmt = '#,##0.##';
    row.getCell(5).numFmt = penFmt;
    row.getCell(6).numFmt = usdFmt;
    row.getCell(7).numFmt = clientFmt;
    row.getCell(7).font = { name: 'Calibri', size: 10, bold: true };

    for (let c = 1; c <= 8; c += 1) {
      const cell = row.getCell(c);
      if (c !== 1 && c !== 7) {
        cell.font = { name: 'Calibri', size: 10 };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    }
  }

  // Fila de total
  const totalRowNum = 4 + totalDataRows;
  const totalRow = sheet.getRow(totalRowNum);
  totalRow.getCell(6).value = 'TOTAL (SIN IGV)';
  totalRow.getCell(6).font = { name: 'Calibri', size: 10, bold: true };
  totalRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };

  const exampleTotal = toMoneyDecimalNumber(
    examples.reduce((acc, ex) => {
      const base =
        moneda === 'USD'
          ? new Decimal(ex.costoPen).div(DEFAULT_TIPO_CAMBIO)
          : new Decimal(ex.costoPen);
      const lineTotal = base.mul(DEFAULT_MARKUP_FACTOR).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      return acc.plus(lineTotal);
    }, new Decimal(0)),
  );
  totalRow.getCell(7).value = {
    formula: `SUM(G4:G${totalRowNum - 1})`,
    result: exampleTotal,
  };
  totalRow.getCell(7).numFmt = clientFmt;
  totalRow.getCell(7).font = { name: 'Calibri', size: 11, bold: true };
  totalRow.getCell(7).border = {
    top: { style: 'medium', color: { argb: 'FF0F172A' } },
    bottom: { style: 'double', color: { argb: 'FF0F172A' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
