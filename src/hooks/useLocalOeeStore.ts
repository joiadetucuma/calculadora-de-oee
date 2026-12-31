import { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  HourlyEntry,
  ProductionLine,
  ShiftCode,
  ShiftConfig,
  ShiftRecord,
  SkuItem,
} from '../types/oee';
import { createInitialAppState, DEFAULT_SHIFT_CONFIGS } from '../data/defaultData';
import { createEmptyShiftRecord, generateShiftSlots } from '../utils/oeeCalculations';

const LEGACY_TEST_STORAGE_KEY = 'oee_pulse_local_data_v1';
const STORAGE_KEY = 'calculadora_oee_local_data_v2';

function migrateLegacyClockSlots(
  records: Record<string, ShiftRecord>,
  shiftConfigs: Record<ShiftCode, ShiftConfig>
): Record<string, ShiftRecord> {
  const migrated: Record<string, ShiftRecord> = {};
  for (const [key, rec] of Object.entries(records)) {
    const cfg = shiftConfigs[rec.shiftCode];
    if (!cfg || !Array.isArray(rec.entries) || rec.entries.length === 0) {
      migrated[key] = rec;
      continue;
    }

    const expectedSlots = generateShiftSlots(cfg);
    const firstExpected = expectedSlots[0];
    const firstActual = rec.entries[0];

    // Detect legacy non-clock-aligned slots (e.g. 06:30 -> 07:30 instead of 06:30 -> 07:00)
    const needsSlotMigration =
      firstExpected &&
      firstActual &&
      firstActual.start === firstExpected.start &&
      firstActual.end !== firstExpected.end;

    if (!needsSlotMigration) {
      migrated[key] = rec;
      continue;
    }

    const newEntries: HourlyEntry[] = expectedSlots.map((slot, idx) => {
      const prev = rec.entries[idx];
      if (!prev) {
        return {
          slotIndex: slot.index,
          label: slot.label,
          start: slot.start,
          end: slot.end,
          durationMinutes: slot.durationMinutes,
          lotChanged: false,
          lotNumber: '',
          orderChanged: false,
          orderNumber: '',
          reducedSpeed: false,
          reducedSpeedReason: '',
          producedBoxes: null,
          scrapBoxes: 0,
          impactNote: '',
          stops: [],
          isUnscheduled: false,
          unscheduledReason: '',
        };
      }
      return {
        ...prev,
        slotIndex: slot.index,
        label: slot.label,
        start: slot.start,
        end: slot.end,
        durationMinutes: slot.durationMinutes,
      };
    });

    migrated[key] = {
      ...rec,
      entries: newEntries,
    };
  }
  return migrated;
}

function loadInitialState(): AppState {
  try {
    // Clear legacy test data key from pre-release testing
    if (localStorage.getItem(LEGACY_TEST_STORAGE_KEY) !== null) {
      localStorage.removeItem(LEGACY_TEST_STORAGE_KEY);
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialAppState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const fallback = createInitialAppState();
    const shiftConfigs = parsed.shiftConfigs || fallback.shiftConfigs;
    const rawRecords = parsed.records || {};
    return {
      lines: Array.isArray(parsed.lines) ? parsed.lines : [],
      skus: Array.isArray(parsed.skus) ? parsed.skus : [],
      shiftConfigs,
      downtimeCategories:
        parsed.downtimeCategories && parsed.downtimeCategories.length > 0
          ? parsed.downtimeCategories
          : fallback.downtimeCategories,
      records: migrateLegacyClockSlots(rawRecords, shiftConfigs),
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return createInitialAppState();
  }
}

export function useLocalOeeStore() {
  const [state, setState] = useState<AppState>(() => loadInitialState());

  // Persist locally to device on every state change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues silently
    }
  }, [state]);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const getOrCreateRecord = useCallback(
    (date: string, lineId: string, shiftCode: ShiftCode): ShiftRecord => {
      const key = `${date}_${lineId}_${shiftCode}`;
      const existing = state.records[key];
      if (existing) return existing;

      const lineSkus = state.skus.filter((s) => s.lineId === lineId);
      const defaultSku = lineSkus[0];
      return createEmptyShiftRecord(date, lineId, state.shiftConfigs[shiftCode], defaultSku);
    },
    [state.records, state.skus, state.shiftConfigs]
  );

  const upsertRecord = useCallback((record: ShiftRecord) => {
    setState((prev) => ({
      ...prev,
      records: {
        ...prev.records,
        [record.id]: {
          ...record,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  }, []);

  const updateShiftFields = useCallback(
    (
      date: string,
      lineId: string,
      shiftCode: ShiftCode,
      patch: Partial<
        Pick<
          ShiftRecord,
          | 'skuId'
          | 'skuCode'
          | 'skuName'
          | 'lotNumber'
          | 'orderNumber'
          | 'tmax'
          | 'pun'
          | 'metaOee'
          | 'operatorName'
          | 'isShiftUnscheduled'
          | 'shiftUnscheduledReason'
        >
      >
    ) => {
      setState((prev) => {
        const key = `${date}_${lineId}_${shiftCode}`;
        const existing =
          prev.records[key] ||
          createEmptyShiftRecord(
            date,
            lineId,
            prev.shiftConfigs[shiftCode],
            prev.skus.find((s) => s.lineId === lineId)
          );

        return {
          ...prev,
          records: {
            ...prev.records,
            [key]: {
              ...existing,
              ...patch,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    []
  );

  const updateHourlyEntry = useCallback(
    (
      date: string,
      lineId: string,
      shiftCode: ShiftCode,
      slotIndex: number,
      updater: (entry: HourlyEntry) => HourlyEntry
    ) => {
      setState((prev) => {
        const key = `${date}_${lineId}_${shiftCode}`;
        const existing =
          prev.records[key] ||
          createEmptyShiftRecord(
            date,
            lineId,
            prev.shiftConfigs[shiftCode],
            prev.skus.find((s) => s.lineId === lineId)
          );

        const nextEntries = existing.entries.map((entry) =>
          entry.slotIndex === slotIndex ? updater(entry) : entry
        );

        return {
          ...prev,
          records: {
            ...prev.records,
            [key]: {
              ...existing,
              entries: nextEntries,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    []
  );

  const deleteRecord = useCallback((recordId: string) => {
    setState((prev) => {
      const next = { ...prev.records };
      delete next[recordId];
      return { ...prev, records: next };
    });
  }, []);

  // Lines CRUD
  const addLine = useCallback((line: Omit<ProductionLine, 'id'>): ProductionLine => {
    const newLine: ProductionLine = {
      ...line,
      id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      lines: [...prev.lines, newLine],
    }));
    return newLine;
  }, []);

  const updateLine = useCallback((id: string, patch: Partial<Omit<ProductionLine, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  }, []);

  const deleteLine = useCallback((id: string) => {
    setState((prev) => {
      return {
        ...prev,
        lines: prev.lines.filter((l) => l.id !== id),
        skus: prev.skus.filter((s) => s.lineId !== id),
      };
    });
  }, []);

  // SKUs CRUD (strictly tied to lineId)
  const addSku = useCallback((sku: Omit<SkuItem, 'id'>): SkuItem => {
    const newSku: SkuItem = {
      ...sku,
      id: `sku-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      skus: [...prev.skus, newSku],
    }));
    return newSku;
  }, []);

  const updateSku = useCallback((id: string, patch: Partial<Omit<SkuItem, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      skus: prev.skus.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  }, []);

  const deleteSku = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      skus: prev.skus.filter((s) => s.id !== id),
    }));
  }, []);

  // Shift configuration updates
  const updateShiftConfigs = useCallback((nextConfigs: Record<ShiftCode, ShiftConfig>) => {
    setState((prev) => {
      // Regenerate slots only for records that have zero logged hours or update durations cleanly
      const updatedRecords: Record<string, ShiftRecord> = { ...prev.records };
      for (const [key, rec] of Object.entries(updatedRecords)) {
        const cfg = nextConfigs[rec.shiftCode];
        if (!cfg) continue;
        const newSlots = generateShiftSlots(cfg);
        const hasAnyData = rec.entries.some(
          (e) => e.producedBoxes !== null || e.isUnscheduled || e.stops.length > 0
        );
        if (!hasAnyData) {
          updatedRecords[key] = {
            ...rec,
            entries: newSlots.map((slot) => ({
              slotIndex: slot.index,
              label: slot.label,
              start: slot.start,
              end: slot.end,
              durationMinutes: slot.durationMinutes,
              producedBoxes: null,
              scrapBoxes: 0,
              impactNote: '',
              stops: [],
              isUnscheduled: false,
              unscheduledReason: '',
            })),
          };
        }
      }
      return {
        ...prev,
        shiftConfigs: nextConfigs,
        records: updatedRecords,
      };
    });
  }, []);

  const resetShiftConfigs = useCallback(() => {
    updateShiftConfigs(DEFAULT_SHIFT_CONFIGS);
  }, [updateShiftConfigs]);

  const addDowntimeCategory = useCallback((category: string) => {
    const clean = category.trim();
    if (!clean) return;
    setState((prev) => {
      if (prev.downtimeCategories.includes(clean)) return prev;
      return {
        ...prev,
        downtimeCategories: [...prev.downtimeCategories, clean],
      };
    });
  }, []);

  const removeDowntimeCategory = useCallback((category: string) => {
    setState((prev) => {
      if (prev.downtimeCategories.length <= 1) return prev;
      return {
        ...prev,
        downtimeCategories: prev.downtimeCategories.filter((c) => c !== category),
      };
    });
  }, []);

  const importStateJson = useCallback((jsonText: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<AppState>;
      if (!Array.isArray(parsed.lines) || !Array.isArray(parsed.skus) || !parsed.records) {
        return { ok: false, error: 'Arquivo inválido. Estrutura de dados OEE não reconhecida.' };
      }
      setState((prev) => ({
        ...prev,
        lines: parsed.lines!,
        skus: parsed.skus!,
        shiftConfigs: parsed.shiftConfigs || prev.shiftConfigs,
        downtimeCategories: parsed.downtimeCategories || prev.downtimeCategories,
        records: parsed.records!,
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Não foi possível ler o arquivo JSON selecionado.' };
    }
  }, []);

  const mergeImportedData = useCallback(
    (payload: {
      lines: ProductionLine[];
      skus: SkuItem[];
      records: Record<string, ShiftRecord>;
    }) => {
      setState((prev) => {
        const mergedLines = [...prev.lines];
        for (const l of payload.lines) {
          if (!mergedLines.some((ex) => ex.id === l.id || ex.code.toLowerCase() === l.code.toLowerCase())) {
            mergedLines.push(l);
          }
        }

        const mergedSkus = [...prev.skus];
        for (const s of payload.skus) {
          if (
            !mergedSkus.some(
              (ex) =>
                ex.id === s.id ||
                (ex.lineId === s.lineId && ex.code.toLowerCase() === s.code.toLowerCase())
            )
          ) {
            mergedSkus.push(s);
          }
        }

        return {
          ...prev,
          lines: mergedLines,
          skus: mergedSkus,
          records: {
            ...prev.records,
            ...payload.records,
          },
        };
      });
    },
    []
  );

  return {
    state,
    toggleTheme,
    getOrCreateRecord,
    upsertRecord,
    updateShiftFields,
    updateHourlyEntry,
    deleteRecord,
    addLine,
    updateLine,
    deleteLine,
    addSku,
    updateSku,
    deleteSku,
    updateShiftConfigs,
    resetShiftConfigs,
    addDowntimeCategory,
    removeDowntimeCategory,
    importStateJson,
    mergeImportedData,
  };
}
