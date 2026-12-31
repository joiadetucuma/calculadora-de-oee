import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Search,
  Trash2,
} from 'lucide-react';
import { ProductionLine, ShiftCode, ShiftRecord } from '../types/oee';
import {
  calculateDayMetrics,
  calculateShiftMetrics,
  formatDateBR,
  formatNumber,
} from '../utils/oeeCalculations';

interface HistoryViewProps {
  records: Record<string, ShiftRecord>;
  lines: ProductionLine[];
  selectedLineId: string;
  selectedDate: string;
  onOpenRecord: (date: string, lineId: string, shiftCode: ShiftCode) => void;
  onExportRecord: (record: ShiftRecord) => void;
  onDeleteRecord: (recordId: string) => void;
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  lines,
  selectedLineId,
  selectedDate,
  onOpenRecord,
  onExportRecord,
  onDeleteRecord,
}) => {
  const [filterLine, setFilterLine] = useState<string>('ALL');
  const [filterShift, setFilterShift] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const initialYear = Number(selectedDate.slice(0, 4)) || new Date().getFullYear();
  const initialMonth = (Number(selectedDate.slice(5, 7)) || new Date().getMonth() + 1) - 1;
  const [calYear, setCalYear] = useState(initialYear);
  const [calMonth, setCalMonth] = useState(initialMonth);
  const [calendarLineId, setCalendarLineId] = useState(selectedLineId);

  const historyRows = useMemo(() => {
    const list = Object.values(records)
      .filter((rec) => {
        const hasActivity =
          rec.isShiftUnscheduled ||
          rec.entries.some(
            (e) => e.producedBoxes !== null || e.isUnscheduled || e.stops.length > 0
          );
        if (!hasActivity) return false;
        if (filterLine !== 'ALL' && rec.lineId !== filterLine) return false;
        if (filterShift !== 'ALL' && rec.shiftCode !== filterShift) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          const line = lines.find((l) => l.id === rec.lineId);
          const hay = `${rec.date} ${formatDateBR(rec.date)} ${rec.skuCode} ${rec.skuName} ${
            line?.code || ''
          } ${rec.shiftCode}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        const order: Record<ShiftCode, number> = { '2T': 3, '1T': 2, '3T': 1 };
        return order[b.shiftCode] - order[a.shiftCode];
      });

    return list.map((rec) => ({
      record: rec,
      line: lines.find((l) => l.id === rec.lineId),
      metrics: calculateShiftMetrics(rec),
    }));
  }, [records, filterLine, filterShift, query, lines]);

  // Calendar Grid inspired by the dark "Daily Activity" widget in the user's attached image
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(calYear, calMonth, 1);
    const startWeekday = firstDayOfMonth.getDay(); // 0 = Sun
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

    const cells: Array<{
      day: number | null;
      iso?: string;
      oee: number | null;
      meta: number;
      hasRecords: boolean;
    }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ day: null, oee: null, meta: 85, hasRecords: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dm = calculateDayMetrics(iso, calendarLineId, records);
      const hasAnyShift =
        dm.shiftsSummary['3T'].exists ||
        dm.shiftsSummary['1T'].exists ||
        dm.shiftsSummary['2T'].exists;

      cells.push({
        day: d,
        iso,
        oee: dm.oeePercent,
        meta: dm.weightedMetaOee,
        hasRecords: hasAnyShift && dm.oeePercent !== null,
      });
    }

    return cells;
  }, [calYear, calMonth, calendarLineId, records]);

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const activeCalLine = lines.find((l) => l.id === calendarLineId);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* Left: Dark Tactile "Atividade Diária" Calendar Widget (inspired by attached reference) */}
      <div className="bento-card xl:col-span-4 bg-[#161618] dark:bg-[#19191C] text-white border border-zinc-800 p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-white">Atividade Diária</h2>
            <p className="text-xs text-zinc-400">
              Desempenho diário · {activeCalLine?.code || 'Linha'}
            </p>
          </div>
          <select
            value={calendarLineId}
            onChange={(e) => setCalendarLineId(e.target.value)}
            aria-label="Filtrar linha no calendário"
            className="h-8 px-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-mono font-semibold text-white cursor-pointer"
          >
            {lines.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code}
              </option>
            ))}
          </select>
        </div>

        {/* Month Switcher */}
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-200">
            {MONTH_NAMES[calMonth]} {calYear}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Mês anterior"
              className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-300 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Próximo mês"
              className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-300 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[10px] font-medium text-zinc-500">
          {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
            <div key={i}>{d}</div>
          ))}
        </div>

        {/* Calendar Circles */}
        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {calendarDays.map((cell, idx) => {
            if (!cell.day || !cell.iso) {
              return <div key={idx} className="aspect-square" />;
            }

            const isSelected = cell.iso === selectedDate;
            const isAbove = cell.hasRecords && cell.oee !== null && cell.oee >= cell.meta;
            const isBelow = cell.hasRecords && cell.oee !== null && cell.oee < cell.meta;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => onOpenRecord(cell.iso!, calendarLineId, '1T')}
                title={
                  cell.hasRecords && cell.oee !== null
                    ? `${formatDateBR(cell.iso)} — OEE Dia: ${formatNumber(cell.oee, 1)}%`
                    : `${formatDateBR(cell.iso)} — Abrir apontamento`
                }
                className={`aspect-square rounded-full flex items-center justify-center text-xs font-semibold tabular-nums transition-transform hover:scale-105 cursor-pointer ${
                  isAbove
                    ? 'bg-[#B6F022] text-zinc-950'
                    : isBelow
                    ? 'bg-[#EF4444] text-white'
                    : 'bg-zinc-900/90 text-zinc-400 hover:bg-zinc-800 hover:text-white'
                } ${isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#161618]' : ''}`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-5 pt-4 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B6F022]" />
              ≥ Meta
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />
              &lt; Meta
            </span>
          </div>
          <span>Clique no dia para abrir</span>
        </div>
      </div>

      {/* Right: Filterable Shift History Table */}
      <div className="bento-card xl:col-span-8 bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              Histórico de Apontamentos
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {historyRows.length} registros salvos localmente neste dispositivo
            </p>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar SKU, linha, data..."
                className="h-9 w-44 pl-8 pr-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none"
              />
            </div>

            <select
              value={filterLine}
              onChange={(e) => setFilterLine(e.target.value)}
              className="h-9 px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer"
            >
              <option value="ALL">Todas as linhas</option>
              {lines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code}
                </option>
              ))}
            </select>

            <select
              value={filterShift}
              onChange={(e) => setFilterShift(e.target.value)}
              className="h-9 px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer"
            >
              <option value="ALL">Todos turnos</option>
              <option value="3T">3T</option>
              <option value="1T">1T</option>
              <option value="2T">2T</option>
            </select>
          </div>
        </div>

        {historyRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Nenhum apontamento encontrado para os filtros aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50/80 dark:bg-zinc-900/50 border-b border-zinc-100 dark:border-zinc-800 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  <th className="py-2.5 px-4">Data / Turno</th>
                  <th className="py-2.5 px-4">Linha & SKU</th>
                  <th className="py-2.5 px-4 text-right">Caixas</th>
                  <th className="py-2.5 px-4 text-right">Paradas</th>
                  <th className="py-2.5 px-4 text-right">OEE Real</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                {historyRows.map(({ record, line, metrics }) => {
                  const oeeColor =
                    metrics.status === 'above'
                      ? 'text-[#15803D] dark:text-[#B6F022]'
                      : metrics.status === 'below'
                      ? 'text-[#DC2626] dark:text-[#EF4444]'
                      : 'text-zinc-500 dark:text-zinc-400';

                  return (
                    <tr
                      key={record.id}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-semibold text-zinc-950 dark:text-white tabular-nums">
                          {formatDateBR(record.date)}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Turno {record.shiftCode} · {metrics.loggedSlots}/{metrics.programmedSlots}h
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {line?.code || '—'} ·{' '}
                          <span className="font-mono">{record.skuCode || 'Sem SKU'}</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                          {record.isShiftUnscheduled
                            ? `Desprogramado: ${record.shiftUnscheduledReason}`
                            : record.skuName || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {record.isShiftUnscheduled
                          ? '—'
                          : formatNumber(metrics.totalGoodBoxes, 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                        {metrics.downtimeMinutes > 0 ? `${metrics.downtimeMinutes} min` : '0 min'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className={`font-mono text-sm font-bold tabular-nums ${oeeColor}`}>
                          {record.isShiftUnscheduled
                            ? 'Desp.'
                            : metrics.oeePercent !== null
                            ? `${formatNumber(metrics.oeePercent, 1)}%`
                            : '—'}
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          Meta {formatNumber(record.metaOee, 0)}%
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRecord(record.date, record.lineId, record.shiftCode)
                            }
                            title="Abrir apontamento"
                            className="h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            Abrir
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportRecord(record)}
                            title="Exportar relatório"
                            className="h-8 w-8 rounded-lg text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                          >
                            <FileDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(record.id)}
                            title="Excluir registro"
                            className="h-8 w-8 rounded-lg text-zinc-400 hover:text-[#E03B14] hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
