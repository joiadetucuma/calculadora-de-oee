import React, { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DayMetrics, ShiftCode, ShiftRecord } from '../types/oee';
import {
  calculateHourlyMetrics,
  calculatePareto,
  formatDateBR,
  formatNumber,
} from '../utils/oeeCalculations';

interface RealTimeChartsViewProps {
  record: ShiftRecord;
  dayRecords: ShiftRecord[];
  dayMetrics: DayMetrics;
  lineCode: string;
  isDark: boolean;
}

export const RealTimeChartsView: React.FC<RealTimeChartsViewProps> = ({
  record,
  dayRecords,
  dayMetrics,
  lineCode,
  isDark,
}) => {
  const [scope, setScope] = useState<'shift' | 'day'>('shift');

  const activeRecords = scope === 'shift' ? [record] : dayRecords;
  const paretoData = useMemo(() => calculatePareto(activeRecords), [activeRecords]);

  const hourlyChartData = useMemo(() => {
    if (scope === 'shift') {
      return record.entries.map((entry) => {
        const m = calculateHourlyMetrics(entry, record);
        return {
          name: entry.start,
          fullLabel: entry.label,
          oee: m.oeePercent !== null ? Number(m.oeePercent.toFixed(1)) : 0,
          hasData: m.oeePercent !== null,
          meta: m.effectiveMetaOee,
          produced: m.goodBoxes,
          target: Math.round(m.targetBoxes),
          cap100: Math.round(m.cap100Boxes),
          downtime: m.downtimeMinutes,
          status: m.status,
        };
      });
    }

    // Full day sequence: 3T -> 1T -> 2T
    const orderedShifts: ShiftCode[] = ['3T', '1T', '2T'];
    const items: Array<{
      name: string;
      fullLabel: string;
      oee: number;
      hasData: boolean;
      meta: number;
      produced: number;
      target: number;
      cap100: number;
      downtime: number;
      status: string;
    }> = [];

    for (const sc of orderedShifts) {
      const rec = dayRecords.find((r) => r.shiftCode === sc);
      if (!rec) continue;
      for (const entry of rec.entries) {
        const m = calculateHourlyMetrics(entry, rec);
        items.push({
          name: `${sc} ${entry.start}`,
          fullLabel: `${sc} · ${entry.label}`,
          oee: m.oeePercent !== null ? Number(m.oeePercent.toFixed(1)) : 0,
          hasData: m.oeePercent !== null,
          meta: m.effectiveMetaOee,
          produced: m.goodBoxes,
          target: Math.round(m.targetBoxes),
          cap100: Math.round(m.cap100Boxes),
          downtime: m.downtimeMinutes,
          status: m.status,
        });
      }
    }
    return items;
  }, [scope, record, dayRecords]);

  const shiftCompareData = useMemo(() => {
    const order: ShiftCode[] = ['3T', '1T', '2T'];
    return order.map((sc) => {
      const s = dayMetrics.shiftsSummary[sc];
      return {
        shift: sc,
        oee: s.oeePercent !== null ? Number(s.oeePercent.toFixed(1)) : 0,
        boxes: s.producedBoxes,
        downtime: s.downtimeMinutes,
        isUnscheduled: s.isUnscheduled,
        hasData: s.oeePercent !== null,
      };
    });
  }, [dayMetrics]);

  const gridStroke = isDark ? '#27272A' : '#E4E4E7';
  const tickColor = isDark ? '#A1A1AA' : '#71717A';
  const tooltipBg = isDark ? '#18181B' : '#FFFFFF';
  const tooltipBorder = isDark ? '#27272A' : '#E4E4E7';
  const tooltipText = isDark ? '#FAFAFA' : '#18181B';
  const greenBar = isDark ? '#B6F022' : '#16A34A';
  const redBar = isDark ? '#EF4444' : '#DC2626';
  const mutedBar = isDark ? '#27272A' : '#E4E4E7';

  const targetReference = scope === 'shift' ? record.metaOee : dayMetrics.weightedMetaOee;

  return (
    <div className="space-y-4">
      {/* Scope Switcher Header */}
      <div className="bento-card bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Gráficos de Desempenho em Tempo Real
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {lineCode} · {formatDateBR(record.date)} ·{' '}
            {scope === 'shift' ? `Turno ${record.shiftCode}` : 'Consolidado Diário (3T + 1T + 2T)'}
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScope('shift')}
            className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              scope === 'shift'
                ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
            }`}
          >
            Turno Atual ({record.shiftCode})
          </button>
          <button
            type="button"
            onClick={() => setScope('day')}
            className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              scope === 'day'
                ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
            }`}
          >
            Dia Completo
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Chart 1: Hourly OEE % vs Meta */}
        <div className="bento-card xl:col-span-7 bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                OEE Hora a Hora (%) vs Meta
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Linha tracejada indica a meta de {formatNumber(targetReference, 1)}%
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
              <span>Verde: ≥ Meta</span>
              <span>·</span>
              <span>Vermelho: &lt; Meta</span>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={hourlyChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 115]}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 14,
                    color: tooltipText,
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value) || 0;
                    if (name === 'oee') return [`${formatNumber(num, 1)}%`, 'OEE Real'];
                    return [String(value), String(name)];
                  }}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullLabel || ''
                  }
                />
                <ReferenceLine
                  y={targetReference}
                  stroke={isDark ? '#FAFAFA' : '#18181B'}
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                />
                <Bar dataKey="oee" radius={[8, 8, 2, 2]} maxBarSize={40}>
                  {hourlyChartData.map((entry, idx) => {
                    const fill = !entry.hasData
                      ? mutedBar
                      : entry.status === 'above'
                      ? greenBar
                      : redBar;
                    return <Cell key={idx} fill={fill} />;
                  })}
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Downtime Pareto */}
        <div className="bento-card xl:col-span-5 bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
              Pareto de Paradas por Motivo
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Minutos perdidos e participação acumulada (%)
            </p>
          </div>

          {paretoData.length === 0 ? (
            <div className="flex-1 min-h-64 flex flex-col items-center justify-center text-center p-6 rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 border border-dashed border-zinc-200 dark:border-zinc-800">
              <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Nenhuma parada apontada neste período
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Adicione paradas nos registros hora a hora para visualizar os principais ofensores.
              </p>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={paretoData}
                  margin={{ top: 10, right: 8, left: -14, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fill: tickColor, fontSize: 10 }}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                    interval={0}
                    tickFormatter={(val: string) =>
                      val.length > 13 ? `${val.slice(0, 12)}…` : val
                    }
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: tickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}m`}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: 14,
                      color: tooltipText,
                      fontSize: 12,
                    }}
                    formatter={(value: unknown, name: unknown) => {
                      const num = Number(value) || 0;
                      if (name === 'minutes') return [`${num} min`, 'Tempo parado'];
                      if (name === 'cumulativePercent')
                        return [`${formatNumber(num, 1)}%`, '% Acumulado'];
                      return [String(value), String(name)];
                    }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="minutes"
                    fill={redBar}
                    radius={[8, 8, 2, 2]}
                    maxBarSize={36}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="cumulativePercent"
                    stroke={isDark ? '#FAFAFA' : '#18181B'}
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: isDark ? '#FAFAFA' : '#18181B' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 3: Produced Boxes vs Target vs 100% Cap */}
        <div className="bento-card xl:col-span-7 bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 p-5">
          <div className="mb-4">
            <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
              Volume de Caixas — Real vs Meta vs Capacidade 100%
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Comparação horária de caixas boas produzidas frente à meta calculada automaticamente
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={hourlyChartData} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 14,
                    color: tooltipText,
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value) || 0;
                    if (name === 'produced') return [`${formatNumber(num, 0)} cx`, 'Real Produzido'];
                    if (name === 'target') return [`${formatNumber(num, 0)} cx`, 'Meta (cx)'];
                    if (name === 'cap100') return [`${formatNumber(num, 0)} cx`, 'Capacidade 100%'];
                    return [String(value), String(name)];
                  }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                />
                <Bar
                  dataKey="produced"
                  fill={isDark ? '#F4F4F5' : '#18181B'}
                  radius={[7, 7, 2, 2]}
                  maxBarSize={34}
                />
                <Line
                  type="monotone"
                  dataKey="target"
                  stroke={greenBar}
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="cap100"
                  stroke={tickColor}
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Daily Shift Comparison (3T / 1T / 2T) */}
        <div className="bento-card xl:col-span-5 bg-white dark:bg-[#19191C] border border-zinc-200/80 dark:border-zinc-800/90 p-5">
          <div className="mb-4">
            <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
              Comparativo por Turno — {formatDateBR(record.date)}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Evolução consolidada dos turnos 3T, 1T e 2T na linha {lineCode}
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={shiftCompareData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="shift"
                  tick={{ fill: tickColor, fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 110]}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 14,
                    color: tooltipText,
                    fontSize: 12,
                  }}
                  formatter={(value: unknown) => [`${formatNumber(Number(value) || 0, 1)}%`, 'OEE do Turno']}
                />
                <ReferenceLine
                  y={dayMetrics.weightedMetaOee}
                  stroke={isDark ? '#FAFAFA' : '#18181B'}
                  strokeDasharray="5 5"
                />
                <Bar dataKey="oee" radius={[10, 10, 2, 2]} maxBarSize={56}>
                  {shiftCompareData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        !entry.hasData
                          ? mutedBar
                          : entry.oee >= dayMetrics.weightedMetaOee
                          ? greenBar
                          : redBar
                      }
                    />
                  ))}
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
