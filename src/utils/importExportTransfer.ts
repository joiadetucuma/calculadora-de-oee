import * as XLSX from 'xlsx';
import {
  AppState,
  DowntimeStop,
  HourlyEntry,
  ProductionLine,
  ShiftCode,
  ShiftConfig,
  ShiftRecord,
  SkuItem,
} from '../types/oee';
import { formatDateBR } from './oeeCalculations';

export interface SharePackage {
  format: 'oee-pulse-transfer-v1';
  exportedAt: string;
  lines: ProductionLine[];
  skus: SkuItem[];
  records: Record<string, ShiftRecord>;
}

export interface ParsedImportResult {
  ok: boolean;
  error?: string;
  lines: ProductionLine[];
  skus: SkuItem[];
  records: Record<string, ShiftRecord>;
  importedShiftsCount: number;
  importedDescriptions: string[];
  firstTarget?: { date: string; lineId: string; shiftCode: ShiftCode };
}

export function buildShiftSharePackage(
  recordsToShare: ShiftRecord[],
  allLines: ProductionLine[],
  allSkus: SkuItem[]
): SharePackage {
  const lineIds = new Set(recordsToShare.map((r) => r.lineId));
  const lines = allLines.filter((l) => lineIds.has(l.id));
  const skus = allSkus.filter((s) => lineIds.has(s.lineId));
  const records: Record<string, ShiftRecord> = {};
  for (const rec of recordsToShare) {
    records[rec.id] = rec;
  }

  return {
    format: 'oee-pulse-transfer-v1',
    exportedAt: new Date().toISOString(),
    lines,
    skus,
    records,
  };
}

export function downloadSharePackage(pkg: SharePackage, fileName: string) {
  const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function parseDateBRtoISO(val: string): string {
  const clean = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const match = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function normalizeShiftCode(val: string): ShiftCode {
  const upper = String(val || '').trim().toUpperCase();
  if (upper === '3T' || upper === '1T' || upper === '2T') return upper;
  return '1T';
}

export function parseJsonImport(
  text: string,
  currentLines: ProductionLine[]
): ParsedImportResult {
  try {
    const parsed = JSON.parse(text) as Partial<SharePackage & AppState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.records) {
      return {
        ok: false,
        error: 'Arquivo JSON inválido. Nenhum apontamento de turno encontrado.',
        lines: [],
        skus: [],
        records: {},
        importedShiftsCount: 0,
        importedDescriptions: [],
      };
    }

    const incomingLines = Array.isArray(parsed.lines) ? parsed.lines : [];
    const incomingSkus = Array.isArray(parsed.skus) ? parsed.skus : [];
    const incomingRecords = parsed.records;

    // Remap line IDs if the same line code already exists locally (e.g. L119 -> local L119 id)
    const lineIdRemap = new Map<string, string>();
    const newLinesToAdd: ProductionLine[] = [];

    for (const line of incomingLines) {
      const existingByCode = currentLines.find(
        (cl) => cl.code.toLowerCase() === line.code.toLowerCase()
      );
      if (existingByCode) {
        lineIdRemap.set(line.id, existingByCode.id);
      } else {
        lineIdRemap.set(line.id, line.id);
        newLinesToAdd.push(line);
      }
    }

    const remappedSkus: SkuItem[] = incomingSkus.map((sku) => ({
      ...sku,
      lineId: lineIdRemap.get(sku.lineId) || sku.lineId,
    }));

    const remappedRecords: Record<string, ShiftRecord> = {};
    const descriptions: string[] = [];
    let firstTarget: { date: string; lineId: string; shiftCode: ShiftCode } | undefined;

    for (const rec of Object.values(incomingRecords)) {
      if (!rec || !rec.date || !rec.shiftCode) continue;
      const mappedLineId = lineIdRemap.get(rec.lineId) || rec.lineId;
      const newId = `${rec.date}_${mappedLineId}_${rec.shiftCode}`;
      const fixedRec: ShiftRecord = {
        ...rec,
        id: newId,
        lineId: mappedLineId,
        updatedAt: new Date().toISOString(),
      };
      remappedRecords[newId] = fixedRec;

      const lineCode =
        currentLines.find((l) => l.id === mappedLineId)?.code ||
        incomingLines.find((l) => l.id === rec.lineId)?.code ||
        mappedLineId;
      descriptions.push(`${lineCode} · ${rec.shiftCode} · ${formatDateBR(rec.date)}`);

      if (!firstTarget) {
        firstTarget = {
          date: rec.date,
          lineId: mappedLineId,
          shiftCode: rec.shiftCode,
        };
      }
    }

    const count = Object.keys(remappedRecords).length;
    if (count === 0) {
      return {
        ok: false,
        error: 'O arquivo não contém registros de turno válidos para importar.',
        lines: [],
        skus: [],
        records: {},
        importedShiftsCount: 0,
        importedDescriptions: [],
      };
    }

    return {
      ok: true,
      lines: newLinesToAdd,
      skus: remappedSkus,
      records: remappedRecords,
      importedShiftsCount: count,
      importedDescriptions: descriptions,
      firstTarget,
    };
  } catch {
    return {
      ok: false,
      error: 'Não foi possível ler o arquivo JSON selecionado.',
      lines: [],
      skus: [],
      records: {},
      importedShiftsCount: 0,
      importedDescriptions: [],
    };
  }
}

export function parseExcelImport(
  buffer: ArrayBuffer,
  currentLines: ProductionLine[],
  currentSkus: SkuItem[],
  _shiftConfigs: Record<ShiftCode, ShiftConfig>
): ParsedImportResult {
  try {
    const wb = XLSX.read(buffer, { type: 'array' });
    const hourlySheet = wb.Sheets['Hora a Hora'];
    if (!hourlySheet) {
      return {
        ok: false,
        error: 'Planilha inválida. A aba "Hora a Hora" exportada pela Calculadora de OEE não foi encontrada.',
        lines: [],
        skus: [],
        records: {},
        importedShiftsCount: 0,
        importedDescriptions: [],
      };
    }

    const hourlyRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(hourlySheet);
    if (hourlyRows.length === 0) {
      return {
        ok: false,
        error: 'A aba "Hora a Hora" está vazia.',
        lines: [],
        skus: [],
        records: {},
        importedShiftsCount: 0,
        importedDescriptions: [],
      };
    }

    // Parse Stops sheet if present
    const stopsSheet = wb.Sheets['Paradas'];
    const stopsByKey = new Map<string, DowntimeStop[]>();
    if (stopsSheet) {
      const stopRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(stopsSheet);
      stopRows.forEach((row, idx) => {
        const motivo = String(row['Motivo'] || '').trim();
        const mins = Number(row['Duração (min)'] || 0);
        if (!motivo || mins <= 0) return;
        const dateISO = parseDateBRtoISO(String(row['Data'] || ''));
        const lineCode = String(row['Linha'] || '').trim().toUpperCase();
        const shiftCode = normalizeShiftCode(String(row['Turno'] || '1T'));
        const slotLabel = String(row['Faixa Horária'] || '').trim();
        const key = `${dateISO}|${lineCode}|${shiftCode}|${slotLabel}`;
        const list = stopsByKey.get(key) || [];
        list.push({
          id: `imp-stop-${Date.now()}-${idx}`,
          category: motivo,
          minutes: mins,
          impactDescription: String(row['Descrição'] || '') === '—' ? '' : String(row['Descrição'] || ''),
        });
        stopsByKey.set(key, list);
      });
    }

    // Group hourly rows by (dateISO, lineCode, shiftCode)
    const grouped = new Map<string, Record<string, unknown>[]>();
    for (const row of hourlyRows) {
      const dateISO = parseDateBRtoISO(String(row['Data'] || ''));
      const lineCode = String(row['Linha'] || 'L100').trim().toUpperCase();
      const shiftCode = normalizeShiftCode(String(row['Turno'] || '1T'));
      const groupKey = `${dateISO}|${lineCode}|${shiftCode}`;
      const list = grouped.get(groupKey) || [];
      list.push(row);
      grouped.set(groupKey, list);
    }

    const newLines: ProductionLine[] = [];
    const newSkus: SkuItem[] = [];
    const importedRecords: Record<string, ShiftRecord> = {};
    const descriptions: string[] = [];
    let firstTarget: { date: string; lineId: string; shiftCode: ShiftCode } | undefined;

    for (const [groupKey, rows] of grouped.entries()) {
      const [dateISO, lineCode, shiftCodeStr] = groupKey.split('|');
      const shiftCode = normalizeShiftCode(shiftCodeStr);

      let line =
        currentLines.find((l) => l.code.toUpperCase() === lineCode) ||
        newLines.find((l) => l.code.toUpperCase() === lineCode);

      if (!line) {
        line = {
          id: `line-imp-${lineCode.toLowerCase()}-${Date.now()}`,
          code: lineCode,
          name: `Linha ${lineCode}`,
        };
        newLines.push(line);
      }

      const firstRow = rows[0];
      const primarySkuCode = String(firstRow['SKU'] || '').trim();
      const primaryTmax = Number(firstRow['Tmax (un/min)']) || 100;
      const primaryPun = Number(firstRow['PUN (un/cx)']) || 12;
      const primaryMeta = Number(firstRow['Meta OEE (%)']) || 85;
      const primaryLot = String(firstRow['Lote'] || '') === '—' ? '' : String(firstRow['Lote'] || '');
      const primaryOrder = String(firstRow['Ordem'] || '') === '—' ? '' : String(firstRow['Ordem'] || '');

      let matchedSku =
        currentSkus.find(
          (s) => s.lineId === line!.id && s.code.toUpperCase() === primarySkuCode.toUpperCase()
        ) ||
        newSkus.find(
          (s) => s.lineId === line!.id && s.code.toUpperCase() === primarySkuCode.toUpperCase()
        );

      if (!matchedSku && primarySkuCode) {
        matchedSku = {
          id: `sku-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          lineId: line.id,
          code: primarySkuCode,
          name: primarySkuCode,
          tmax: primaryTmax,
          pun: primaryPun,
          defaultMetaOee: primaryMeta,
        };
        newSkus.push(matchedSku);
      }

      const entries: HourlyEntry[] = rows.map((row, idx) => {
        const label = String(row['Faixa Horária'] || `Hora ${idx + 1}`).trim();
        const parts = label.split(/[–-]/).map((p) => p.trim());
        const start = parts[0] || '00:00';
        const end = parts[1] || '01:00';
        const durationMinutes = Number(row['Duração (min)']) || 60;
        const rawBoxes = row['Caixas Produzidas'];
        const isUnscheduled = String(rawBoxes || '').toLowerCase().includes('desprog');
        const producedBoxes =
          isUnscheduled || rawBoxes === '' || rawBoxes === undefined || rawBoxes === null
            ? null
            : Number(rawBoxes);

        const stopKey = `${dateISO}|${lineCode}|${shiftCode}|${label}`;
        const stops = stopsByKey.get(stopKey) || [];
        const lotChanged = String(row['Trocou Lote?'] || '').toLowerCase() === 'sim';
        const orderChanged = String(row['Trocou Ordem?'] || '').toLowerCase() === 'sim';
        const reducedSpeed = String(row['Velocidade Reduzida?'] || '').toLowerCase() === 'sim';

        return {
          slotIndex: idx,
          label,
          start,
          end,
          durationMinutes,
          lotChanged,
          lotNumber: lotChanged ? String(row['Lote'] || '') : '',
          orderChanged,
          orderNumber: orderChanged ? String(row['Ordem'] || '') : '',
          reducedSpeed,
          reducedSpeedReason: String(row['Motivo Vel. Reduzida'] || ''),
          producedBoxes:
            producedBoxes !== null && !Number.isNaN(producedBoxes) ? producedBoxes : null,
          scrapBoxes: 0,
          impactNote: String(row['Impacto / Observação'] || ''),
          stops,
          isUnscheduled,
          unscheduledReason: String(row['Justificativa Desprogramação'] || ''),
        };
      });

      const allUnscheduled = entries.length > 0 && entries.every((e) => e.isUnscheduled);
      const recId = `${dateISO}_${line.id}_${shiftCode}`;

      importedRecords[recId] = {
        id: recId,
        date: dateISO,
        lineId: line.id,
        shiftCode,
        skuId: matchedSku?.id || '',
        skuCode: matchedSku?.code || primarySkuCode,
        skuName: matchedSku?.name || primarySkuCode,
        lotNumber: primaryLot,
        orderNumber: primaryOrder,
        tmax: primaryTmax,
        pun: primaryPun,
        metaOee: primaryMeta,
        isShiftUnscheduled: allUnscheduled,
        shiftUnscheduledReason: allUnscheduled ? entries[0]?.unscheduledReason || '' : '',
        entries,
        updatedAt: new Date().toISOString(),
      };

      descriptions.push(`${line.code} · ${shiftCode} · ${formatDateBR(dateISO)}`);
      if (!firstTarget) {
        firstTarget = { date: dateISO, lineId: line.id, shiftCode };
      }
    }

    return {
      ok: true,
      lines: newLines,
      skus: newSkus,
      records: importedRecords,
      importedShiftsCount: Object.keys(importedRecords).length,
      importedDescriptions: descriptions,
      firstTarget,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro ao ler o arquivo Excel (.xlsx). Verifique se foi exportado pela Calculadora de OEE.',
      lines: [],
      skus: [],
      records: {},
      importedShiftsCount: 0,
      importedDescriptions: [],
    };
  }
}
