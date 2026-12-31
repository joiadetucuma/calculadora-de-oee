import {
  DayMetrics,
  HourlyEntry,
  HourlyMetrics,
  ParetoItem,
  ShiftCode,
  ShiftConfig,
  ShiftMetrics,
  ShiftRecord,
  TimeSlot,
} from '../types/oee';

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Splits a shift configuration into clock-hour aligned slots:
 * If a shift starts mid-hour (e.g., 06:30 or 15:30), the first slot runs up
 * to the next full clock hour (06:30 - 07:00, 30m), followed by full 60-min
 * clock hours (07:00 - 08:00, ...), and any remaining minutes at the end.
 * Examples:
 * - 3T: 00:00 -> 06:29 (390 min) => 00:00-01:00 ... 05:00-06:00 (6x60m) + 06:00-06:29 (30m)
 * - 1T: 06:30 -> 15:29 (540 min) => 06:30-07:00 (30m) + 07:00-15:00 (8x60m) + 15:00-15:29 (30m)
 * - 2T: 15:30 -> 00:00 (510 min) => 15:30-16:00 (30m) + 16:00-00:00 (8x60m)
 */
export function generateShiftSlots(config: ShiftConfig): TimeSlot[] {
  const startMin = parseTimeToMinutes(config.startTime);
  const total = Math.max(30, Math.min(1440, Math.round(config.totalMinutes || 60)));
  const slots: TimeSlot[] = [];

  let elapsed = 0;
  let idx = 0;

  while (elapsed < total) {
    const remaining = total - elapsed;
    const slotStartMin = startMin + elapsed;
    const offsetInHour = ((slotStartMin % 60) + 60) % 60;
    const minutesToNextHour = offsetInHour === 0 ? 60 : 60 - offsetInHour;
    const duration = Math.min(remaining, minutesToNextHour);
    const slotEndMin = slotStartMin + duration;
    const isLast = elapsed + duration >= total;

    const startStr = formatMinutesToHHMM(slotStartMin);
    const endStr = isLast ? config.endTime : formatMinutesToHHMM(slotEndMin);

    slots.push({
      index: idx,
      label: `${startStr} – ${endStr}`,
      start: startStr,
      end: endStr,
      durationMinutes: duration,
    });

    elapsed += duration;
    idx += 1;
  }

  return slots;
}

/**
 * Capacity for 100% OEE in a given duration:
 * (Tmax / PUN) * durationMinutes
 * Example: Tmax = 100, PUN = 12, duration = 60 => (100/12)*60 = 500 boxes
 */
export function calcCap100Boxes(tmax: number, pun: number, durationMinutes: number): number {
  if (!tmax || !pun || tmax <= 0 || pun <= 0 || durationMinutes <= 0) return 0;
  return (tmax / pun) * durationMinutes;
}

export function calcTargetBoxes(cap100Boxes: number, metaOee: number): number {
  if (cap100Boxes <= 0 || metaOee <= 0) return 0;
  return cap100Boxes * (metaOee / 100);
}

export function getStatusFromOee(
  oeePercent: number | null,
  metaOee: number,
  isUnscheduled: boolean
): 'above' | 'below' | 'unscheduled' | 'pending' {
  if (isUnscheduled) return 'unscheduled';
  if (oeePercent === null) return 'pending';
  if (oeePercent >= metaOee) return 'above';
  return 'below';
}

export function calculateHourlyMetrics(
  entry: HourlyEntry,
  record: ShiftRecord
): HourlyMetrics {
  const effectiveTmax = entry.tmax && entry.tmax > 0 ? entry.tmax : record.tmax;
  const effectivePun = entry.pun && entry.pun > 0 ? entry.pun : record.pun;
  const effectiveMetaOee =
    entry.metaOee && entry.metaOee > 0 ? entry.metaOee : record.metaOee;

  const cap100Boxes = calcCap100Boxes(effectiveTmax, effectivePun, entry.durationMinutes);
  const targetBoxes = calcTargetBoxes(cap100Boxes, effectiveMetaOee);
  const downtimeMinutes = entry.stops.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const clampedDowntime = Math.min(downtimeMinutes, entry.durationMinutes);
  const boxesPerMin = effectivePun > 0 ? effectiveTmax / effectivePun : 0;
  const downtimeLostBoxes = boxesPerMin * downtimeMinutes;

  if (record.isShiftUnscheduled || entry.isUnscheduled) {
    return {
      cap100Boxes,
      targetBoxes,
      producedBoxes: 0,
      goodBoxes: 0,
      oeePercent: null,
      availabilityPercent: null,
      performancePercent: null,
      qualityPercent: null,
      downtimeMinutes: 0,
      downtimeLostBoxes: 0,
      gapVsTargetBoxes: 0,
      lossVsCapBoxes: 0,
      status: 'unscheduled',
      effectiveTmax,
      effectivePun,
      effectiveMetaOee,
    };
  }

  if (entry.producedBoxes === null) {
    return {
      cap100Boxes,
      targetBoxes,
      producedBoxes: 0,
      goodBoxes: 0,
      oeePercent: null,
      availabilityPercent: null,
      performancePercent: null,
      qualityPercent: null,
      downtimeMinutes,
      downtimeLostBoxes,
      gapVsTargetBoxes: 0,
      lossVsCapBoxes: 0,
      status: 'pending',
      effectiveTmax,
      effectivePun,
      effectiveMetaOee,
    };
  }

  const produced = Math.max(0, entry.producedBoxes);
  const scrap = Math.max(0, Math.min(produced, entry.scrapBoxes || 0));
  const goodBoxes = Math.max(0, produced - scrap);

  const oeePercent = cap100Boxes > 0 ? (goodBoxes / cap100Boxes) * 100 : 0;
  const runMinutes = Math.max(0, entry.durationMinutes - clampedDowntime);
  const availabilityPercent =
    entry.durationMinutes > 0 ? (runMinutes / entry.durationMinutes) * 100 : 0;

  const capDuringRun = boxesPerMin * runMinutes;
  const performancePercent =
    capDuringRun > 0 ? Math.min(150, (produced / capDuringRun) * 100) : produced > 0 ? 100 : 0;

  const qualityPercent = produced > 0 ? (goodBoxes / produced) * 100 : 100;

  return {
    cap100Boxes,
    targetBoxes,
    producedBoxes: produced,
    goodBoxes,
    oeePercent,
    availabilityPercent,
    performancePercent,
    qualityPercent,
    downtimeMinutes,
    downtimeLostBoxes,
    gapVsTargetBoxes: goodBoxes - targetBoxes,
    lossVsCapBoxes: Math.max(0, cap100Boxes - goodBoxes),
    status: getStatusFromOee(oeePercent, effectiveMetaOee, false),
    effectiveTmax,
    effectivePun,
    effectiveMetaOee,
  };
}

export function calculateShiftMetrics(record: ShiftRecord): ShiftMetrics {
  const totalSlots = record.entries.length;

  if (record.isShiftUnscheduled) {
    return {
      totalSlots,
      programmedSlots: 0,
      loggedSlots: 0,
      unscheduledSlots: totalSlots,
      programmedMinutes: 0,
      loggedMinutes: 0,
      downtimeMinutes: 0,
      totalCap100ShiftBoxes: 0,
      loggedCap100Boxes: 0,
      totalTargetShiftBoxes: 0,
      loggedTargetBoxes: 0,
      totalProducedBoxes: 0,
      totalGoodBoxes: 0,
      totalDowntimeLostBoxes: 0,
      oeePercent: null,
      shiftProgressPercent: 0,
      availabilityPercent: null,
      performancePercent: null,
      qualityPercent: null,
      targetMetaOee: record.metaOee,
      gapVsTargetBoxes: 0,
      status: 'unscheduled',
    };
  }

  let programmedSlots = 0;
  let loggedSlots = 0;
  let unscheduledSlots = 0;
  let programmedMinutes = 0;
  let loggedMinutes = 0;
  let downtimeMinutes = 0;
  let loggedRunMinutes = 0;
  let totalCap100ShiftBoxes = 0;
  let loggedCap100Boxes = 0;
  let totalTargetShiftBoxes = 0;
  let loggedTargetBoxes = 0;
  let totalProducedBoxes = 0;
  let totalGoodBoxes = 0;
  let totalDowntimeLostBoxes = 0;
  let loggedCapDuringRun = 0;

  for (const entry of record.entries) {
    const m = calculateHourlyMetrics(entry, record);
    if (entry.isUnscheduled) {
      unscheduledSlots += 1;
      continue;
    }

    programmedSlots += 1;
    programmedMinutes += entry.durationMinutes;
    totalCap100ShiftBoxes += m.cap100Boxes;
    totalTargetShiftBoxes += m.targetBoxes;

    if (entry.producedBoxes !== null) {
      loggedSlots += 1;
      loggedMinutes += entry.durationMinutes;
      loggedCap100Boxes += m.cap100Boxes;
      loggedTargetBoxes += m.targetBoxes;
      totalProducedBoxes += m.producedBoxes;
      totalGoodBoxes += m.goodBoxes;
      downtimeMinutes += m.downtimeMinutes;
      totalDowntimeLostBoxes += m.downtimeLostBoxes;

      const runMin = Math.max(0, entry.durationMinutes - Math.min(m.downtimeMinutes, entry.durationMinutes));
      loggedRunMinutes += runMin;
      const boxesPerMin = m.effectivePun > 0 ? m.effectiveTmax / m.effectivePun : 0;
      loggedCapDuringRun += boxesPerMin * runMin;
    }
  }

  const oeePercent =
    loggedSlots > 0 && loggedCap100Boxes > 0
      ? (totalGoodBoxes / loggedCap100Boxes) * 100
      : null;

  const availabilityPercent =
    loggedMinutes > 0 ? (loggedRunMinutes / loggedMinutes) * 100 : null;

  const performancePercent =
    loggedSlots > 0 && loggedCapDuringRun > 0
      ? Math.min(150, (totalProducedBoxes / loggedCapDuringRun) * 100)
      : loggedSlots > 0
      ? 0
      : null;

  const qualityPercent =
    totalProducedBoxes > 0 ? (totalGoodBoxes / totalProducedBoxes) * 100 : loggedSlots > 0 ? 100 : null;

  const shiftProgressPercent =
    totalTargetShiftBoxes > 0 ? (totalGoodBoxes / totalTargetShiftBoxes) * 100 : 0;

  return {
    totalSlots,
    programmedSlots,
    loggedSlots,
    unscheduledSlots,
    programmedMinutes,
    loggedMinutes,
    downtimeMinutes,
    totalCap100ShiftBoxes,
    loggedCap100Boxes,
    totalTargetShiftBoxes,
    loggedTargetBoxes,
    totalProducedBoxes,
    totalGoodBoxes,
    totalDowntimeLostBoxes,
    oeePercent,
    shiftProgressPercent,
    availabilityPercent,
    performancePercent,
    qualityPercent,
    targetMetaOee: record.metaOee,
    gapVsTargetBoxes: totalGoodBoxes - loggedTargetBoxes,
    status: getStatusFromOee(oeePercent, record.metaOee, programmedSlots === 0),
  };
}

export function calculateDayMetrics(
  date: string,
  lineId: string,
  allRecords: Record<string, ShiftRecord>
): DayMetrics {
  const shiftOrder: ShiftCode[] = ['3T', '1T', '2T'];
  let totalProducedBoxes = 0;
  let totalGoodBoxes = 0;
  let loggedCap100Boxes = 0;
  let loggedTargetBoxes = 0;
  let downtimeMinutes = 0;
  let programmedMinutes = 0;
  let loggedMinutes = 0;
  let runMinutes = 0;
  let capDuringRun = 0;

  const shiftsSummary = {} as DayMetrics['shiftsSummary'];

  for (const sc of shiftOrder) {
    const key = `${date}_${lineId}_${sc}`;
    const rec = allRecords[key];
    if (!rec) {
      shiftsSummary[sc] = {
        exists: false,
        isUnscheduled: false,
        oeePercent: null,
        producedBoxes: 0,
        downtimeMinutes: 0,
        loggedSlots: 0,
        programmedSlots: 0,
      };
      continue;
    }

    const sm = calculateShiftMetrics(rec);
    shiftsSummary[sc] = {
      exists: true,
      isUnscheduled: rec.isShiftUnscheduled,
      oeePercent: sm.oeePercent,
      producedBoxes: sm.totalGoodBoxes,
      downtimeMinutes: sm.downtimeMinutes,
      loggedSlots: sm.loggedSlots,
      programmedSlots: sm.programmedSlots,
    };

    if (!rec.isShiftUnscheduled) {
      totalProducedBoxes += sm.totalProducedBoxes;
      totalGoodBoxes += sm.totalGoodBoxes;
      loggedCap100Boxes += sm.loggedCap100Boxes;
      loggedTargetBoxes += sm.loggedTargetBoxes;
      downtimeMinutes += sm.downtimeMinutes;
      programmedMinutes += sm.programmedMinutes;
      loggedMinutes += sm.loggedMinutes;

      for (const entry of rec.entries) {
        if (!entry.isUnscheduled && entry.producedBoxes !== null) {
          const hm = calculateHourlyMetrics(entry, rec);
          const rm = Math.max(0, entry.durationMinutes - Math.min(hm.downtimeMinutes, entry.durationMinutes));
          runMinutes += rm;
          const bpm = hm.effectivePun > 0 ? hm.effectiveTmax / hm.effectivePun : 0;
          capDuringRun += bpm * rm;
        }
      }
    }
  }

  const oeePercent = loggedCap100Boxes > 0 ? (totalGoodBoxes / loggedCap100Boxes) * 100 : null;
  const availabilityPercent = loggedMinutes > 0 ? (runMinutes / loggedMinutes) * 100 : null;
  const performancePercent =
    capDuringRun > 0 ? Math.min(150, (totalProducedBoxes / capDuringRun) * 100) : null;
  const qualityPercent =
    totalProducedBoxes > 0 ? (totalGoodBoxes / totalProducedBoxes) * 100 : null;
  const weightedMetaOee =
    loggedCap100Boxes > 0 ? (loggedTargetBoxes / loggedCap100Boxes) * 100 : 85;

  return {
    date,
    lineId,
    totalProducedBoxes,
    totalGoodBoxes,
    loggedCap100Boxes,
    loggedTargetBoxes,
    downtimeMinutes,
    programmedMinutes,
    loggedMinutes,
    oeePercent,
    availabilityPercent,
    performancePercent,
    qualityPercent,
    weightedMetaOee,
    shiftsSummary,
  };
}

export function calculatePareto(records: ShiftRecord[]): ParetoItem[] {
  const map = new Map<string, { minutes: number; lostBoxes: number; occurrences: number }>();

  for (const rec of records) {
    if (rec.isShiftUnscheduled) continue;
    for (const entry of rec.entries) {
      if (entry.isUnscheduled) continue;
      const tmax = entry.tmax && entry.tmax > 0 ? entry.tmax : rec.tmax;
      const pun = entry.pun && entry.pun > 0 ? entry.pun : rec.pun;
      const bpm = pun > 0 ? tmax / pun : 0;

      for (const stop of entry.stops) {
        if (!stop.minutes || stop.minutes <= 0) continue;
        const curr = map.get(stop.category) || { minutes: 0, lostBoxes: 0, occurrences: 0 };
        curr.minutes += stop.minutes;
        curr.lostBoxes += bpm * stop.minutes;
        curr.occurrences += 1;
        map.set(stop.category, curr);
      }
    }
  }

  const totalMinutes = Array.from(map.values()).reduce((sum, v) => sum + v.minutes, 0);
  if (totalMinutes === 0) return [];

  const sorted = Array.from(map.entries())
    .map(([category, data]) => ({
      category,
      minutes: data.minutes,
      lostBoxes: data.lostBoxes,
      occurrences: data.occurrences,
      sharePercent: (data.minutes / totalMinutes) * 100,
      cumulativePercent: 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  let running = 0;
  for (const item of sorted) {
    running += item.sharePercent;
    item.cumulativePercent = Math.min(100, running);
  }

  return sorted;
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftOffsetDateISO(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function createEmptyShiftRecord(
  date: string,
  lineId: string,
  shiftConfig: ShiftConfig,
  sku?: { id: string; code: string; name: string; tmax: number; pun: number; defaultMetaOee: number }
): ShiftRecord {
  const slots = generateShiftSlots(shiftConfig);
  return {
    id: `${date}_${lineId}_${shiftConfig.code}`,
    date,
    lineId,
    shiftCode: shiftConfig.code,
    skuId: sku?.id || '',
    skuCode: sku?.code || '',
    skuName: sku?.name || '',
    lotNumber: '',
    orderNumber: '',
    tmax: sku?.tmax || 0,
    pun: sku?.pun || 0,
    metaOee: sku?.defaultMetaOee || 0,
    operatorName: '',
    isShiftUnscheduled: false,
    shiftUnscheduledReason: '',
    entries: slots.map((slot) => ({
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
    })),
    updatedAt: new Date().toISOString(),
  };
}
