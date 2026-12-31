import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  Clock,
  Gauge,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { DowntimeStop, HourlyEntry, ShiftRecord, SkuItem } from '../types/oee';
import { calculateHourlyMetrics, formatNumber } from '../utils/oeeCalculations';

interface HourlyLogListProps {
  record: ShiftRecord;
  skusForLine: SkuItem[];
  downtimeCategories: string[];
  setupComplete?: boolean;
  missingSetupFields?: string[];
  onUpdateEntry: (slotIndex: number, updater: (entry: HourlyEntry) => HourlyEntry) => void;
  onRequestUnscheduleHour: (slotIndex: number, slotLabel: string) => void;
}

export const HourlyLogList: React.FC<HourlyLogListProps> = ({
  record,
  skusForLine,
  downtimeCategories,
  setupComplete = true,
  missingSetupFields = [],
  onUpdateEntry,
  onRequestUnscheduleHour,
}) => {
  const [activeModalSlot, setActiveModalSlot] = useState<number | null>(null);
  const [newStopCategory, setNewStopCategory] = useState<string>(
    downtimeCategories[0] || 'Mecânica'
  );
  const [newStopMinutes, setNewStopMinutes] = useState<string>('10');
  const [newStopDesc, setNewStopDesc] = useState<string>('');
  const [stopFormError, setStopFormError] = useState<string>('');

  // Compute running effective Lote & Ordem independently for each slot
  const effectiveLotBySlot = useMemo(() => {
    let currentLot = record.lotNumber || '';
    let currentOrder = record.orderNumber || '';
    const map: Record<number, { lot: string; order: string }> = {};

    for (const entry of record.entries) {
      if (entry.lotChanged && entry.lotNumber !== undefined && entry.lotNumber.trim() !== '') {
        currentLot = entry.lotNumber;
      }
      if (
        entry.orderChanged &&
        entry.orderNumber !== undefined &&
        entry.orderNumber.trim() !== ''
      ) {
        currentOrder = entry.orderNumber;
      }
      map[entry.slotIndex] = { lot: currentLot, order: currentOrder };
    }
    return map;
  }, [record.entries, record.lotNumber, record.orderNumber]);

  const openModalForSlot = (entry: HourlyEntry) => {
    const usedMinutes = entry.stops.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
    const remaining = Math.max(0, entry.durationMinutes - usedMinutes);
    if (entry.producedBoxes === 0 && remaining > 0) {
      setNewStopMinutes(String(remaining));
    } else {
      setNewStopMinutes('10');
    }
    setNewStopDesc('');
    setStopFormError('');
    setActiveModalSlot(entry.slotIndex);
  };

  const handleBoxesChange = (slotIndex: number, raw: string) => {
    const trimmed = raw.trim();
    const val = trimmed === '' ? null : Math.max(0, Number(trimmed));
    const parsedVal = val !== null && Number.isNaN(val) ? null : val;

    if (activeModalSlot === slotIndex && parsedVal === 0) {
      const targetEntry = record.entries.find((e) => e.slotIndex === slotIndex);
      if (targetEntry) {
        const usedMinutes = targetEntry.stops.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
        const remaining = Math.max(0, targetEntry.durationMinutes - usedMinutes);
        if (remaining > 0) {
          setNewStopMinutes(String(remaining));
        }
      }
    }

    onUpdateEntry(slotIndex, (entry) => ({
      ...entry,
      producedBoxes: val !== null && Number.isNaN(val) ? entry.producedBoxes : val,
    }));
  };

  const handleToggleLotChanged = (
    slotIndex: number,
    changed: boolean,
    inheritedLot: string
  ) => {
    onUpdateEntry(slotIndex, (entry) => ({
      ...entry,
      lotChanged: changed,
      lotNumber: changed ? entry.lotNumber || inheritedLot : '',
    }));
  };

  const handleToggleOrderChanged = (
    slotIndex: number,
    changed: boolean,
    inheritedOrder: string
  ) => {
    onUpdateEntry(slotIndex, (entry) => ({
      ...entry,
      orderChanged: changed,
      orderNumber: changed ? entry.orderNumber || inheritedOrder : '',
    }));
  };

  const handleToggleReducedSpeed = (slotIndex: number, active: boolean) => {
    onUpdateEntry(slotIndex, (entry) => ({
      ...entry,
      reducedSpeed: active,
      reducedSpeedReason: active ? entry.reducedSpeedReason || '' : '',
    }));
  };

  const handleAddStop = (slotIndex: number) => {
    const mins = Number(newStopMinutes) || 0;
    const desc = newStopDesc.trim();
    if (mins <= 0) {
      setStopFormError('Informe a duração da parada em minutos.');
      return;
    }
    if (!desc) {
      setStopFormError('Informe a descrição / causa raiz da parada.');
      return;
    }
    setStopFormError('');

    const currentEntry = record.entries.find((e) => e.slotIndex === slotIndex);
    const stop: DowntimeStop = {
      id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: newStopCategory || downtimeCategories[0] || 'Outros',
      minutes: Math.max(1, mins),
      impactDescription: desc,
    };
    onUpdateEntry(slotIndex, (entry) => ({
      ...entry,
      stops: [...entry.stops, stop],
    }));

    if (currentEntry && currentEntry.producedBoxes === 0) {
      const usedAfter =
        currentEntry.stops.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0) + Math.max(1, mins);
      const remainingAfter = Math.max(0, currentEntry.durationMinutes - usedAfter);
      setNewStopMinutes(remainingAfter > 0 ? String(remainingAfter) : '10');
    } else {
      setNewStopMinutes('10');
    }
    setNewStopDesc('');
  };

  const handleRemoveStop = (slotIndex: number, stopId: string) => {
    const currentEntry = record.entries.find((e) => e.slotIndex === slotIndex);
    onUpdateEntry(slotIndex, (entry) => ({
      ...entry,
      stops: entry.stops.filter((s) => s.id !== stopId),
    }));

    if (currentEntry && currentEntry.producedBoxes === 0) {
      const usedAfter = currentEntry.stops
        .filter((s) => s.id !== stopId)
        .reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
      const remainingAfter = Math.max(0, currentEntry.durationMinutes - usedAfter);
      if (remainingAfter > 0) {
        setNewStopMinutes(String(remainingAfter));
      }
    }
  };

  const handleHourSkuOverride = (slotIndex: number, skuId: string) => {
    if (!skuId) {
      onUpdateEntry(slotIndex, (entry) => ({
        ...entry,
        skuId: undefined,
        skuCode: undefined,
        skuName: undefined,
        tmax: undefined,
        pun: undefined,
        metaOee: undefined,
      }));
      return;
    }
    const found = skusForLine.find((s) => s.id === skuId);
    if (!found) return;
    onUpdateEntry(slotIndex, (entry) => ({
      ...entry,
      skuId: found.id,
      skuCode: found.code,
      skuName: found.name,
      tmax: found.tmax,
      pun: found.pun,
      metaOee: found.defaultMetaOee,
    }));
  };

  const modalEntry =
    activeModalSlot !== null
      ? record.entries.find((e) => e.slotIndex === activeModalSlot) || null
      : null;
  const modalMetrics = modalEntry ? calculateHourlyMetrics(modalEntry, record) : null;
  const modalEff =
    modalEntry && effectiveLotBySlot[modalEntry.slotIndex]
      ? effectiveLotBySlot[modalEntry.slotIndex]
      : { lot: record.lotNumber || '', order: record.orderNumber || '' };

  const modalIsZeroProduction = Boolean(
    modalEntry &&
      !record.isShiftUnscheduled &&
      !modalEntry.isUnscheduled &&
      modalEntry.producedBoxes === 0
  );
  const modalRemainingZeroMinutes =
    modalEntry && modalMetrics
      ? Math.max(0, modalEntry.durationMinutes - modalMetrics.downtimeMinutes)
      : 0;
  const modalNeedsZeroFullJustification =
    modalIsZeroProduction && modalRemainingZeroMinutes > 0;

  const modalNeedsBelowMetaJustification = Boolean(
    modalEntry &&
      modalMetrics &&
      !record.isShiftUnscheduled &&
      !modalEntry.isUnscheduled &&
      !modalIsZeroProduction &&
      modalMetrics.status === 'below' &&
      modalMetrics.downtimeMinutes === 0 &&
      !(modalEntry.reducedSpeed && modalEntry.reducedSpeedReason?.trim())
  );

  const modalNeedsJustification =
    modalNeedsZeroFullJustification || modalNeedsBelowMetaJustification;

  const modalMissingLot = Boolean(modalEntry?.lotChanged && !modalEntry.lotNumber?.trim());
  const modalMissingOrder = Boolean(modalEntry?.orderChanged && !modalEntry.orderNumber?.trim());
  const modalMissingReducedSpeed = Boolean(
    modalEntry?.reducedSpeed && !modalEntry.reducedSpeedReason?.trim()
  );
  const modalBlockConclude =
    modalNeedsZeroFullJustification ||
    modalMissingLot ||
    modalMissingOrder ||
    modalMissingReducedSpeed;

  const isLockedBySetup = !record.isShiftUnscheduled && !setupComplete;

  return (
    <section aria-label="Apontamento hora a hora" className="space-y-4">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
        <div>
          <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
            Apontamento Hora a Hora
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Preencha as caixas em cada faixa horária e registre paradas, velocidade reduzida ou trocas.
          </p>
        </div>
        <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
          (Tmax ÷ PUN) × min = 100% OEE
        </div>
      </div>

      {isLockedBySetup && (
        <div className="bento-card p-4 bg-[#DC2626]/10 border border-[#DC2626]/30 flex items-center gap-2.5 text-sm font-medium text-[#DC2626] dark:text-[#EF4444]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Preencha os campos obrigatórios da produção acima (
            <strong>{missingSetupFields.join(', ')}</strong>) para iniciar o apontamento hora a hora.
          </span>
        </div>
      )}

      {/* Friendly Hour-Emphasized Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {record.entries.map((entry) => {
          const m = calculateHourlyMetrics(entry, record);
          const disabledByShift = record.isShiftUnscheduled;
          const isCardUnscheduled = disabledByShift || entry.isUnscheduled;
          const displaySkuCode = entry.skuCode || record.skuCode;
          const eff = effectiveLotBySlot[entry.slotIndex] || {
            lot: record.lotNumber || '',
            order: record.orderNumber || '',
          };

          // Strictly green (>= meta) or red (< meta) — never yellow/amber
          const oeeColor =
            m.status === 'above'
              ? 'text-[#15803D] dark:text-[#B6F022]'
              : m.status === 'below'
              ? 'text-[#DC2626] dark:text-[#EF4444]'
              : 'text-zinc-400 dark:text-zinc-500';

          const barFillColor =
            m.status === 'above'
              ? 'bg-[#16A34A] dark:bg-[#B6F022]'
              : m.status === 'below'
              ? 'bg-[#DC2626] dark:bg-[#EF4444]'
              : 'bg-zinc-300 dark:bg-zinc-700';

          const hasReducedSpeedReason = Boolean(
            entry.reducedSpeed && entry.reducedSpeedReason && entry.reducedSpeedReason.trim()
          );
          const isZeroProduction = !isCardUnscheduled && entry.producedBoxes === 0;
          const remainingMinutesToJustify = Math.max(
            0,
            entry.durationMinutes - m.downtimeMinutes
          );
          const needsZeroFullJustification =
            isZeroProduction && remainingMinutesToJustify > 0;
          const needsBelowMetaJustification =
            !isCardUnscheduled &&
            !isZeroProduction &&
            m.status === 'below' &&
            m.downtimeMinutes === 0 &&
            !hasReducedSpeedReason;
          const needsJustification =
            needsZeroFullJustification || needsBelowMetaJustification;

          const boxesPerMin = m.effectivePun > 0 ? m.effectiveTmax / m.effectivePun : 0;
          const missingBoxesVsTarget = Math.max(0, m.targetBoxes - m.goodBoxes);
          const estMissingMinutes =
            boxesPerMin > 0 ? Math.max(1, Math.round(missingBoxesVsTarget / boxesPerMin)) : 0;

          const changeLabel =
            entry.lotChanged && entry.orderChanged
              ? 'Lote/Ordem'
              : entry.lotChanged
              ? 'Lote'
              : entry.orderChanged
              ? 'Ordem'
              : null;

          const progressPct =
            m.oeePercent !== null ? Math.min(100, Math.max(0, m.oeePercent)) : 0;
          const metaMarkerPct = Math.min(100, Math.max(0, m.effectiveMetaOee));

          return (
            <article
              key={entry.slotIndex}
              className={`bento-card p-5 flex flex-col justify-between border transition-colors ${
                isCardUnscheduled
                  ? 'bg-zinc-100/70 dark:bg-zinc-900/50 border-zinc-200/70 dark:border-zinc-800/70'
                  : needsJustification
                  ? 'bg-white dark:bg-[#19191C] border-[#DC2626]/45 dark:border-[#EF4444]/45'
                  : 'bg-white dark:bg-[#19191C] border-zinc-200/80 dark:border-zinc-800/90'
              }`}
            >
              {/* Card Top: Prominent Hour Emphasis + OEE % */}
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xl sm:text-[22px] font-bold tracking-tight tabular-nums text-zinc-950 dark:text-white leading-tight">
                        {entry.start} – {entry.end}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>{entry.durationMinutes} min</span>
                      {displaySkuCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                            {displaySkuCode}
                          </span>
                        </>
                      )}
                      {changeLabel && !isCardUnscheduled && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            title={`Troca de ${changeLabel}${
                              eff.lot ? ` · Lote: ${eff.lot}` : ''
                            }${eff.order ? ` · Ordem: ${eff.order}` : ''}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#FF4F24]"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{changeLabel}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* OEE % ONLY (Green or Red — NO status words) */}
                  <div className="text-right shrink-0">
                    <div className={`text-2xl font-extrabold tabular-nums leading-none ${oeeColor}`}>
                      {isCardUnscheduled
                        ? 'Desp.'
                        : m.oeePercent !== null
                        ? `${formatNumber(m.oeePercent, 1)}%`
                        : '—'}
                    </div>
                    {!isCardUnscheduled && (
                      <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        Meta {formatNumber(m.effectiveMetaOee, 0)}%
                      </div>
                    )}
                  </div>
                </div>

                {/* Unscheduled State vs Active Production Input */}
                {isCardUnscheduled ? (
                  <div className="mt-5 p-3.5 rounded-2xl bg-white/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-1">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      <Ban className="w-4 h-4 text-zinc-400 shrink-0" />
                      <span>Hora desprogramada</span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      {disabledByShift
                        ? record.shiftUnscheduledReason
                        : entry.unscheduledReason || 'Sem justificativa'}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Produced Boxes Input + Target Reference */}
                    <div className="mt-4 flex items-center gap-3">
                      <div className="flex-1">
                        <label
                          htmlFor={`boxes-input-${entry.slotIndex}`}
                          className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1"
                        >
                          Caixas produzidas
                        </label>
                        <input
                          id={`boxes-input-${entry.slotIndex}`}
                          type="number"
                          min={0}
                          disabled={isLockedBySetup}
                          placeholder="0"
                          value={entry.producedBoxes === null ? '' : entry.producedBoxes}
                          onChange={(e) => handleBoxesChange(entry.slotIndex, e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-base font-bold tabular-nums text-zinc-950 dark:text-white placeholder:text-zinc-400 disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                        />
                      </div>

                      <div className="pt-5 text-right text-xs tabular-nums shrink-0 space-y-0.5">
                        <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                          Meta: {formatNumber(m.targetBoxes, 0)} cx
                        </div>
                        <div className="text-zinc-500 dark:text-zinc-400">
                          100%: {formatNumber(m.cap100Boxes, 0)} cx
                        </div>
                      </div>
                    </div>

                    {/* Visual Progress Bar with Meta Marker */}
                    <div className="mt-3 relative h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-visible">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barFillColor}`}
                        style={{ width: `${progressPct}%` }}
                      />
                      <div
                        title={`Meta: ${formatNumber(m.effectiveMetaOee, 0)}%`}
                        className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3.5 bg-zinc-900 dark:bg-white rounded-full"
                        style={{ left: `${metaMarkerPct}%` }}
                      />
                    </div>

                    {/* Stops / Reduced Speed / Missing-Minutes Warning Area */}
                    <div className="mt-4 min-h-[42px] flex flex-col justify-center">
                      {needsJustification ? (
                        <button
                          type="button"
                          onClick={() => openModalForSlot(entry)}
                          className="w-full text-left px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 hover:bg-[#DC2626]/15 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#DC2626] dark:text-[#EF4444]">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>
                              {needsZeroFullJustification
                                ? m.downtimeMinutes === 0
                                  ? `Justificar os ${entry.durationMinutes} min`
                                  : `Faltam ${remainingMinutesToJustify} min para justificar`
                                : entry.reducedSpeed
                                ? 'Informar motivo vel. reduzida'
                                : 'Alocar minutos / justificar'}
                            </span>
                          </div>
                          {needsZeroFullJustification ? (
                            <div className="text-[11px] text-[#DC2626]/85 dark:text-[#EF4444]/85 tabular-nums mt-0.5 pl-5.5 truncate">
                              {m.downtimeMinutes === 0
                                ? `0 cx produzidas · Obrigatório justificar ${entry.durationMinutes} min`
                                : `${m.downtimeMinutes}/${entry.durationMinutes} min alocados · ${
                                    entry.stops[0]?.category || 'Parada'
                                  }${entry.stops.length > 1 ? ` +${entry.stops.length - 1}` : ''}`}
                            </div>
                          ) : (
                            estMissingMinutes > 0 &&
                            !entry.reducedSpeed && (
                              <div className="text-[11px] text-[#DC2626]/85 dark:text-[#EF4444]/85 tabular-nums mt-0.5 pl-5.5">
                                ~{estMissingMinutes} min abaixo da meta
                              </div>
                            )
                          )}
                        </button>
                      ) : m.downtimeMinutes > 0 ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] tabular-nums">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>{m.downtimeMinutes} min</span>
                            <span className="text-zinc-400">·</span>
                            <span className="truncate text-zinc-700 dark:text-zinc-300 font-medium">
                              {entry.stops[0]?.category}
                              {entry.stops.length > 1 ? ` +${entry.stops.length - 1}` : ''}
                            </span>
                          </div>
                          {entry.reducedSpeed && (
                            <div className="flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400 truncate">
                              <Gauge className="w-3.5 h-3.5 text-[#FF4F24] shrink-0" />
                              <span className="truncate">
                                Vel. reduzida
                                {entry.reducedSpeedReason ? `: ${entry.reducedSpeedReason}` : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      ) : entry.reducedSpeed ? (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                          <Gauge className="w-3.5 h-3.5 text-[#FF4F24] shrink-0" />
                          <span className="truncate">
                            Vel. reduzida
                            {entry.reducedSpeedReason ? `: ${entry.reducedSpeedReason}` : ''}
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs text-zinc-400 dark:text-zinc-500">
                          Sem paradas apontadas
                        </div>
                      )}

                      {entry.impactNote && !needsJustification && (
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {entry.impactNote}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Card Bottom Footer: Lot/Order summary + Action Buttons */}
              <div className="mt-4 pt-3.5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate min-w-0">
                  {eff.lot || eff.order
                    ? [eff.lot, eff.order].filter(Boolean).join(' · ')
                    : 'Sem lote/ordem'}
                </div>

                {!disabledByShift && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {entry.isUnscheduled ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEntry(entry.slotIndex, (e) => ({
                            ...e,
                            isUnscheduled: false,
                            unscheduledReason: '',
                          }))
                        }
                        className="h-9 px-3 rounded-xl text-xs font-semibold text-zinc-800 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reativar
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isLockedBySetup}
                          onClick={() => openModalForSlot(entry)}
                          className={`h-9 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
                            needsJustification
                              ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Detalhes
                        </button>

                        <button
                          type="button"
                          onClick={() => onRequestUnscheduleHour(entry.slotIndex, entry.label)}
                          title="Desprogramar esta hora"
                          aria-label={`Desprogramar horário ${entry.label}`}
                          className="h-9 w-9 rounded-xl flex items-center justify-center text-zinc-400 hover:text-[#DC2626] dark:hover:text-[#EF4444] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Dedicated Hour Detail Modal */}
      {modalEntry && modalMetrics && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hour-detail-title"
        >
          <div className="w-full sm:max-w-2xl max-h-[92vh] rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#19191C] border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Detalhes do Apontamento · {modalEntry.durationMinutes} min
                </div>
                <h3
                  id="hour-detail-title"
                  className="font-display text-2xl font-bold tabular-nums text-zinc-950 dark:text-white"
                >
                  {modalEntry.start} – {modalEntry.end}
                </h3>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right tabular-nums">
                  <div
                    className={`text-2xl font-extrabold leading-none ${
                      modalMetrics.status === 'above'
                        ? 'text-[#15803D] dark:text-[#B6F022]'
                        : modalMetrics.status === 'below'
                        ? 'text-[#DC2626] dark:text-[#EF4444]'
                        : 'text-zinc-400'
                    }`}
                  >
                    {modalMetrics.oeePercent !== null
                      ? `${formatNumber(modalMetrics.oeePercent, 1)}%`
                      : '—'}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Meta {formatNumber(modalMetrics.targetBoxes, 0)} cx
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveModalSlot(null)}
                  aria-label="Fechar detalhes da hora"
                  className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {modalNeedsJustification && (
                <div className="p-3.5 rounded-2xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-sm font-medium text-[#DC2626] dark:text-[#EF4444] flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {modalNeedsZeroFullJustification
                      ? `0 caixas produzidas nesta hora: é obrigatório justificar os ${modalEntry.durationMinutes} min em paradas (${modalMetrics.downtimeMinutes}/${modalEntry.durationMinutes} min alocados — faltam ${modalRemainingZeroMinutes} min).`
                      : 'Meta não atingida nesta hora: aloque os minutos de parada abaixo ou informe o motivo da velocidade reduzida.'}
                  </span>
                </div>
              )}

              {/* Caixas Produzidas + SKU Override */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Caixas produzidas nesta hora
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={modalEntry.producedBoxes === null ? '' : modalEntry.producedBoxes}
                    onChange={(e) => handleBoxesChange(modalEntry.slotIndex, e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-base font-bold tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Troca de SKU nesta hora
                  </label>
                  <select
                    value={modalEntry.skuId || ''}
                    onChange={(e) => handleHourSkuOverride(modalEntry.slotIndex, e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                  >
                    <option value="">Padrão do turno ({record.skuCode || '—'})</option>
                    {skusForLine.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Separate Lote & Order Changeover Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Trocou de lote? */}
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <ArrowLeftRight className="w-4 h-4 text-[#FF4F24]" />
                      Trocou de lote?
                    </span>
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleLotChanged(modalEntry.slotIndex, false, modalEff.lot)
                        }
                        className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          !modalEntry.lotChanged
                            ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        Não
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleLotChanged(modalEntry.slotIndex, true, modalEff.lot)
                        }
                        className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          modalEntry.lotChanged
                            ? 'bg-[#FF4F24] text-white'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        Sim
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    required={modalEntry.lotChanged}
                    disabled={!modalEntry.lotChanged}
                    value={modalEntry.lotChanged ? modalEntry.lotNumber || '' : modalEff.lot}
                    onChange={(e) =>
                      onUpdateEntry(modalEntry.slotIndex, (cur) => ({
                        ...cur,
                        lotNumber: e.target.value,
                      }))
                    }
                    placeholder="Novo lote *..."
                    className={`w-full h-10 px-3 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 ${
                      modalEntry.lotChanged
                        ? modalMissingLot
                          ? 'bg-white dark:bg-zinc-950 border-[#DC2626] text-zinc-950 dark:text-white'
                          : 'bg-white dark:bg-zinc-950 border-[#FF4F24]/70 text-zinc-950 dark:text-white'
                        : 'bg-zinc-100/80 dark:bg-zinc-900/40 border-zinc-200/70 dark:border-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  />
                </div>

                {/* Trocou de ordem? */}
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <ArrowLeftRight className="w-4 h-4 text-[#FF4F24]" />
                      Trocou de ordem?
                    </span>
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleOrderChanged(modalEntry.slotIndex, false, modalEff.order)
                        }
                        className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          !modalEntry.orderChanged
                            ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        Não
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleOrderChanged(modalEntry.slotIndex, true, modalEff.order)
                        }
                        className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          modalEntry.orderChanged
                            ? 'bg-[#FF4F24] text-white'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        Sim
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    required={modalEntry.orderChanged}
                    disabled={!modalEntry.orderChanged}
                    value={modalEntry.orderChanged ? modalEntry.orderNumber || '' : modalEff.order}
                    onChange={(e) =>
                      onUpdateEntry(modalEntry.slotIndex, (cur) => ({
                        ...cur,
                        orderNumber: e.target.value,
                      }))
                    }
                    placeholder="Nova ordem *..."
                    className={`w-full h-10 px-3 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 ${
                      modalEntry.orderChanged
                        ? modalMissingOrder
                          ? 'bg-white dark:bg-zinc-950 border-[#DC2626] text-zinc-950 dark:text-white'
                          : 'bg-white dark:bg-zinc-950 border-[#FF4F24]/70 text-zinc-950 dark:text-white'
                        : 'bg-zinc-100/80 dark:bg-zinc-900/40 border-zinc-200/70 dark:border-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  />
                </div>
              </div>

              {/* Velocidade Reduzida */}
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <Gauge className="w-4 h-4 text-[#FF4F24]" />
                    Houve velocidade reduzida?
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                    <button
                      type="button"
                      onClick={() => handleToggleReducedSpeed(modalEntry.slotIndex, false)}
                      className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        !modalEntry.reducedSpeed
                          ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      Não
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleReducedSpeed(modalEntry.slotIndex, true)}
                      className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        modalEntry.reducedSpeed
                          ? 'bg-[#FF4F24] text-white'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      Sim
                    </button>
                  </div>
                </div>

                {modalEntry.reducedSpeed && (
                  <input
                    type="text"
                    required
                    value={modalEntry.reducedSpeedReason || ''}
                    onChange={(e) =>
                      onUpdateEntry(modalEntry.slotIndex, (cur) => ({
                        ...cur,
                        reducedSpeedReason: e.target.value,
                      }))
                    }
                    placeholder="Informe o motivo da velocidade reduzida *..."
                    className={`w-full h-10 px-3.5 rounded-xl bg-white dark:bg-zinc-950 border text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 ${
                      modalMissingReducedSpeed ? 'border-[#DC2626]' : 'border-[#FF4F24]/70'
                    }`}
                  />
                )}
              </div>

              {/* Alocação de Paradas */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-4 h-4 text-[#DC2626] dark:text-[#EF4444]" />
                    Alocação de Paradas
                  </span>

                  {modalIsZeroProduction &&
                    (modalRemainingZeroMinutes > 0 ? (
                      <button
                        type="button"
                        onClick={() => setNewStopMinutes(String(modalRemainingZeroMinutes))}
                        className="text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] hover:underline tabular-nums cursor-pointer"
                      >
                        Preencher {modalRemainingZeroMinutes} min restantes
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#15803D] dark:text-[#B6F022] tabular-nums">
                        {modalEntry.durationMinutes} min justificados
                      </span>
                    ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <select
                    value={newStopCategory}
                    onChange={(e) => setNewStopCategory(e.target.value)}
                    className="sm:col-span-4 h-10 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-900 dark:text-white"
                  >
                    {downtimeCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    required
                    min={1}
                    max={modalEntry.durationMinutes}
                    value={newStopMinutes}
                    onChange={(e) => {
                      setNewStopMinutes(e.target.value);
                      if (stopFormError) setStopFormError('');
                    }}
                    placeholder="Min *"
                    aria-label="Minutos de parada"
                    className="sm:col-span-2 h-10 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm tabular-nums text-zinc-900 dark:text-white"
                  />

                  <input
                    type="text"
                    required
                    value={newStopDesc}
                    onChange={(e) => {
                      setNewStopDesc(e.target.value);
                      if (stopFormError) setStopFormError('');
                    }}
                    placeholder="Descrição / causa raiz *..."
                    className="sm:col-span-4 h-10 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400"
                  />

                  <button
                    type="button"
                    onClick={() => handleAddStop(modalEntry.slotIndex)}
                    className="sm:col-span-2 h-10 px-3 rounded-xl bg-[#FF4F24] hover:bg-[#E54118] text-white text-sm font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>

                {stopFormError && (
                  <p className="text-xs font-medium text-[#DC2626] dark:text-[#EF4444]">
                    {stopFormError}
                  </p>
                )}

                {modalEntry.stops.length > 0 && (
                  <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 overflow-hidden">
                    {modalEntry.stops.map((stop) => (
                      <div
                        key={stop.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-[#DC2626] dark:text-[#EF4444] tabular-nums">
                            {stop.minutes} min
                          </span>
                          <span className="mx-1.5 text-zinc-300 dark:text-zinc-700">·</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {stop.category}
                          </span>
                          {stop.impactDescription && (
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {' '}
                              — {stop.impactDescription}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStop(modalEntry.slotIndex, stop.id)}
                          aria-label="Remover parada"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-[#DC2626] hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Observação Geral */}
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Observação / Impacto adicional
                </label>
                <input
                  type="text"
                  value={modalEntry.impactNote}
                  onChange={(e) =>
                    onUpdateEntry(modalEntry.slotIndex, (cur) => ({
                      ...cur,
                      impactNote: e.target.value,
                    }))
                  }
                  placeholder="Observação geral da hora..."
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-zinc-50 dark:bg-zinc-900/60 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div className="text-xs font-semibold tabular-nums">
                {modalNeedsZeroFullJustification ? (
                  <span className="text-[#DC2626] dark:text-[#EF4444]">
                    Faltam {modalRemainingZeroMinutes} de {modalEntry.durationMinutes} min para justificar
                  </span>
                ) : modalMissingLot ? (
                  <span className="text-[#DC2626] dark:text-[#EF4444]">
                    Informe o novo lote obrigatório
                  </span>
                ) : modalMissingOrder ? (
                  <span className="text-[#DC2626] dark:text-[#EF4444]">
                    Informe a nova ordem obrigatória
                  </span>
                ) : modalMissingReducedSpeed ? (
                  <span className="text-[#DC2626] dark:text-[#EF4444]">
                    Informe o motivo da velocidade reduzida
                  </span>
                ) : modalIsZeroProduction ? (
                  <span className="text-[#15803D] dark:text-[#B6F022]">
                    {modalEntry.durationMinutes} min totalmente justificados
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                disabled={modalBlockConclude}
                onClick={() => setActiveModalSlot(null)}
                title={
                  modalBlockConclude
                    ? 'Preencha os campos obrigatórios para concluir'
                    : 'Concluir apontamento da hora'
                }
                className="h-10 px-6 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity cursor-pointer shrink-0"
              >
                Concluir
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
