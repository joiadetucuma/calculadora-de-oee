import React, { forwardRef } from 'react';
import {
  DayMetrics,
  ProductionLine,
  ShiftCode,
  ShiftConfig,
  ShiftRecord,
} from '../types/oee';
import {
  calcCap100Boxes,
  calcTargetBoxes,
  calculateHourlyMetrics,
  calculatePareto,
  calculateShiftMetrics,
  formatDateBR,
  formatNumber,
} from '../utils/oeeCalculations';

export type ReportScope = 'shift' | 'day';

interface ExecutiveReportTemplateProps {
  scope: ReportScope;
  record: ShiftRecord;
  dayRecords: ShiftRecord[];
  dayMetrics: DayMetrics;
  line: ProductionLine | undefined;
  shiftConfigs: Record<ShiftCode, ShiftConfig>;
}

/**
 * Standardized executive report layout.
 * Always renders in a fixed, clean high-contrast Light corporate layout
 * using explicit hex colors regardless of the app's active Light/Dark theme,
 * ensuring identical PDF and PNG outputs for leadership reporting.
 */
export const ExecutiveReportTemplate = forwardRef<
  HTMLDivElement,
  ExecutiveReportTemplateProps
>(({ scope, record, dayRecords, dayMetrics, line, shiftConfigs }, ref) => {
  const shiftMetrics = calculateShiftMetrics(record);
  const shiftCfg = shiftConfigs[record.shiftCode];
  const activeRecords = scope === 'shift' ? [record] : dayRecords;
  const pareto = calculatePareto(activeRecords);

  const capPerHour = calcCap100Boxes(record.tmax, record.pun, 60);
  const targetPerHour = calcTargetBoxes(capPerHour, record.metaOee);

  // Build flat hourly rows for table and SVG chart
  const orderedShifts: ShiftCode[] = ['3T', '1T', '2T'];
  const rows: Array<{
    shiftCode: ShiftCode;
    label: string;
    shortLabel: string;
    durationMinutes: number;
    skuCode: string;
    lotDisplay: string;
    lotChanged: boolean;
    orderChanged: boolean;
    reducedSpeedText: string;
    produced: number | null;
    target: number;
    cap100: number;
    oee: number | null;
    downtime: number;
    stopsText: string;
    impactNote: string;
    isUnscheduled: boolean;
    unscheduledReason: string;
    status: string;
  }> = [];

  const sourceRecords =
    scope === 'shift'
      ? [record]
      : orderedShifts
          .map((sc) => dayRecords.find((r) => r.shiftCode === sc))
          .filter((r): r is ShiftRecord => Boolean(r));

  for (const rec of sourceRecords) {
    let runningLot = rec.lotNumber || '';
    let runningOrder = rec.orderNumber || '';
    for (const entry of rec.entries) {
      const hm = calculateHourlyMetrics(entry, rec);
      const isUnsched = rec.isShiftUnscheduled || entry.isUnscheduled;
      const reason = rec.isShiftUnscheduled
        ? rec.shiftUnscheduledReason
        : entry.unscheduledReason;
      if (entry.lotChanged && entry.lotNumber?.trim()) {
        runningLot = entry.lotNumber;
      }
      if (entry.orderChanged && entry.orderNumber?.trim()) {
        runningOrder = entry.orderNumber;
      }
      const stopsText = entry.stops
        .map((s) => `${s.category} (${s.minutes}m${s.impactDescription ? `: ${s.impactDescription}` : ''})`)
        .join('; ');
      const reducedSpeedText = entry.reducedSpeed
        ? `Vel. reduzida${entry.reducedSpeedReason ? `: ${entry.reducedSpeedReason}` : ''}`
        : '';

      rows.push({
        shiftCode: rec.shiftCode,
        label: entry.label,
        shortLabel: scope === 'day' ? `${rec.shiftCode} ${entry.start}` : entry.start,
        durationMinutes: entry.durationMinutes,
        skuCode: entry.skuCode || rec.skuCode || '—',
        lotDisplay: [runningLot, runningOrder].filter(Boolean).join(' / ') || '—',
        lotChanged: Boolean(entry.lotChanged),
        orderChanged: Boolean(entry.orderChanged),
        reducedSpeedText,
        produced: isUnsched ? null : entry.producedBoxes,
        target: hm.targetBoxes,
        cap100: hm.cap100Boxes,
        oee: hm.oeePercent,
        downtime: hm.downtimeMinutes,
        stopsText,
        impactNote: entry.impactNote,
        isUnscheduled: isUnsched,
        unscheduledReason: reason,
        status: hm.status,
      });
    }
  }

  const headlineOee =
    scope === 'shift' ? shiftMetrics.oeePercent : dayMetrics.oeePercent;
  const headlineMeta =
    scope === 'shift' ? shiftMetrics.targetMetaOee : dayMetrics.weightedMetaOee;
  const headlineBoxes =
    scope === 'shift' ? shiftMetrics.totalGoodBoxes : dayMetrics.totalGoodBoxes;
  const headlineDowntime =
    scope === 'shift' ? shiftMetrics.downtimeMinutes : dayMetrics.downtimeMinutes;
  const headlineDisp =
    scope === 'shift' ? shiftMetrics.availabilityPercent : dayMetrics.availabilityPercent;
  const headlinePerf =
    scope === 'shift' ? shiftMetrics.performancePercent : dayMetrics.performancePercent;
  const headlineQual =
    scope === 'shift' ? shiftMetrics.qualityPercent : dayMetrics.qualityPercent;

  // SVG Bar Chart geometry
  const svgW = 840;
  const svgH = 190;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxY = 110;
  const barSlotW = rows.length > 0 ? plotW / rows.length : plotW;
  const barW = Math.min(36, Math.max(10, barSlotW * 0.62));
  const metaY = padT + plotH * (1 - Math.min(maxY, headlineMeta) / maxY);

  const nowStamp = new Date().toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  const unscheduledItems = rows.filter((r) => r.isUnscheduled);

  return (
    <div
      ref={ref}
      style={{
        width: '920px',
        backgroundColor: '#FFFFFF',
        color: '#141416',
        fontFamily: '"Poppins", -apple-system, BlinkMacSystemFont, sans-serif',
        padding: '36px 40px',
        boxSizing: 'border-box',
      }}
    >
      {/* Top Executive Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          paddingBottom: '20px',
          borderBottom: '2px solid #141416',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.08em',
              color: '#FF4F24',
              textTransform: 'uppercase',
            }}
          >
            Relatório Gerencial de Produção · Calculadora de OEE
          </div>
          <h1
            style={{
              margin: '6px 0 4px 0',
              fontSize: '24px',
              fontWeight: 800,
              color: '#141416',
              fontFamily: '"Poppins", sans-serif',
            }}
          >
            {scope === 'shift'
              ? `Desempenho OEE — ${line?.code || 'Linha'} · Turno ${record.shiftCode}`
              : `Consolidado Diário OEE — ${line?.code || 'Linha'}`}
          </h1>
          <div style={{ fontSize: '12px', color: '#52525B' }}>
            {line?.name || ''} · Data: <strong style={{ color: '#141416' }}>{formatDateBR(record.date)}</strong>
            {scope === 'shift' && (
              <>
                {' '}
                · Horário: {shiftCfg.startTime} às {shiftCfg.endTime} ({shiftCfg.totalMinutes} min)
              </>
            )}
          </div>
        </div>

        <div style={{ textAlign: 'right', fontSize: '11px', color: '#52525B', lineHeight: 1.65 }}>
          <div>
            Emitido em: <strong style={{ color: '#141416' }}>{nowStamp}</strong>
          </div>
          {scope === 'shift' && (
            <>
              <div>
                SKU Principal:{' '}
                <strong style={{ color: '#141416' }}>
                  {record.skuCode || '—'}
                </strong>{' '}
                {record.skuName ? `(${record.skuName})` : ''}
              </div>
              {(record.lotNumber || record.orderNumber) && (
                <div>
                  Lote: <strong style={{ color: '#141416' }}>{record.lotNumber || '—'}</strong> · Ordem:{' '}
                  <strong style={{ color: '#141416' }}>{record.orderNumber || '—'}</strong>
                </div>
              )}
              <div>
                Tmax: {record.tmax} un/min · PUN: {record.pun} un/cx · 100%: {formatNumber(capPerHour, 0)} cx/h
              </div>
            </>
          )}
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '12px',
          marginTop: '20px',
        }}
      >
        <div
          style={{
            backgroundColor: '#141416',
            color: '#FFFFFF',
            borderRadius: '14px',
            padding: '16px',
          }}
        >
          <div style={{ fontSize: '11px', color: '#A1A1AA' }}>
            {scope === 'shift' ? `OEE do Turno (${record.shiftCode})` : 'OEE Consolidado do Dia'}
          </div>
          <div
            style={{
              marginTop: '6px',
              fontSize: '28px',
              fontWeight: 800,
              fontFamily: '"Poppins", sans-serif',
              color:
                headlineOee === null
                  ? '#A1A1AA'
                  : headlineOee >= headlineMeta
                  ? '#B6F022'
                  : '#FF5A32',
            }}
          >
            {headlineOee !== null ? `${formatNumber(headlineOee, 1)}%` : '—'}
          </div>
          <div style={{ marginTop: '4px', fontSize: '11px', color: '#D4D4D8' }}>
            Meta: {formatNumber(headlineMeta, 1)}%
            {headlineOee !== null
              ? ` (${headlineOee - headlineMeta >= 0 ? '+' : ''}${formatNumber(
                  headlineOee - headlineMeta,
                  1
                )} pp)`
              : ''}
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#F8F8F9',
            border: '1px solid #E4E4E7',
            borderRadius: '14px',
            padding: '16px',
          }}
        >
          <div style={{ fontSize: '11px', color: '#71717A' }}>Volume Produzido (Boas)</div>
          <div
            style={{
              marginTop: '6px',
              fontSize: '24px',
              fontWeight: 800,
              fontFamily: '"Poppins", sans-serif',
              color: '#141416',
            }}
          >
            {formatNumber(headlineBoxes, 0)}{' '}
            <span style={{ fontSize: '12px', fontWeight: 500, color: '#71717A' }}>cx</span>
          </div>
          <div style={{ marginTop: '4px', fontSize: '11px', color: '#52525B' }}>
            Meta/h ref.: {formatNumber(targetPerHour, 0)} cx
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#F8F8F9',
            border: '1px solid #E4E4E7',
            borderRadius: '14px',
            padding: '16px',
          }}
        >
          <div style={{ fontSize: '11px', color: '#71717A' }}>Pilares OEE (D / P / Q)</div>
          <div
            style={{
              marginTop: '8px',
              fontSize: '14px',
              fontWeight: 700,
              fontFamily: '"Poppins", sans-serif',
              color: '#141416',
              lineHeight: 1.5,
            }}
          >
            D: {headlineDisp !== null ? `${formatNumber(headlineDisp, 1)}%` : '—'} · P:{' '}
            {headlinePerf !== null ? `${formatNumber(headlinePerf, 1)}%` : '—'}
          </div>
          <div
            style={{
              fontSize: '12px',
              fontFamily: '"Poppins", sans-serif',
              color: '#52525B',
            }}
          >
            Qualidade: {headlineQual !== null ? `${formatNumber(headlineQual, 1)}%` : '—'}
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#F8F8F9',
            border: '1px solid #E4E4E7',
            borderRadius: '14px',
            padding: '16px',
          }}
        >
          <div style={{ fontSize: '11px', color: '#71717A' }}>Paradas & OEE do Dia</div>
          <div
            style={{
              marginTop: '6px',
              fontSize: '24px',
              fontWeight: 800,
              fontFamily: '"Poppins", sans-serif',
              color: headlineDowntime > 0 ? '#E03B14' : '#141416',
            }}
          >
            {formatNumber(headlineDowntime, 0)}{' '}
            <span style={{ fontSize: '12px', fontWeight: 500, color: '#71717A' }}>min</span>
          </div>
          <div style={{ marginTop: '4px', fontSize: '11px', color: '#52525B' }}>
            OEE Dia ({line?.code}):{' '}
            <strong>
              {dayMetrics.oeePercent !== null
                ? `${formatNumber(dayMetrics.oeePercent, 1)}%`
                : '—'}
            </strong>
          </div>
        </div>
      </div>

      {/* Inline SVG Performance Chart (Always sharp, zero async rendering issues) */}
      <div
        style={{
          marginTop: '20px',
          padding: '16px',
          borderRadius: '14px',
          border: '1px solid #E4E4E7',
          backgroundColor: '#FFFFFF',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '8px',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#141416' }}>
            Evolução OEE Hora a Hora (%) — Linha de Meta {formatNumber(headlineMeta, 1)}%
          </div>
          <div style={{ fontSize: '11px', color: '#71717A' }}>
            Verde: ≥ Meta · Vermelho: &lt; Meta
          </div>
        </div>

        <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
          {/* Horizontal gridlines */}
          {[0, 25, 50, 75, 100].map((val) => {
            const y = padT + plotH * (1 - val / maxY);
            return (
              <g key={val}>
                <line
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke="#E4E4E7"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#71717A"
                  fontFamily="Poppins, sans-serif"
                >
                  {val}%
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {rows.map((r, i) => {
            const cx = padL + i * barSlotW + barSlotW / 2;
            const x = cx - barW / 2;
            const val = r.oee !== null ? Math.min(maxY, Math.max(0, r.oee)) : 0;
            const h = (val / maxY) * plotH;
            const y = padT + plotH - h;
            const fill =
              r.isUnscheduled || r.oee === null
                ? '#E4E4E7'
                : r.status === 'above'
                ? '#16A34A'
                : '#DC2626';

            return (
              <g key={i}>
                <rect
                  x={x}
                  y={r.oee !== null ? y : padT + plotH - 4}
                  width={barW}
                  height={r.oee !== null ? Math.max(2, h) : 4}
                  rx={4}
                  fill={fill}
                />
                {r.oee !== null && rows.length <= 16 && (
                  <text
                    x={cx}
                    y={Math.max(padT + 10, y - 5)}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="#141416"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatNumber(r.oee, 0)}%
                  </text>
                )}
                <text
                  x={cx}
                  y={svgH - 12}
                  textAnchor="middle"
                  fontSize={rows.length > 14 ? '8' : '9.5'}
                  fill="#52525B"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {r.shortLabel}
                </text>
              </g>
            );
          })}

          {/* Meta Reference Line */}
          <line
            x1={padL}
            y1={metaY}
            x2={svgW - padR}
            y2={metaY}
            stroke="#141416"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
        </svg>
      </div>

      {/* Hourly Table */}
      <div style={{ marginTop: '20px' }}>
        <div style={{ fontSize: '13px', fontWeight: 700, color: '#141416', marginBottom: '8px' }}>
          Detalhamento Hora a Hora
        </div>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '11px',
            border: '1px solid #E4E4E7',
          }}
        >
          <thead>
            <tr style={{ backgroundColor: '#F4F4F5', color: '#3F3F46' }}>
              {scope === 'day' && (
                <th style={{ padding: '8px 8px', textAlign: 'left', borderBottom: '1px solid #E4E4E7' }}>
                  Turno
                </th>
              )}
              <th style={{ padding: '8px 8px', textAlign: 'left', borderBottom: '1px solid #E4E4E7' }}>
                Faixa Horária
              </th>
              <th style={{ padding: '8px 8px', textAlign: 'left', borderBottom: '1px solid #E4E4E7' }}>
                SKU / Lote
              </th>
              <th style={{ padding: '8px 8px', textAlign: 'right', borderBottom: '1px solid #E4E4E7' }}>
                Real (cx)
              </th>
              <th style={{ padding: '8px 8px', textAlign: 'right', borderBottom: '1px solid #E4E4E7' }}>
                Meta (cx)
              </th>
              <th style={{ padding: '8px 8px', textAlign: 'right', borderBottom: '1px solid #E4E4E7' }}>
                100% (cx)
              </th>
              <th style={{ padding: '8px 8px', textAlign: 'right', borderBottom: '1px solid #E4E4E7' }}>
                OEE (%)
              </th>
              <th style={{ padding: '8px 8px', textAlign: 'right', borderBottom: '1px solid #E4E4E7' }}>
                Paradas
              </th>
              <th style={{ padding: '8px 8px', textAlign: 'left', borderBottom: '1px solid #E4E4E7' }}>
                Motivos / Impacto / Justificativa
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const oeeColor =
                r.status === 'above'
                  ? '#15803D'
                  : r.status === 'below'
                  ? '#DC2626'
                  : '#71717A';

              return (
                <tr
                  key={idx}
                  style={{
                    backgroundColor: r.isUnscheduled
                      ? '#F4F4F5'
                      : idx % 2 === 0
                      ? '#FFFFFF'
                      : '#FAFAFA',
                    borderBottom: '1px solid #F0F0F2',
                  }}
                >
                  {scope === 'day' && (
                    <td
                      style={{
                        padding: '7px 8px',
                        fontWeight: 700,
                        fontFamily: '"Poppins", sans-serif',
                      }}
                    >
                      {r.shiftCode}
                    </td>
                  )}
                  <td
                    style={{
                      padding: '7px 8px',
                      fontFamily: '"Poppins", sans-serif',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {r.label}
                  </td>
                  <td
                    style={{
                      padding: '7px 8px',
                    }}
                  >
                    <div style={{ fontWeight: 600 }}>{r.skuCode}</div>
                    <div
                      style={{
                        fontSize: '10px',
                        color: r.lotChanged || r.orderChanged ? '#DC2626' : '#71717A',
                      }}
                    >
                      {r.lotChanged || r.orderChanged ? '⇄ ' : ''}
                      {r.lotDisplay}
                    </div>
                  </td>
                  <td
                    style={{
                      padding: '7px 8px',
                      textAlign: 'right',
                      fontWeight: 700,
                      fontFamily: '"Poppins", sans-serif',
                    }}
                  >
                    {r.isUnscheduled ? 'Desp.' : r.produced !== null ? formatNumber(r.produced, 0) : '—'}
                  </td>
                  <td
                    style={{
                      padding: '7px 8px',
                      textAlign: 'right',
                      fontFamily: '"Poppins", sans-serif',
                      color: '#52525B',
                    }}
                  >
                    {r.isUnscheduled ? '—' : formatNumber(r.target, 0)}
                  </td>
                  <td
                    style={{
                      padding: '7px 8px',
                      textAlign: 'right',
                      fontFamily: '"Poppins", sans-serif',
                      color: '#71717A',
                    }}
                  >
                    {r.isUnscheduled ? '—' : formatNumber(r.cap100, 0)}
                  </td>
                  <td
                    style={{
                      padding: '7px 8px',
                      textAlign: 'right',
                      fontWeight: 700,
                      fontFamily: '"Poppins", sans-serif',
                      color: oeeColor,
                    }}
                  >
                    {r.isUnscheduled
                      ? 'Desp.'
                      : r.oee !== null
                      ? `${formatNumber(r.oee, 1)}%`
                      : '—'}
                  </td>
                  <td
                    style={{
                      padding: '7px 8px',
                      textAlign: 'right',
                      fontFamily: '"Poppins", sans-serif',
                      color: r.downtime > 0 ? '#DC2626' : '#71717A',
                    }}
                  >
                    {r.downtime > 0 ? `${r.downtime} min` : '0 min'}
                  </td>
                  <td style={{ padding: '7px 8px', color: '#3F3F46', maxWidth: '240px' }}>
                    {r.isUnscheduled
                      ? `Desprogramado: ${r.unscheduledReason}`
                      : [r.stopsText, r.reducedSpeedText, r.impactNote].filter(Boolean).join(' · ') || '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bottom 2-Column Section: Downtime Pareto & Shift Consolidation / Unscheduled Justifications */}
      <div
        style={{
          marginTop: '20px',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '16px',
        }}
      >
        <div
          style={{
            border: '1px solid #E4E4E7',
            borderRadius: '14px',
            padding: '14px 16px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#141416', marginBottom: '10px' }}>
            Principais Ofensores de Parada (Pareto)
          </div>
          {pareto.length === 0 ? (
            <div style={{ fontSize: '11px', color: '#71717A' }}>
              Nenhuma parada registrada neste período.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead>
                <tr style={{ color: '#71717A', borderBottom: '1px solid #E4E4E7' }}>
                  <th style={{ textAlign: 'left', paddingBottom: '6px' }}>Motivo</th>
                  <th style={{ textAlign: 'right', paddingBottom: '6px' }}>Min</th>
                  <th style={{ textAlign: 'right', paddingBottom: '6px' }}>Impacto</th>
                  <th style={{ textAlign: 'right', paddingBottom: '6px' }}>%</th>
                </tr>
              </thead>
              <tbody>
                {pareto.slice(0, 6).map((item) => (
                  <tr key={item.category} style={{ borderBottom: '1px solid #F4F4F5' }}>
                    <td style={{ padding: '5px 0', color: '#141416', fontWeight: 500 }}>
                      {item.category}
                    </td>
                    <td
                      style={{
                        padding: '5px 0',
                        textAlign: 'right',
                        fontFamily: '"Poppins", sans-serif',
                        fontWeight: 700,
                        color: '#DC2626',
                      }}
                    >
                      {item.minutes}m
                    </td>
                    <td
                      style={{
                        padding: '5px 0',
                        textAlign: 'right',
                        fontFamily: '"JetBrains Mono", monospace',
                        color: '#52525B',
                      }}
                    >
                      ~{formatNumber(item.lostBoxes, 0)} cx
                    </td>
                    <td
                      style={{
                        padding: '5px 0',
                        textAlign: 'right',
                        fontFamily: '"JetBrains Mono", monospace',
                      }}
                    >
                      {formatNumber(item.sharePercent, 0)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div
          style={{
            border: '1px solid #E4E4E7',
            borderRadius: '14px',
            padding: '14px 16px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#141416', marginBottom: '10px' }}>
            Resumo dos Turnos do Dia ({formatDateBR(record.date)})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
            {orderedShifts.map((sc) => {
              const s = dayMetrics.shiftsSummary[sc];
              return (
                <div
                  key={sc}
                  style={{
                    backgroundColor: '#F8F8F9',
                    borderRadius: '10px',
                    padding: '10px',
                    border: '1px solid #E4E4E7',
                  }}
                >
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#52525B' }}>{sc}</div>
                  <div
                    style={{
                      marginTop: '4px',
                      fontSize: '16px',
                      fontWeight: 800,
                      fontFamily: '"JetBrains Mono", monospace',
                      color: s.isUnscheduled
                        ? '#71717A'
                        : s.oeePercent === null
                        ? '#A1A1AA'
                        : s.oeePercent >= dayMetrics.weightedMetaOee
                        ? '#4D7C0F'
                        : '#DC2626',
                    }}
                  >
                    {s.isUnscheduled
                      ? 'Desp.'
                      : s.oeePercent !== null
                      ? `${formatNumber(s.oeePercent, 1)}%`
                      : '—'}
                  </div>
                  <div
                    style={{
                      marginTop: '2px',
                      fontSize: '10px',
                      color: '#71717A',
                      fontFamily: '"JetBrains Mono", monospace',
                    }}
                  >
                    {formatNumber(s.producedBoxes, 0)} cx · {s.downtimeMinutes}m
                  </div>
                </div>
              );
            })}
          </div>

          {unscheduledItems.length > 0 && (
            <div style={{ marginTop: '12px', fontSize: '11px', color: '#52525B' }}>
              <strong style={{ color: '#141416' }}>
                Justificativas de desprogramação ({unscheduledItems.length}):
              </strong>{' '}
              {Array.from(new Set(unscheduledItems.map((u) => u.unscheduledReason)))
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>
      </div>

      {/* Executive Footer */}
      <div
        style={{
          marginTop: '22px',
          paddingTop: '12px',
          borderTop: '1px solid #E4E4E7',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '10px',
          color: '#71717A',
        }}
      >
        <span>Modelo padronizado de reporte operacional — Calculadora de OEE</span>
        <span>Fórmula OEE: Caixas Boas ÷ [(Tmax ÷ PUN) × Minutos Programados]</span>
      </div>
    </div>
  );
});

ExecutiveReportTemplate.displayName = 'ExecutiveReportTemplate';
