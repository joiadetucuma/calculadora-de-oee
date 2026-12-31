import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Clock,
  Download,
  Edit3,
  Factory,
  FileDown,
  FileUp,
  History,
  Moon,
  Package,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AppState,
  ProductionLine,
  ShiftCode,
  ShiftConfig,
  ShiftRecord,
  SkuItem,
} from '../types/oee';
import {
  calcCap100Boxes,
  calcTargetBoxes,
  formatNumber,
  generateShiftSlots,
} from '../utils/oeeCalculations';
import {
  ParsedImportResult,
  parseExcelImport,
  parseJsonImport,
} from '../utils/importExportTransfer';

export type DrawerTab = 'skus' | 'shifts' | 'import' | 'settings';
export type MobileNavView = 'apontamento' | 'graficos' | 'historico';

interface CatalogDrawerProps {
  open: boolean;
  initialTab: DrawerTab;
  initialLineId: string;
  activeView: MobileNavView;
  state: AppState;
  onClose: () => void;
  onNavigateView: (view: MobileNavView) => void;
  onOpenExport: () => void;
  onToggleTheme: () => void;
  onAddLine: (line: Omit<ProductionLine, 'id'>) => ProductionLine;
  onDeleteLine: (id: string) => void;
  onAddSku: (sku: Omit<SkuItem, 'id'>) => SkuItem;
  onUpdateSku: (id: string, patch: Partial<Omit<SkuItem, 'id'>>) => void;
  onDeleteSku: (id: string) => void;
  onUpdateShiftConfigs: (configs: Record<ShiftCode, ShiftConfig>) => void;
  onResetShiftConfigs: () => void;
  onAddDowntimeCategory: (cat: string) => void;
  onRemoveDowntimeCategory: (cat: string) => void;
  onImportJson: (text: string) => { ok: boolean; error?: string };
  onMergeImportedData: (payload: {
    lines: ProductionLine[];
    skus: SkuItem[];
    records: Record<string, ShiftRecord>;
  }) => void;
  onJumpToImported: (date: string, lineId: string, shiftCode: ShiftCode) => void;
}

export const CatalogDrawer: React.FC<CatalogDrawerProps> = ({
  open,
  initialTab,
  initialLineId,
  activeView,
  state,
  onClose,
  onNavigateView,
  onOpenExport,
  onToggleTheme,
  onAddLine,
  onDeleteLine,
  onAddSku,
  onUpdateSku,
  onDeleteSku,
  onUpdateShiftConfigs,
  onResetShiftConfigs,
  onAddDowntimeCategory,
  onRemoveDowntimeCategory,
  onImportJson,
  onMergeImportedData,
  onJumpToImported,
}) => {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [filterLineId, setFilterLineId] = useState<string>(initialLineId);
  const [searchSku, setSearchSku] = useState('');

  // New Line form
  const [newLineCode, setNewLineCode] = useState('');
  const [newLineName, setNewLineName] = useState('');
  const [lineError, setLineError] = useState('');
  const [showAddLine, setShowAddLine] = useState(false);

  // SKU Form (create or edit)
  const [editingSkuId, setEditingSkuId] = useState<string | null>(null);
  const [skuLineId, setSkuLineId] = useState<string>(initialLineId);
  const [skuCode, setSkuCode] = useState('');
  const [skuName, setSkuName] = useState('');
  const [skuTmax, setSkuTmax] = useState('');
  const [skuPun, setSkuPun] = useState('');
  const [skuMeta, setSkuMeta] = useState('');
  const [skuError, setSkuError] = useState('');

  // Shifts draft
  const [shiftDraft, setShiftDraft] = useState<Record<ShiftCode, ShiftConfig>>(
    state.shiftConfigs
  );
  const [shiftSavedMsg, setShiftSavedMsg] = useState(false);

  // Downtime category & Backup / Merge Import
  const [newCategory, setNewCategory] = useState('');
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [mergeResult, setMergeResult] = useState<ParsedImportResult | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const mergeFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFilterLineId(initialLineId);
      setSkuLineId(initialLineId);
      setShiftDraft(state.shiftConfigs);
      setShiftSavedMsg(false);
      setBackupMessage(null);
      setMergeResult(null);
      setSkuError('');
    }
  }, [open, initialTab, initialLineId, state.shiftConfigs]);

  const filteredSkus = useMemo(() => {
    return state.skus.filter((s) => {
      if (filterLineId !== 'ALL' && s.lineId !== filterLineId) return false;
      const q = searchSku.trim().toLowerCase();
      if (!q) return true;
      return s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
    });
  }, [state.skus, filterLineId, searchSku]);

  if (!open) return null;

  const previewCap = calcCap100Boxes(Number(skuTmax) || 0, Number(skuPun) || 0, 60);
  const previewTarget = calcTargetBoxes(previewCap, Number(skuMeta) || 0);

  const resetSkuForm = () => {
    setEditingSkuId(null);
    setSkuCode('');
    setSkuName('');
    setSkuTmax('');
    setSkuPun('');
    setSkuMeta('');
    setSkuError('');
  };

  const handleSubmitSku = (e: React.FormEvent) => {
    e.preventDefault();
    const code = skuCode.trim().toUpperCase();
    const name = skuName.trim();
    const tmax = Number(skuTmax);
    const pun = Number(skuPun);
    const defaultMetaOee = Number(skuMeta);

    if (!skuLineId) {
      setSkuError('Selecione a linha de produção.');
      return;
    }
    if (!code || !name) {
      setSkuError('Informe o código e a descrição do SKU.');
      return;
    }
    if (!tmax || tmax <= 0 || !pun || pun <= 0) {
      setSkuError('Tmax e PUN são obrigatórios e devem ser maiores que zero.');
      return;
    }
    if (!defaultMetaOee || defaultMetaOee < 1 || defaultMetaOee > 100) {
      setSkuError('Informe uma Meta OEE obrigatória entre 1% e 100%.');
      return;
    }

    const duplicate = state.skus.find(
      (s) =>
        s.lineId === skuLineId &&
        s.code.toLowerCase() === code.toLowerCase() &&
        s.id !== editingSkuId
    );
    if (duplicate) {
      setSkuError('Já existe um SKU com este código nesta linha.');
      return;
    }

    if (editingSkuId) {
      onUpdateSku(editingSkuId, {
        lineId: skuLineId,
        code,
        name,
        tmax,
        pun,
        defaultMetaOee,
      });
    } else {
      onAddSku({
        lineId: skuLineId,
        code,
        name,
        tmax,
        pun,
        defaultMetaOee,
      });
    }
    resetSkuForm();
  };

  const handleStartEditSku = (sku: SkuItem) => {
    setEditingSkuId(sku.id);
    setSkuLineId(sku.lineId);
    setSkuCode(sku.code);
    setSkuName(sku.name);
    setSkuTmax(String(sku.tmax));
    setSkuPun(String(sku.pun));
    setSkuMeta(String(sku.defaultMetaOee));
    setSkuError('');
  };

  const handleAddLineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newLineCode.trim().toUpperCase();
    const name = newLineName.trim();
    if (!code || !name) {
      setLineError('Preencha o código e a descrição da linha.');
      return;
    }
    setLineError('');
    const created = onAddLine({ code, name });
    setNewLineCode('');
    setNewLineName('');
    setShowAddLine(false);
    setFilterLineId(created.id);
    setSkuLineId(created.id);
  };

  const handleSaveShifts = () => {
    onUpdateShiftConfigs(shiftDraft);
    setShiftSavedMsg(true);
    setTimeout(() => setShiftSavedMsg(false), 2500);
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calculadora-oee-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Backup salvo com sucesso no dispositivo.');
  };

  const handleImportBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportJson(String(reader.result || ''));
      setBackupMessage(
        res.ok ? 'Dados restaurados com sucesso!' : res.error || 'Erro ao restaurar.'
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleMergeShiftFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.toLowerCase();

    if (ext.endsWith('.xlsx') || ext.endsWith('.xls')) {
      const reader = new FileReader();
      reader.onload = () => {
        const buf = reader.result as ArrayBuffer;
        const parsed = parseExcelImport(buf, state.lines, state.skus, state.shiftConfigs);
        setMergeResult(parsed);
        if (parsed.ok) {
          onMergeImportedData({
            lines: parsed.lines,
            skus: parsed.skus,
            records: parsed.records,
          });
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = parseJsonImport(String(reader.result || ''), state.lines);
        setMergeResult(parsed);
        if (parsed.ok) {
          onMergeImportedData({
            lines: parsed.lines,
            skus: parsed.skus,
            records: parsed.records,
          });
        }
      };
      reader.readAsText(file);
    }

    e.target.value = '';
  };

  const shiftOrder: ShiftCode[] = ['3T', '1T', '2T'];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Menu principal, cadastros e importação"
    >
      <div className="w-full max-w-xl h-full bg-white dark:bg-[#161619] border-r border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
              Menu & Configurações
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              SKUs por linha, turnos, importação de outros turnos e preferências.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar menu"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile-Only Top Bar Navigation inside 3-dots menu */}
        <div className="md:hidden px-6 py-3.5 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 space-y-2.5">
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Navegação
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'apontamento', label: 'Apontamento', icon: ClipboardList },
                { id: 'graficos', label: 'Gráficos', icon: BarChart3 },
                { id: 'historico', label: 'Histórico', icon: History },
              ] as const
            ).map((nav) => {
              const Icon = nav.icon;
              const active = activeView === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    onNavigateView(nav.id);
                    onClose();
                  }}
                  className={`h-10 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF4F24] text-white'
                      : 'bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{nav.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenExport();
              }}
              className="h-10 px-3 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              Exportar Relatório
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="h-10 px-3 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {state.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  Modo Claro
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  Modo Escuro
                </>
              )}
            </button>
          </div>
        </div>

        {/* Configuration Tabs */}
        <div className="px-6 pt-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setTab('skus')}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'skus'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span>SKUs</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('shifts')}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'shifts'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Turnos</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'import'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <FileUp className="w-3.5 h-3.5 shrink-0" />
              <span>Importar</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'settings'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>Paradas</span>
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* TAB 1: SKUS & LINES */}
          {tab === 'skus' && (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <Factory className="w-4 h-4 text-[#FF4F24]" />
                    Linhas Cadastradas ({state.lines.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddLine((v) => !v)}
                    className="text-xs font-semibold text-[#FF4F24] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Nova Linha
                  </button>
                </div>

                {showAddLine && (
                  <form
                    onSubmit={handleAddLineSubmit}
                    className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={newLineCode}
                        onChange={(e) => {
                          setNewLineCode(e.target.value);
                          if (lineError) setLineError('');
                        }}
                        placeholder="Código * (ex: L121)"
                        required
                        className="sm:col-span-4 h-10 px-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm font-semibold text-zinc-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={newLineName}
                        onChange={(e) => {
                          setNewLineName(e.target.value);
                          if (lineError) setLineError('');
                        }}
                        placeholder="Descrição * (ex: Linha 121)"
                        required
                        className="sm:col-span-5 h-10 px-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-3 h-10 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold cursor-pointer"
                      >
                        Criar
                      </button>
                    </div>
                    {lineError && (
                      <p className="text-xs font-medium text-[#DC2626] dark:text-[#EF4444]">
                        {lineError}
                      </p>
                    )}
                  </form>
                )}

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterLineId('ALL')}
                    className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      filterLineId === 'ALL'
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                        : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    Todas ({state.skus.length})
                  </button>
                  {state.lines.map((line) => {
                    const count = state.skus.filter((s) => s.lineId === line.id).length;
                    const active = filterLineId === line.id;
                    return (
                      <div key={line.id} className="inline-flex items-center">
                        <button
                          type="button"
                          onClick={() => {
                            setFilterLineId(line.id);
                            setSkuLineId(line.id);
                          }}
                          className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                            active
                              ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                              : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <span>{line.code}</span>
                          <span className="opacity-65">({count})</span>
                        </button>
                        {state.lines.length > 1 && active && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteLine(line.id);
                              setFilterLineId('ALL');
                            }}
                            title={`Excluir linha ${line.code}`}
                            className="ml-1 p-1.5 rounded-lg text-zinc-400 hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Register / Edit SKU Form */}
              <form
                onSubmit={handleSubmitSku}
                className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                    {editingSkuId ? 'Editar SKU' : 'Cadastrar Novo SKU'}
                  </h3>
                  {editingSkuId && (
                    <button
                      type="button"
                      onClick={resetSkuForm}
                      className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                    >
                      Cancelar edição
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Linha exclusiva *
                    </label>
                    <select
                      required
                      value={skuLineId}
                      onChange={(e) => setSkuLineId(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm font-semibold text-zinc-950 dark:text-white"
                    >
                      {state.lines.length === 0 ? (
                        <option value="">Cadastre uma linha acima primeiro</option>
                      ) : (
                        state.lines.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.code} — {l.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Código do SKU *
                    </label>
                    <input
                      type="text"
                      required
                      value={skuCode}
                      onChange={(e) => setSkuCode(e.target.value)}
                      placeholder="Ex: SKU-X100"
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm font-semibold text-zinc-950 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    Descrição do produto *
                  </label>
                  <input
                    type="text"
                    required
                    value={skuName}
                    onChange={(e) => setSkuName(e.target.value)}
                    placeholder="Ex: Refresco Citrus 500ml (Cx 12)"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-950 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Tmax (un/min) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      step="any"
                      value={skuTmax}
                      onChange={(e) => setSkuTmax(e.target.value)}
                      placeholder="Ex: 100"
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm font-semibold tabular-nums text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      PUN (un/cx) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      step="any"
                      value={skuPun}
                      onChange={(e) => setSkuPun(e.target.value)}
                      placeholder="Ex: 12"
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm font-semibold tabular-nums text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Meta OEE (%) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={100}
                      step="0.5"
                      value={skuMeta}
                      onChange={(e) => setSkuMeta(e.target.value)}
                      placeholder="Ex: 85"
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm font-semibold tabular-nums text-zinc-950 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                  <span>
                    100% OEE = <strong className="text-zinc-950 dark:text-white">{formatNumber(previewCap, 0)} cx/h</strong>
                  </span>
                  <span>
                    Meta ({skuMeta || 0}%) = <strong className="text-[#15803D] dark:text-[#B6F022]">{formatNumber(previewTarget, 0)} cx/h</strong>
                  </span>
                </div>

                {skuError && (
                  <p className="text-xs font-medium text-[#DC2626] dark:text-[#EF4444]">{skuError}</p>
                )}

                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-[#FF4F24] hover:bg-[#E54118] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {editingSkuId ? 'Salvar Alterações do SKU' : 'Cadastrar SKU na Linha'}
                </button>
              </form>

              {/* Registered SKUs Consultation List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                    SKUs Cadastrados ({filteredSkus.length})
                  </h3>
                  <div className="relative w-48">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchSku}
                      onChange={(e) => setSearchSku(e.target.value)}
                      placeholder="Consultar SKU..."
                      className="w-full h-9 pl-8 pr-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>
                </div>

                {filteredSkus.length === 0 ? (
                  <div className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800">
                    Nenhum SKU cadastrado para este filtro.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
                    {filteredSkus.map((sku) => {
                      const line = state.lines.find((l) => l.id === sku.lineId);
                      const cap = calcCap100Boxes(sku.tmax, sku.pun, 60);
                      const metaCx = calcTargetBoxes(cap, sku.defaultMetaOee);
                      return (
                        <div
                          key={sku.id}
                          className="px-4 py-3 bg-white dark:bg-zinc-900/40 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm">
                              <span className="font-bold text-[#FF4F24]">
                                {line?.code || '—'}
                              </span>
                              <span className="text-zinc-300 dark:text-zinc-700">·</span>
                              <span className="font-bold text-zinc-950 dark:text-white">
                                {sku.code}
                              </span>
                              <span className="text-zinc-600 dark:text-zinc-300 truncate">
                                {sku.name}
                              </span>
                            </div>
                            <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                              Tmax {sku.tmax} · PUN {sku.pun} · 100%: {formatNumber(cap, 0)} cx/h · Meta {sku.defaultMetaOee}% ({formatNumber(metaCx, 0)} cx/h)
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditSku(sku)}
                              aria-label={`Editar ${sku.code}`}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSku(sku.id)}
                              aria-label={`Excluir ${sku.code}`}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-[#DC2626] hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2: SHIFT CONFIGURATIONS */}
          {tab === 'shifts' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Personalize horários e duração de cada turno.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onResetShiftConfigs();
                    setShiftSavedMsg(true);
                    setTimeout(() => setShiftSavedMsg(false), 2500);
                  }}
                  className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restaurar Padrão
                </button>
              </div>

              {shiftOrder.map((sc) => {
                const cfg = shiftDraft[sc];
                const previewSlots = generateShiftSlots(cfg);
                return (
                  <div
                    key={sc}
                    className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-base font-bold text-zinc-950 dark:text-white">
                        {cfg.code} — {cfg.name}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {previewSlots.length} faixas horárias
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                          Início
                        </label>
                        <input
                          type="time"
                          value={cfg.startTime}
                          onChange={(e) =>
                            setShiftDraft((prev) => ({
                              ...prev,
                              [sc]: { ...prev[sc], startTime: e.target.value },
                            }))
                          }
                          className="w-full h-10 px-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-950 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                          Término
                        </label>
                        <input
                          type="time"
                          value={cfg.endTime}
                          onChange={(e) =>
                            setShiftDraft((prev) => ({
                              ...prev,
                              [sc]: { ...prev[sc], endTime: e.target.value },
                            }))
                          }
                          className="w-full h-10 px-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-950 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                          Total (min)
                        </label>
                        <input
                          type="number"
                          min={60}
                          max={1440}
                          value={cfg.totalMinutes}
                          onChange={(e) =>
                            setShiftDraft((prev) => ({
                              ...prev,
                              [sc]: {
                                ...prev[sc],
                                totalMinutes: Math.max(60, Number(e.target.value) || 60),
                              },
                            }))
                          }
                          className="w-full h-10 px-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm font-semibold tabular-nums text-zinc-950 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Faixas: {previewSlots.map((sl) => `${sl.label} (${sl.durationMinutes}m)`).join(' · ')}
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center justify-between pt-2">
                <span className="text-sm font-medium text-[#15803D] dark:text-[#B6F022]">
                  {shiftSavedMsg ? 'Configuração de turnos salva!' : ''}
                </span>
                <button
                  type="button"
                  onClick={handleSaveShifts}
                  className="h-11 px-5 rounded-xl bg-[#FF4F24] hover:bg-[#E54118] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Salvar Turnos
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: IMPORT SHIFT / CONSOLIDATE OEE */}
          {tab === 'import' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                    Importar Turno de Outro Operador
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Recebeu o apontamento de outro turno? Selecione o arquivo <strong>.json</strong> (Compartilhar Turno) ou a planilha <strong>Excel (.xlsx)</strong> exportada pela Calculadora de OEE. Os turnos serão mesclados ao seu dispositivo sem apagar os seus registros, recalculando o OEE automaticamente.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => mergeFileInputRef.current?.click()}
                  className="w-full h-12 px-4 rounded-xl bg-[#FF4F24] hover:bg-[#E54118] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  Selecionar Arquivo (.json ou .xlsx)
                </button>

                <input
                  ref={mergeFileInputRef}
                  type="file"
                  accept=".json,.xlsx,.xls,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleMergeShiftFile}
                  className="hidden"
                />

                {mergeResult && (
                  <div
                    className={`p-4 rounded-2xl border text-sm space-y-2 ${
                      mergeResult.ok
                        ? 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#15803D] dark:text-[#B6F022]'
                        : 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626] dark:text-[#EF4444]'
                    }`}
                  >
                    {mergeResult.ok ? (
                      <>
                        <div className="font-bold">
                          {mergeResult.importedShiftsCount}{' '}
                          {mergeResult.importedShiftsCount === 1
                            ? 'turno importado e mesclado!'
                            : 'turnos importados e mesclados!'}
                        </div>
                        <div className="text-xs opacity-90">
                          {mergeResult.importedDescriptions.join(' · ')}
                        </div>
                        {mergeResult.firstTarget && (
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToImported(
                                mergeResult.firstTarget!.date,
                                mergeResult.firstTarget!.lineId,
                                mergeResult.firstTarget!.shiftCode
                              );
                              onClose();
                            }}
                            className="mt-1 h-9 px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
                          >
                            Abrir turno importado
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="font-medium">{mergeResult.error}</div>
                    )}
                  </div>
                )}
              </div>

              {/* Full Device Backup / Restore */}
              <div className="p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Backup Completo do Dispositivo
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Salve ou restaure todos os seus SKUs, linhas, turnos e histórico completo em um único arquivo JSON.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="h-10 px-4 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Baixar Backup Completo
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="h-10 px-4 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Restaurar Backup (Substituir)
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportBackupFile}
                    className="hidden"
                  />
                </div>
                {backupMessage && (
                  <p className="text-xs font-medium text-[#15803D] dark:text-[#B6F022]">
                    {backupMessage}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: DOWNTIME CATEGORIES */}
          {tab === 'settings' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                Motivos de Parada ({state.downtimeCategories.length})
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Novo motivo (ex: Falta de Operador)"
                  className="flex-1 h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newCategory.trim()) {
                      onAddDowntimeCategory(newCategory);
                      setNewCategory('');
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold cursor-pointer"
                >
                  Adicionar
                </button>
              </div>

              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
                {state.downtimeCategories.map((cat) => (
                  <div
                    key={cat}
                    className="px-4 py-3 flex items-center justify-between text-sm text-zinc-800 dark:text-zinc-200"
                  >
                    <span>{cat}</span>
                    {state.downtimeCategories.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemoveDowntimeCategory(cat)}
                        aria-label={`Remover motivo ${cat}`}
                        className="p-1.5 text-zinc-400 hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
