export type ShiftCode = '3T' | '1T' | '2T';

export interface ProductionLine {
  id: string;
  code: string; // e.g., "L119"
  name: string; // e.g., "Linha 119 — Envase PET"
  sector?: string;
}

export interface SkuItem {
  id: string;
  lineId: string; // Strictly scoped to one production line
  code: string; // e.g., "SKU-X100"
  name: string; // e.g., "Bebida Láctea 1L Tradicional"
  tmax: number; // Unidades por minuto (padrão)
  pun: number; // Unidades por caixa
  defaultMetaOee: number; // % meta padrão (ex: 85)
}

export interface ShiftConfig {
  code: ShiftCode;
  name: string; // e.g., "3º Turno (Madrugada)"
  startTime: string; // "00:00"
  endTime: string; // "06:29"
  totalMinutes: number; // 390, 540, 510
}

export interface TimeSlot {
  index: number;
  label: string; // "06:30 - 07:30"
  start: string;
  end: string;
  durationMinutes: number;
}

export interface DowntimeStop {
  id: string;
  category: string; // Motivo / Categoria da parada
  minutes: number;
  impactDescription: string;
}

export interface HourlyEntry {
  slotIndex: number;
  label: string;
  start: string;
  end: string;
  durationMinutes: number;
  /** Optional SKU override for this hour (must belong to the same line) */
  skuId?: string;
  skuCode?: string;
  skuName?: string;
  tmax?: number;
  pun?: number;
  metaOee?: number;
  /** Batch / Production order changeover tracking */
  lotChanged?: boolean;
  lotNumber?: string;
  orderChanged?: boolean;
  orderNumber?: string;
  /** Reduced line speed tracking */
  reducedSpeed?: boolean;
  reducedSpeedReason?: string;
  /** Null means not yet pointed/logged */
  producedBoxes: number | null;
  scrapBoxes: number;
  impactNote: string;
  stops: DowntimeStop[];
  isUnscheduled: boolean;
  unscheduledReason: string;
}

export interface ShiftRecord {
  id: string; // `${date}_${lineId}_${shiftCode}`
  date: string; // "YYYY-MM-DD"
  lineId: string;
  shiftCode: ShiftCode;
  skuId: string;
  skuCode: string;
  skuName: string;
  lotNumber?: string;
  orderNumber?: string;
  tmax: number;
  pun: number;
  metaOee: number; // %
  operatorName?: string;
  isShiftUnscheduled: boolean;
  shiftUnscheduledReason: string;
  entries: HourlyEntry[];
  updatedAt: string;
}

export interface HourlyMetrics {
  cap100Boxes: number;
  targetBoxes: number;
  producedBoxes: number;
  goodBoxes: number;
  oeePercent: number | null; // null if unscheduled or not logged
  availabilityPercent: number | null;
  performancePercent: number | null;
  qualityPercent: number | null;
  downtimeMinutes: number;
  downtimeLostBoxes: number;
  gapVsTargetBoxes: number;
  lossVsCapBoxes: number;
  status: 'above' | 'below' | 'unscheduled' | 'pending';
  effectiveTmax: number;
  effectivePun: number;
  effectiveMetaOee: number;
}

export interface ShiftMetrics {
  totalSlots: number;
  programmedSlots: number;
  loggedSlots: number;
  unscheduledSlots: number;
  programmedMinutes: number;
  loggedMinutes: number;
  downtimeMinutes: number;
  totalCap100ShiftBoxes: number;
  loggedCap100Boxes: number;
  totalTargetShiftBoxes: number;
  loggedTargetBoxes: number;
  totalProducedBoxes: number;
  totalGoodBoxes: number;
  totalDowntimeLostBoxes: number;
  /** Real-time OEE over logged programmed hours */
  oeePercent: number | null;
  /** Full-shift progress vs entire programmed shift capacity */
  shiftProgressPercent: number;
  availabilityPercent: number | null;
  performancePercent: number | null;
  qualityPercent: number | null;
  targetMetaOee: number;
  gapVsTargetBoxes: number;
  status: 'above' | 'below' | 'unscheduled' | 'pending';
}

export interface DayMetrics {
  date: string;
  lineId: string;
  totalProducedBoxes: number;
  totalGoodBoxes: number;
  loggedCap100Boxes: number;
  loggedTargetBoxes: number;
  downtimeMinutes: number;
  programmedMinutes: number;
  loggedMinutes: number;
  oeePercent: number | null;
  availabilityPercent: number | null;
  performancePercent: number | null;
  qualityPercent: number | null;
  weightedMetaOee: number;
  shiftsSummary: Record<ShiftCode, {
    exists: boolean;
    isUnscheduled: boolean;
    oeePercent: number | null;
    producedBoxes: number;
    downtimeMinutes: number;
    loggedSlots: number;
    programmedSlots: number;
  }>;
}

export interface ParetoItem {
  category: string;
  minutes: number;
  lostBoxes: number;
  occurrences: number;
  sharePercent: number;
  cumulativePercent: number;
}

export interface AppState {
  lines: ProductionLine[];
  skus: SkuItem[];
  shiftConfigs: Record<ShiftCode, ShiftConfig>;
  downtimeCategories: string[];
  records: Record<string, ShiftRecord>;
  theme: 'light' | 'dark';
}
