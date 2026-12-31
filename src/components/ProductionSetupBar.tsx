import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { ProductionLine, ShiftCode, ShiftConfig, ShiftRecord, SkuItem } from '../types/oee';
import {
  calcCap100Boxes,
  calcTargetBoxes,
  formatDateBR,
  formatNumber,
  getTodayISO,
  shiftOffsetDateISO,
} from '../utils/oeeCalculations';

interface ProductionSetupBarProps {
  lines: ProductionLine[];
  skusForLine: SkuItem[];
  shiftConfigs: Record<ShiftCode, ShiftConfig>;
  selectedDate: string;
  selectedLineId: string;
  selectedShift: ShiftCode;
  record: ShiftRecord;
  onSelectDate: (date: string) => void;
  onSelectLine: (lineId: string) => void;
  onSelectShift: (shift: ShiftCode) => void;
  onSelectSku: (sku: SkuItem) => void;
  onUpdateParameters: (patch: {
    tmax?: number;
    pun?: number;
    metaOee?: number;
    lotNumber?: string;
    orderNumber?: string;
    operatorName?: string;
  }) => void;
  onOpenQuickAddSku: () => void;
  onRequestUnscheduleShift: () => void;
  onReactivateShift: () => void;
}

export const ProductionSetupBar: React.FC<ProductionSetupBarProps> = ({
  lines,
  skusForLine,
  shiftConfigs,
  selectedDate,
  selectedLineId,
  selectedShift,
  record,
  onSelectDate,
  onSelectLine,
  onSelectShift,
  onSelectSku,
  onUpdateParameters,
  onOpenQuickAddSku,
  onRequestUnscheduleShift,
  onReactivateShift,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [skuMenuOpen, setSkuMenuOpen] = useState(false);
  const [skuQuery, setSkuQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSkuMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filteredSkus = useMemo(() => {
    const q = skuQuery.trim().toLowerCase();
    if (!q) return skusForLine;
    return skusForLine.filter(
      (s) => s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    );
  }, [skusForLine, skuQuery]);

  const activeLine = lines.find((l) => l.id === selectedLineId);
  const capPerHour = calcCap100Boxes(record.tmax, record.pun, 60);
  const targetPerHour = calcTargetBoxes(capPerHour, record.metaOee);

  const missingSku = !record.skuCode?.trim();
  const missingLot = !record.lotNumber?.trim();
  const missingOrder = !record.orderNumber?.trim();
  const missingTmax = !(record.tmax > 0);
  const missingPun = !(record.pun > 0);
  const missingMeta = !(record.metaOee >= 1 && record.metaOee <= 100);

  const missingFields: string[] = [];
  if (!activeLine) missingFields.push('Linha');
  if (missingSku) missingFields.push('SKU');
  if (missingLot) missingFields.push('Lote');
  if (missingOrder) missingFields.push('Ordem de Produção');
  if (missingTmax) missingFields.push('Tmax');
  if (missingPun) missingFields.push('PUN');
  if (missingMeta) missingFields.push('Meta OEE');

  const isFilled = missingFields.length === 0;

  // Auto-expand if user switches to a shift/line/date with missing required fields
  useEffect(() => {
    if (collapsed && !isFilled && !record.isShiftUnscheduled) {
      setCollapsed(false);
    }
  }, [collapsed, isFilled, record.isShiftUnscheduled]);

  const shiftOrder: ShiftCode[] = ['3T', '1T', '2T'];

  // Compact summary strip when user hides/collapses the filled setup card
  if (collapsed) {
    return (
      <section
        aria-label="Resumo dos dados de produção"
        className="bento-card bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm min-w-0">
          <span className="font-bold text-zinc-950 dark:text-white">
            {activeLine?.code || 'Linha'}
          </span>
          <span className="text-zinc-300 dark:text-zinc-700">·</span>
          <span className="font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
            {formatDateBR(selectedDate)}
          </span>
          <span className="text-zinc-300 dark:text-zinc-700">·</span>
          <span className="font-semibold text-[#FF4F24]">{selectedShift}</span>
          {record.skuCode && (
            <>
              <span className="text-zinc-300 dark:text-zinc-700">·</span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {record.skuCode}
              </span>
              {record.skuName && (
                <span className="text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                  ({record.skuName})
                </span>
              )}
            </>
          )}
          {record.lotNumber && (
            <>
              <span className="text-zinc-300 dark:text-zinc-700">·</span>
              <span className="text-zinc-600 dark:text-zinc-400">
                Lote: <strong className="text-zinc-900 dark:text-zinc-200">{record.lotNumber}</strong>
              </span>
            </>
          )}
          {record.orderNumber && (
            <>
              <span className="text-zinc-300 dark:text-zinc-700">·</span>
              <span className="text-zinc-600 dark:text-zinc-400">
                Ordem:{' '}
                <strong className="text-zinc-900 dark:text-zinc-200">{record.orderNumber}</strong>
              </span>
            </>
          )}
          <span className="text-zinc-300 dark:text-zinc-700">·</span>
          <span className="text-zinc-600 dark:text-zinc-400 tabular-nums">
            Meta {formatNumber(record.metaOee, 0)}% ({formatNumber(targetPerHour, 0)} cx/h)
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="h-9 px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Editar produção
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Configuração da produção atual"
      className="bento-card bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 p-5"
    >
      {/* Row 1: Line, Date, Shift selector, Unschedule Shift & Hide button */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800/80">
        <div className="flex flex-wrap items-end gap-3.5">
          {/* Production Line Selector */}
          <div className="flex flex-col">
            <label
              htmlFor="line-select"
              className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5"
            >
              Linha de produção *
            </label>
            <div className="relative">
              <select
                id="line-select"
                required
                value={selectedLineId}
                onChange={(e) => onSelectLine(e.target.value)}
                className="h-11 pl-3.5 pr-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-[15px] font-semibold text-zinc-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 appearance-none cursor-pointer"
              >
                {lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.code} — {line.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-zinc-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Date Selector with quick steppers */}
          <div className="flex flex-col">
            <label
              htmlFor="date-select"
              className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5"
            >
              Data do apontamento *
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectDate(shiftOffsetDateISO(selectedDate, -1))}
                aria-label="Dia anterior"
                className="h-11 w-10 flex items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                id="date-select"
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && onSelectDate(e.target.value)}
                className="h-11 px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-[15px] font-medium tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
              />
              <button
                type="button"
                onClick={() => onSelectDate(shiftOffsetDateISO(selectedDate, 1))}
                aria-label="Próximo dia"
                className="h-11 w-10 flex items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {selectedDate !== getTodayISO() && (
                <button
                  type="button"
                  onClick={() => onSelectDate(getTodayISO())}
                  className="h-11 px-3.5 rounded-xl text-sm font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
                >
                  <Calendar className="w-4 h-4" />
                  Hoje
                </button>
              )}
            </div>
          </div>

          {/* Shift Segmented Control */}
          <div className="flex flex-col">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              Turno ({shiftConfigs[selectedShift].startTime} – {shiftConfigs[selectedShift].endTime} ·{' '}
              {shiftConfigs[selectedShift].totalMinutes} min)
            </span>
            <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 h-11">
              {shiftOrder.map((sc) => {
                const cfg = shiftConfigs[sc];
                const active = selectedShift === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => onSelectShift(sc)}
                    className={`h-9 px-4 rounded-lg text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                    title={`${cfg.name}: ${cfg.startTime} às ${cfg.endTime} (${cfg.totalMinutes} min)`}
                  >
                    {sc}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Actions: Unschedule Shift */}
        <div className="flex items-center gap-2 shrink-0">
          {record.isShiftUnscheduled ? (
            <button
              type="button"
              onClick={onReactivateShift}
              className="h-11 px-4 rounded-xl text-sm font-semibold bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 hover:opacity-90 transition-opacity flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reativar Turno
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestUnscheduleShift}
              className="h-11 px-4 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 hover:border-[#DC2626]/60 hover:text-[#DC2626] dark:hover:text-[#EF4444] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Ban className="w-4 h-4" />
              Desprogramar Turno
            </button>
          )}
        </div>
      </div>

      {/* Unscheduled Shift Banner */}
      {record.isShiftUnscheduled && (
        <div className="mt-4 p-4 rounded-2xl bg-zinc-100 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Turno {selectedShift} desprogramado — excluído do cálculo de OEE
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
              Justificativa registrada:{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-200">
                {record.shiftUnscheduledReason}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onReactivateShift}
            className="text-sm font-semibold text-[#DC2626] dark:text-[#EF4444] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reprogramar turno
          </button>
        </div>
      )}

      {/* Row 2: SKU (Line-scoped), Lote, Ordem */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
        {/* Line-Scoped SKU Combobox */}
        <div className="sm:col-span-2 lg:col-span-6 relative" ref={dropdownRef}>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              SKU da linha {activeLine?.code} ({skusForLine.length} cadastrados) *
            </label>
            <button
              type="button"
              onClick={onOpenQuickAddSku}
              className="text-xs font-semibold text-[#FF4F24] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo SKU
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSkuMenuOpen((v) => !v)}
            className={`w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
              !record.isShiftUnscheduled && missingSku
                ? 'border-[#DC2626]/70 dark:border-[#EF4444]/70'
                : 'border-zinc-200 dark:border-zinc-700/80 hover:border-zinc-300 dark:hover:border-zinc-600'
            }`}
          >
            <div className="min-w-0">
              {record.skuCode ? (
                <div className="flex items-center gap-2 truncate">
                  <span className="text-sm font-bold text-zinc-950 dark:text-white shrink-0">
                    {record.skuCode}
                  </span>
                  <span className="text-zinc-300 dark:text-zinc-700">·</span>
                  <span className="text-[15px] text-zinc-700 dark:text-zinc-300 truncate">
                    {record.skuName}
                  </span>
                </div>
              ) : (
                <span className="text-[15px] text-zinc-400">Selecionar ou buscar SKU...</span>
              )}
            </div>
            <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
          </button>

          {skuMenuOpen && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-2xl bg-white dark:bg-[#1E1E22] border border-zinc-200 dark:border-zinc-700 shadow-xl overflow-hidden">
              <div className="p-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center gap-2">
                <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={skuQuery}
                  onChange={(e) => setSkuQuery(e.target.value)}
                  placeholder={`Buscar SKU exclusivo da ${activeLine?.code}...`}
                  autoFocus
                  className="w-full bg-transparent text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none"
                />
              </div>

              <div className="max-h-60 overflow-y-auto p-1.5">
                {filteredSkus.length === 0 ? (
                  <div className="px-3 py-5 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Nenhum SKU encontrado na linha {activeLine?.code}.
                  </div>
                ) : (
                  filteredSkus.map((sku) => {
                    const selected = sku.id === record.skuId;
                    const cap = calcCap100Boxes(sku.tmax, sku.pun, 60);
                    return (
                      <button
                        key={sku.id}
                        type="button"
                        onClick={() => {
                          onSelectSku(sku);
                          setSkuMenuOpen(false);
                          setSkuQuery('');
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-zinc-100 dark:bg-zinc-800/90'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-zinc-950 dark:text-white">
                              {sku.code}
                            </span>
                            <span className="text-sm text-zinc-600 dark:text-zinc-300 truncate">
                              {sku.name}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                            Tmax {sku.tmax} un/min · PUN {sku.pun} · 100% = {formatNumber(cap, 0)} cx/h
                          </div>
                        </div>
                        {selected && (
                          <Check className="w-4 h-4 text-[#16A34A] dark:text-[#B6F022] shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="p-2 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
                <button
                  type="button"
                  onClick={() => {
                    setSkuMenuOpen(false);
                    onOpenQuickAddSku();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl text-sm font-semibold text-zinc-900 dark:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Cadastrar novo SKU na {activeLine?.code}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Lote Inicial da Produção */}
        <div className="lg:col-span-3">
          <label
            htmlFor="input-lot"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5"
          >
            Lote *
          </label>
          <input
            id="input-lot"
            type="text"
            required
            value={record.lotNumber || ''}
            onChange={(e) => onUpdateParameters({ lotNumber: e.target.value })}
            placeholder="Ex: LT-2612-02"
            className={`w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-[15px] font-semibold text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 ${
              !record.isShiftUnscheduled && missingLot
                ? 'border-[#DC2626]/70 dark:border-[#EF4444]/70'
                : 'border-zinc-200 dark:border-zinc-700/80'
            }`}
          />
        </div>

        {/* Ordem de Produção (OP) */}
        <div className="lg:col-span-3">
          <label
            htmlFor="input-order"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5"
          >
            Ordem de Produção *
          </label>
          <input
            id="input-order"
            type="text"
            required
            value={record.orderNumber || ''}
            onChange={(e) => onUpdateParameters({ orderNumber: e.target.value })}
            placeholder="Ex: OP-48210"
            className={`w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-[15px] font-semibold text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 ${
              !record.isShiftUnscheduled && missingOrder
                ? 'border-[#DC2626]/70 dark:border-[#EF4444]/70'
                : 'border-zinc-200 dark:border-zinc-700/80'
            }`}
          />
        </div>
      </div>

      {/* Row 3: Tmax + PUN + Meta % + Auto Box Calculation + Highlighted Ocultar button */}
      <div className="mt-3.5 grid grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
        {/* Tmax */}
        <div className="lg:col-span-2">
          <label
            htmlFor="input-tmax"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5"
          >
            Tmax (un/min) *
          </label>
          <input
            id="input-tmax"
            type="number"
            required
            min={1}
            step="any"
            value={record.tmax || ''}
            onChange={(e) => onUpdateParameters({ tmax: Math.max(0, Number(e.target.value)) })}
            className={`w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-[15px] font-semibold tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 ${
              !record.isShiftUnscheduled && missingTmax
                ? 'border-[#DC2626]/70 dark:border-[#EF4444]/70'
                : 'border-zinc-200 dark:border-zinc-700/80'
            }`}
          />
        </div>

        {/* PUN */}
        <div className="lg:col-span-2">
          <label
            htmlFor="input-pun"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5"
          >
            PUN (un/caixa) *
          </label>
          <input
            id="input-pun"
            type="number"
            required
            min={1}
            step="any"
            value={record.pun || ''}
            onChange={(e) => onUpdateParameters({ pun: Math.max(0, Number(e.target.value)) })}
            className={`w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-[15px] font-semibold tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 ${
              !record.isShiftUnscheduled && missingPun
                ? 'border-[#DC2626]/70 dark:border-[#EF4444]/70'
                : 'border-zinc-200 dark:border-zinc-700/80'
            }`}
          />
        </div>

        {/* Meta OEE (%) */}
        <div className="col-span-2 lg:col-span-2">
          <label
            htmlFor="input-meta"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5"
          >
            Meta OEE (%) *
          </label>
          <input
            id="input-meta"
            type="number"
            required
            min={1}
            max={100}
            step="0.5"
            value={record.metaOee || ''}
            onChange={(e) =>
              onUpdateParameters({ metaOee: Math.max(0, Math.min(100, Number(e.target.value))) })
            }
            className={`w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-[15px] font-semibold tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 ${
              !record.isShiftUnscheduled && missingMeta
                ? 'border-[#DC2626]/70 dark:border-[#EF4444]/70'
                : 'border-zinc-200 dark:border-zinc-700/80'
            }`}
          />
        </div>

        {/* Auto-calculated Reference Box Capacity */}
        <div className="col-span-2 lg:col-span-4 h-11 px-4 rounded-xl bg-zinc-100/90 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-3 tabular-nums">
          <div className="text-xs text-zinc-600 dark:text-zinc-400">
            Meta/h:{' '}
            <strong className="text-sm font-bold text-zinc-950 dark:text-white">
              {formatNumber(targetPerHour, 0)} cx
            </strong>
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            100%:{' '}
            <strong className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {formatNumber(capPerHour, 0)} cx
            </strong>
          </div>
        </div>

        {/* Prominent Highlighted Ocultar Button placed right after Meta/h · 100% */}
        <div className="col-span-2 lg:col-span-2">
          <button
            type="button"
            disabled={!isFilled}
            onClick={() => setCollapsed(true)}
            title={
              isFilled
                ? 'Ocultar painel de produção para focar nos apontamentos'
                : 'Preencha todos os campos obrigatórios para ocultar'
            }
            className="w-full h-11 px-4 rounded-xl bg-[#FF4F24] hover:bg-[#E54118] text-white text-sm font-bold shadow-sm disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ChevronUp className="w-4 h-4 stroke-[2.5]" />
            Ocultar
          </button>
        </div>
      </div>

      {/* Mandatory fields reminder */}
      {!record.isShiftUnscheduled && missingFields.length > 0 && (
        <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 flex items-center gap-2 text-xs font-medium text-[#DC2626] dark:text-[#EF4444]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Preencha os campos obrigatórios (*) para liberar o apontamento:{' '}
            <strong>{missingFields.join(', ')}</strong>.
          </span>
        </div>
      )}
    </section>
  );
};
