import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  buildValorizacionCorrectivosTemplate,
  parseValorizacionExcelBuffer,
  validateSafeXlsxBuffer,
} from './valorizaciones-excel.js';

describe('valorizaciones-excel', () => {
  it('genera y parsea la plantilla oficial en USD correctamente', async () => {
    const buffer = await buildValorizacionCorrectivosTemplate('USD');
    const parsed = await parseValorizacionExcelBuffer(buffer, 'USD');

    expect(parsed.errores).toEqual([]);
    expect(parsed.hojaUsada).toBe('Correctivos');
    expect(parsed.tipoCambio).toBe(3.25);
    expect(parsed.markupPorcentaje).toBe(125);
    expect(parsed.items).toHaveLength(3);
    expect(parsed.items[0]?.descripcion).toBe('REEMPLAZO DE LOS 2 DISCOS DE FRENO DELANTEROS');
    expect(parsed.items[0]?.precioUnit).toBe(480.77);
    expect(parsed.items[1]?.precioUnit).toBe(78.85);
    expect(parsed.items[2]?.precioUnit).toBe(46.15);
    expect(parsed.totalEstimadoSinIgv).toBe(605.77);
  });

  it('genera y parsea la plantilla oficial en PEN correctamente', async () => {
    const buffer = await buildValorizacionCorrectivosTemplate('PEN');
    const parsed = await parseValorizacionExcelBuffer(buffer, 'PEN');

    expect(parsed.errores).toEqual([]);
    expect(parsed.items).toHaveLength(3);
    expect(parsed.items[0]?.precioUnit).toBe(1562.5);
    expect(parsed.items[1]?.precioUnit).toBe(256.25);
    expect(parsed.items[2]?.precioUnit).toBe(150);
    expect(parsed.totalEstimadoSinIgv).toBe(1968.75);
  });

  it('soporta el formato original del cuadro de correctivos ACTIO (TC en F1 y 125% en G1)', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Valorización final');

    ws.getCell('F1').value = 3.25;
    ws.getCell('G1').value = 1.25;

    ws.getRow(2).values = [
      null,
      'ITEM',
      'DESCRIPCIÓN DE CORRECTIVO',
      'OBSERVACIÓN',
      'COSTO PEN',
      'COSTO USD',
      'PRECIO CLIENTE',
    ];
    ws.getRow(3).values = [null, null, 'CORRECTIVOS'];
    ws.getRow(4).values = [null, 1, 'REEMPLAZO DE LOS 2 DISCOS DE FRENO DELANTEROS', '', 1250];
    ws.getRow(5).values = [null, 2, 'REEMPLAZO DE LAS 4 PASTILLAS DELANTERAS', '', 205];
    ws.getRow(6).values = [null, 3, 'REEMPLAZO DE LLANTA DE REPUESTO', '', 750];
    ws.getRow(7).values = [null, 4, 'REPARACIÓN DE MOLDURA LATERAL DE PUERTA', '', 50];
    ws.getRow(8).values = [null, 5, 'CORRECIÓN DE RAYONES', '', 1150];
    ws.getRow(9).values = [null, 6, 'REEMPLAZO DE 1 BOTIQUIN', '', 40];
    ws.getRow(10).values = [null, 7, 'REEMPLAZO DE 1 PIRATA', '', 45];
    ws.getRow(11).values = [null, 8, 'REEMPLAZO DE 1 EXTINTOR', '', 120];
    ws.getRow(12).values = [null, 9, ''];
    ws.getRow(13).values = [null, 13, 'REPOSICIÓNES'];
    ws.getRow(14).values = [null, null, null, null, null, null, 1388.46];

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const parsed = await parseValorizacionExcelBuffer(buf, 'USD');

    expect(parsed.errores).toEqual([]);
    expect(parsed.tipoCambio).toBe(3.25);
    expect(parsed.markupPorcentaje).toBe(125);
    expect(parsed.items).toHaveLength(8);
    expect(parsed.items[0]?.precioUnit).toBe(480.77);
    expect(parsed.items[7]?.precioUnit).toBe(46.15);
    expect(parsed.totalEstimadoSinIgv).toBe(1388.46);
    expect(parsed.filasOmitidas).toBeGreaterThanOrEqual(3);
  });

  it('reporta errores claros cuando faltan parámetros de conversión o hay montos negativos', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Hoja1');
    ws.getRow(1).values = ['DESCRIPCIÓN', 'CANTIDAD', 'COSTO PEN'];
    ws.getRow(2).values = ['CAMBIO DE FILTRO', 1, 100];
    ws.getRow(3).values = ['LAVADO', 1, -20];

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const parsed = await parseValorizacionExcelBuffer(buf, 'USD');

    expect(parsed.items).toHaveLength(0);
    expect(parsed.errores).toHaveLength(2);
    expect(parsed.errores[0]?.mensaje).toContain('Tipo de Cambio');
    expect(parsed.errores[1]?.mensaje).toContain('negativos');
  });

  it('rechaza archivos que no tienen estructura ZIP/.xlsx válida', async () => {
    const fakeBuffer = Buffer.from('not-a-zip-excel-file-at-all', 'utf8');
    const check = validateSafeXlsxBuffer(fakeBuffer);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.code).toBe('INVALID_EXCEL_FILE');
    }

    const parsed = await parseValorizacionExcelBuffer(fakeBuffer, 'USD');
    expect(parsed.items).toHaveLength(0);
    expect(parsed.errores).toHaveLength(1);
  });

  it('procesa hojas dispersas con fila lejana sin bloquear el Event Loop', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Dispersa');
    ws.getRow(1).values = ['DESCRIPCIÓN', 'CANTIDAD', 'PRECIO CLIENTE'];
    ws.getRow(2).values = ['CAMBIO DE BATERÍA', 1, 350];
    // Fila aislada en un índice muy alto simulando formato disperso en Excel
    ws.getRow(500_000).getCell(1).value = 'MANTENIMIENTO DE ALTERNADOR';
    ws.getRow(500_000).getCell(2).value = 1;
    ws.getRow(500_000).getCell(3).value = 250;

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const startedAt = performance.now();
    const parsed = await parseValorizacionExcelBuffer(buf, 'PEN');
    const elapsedMs = performance.now() - startedAt;

    expect(parsed.errores).toEqual([]);
    expect(parsed.items).toHaveLength(2);
    expect(parsed.totalEstimadoSinIgv).toBe(600);
    expect(elapsedMs).toBeLessThan(2000);
  });

  it('usa aritmética decimal exacta (ROUND_HALF_UP) sin deriva IEEE-754 en conversiones y totales', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Decimales');
    ws.getCell('A1').value = 'TIPO DE CAMBIO';
    ws.getCell('B1').value = 3.785;
    ws.getCell('C1').value = 'MARKUP';
    ws.getCell('D1').value = 125;
    ws.getRow(2).values = ['DESCRIPCIÓN', 'CANTIDAD', 'COSTO PEN'];
    ws.getRow(3).values = ['REPUESTO A', 3, 100.1];
    ws.getRow(4).values = ['REPUESTO B', 1, 1.005];

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const parsed = await parseValorizacionExcelBuffer(buf, 'USD');

    expect(parsed.errores).toEqual([]);
    expect(parsed.items).toHaveLength(2);
    // 100.10 / 3.785 * 1.25 = 33.05812417... -> 33.06; 3 * 33.06 = 99.18
    expect(parsed.items[0]?.precioUnit).toBe(33.06);
    expect(parsed.items[0]?.totalLinea).toBe(99.18);
    // 1.005 -> roundMoney(1.005) = 1.01; 1.01 / 3.785 * 1.25 = 0.3335535... -> 0.33
    expect(parsed.items[1]?.costoPen).toBe(1.01);
    expect(parsed.items[1]?.precioUnit).toBe(0.33);
    expect(parsed.totalEstimadoSinIgv).toBe(99.51);
  });
});
