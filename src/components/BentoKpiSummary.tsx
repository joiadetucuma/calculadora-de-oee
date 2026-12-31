import React from 'react';
import { ParetoItem, ShiftMetrics } from '../types/oee';
import { formatNumber } from '../utils/oeeCalculations';

interface BentoKpiSummaryProps {
  shiftMetrics: ShiftMetrics;
  pareto: ParetoItem[];
  lineCode: string;
  shiftName: string;
  capPerHour: number;
  targetPerHour: number;
}

export const BentoKpiSummary: React.FC<BentoKpiSummaryProps> = ({
  shiftMetrics,
  pareto,
  lineCode,
  shiftName,
  capPerHour,
  targetPerHour,
}) => {
  const oeeVal = shiftMetrics.oeePercent ?? 0;
  const clampedRing = Math.max(0, Math.min(100, oeeVal));
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - clampedRing / 100);

  const filledSegments =
    shiftMetrics.oeePercent === null
      ? 0
      : Math.min(5, Math.max(0, Math.round((oeeVal / 100) * 5)));

  const isAbove = shiftMetrics.status === 'above';
  const isUnscheduled = shiftMetrics.status === 'unscheduled';

  // Strictly green (>= meta) or red (< meta) — never yellow/amber
  const ringStrokeClass = isUnscheduled
    ? 'stroke-zinc-400 dark:stroke-zinc-600'
    : isAbove
    ? 'stroke-[#16A34A] dark:stroke-[#B6F022]'
    : 'stroke-[#DC2626] dark:stroke-[#EF4444]';

  const barFillClass = isUnscheduled
    ? 'bg-zinc-300 dark:bg-zinc-700'
    : isAbove
    ? 'bg-[#16A34A] dark:bg-[#B6F022]'
    : 'bg-[#DC2626] dark:bg-[#EF4444]';

  const oeeValueColor =
    isUnscheduled || shiftMetrics.oeePercent === null
      ? 'text-zinc-950 dark:text-white'
      : isAbove
      ? 'text-[#15803D] dark:text-[#B6F022]'
      : 'text-[#DC2626] dark:text-[#EF4444]';

  // Production bar chart ratios (Real vs Meta vs 100% Cap)
  const refCap =
    shiftMetrics.loggedSlots > 0
      ? shiftMetrics.loggedCap100Boxes
      : shiftMetrics.totalCap100ShiftBoxes || capPerHour;
  const refTarget =
    shiftMetrics.loggedSlots > 0
      ? shiftMetrics.loggedTargetBoxes
      : shiftMetrics.totalTargetShiftBoxes || targetPerHour;
  const maxBarVal = Math.max(refCap, shiftMetrics.totalGoodBoxes, 1);

  const realBarPct = Math.min(100, Math.round((shiftMetrics.totalGoodBoxes / maxBarVal) * 100));
  const targetBarPct = Math.min(100, Math.round((refTarget / maxBarVal) * 100));
  const capBarPct = Math.min(100, Math.round((refCap / maxBarVal) * 100));

  const topParetoItems = pareto.slice(0, 3);
  const maxParetoMin = Math.max(...topParetoItems.map((p) => p.minutes), 1);

  return (
    <section
      aria-label="Resumo gráfico de desempenho OEE da linha"
      className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-[980px] mx-auto"
    >
      {/* Quadrado 1: Gráfico Circular de OEE do Turno */}
      <div className="bento-card bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 p-5 flex flex-col justify-between min-h-[250px]">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            OEE · {lineCode}
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {shiftName}
          </span>
        </div>

        {/* Center Donut Ring Graphic */}
        <div className="my-3 flex items-center justify-between gap-4">
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
              <circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                className="stroke-zinc-100 dark:stroke-zinc-800"
              />
              <circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={
                  shiftMetrics.oeePercent === null ? ringCircumference : ringOffset
                }
                className={`${ringStrokeClass} transition-all duration-300`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-xl font-bold tabular-nums leading-none ${oeeValueColor}`}>
                {isUnscheduled
                  ? 'Desp.'
                  : shiftMetrics.oeePercent !== null
                  ? `${formatNumber(shiftMetrics.oeePercent, 1)}%`
                  : '—'}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {shiftMetrics.loggedSlots}/{shiftMetrics.programmedSlots}h
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
              Meta {formatNumber(shiftMetrics.targetMetaOee, 1)}%
            </div>
            {shiftMetrics.oeePercent !== null && !isUnscheduled && (
              <div className={`text-xs font-semibold mt-0.5 tabular-nums ${oeeValueColor}`}>
                {shiftMetrics.oeePercent - shiftMetrics.targetMetaOee >= 0 ? '+' : ''}
                {formatNumber(shiftMetrics.oeePercent - shiftMetrics.targetMetaOee, 1)} pp
              </div>
            )}

            {/* 5-bar tactile indicator */}
            <div className="mt-3 flex items-end gap-1.5" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((seg) => (
                <div
                  key={seg}
                  className={`flex-1 h-5 rounded-[6px] transition-colors ${
                    seg <= filledSegments
                      ? barFillClass
                      : 'bg-zinc-100 dark:bg-zinc-800'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Footer D / P */}
        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
          <span>
            Disp:{' '}
            <strong className="text-zinc-900 dark:text-zinc-100">
              {shiftMetrics.availabilityPercent !== null
                ? `${formatNumber(shiftMetrics.availabilityPercent, 1)}%`
                : '—'}
            </strong>
          </span>
          <span>
            Perf:{' '}
            <strong className="text-zinc-900 dark:text-zinc-100">
              {shiftMetrics.performancePercent !== null
                ? `${formatNumber(shiftMetrics.performancePercent, 1)}%`
                : '—'}
            </strong>
          </span>
        </div>
      </div>

      {/* Quadrado 2: Gráfico de Barras de Produção vs Meta */}
      <div className="bento-card bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 p-5 flex flex-col justify-between min-h-[250px]">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            Produção
          </span>
          <span
            className={`text-xs font-semibold tabular-nums ${
              shiftMetrics.loggedSlots === 0
                ? 'text-zinc-500 dark:text-zinc-400'
                : shiftMetrics.gapVsTargetBoxes >= 0
                ? 'text-[#15803D] dark:text-[#B6F022]'
                : 'text-[#DC2626] dark:text-[#EF4444]'
            }`}
          >
            {shiftMetrics.loggedSlots === 0
              ? '—'
              : `${shiftMetrics.gapVsTargetBoxes >= 0 ? '+' : ''}${formatNumber(
                  shiftMetrics.gapVsTargetBoxes,
                  0
                )} cx`}
          </span>
        </div>

        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-3xl font-bold tracking-tight tabular-nums text-zinc-950 dark:text-white">
            {formatNumber(shiftMetrics.totalGoodBoxes, 0)}
          </span>
          <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
            caixas
          </span>
        </div>

        {/* Mini 3-Bar Comparison Graphic (Real / Meta / 100%) */}
        <div className="my-3 h-20 flex items-end justify-between gap-3 px-1">
          <div className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
            <div className="w-full bg-zinc-100 dark:bg-zinc-800/80 rounded-lg h-14 flex items-end overflow-hidden">
              <div
                className={`w-full rounded-lg transition-all duration-300 ${
                  shiftMetrics.gapVsTargetBoxes >= 0 && shiftMetrics.loggedSlots > 0
                    ? 'bg-[#16A34A] dark:bg-[#B6F022]'
                    : 'bg-[#DC2626] dark:bg-[#EF4444]'
                }`}
                style={{ height: `${Math.max(8, realBarPct)}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              Real
            </span>
          </div>

          <div className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
            <div className="w-full bg-zinc-100 dark:bg-zinc-800/80 rounded-lg h-14 flex items-end overflow-hidden">
              <div
                className="w-full rounded-lg bg-zinc-800 dark:bg-zinc-300 transition-all duration-300"
                style={{ height: `${Math.max(8, targetBarPct)}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              Meta
            </span>
          </div>

          <div className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
            <div className="w-full bg-zinc-100 dark:bg-zinc-800/80 rounded-lg h-14 flex items-end overflow-hidden">
              <div
                className="w-full rounded-lg bg-zinc-300 dark:bg-zinc-600 transition-all duration-300"
                style={{ height: `${Math.max(8, capBarPct)}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              100%
            </span>
          </div>
        </div>

        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
          <span>
            Meta/h:{' '}
            <strong className="text-zinc-900 dark:text-zinc-100">
              {formatNumber(targetPerHour, 0)} cx
            </strong>
          </span>
          <span>
            100%/h:{' '}
            <strong className="text-zinc-900 dark:text-zinc-100">
              {formatNumber(capPerHour, 0)} cx
            </strong>
          </span>
        </div>
      </div>

      {/* Quadrado 3: Gráfico de Paradas & Impacto */}
      <div className="bento-card bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 p-5 flex flex-col justify-between min-h-[250px]">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            Paradas
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            ~{formatNumber(shiftMetrics.totalDowntimeLostBoxes, 0)} cx perdidas
          </span>
        </div>

        <div className="mt-1 flex items-baseline gap-1.5">
          <span
            className={`text-3xl font-bold tracking-tight tabular-nums ${
              shiftMetrics.downtimeMinutes > 0
                ? 'text-[#DC2626] dark:text-[#EF4444]'
                : 'text-zinc-950 dark:text-white'
            }`}
          >
            {formatNumber(shiftMetrics.downtimeMinutes, 0)}
          </span>
          <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
            min
          </span>
        </div>

        {/* Mini Horizontal Pareto Graphic */}
        <div className="my-3 space-y-2">
          {topParetoItems.length === 0 ? (
            <div className="h-20 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400 text-center px-3">
              Sem paradas apontadas neste turno
            </div>
          ) : (
            topParetoItems.map((item) => {
              const widthPct = Math.max(12, Math.round((item.minutes / maxParetoMin) * 100));
              return (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-700 dark:text-zinc-300 truncate">
                      {item.category}
                    </span>
                    <span className="font-semibold text-[#DC2626] dark:text-[#EF4444] tabular-nums shrink-0">
                      {item.minutes}m
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#DC2626] dark:bg-[#EF4444] transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
          <span>Principal ofensor</span>
          <strong className="text-zinc-900 dark:text-zinc-100 truncate max-w-[140px]">
            {topParetoItems[0]?.category || 'Nenhum'}
          </strong>
        </div>
      </div>
    </section>
  );
};
