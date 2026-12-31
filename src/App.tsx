import { useMemo, useState } from 'react';
import {
  FileDown,
  Moon,
  MoreVertical,
  Sun,
} from 'lucide-react';
import { ShiftCode, ShiftRecord, SkuItem } from './types/oee';
import { useLocalOeeStore } from './hooks/useLocalOeeStore';
import {
  calcCap100Boxes,
  calcTargetBoxes,
  calculateDayMetrics,
  calculatePareto,
  calculateShiftMetrics,
  getTodayISO,
} from './utils/oeeCalculations';
import { ProductionSetupBar } from './components/ProductionSetupBar';
import { BentoKpiSummary } from './components/BentoKpiSummary';
import { HourlyLogList } from './components/HourlyLogList';
import { CatalogDrawer, DrawerTab } from './components/CatalogDrawer';
import { UnscheduleModal } from './components/UnscheduleModal';
import { RealTimeChartsView } from './components/RealTimeChartsView';
import { HistoryView } from './components/HistoryView';
import { ExportModal } from './components/ExportModal';
import { InitialSetupWizard } from './components/InitialSetupWizard';

type AppView = 'apontamento' | 'graficos' | 'historico';

export default function App() {
  const {
    state,
    toggleTheme,
    getOrCreateRecord,
    updateShiftFields,
    updateHourlyEntry,
    deleteRecord,
    addLine,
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
  } = useLocalOeeStore();

  const [view, setView] = useState<AppView>('apontamento');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());
  const [selectedLineId, setSelectedLineId] = useState<string>(
    () => state.lines[0]?.id || ''
  );
  const [selectedShift, setSelectedShift] = useState<ShiftCode>('1T');

  // Top-left 3-dots Catalog & Config Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('skus');

  // Unschedule modal state (hour or whole shift)
  const [unscheduleTarget, setUnscheduleTarget] = useState<
    | { type: 'shift'; label: string }
    | { type: 'hour'; slotIndex: number; label: string }
    | null
  >(null);

  // Export modal state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportRecordOverride, setExportRecordOverride] = useState<ShiftRecord | null>(null);

  // Ensure selectedLineId stays valid if a line is deleted
  const effectiveLineId = state.lines.some((l) => l.id === selectedLineId)
    ? selectedLineId
    : state.lines[0]?.id || '';

  const activeLine = state.lines.find((l) => l.id === effectiveLineId);

  // Strictly scoped SKUs for the active production line (never cross between lines)
  const skusForLine = useMemo(
    () => state.skus.filter((s) => s.lineId === effectiveLineId),
    [state.skus, effectiveLineId]
  );

  const activeRecord = useMemo(
    () => getOrCreateRecord(selectedDate, effectiveLineId, selectedShift),
    [getOrCreateRecord, selectedDate, effectiveLineId, selectedShift]
  );

  const dayRecords = useMemo(() => {
    const order: ShiftCode[] = ['3T', '1T', '2T'];
    return order.map((sc) => getOrCreateRecord(selectedDate, effectiveLineId, sc));
  }, [getOrCreateRecord, selectedDate, effectiveLineId]);

  const shiftMetrics = useMemo(() => calculateShiftMetrics(activeRecord), [activeRecord]);
  const dayMetrics = useMemo(
    () => calculateDayMetrics(selectedDate, effectiveLineId, state.records),
    [selectedDate, effectiveLineId, state.records]
  );
  const shiftPareto = useMemo(() => calculatePareto([activeRecord]), [activeRecord]);

  const capPerHour = calcCap100Boxes(activeRecord.tmax, activeRecord.pun, 60);
  const targetPerHour = calcTargetBoxes(capPerHour, activeRecord.metaOee);

  const needsInitialSetup = state.lines.length === 0 || state.skus.length === 0;

  const missingSetupFields = useMemo(() => {
    const missing: string[] = [];
    if (!activeLine) missing.push('Linha');
    if (!activeRecord.skuCode?.trim()) missing.push('SKU');
    if (!activeRecord.lotNumber?.trim()) missing.push('Lote');
    if (!activeRecord.orderNumber?.trim()) missing.push('Ordem de Produção');
    if (!(activeRecord.tmax > 0)) missing.push('Tmax');
    if (!(activeRecord.pun > 0)) missing.push('PUN');
    if (!(activeRecord.metaOee >= 1 && activeRecord.metaOee <= 100)) missing.push('Meta OEE');
    return missing;
  }, [activeLine, activeRecord]);

  const setupComplete = missingSetupFields.length === 0;

  const handleSelectSku = (sku: SkuItem) => {
    updateShiftFields(selectedDate, effectiveLineId, selectedShift, {
      skuId: sku.id,
      skuCode: sku.code,
      skuName: sku.name,
      tmax: sku.tmax,
      pun: sku.pun,
      metaOee: sku.defaultMetaOee,
    });
  };

  const handleConfirmUnschedule = (reason: string) => {
    if (!unscheduleTarget) return;
    if (unscheduleTarget.type === 'shift') {
      updateShiftFields(selectedDate, effectiveLineId, selectedShift, {
        isShiftUnscheduled: true,
        shiftUnscheduledReason: reason,
      });
    } else {
      updateHourlyEntry(
        selectedDate,
        effectiveLineId,
        selectedShift,
        unscheduleTarget.slotIndex,
        (entry) => ({
          ...entry,
          isUnscheduled: true,
          unscheduledReason: reason,
        })
      );
    }
    setUnscheduleTarget(null);
  };

  const handleOpenHistoryRecord = (date: string, lineId: string, shiftCode: ShiftCode) => {
    setSelectedDate(date);
    setSelectedLineId(lineId);
    setSelectedShift(shiftCode);
    setView('apontamento');
  };

  // Resolve export target (either active shift or one triggered from History)
  const recordForExport = exportRecordOverride || activeRecord;
  const exportLine = state.lines.find((l) => l.id === recordForExport.lineId);
  const exportDayRecords = useMemo(() => {
    const order: ShiftCode[] = ['3T', '1T', '2T'];
    return order.map((sc) =>
      getOrCreateRecord(recordForExport.date, recordForExport.lineId, sc)
    );
  }, [getOrCreateRecord, recordForExport.date, recordForExport.lineId]);
  const exportDayMetrics = useMemo(
    () => calculateDayMetrics(recordForExport.date, recordForExport.lineId, state.records),
    [recordForExport.date, recordForExport.lineId, state.records]
  );

  const openDrawer = (initialTab: DrawerTab) => {
    setDrawerTab(initialTab);
    setDrawerOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#EFEFEF] dark:bg-[#0D0D0F] text-[#141416] dark:text-[#F5F5F7] transition-colors">
      {/* Top Bar: 3-zone structure with requested Top-Left 3-dots SKU/Settings Menu */}
      <header className="sticky top-0 z-30 bg-[#EFEFEF]/90 dark:bg-[#0D0D0F]/90 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Top-left 3-dots Menu + Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openDrawer('skus')}
              aria-label="Abrir menu de SKUs, linhas e turnos"
              title="SKUs cadastrados, linhas e turnos"
              className="w-10 h-10 rounded-xl bg-white dark:bg-[#19191C] border border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 flex items-center justify-center text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap shrink-0">
              Calculadora de OEE
            </span>
          </div>

          {/* Zone 2: Clean Single-Line Navigation (Desktop only; moves into 3-dots menu on mobile) */}
          {!needsInitialSetup && (
            <nav
              aria-label="Navegação principal"
              className="hidden md:flex items-center gap-8 text-[15px] font-medium"
            >
              {(
                [
                  { id: 'apontamento', label: 'Apontamento' },
                  { id: 'graficos', label: 'Gráficos' },
                  { id: 'historico', label: 'Histórico' },
                ] as const
              ).map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`relative py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-zinc-950 dark:text-white font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span className="absolute left-0 right-0 -bottom-[12px] h-0.5 bg-[#FF4F24] rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Theme Toggle + Primary Export Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={state.theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={state.theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
              className={`${
                needsInitialSetup ? 'flex' : 'hidden md:flex'
              } w-10 h-10 rounded-xl bg-white dark:bg-[#19191C] border border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 items-center justify-center text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer`}
            >
              {state.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {!needsInitialSetup && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setExportRecordOverride(null);
                    setExportOpen(true);
                  }}
                  className="hidden md:flex h-10 px-4 rounded-xl bg-[#FF4F24] hover:bg-[#E54118] text-white text-sm font-semibold items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Exportar</span>
                </button>

                {/* Compact active view indicator on mobile */}
                <span className="md:hidden text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {view === 'apontamento'
                    ? 'Apontamento'
                    : view === 'graficos'
                    ? 'Gráficos'
                    : 'Histórico'}
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {needsInitialSetup ? (
          <InitialSetupWizard
            existingLines={state.lines}
            onCompleteNewLineAndSku={(lineData, skuData) => {
              const createdLine = addLine(lineData);
              const createdSku = addSku({ ...skuData, lineId: createdLine.id });
              setSelectedLineId(createdLine.id);
              updateShiftFields(selectedDate, createdLine.id, selectedShift, {
                skuId: createdSku.id,
                skuCode: createdSku.code,
                skuName: createdSku.name,
                tmax: createdSku.tmax,
                pun: createdSku.pun,
                metaOee: createdSku.defaultMetaOee,
              });
              setView('apontamento');
            }}
            onCompleteFirstSkuForExistingLine={(skuData) => {
              const createdSku = addSku(skuData);
              setSelectedLineId(createdSku.lineId);
              updateShiftFields(selectedDate, createdSku.lineId, selectedShift, {
                skuId: createdSku.id,
                skuCode: createdSku.code,
                skuName: createdSku.name,
                tmax: createdSku.tmax,
                pun: createdSku.pun,
                metaOee: createdSku.defaultMetaOee,
              });
              setView('apontamento');
            }}
            onOpenImport={() => openDrawer('import')}
          />
        ) : (
          <>
            {view === 'apontamento' && (
              <>
                {/* Context & Production Parameters Setup */}
                <ProductionSetupBar
                  lines={state.lines}
                  skusForLine={skusForLine}
                  shiftConfigs={state.shiftConfigs}
                  selectedDate={selectedDate}
                  selectedLineId={effectiveLineId}
                  selectedShift={selectedShift}
                  record={activeRecord}
                  onSelectDate={setSelectedDate}
                  onSelectLine={setSelectedLineId}
                  onSelectShift={setSelectedShift}
                  onSelectSku={handleSelectSku}
                  onUpdateParameters={(patch) =>
                    updateShiftFields(selectedDate, effectiveLineId, selectedShift, patch)
                  }
                  onOpenQuickAddSku={() => openDrawer('skus')}
                  onRequestUnscheduleShift={() =>
                    setUnscheduleTarget({
                      type: 'shift',
                      label: `Turno ${selectedShift} completo`,
                    })
                  }
                  onReactivateShift={() =>
                    updateShiftFields(selectedDate, effectiveLineId, selectedShift, {
                      isShiftUnscheduled: false,
                      shiftUnscheduledReason: '',
                    })
                  }
                />

                {/* Top Summary: 3 Compact Side-by-Side Square Graphic Widgets */}
                <BentoKpiSummary
                  shiftMetrics={shiftMetrics}
                  pareto={shiftPareto}
                  lineCode={activeLine?.code || 'Linha'}
                  shiftName={`${state.shiftConfigs[selectedShift].name} (${selectedShift})`}
                  capPerHour={capPerHour}
                  targetPerHour={targetPerHour}
                />

                {/* Below Summary: Hourly Log (Hora a Hora) */}
                <HourlyLogList
                  record={activeRecord}
                  skusForLine={skusForLine}
                  downtimeCategories={state.downtimeCategories}
                  setupComplete={setupComplete}
                  missingSetupFields={missingSetupFields}
                  onUpdateEntry={(slotIndex, updater) =>
                    updateHourlyEntry(
                      selectedDate,
                      effectiveLineId,
                      selectedShift,
                      slotIndex,
                      updater
                    )
                  }
                  onRequestUnscheduleHour={(slotIndex, slotLabel) =>
                    setUnscheduleTarget({
                      type: 'hour',
                      slotIndex,
                      label: `horário ${slotLabel}`,
                    })
                  }
                />
              </>
            )}

        {view === 'graficos' && (
          <>
            <ProductionSetupBar
              lines={state.lines}
              skusForLine={skusForLine}
              shiftConfigs={state.shiftConfigs}
              selectedDate={selectedDate}
              selectedLineId={effectiveLineId}
              selectedShift={selectedShift}
              record={activeRecord}
              onSelectDate={setSelectedDate}
              onSelectLine={setSelectedLineId}
              onSelectShift={setSelectedShift}
              onSelectSku={handleSelectSku}
              onUpdateParameters={(patch) =>
                updateShiftFields(selectedDate, effectiveLineId, selectedShift, patch)
              }
              onOpenQuickAddSku={() => openDrawer('skus')}
              onRequestUnscheduleShift={() =>
                setUnscheduleTarget({
                  type: 'shift',
                  label: `Turno ${selectedShift} completo`,
                })
              }
              onReactivateShift={() =>
                updateShiftFields(selectedDate, effectiveLineId, selectedShift, {
                  isShiftUnscheduled: false,
                  shiftUnscheduledReason: '',
                })
              }
            />

            <RealTimeChartsView
              record={activeRecord}
              dayRecords={dayRecords}
              dayMetrics={dayMetrics}
              lineCode={activeLine?.code || 'Linha'}
              isDark={state.theme === 'dark'}
            />
          </>
        )}

            {view === 'historico' && (
              <HistoryView
                records={state.records}
                lines={state.lines}
                selectedLineId={effectiveLineId}
                selectedDate={selectedDate}
                onOpenRecord={handleOpenHistoryRecord}
                onExportRecord={(rec) => {
                  setExportRecordOverride(rec);
                  setExportOpen(true);
                }}
                onDeleteRecord={deleteRecord}
              />
            )}
          </>
        )}
      </main>

      {/* Top-Left 3-Dots Slide-Over Drawer (Mobile Nav, SKUs, Lines, Shifts, Importar Turno, Paradas) */}
      <CatalogDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        initialLineId={effectiveLineId}
        activeView={view}
        state={state}
        onClose={() => setDrawerOpen(false)}
        onNavigateView={setView}
        onOpenExport={() => {
          setExportRecordOverride(null);
          setExportOpen(true);
        }}
        onToggleTheme={toggleTheme}
        onAddLine={addLine}
        onDeleteLine={deleteLine}
        onAddSku={addSku}
        onUpdateSku={updateSku}
        onDeleteSku={deleteSku}
        onUpdateShiftConfigs={updateShiftConfigs}
        onResetShiftConfigs={resetShiftConfigs}
        onAddDowntimeCategory={addDowntimeCategory}
        onRemoveDowntimeCategory={removeDowntimeCategory}
        onImportJson={importStateJson}
        onMergeImportedData={mergeImportedData}
        onJumpToImported={handleOpenHistoryRecord}
      />

      {/* Mandatory Justification Modal for Unscheduling Hour / Shift */}
      <UnscheduleModal
        open={unscheduleTarget !== null}
        targetLabel={unscheduleTarget?.label || ''}
        onClose={() => setUnscheduleTarget(null)}
        onConfirm={handleConfirmUnschedule}
      />

      {/* Standardized Executive Report Export Modal (PDF, PNG Image, Excel, Share JSON) */}
      <ExportModal
        open={exportOpen}
        record={recordForExport}
        dayRecords={exportDayRecords}
        dayMetrics={exportDayMetrics}
        line={exportLine}
        allLines={state.lines}
        allSkus={state.skus}
        shiftConfigs={state.shiftConfigs}
        onClose={() => {
          setExportOpen(false);
          setExportRecordOverride(null);
        }}
      />
    </div>
  );
}
