import { AppState, ProductionLine, ShiftCode, ShiftConfig, SkuItem } from '../types/oee';

export const DEFAULT_SHIFT_CONFIGS: Record<ShiftCode, ShiftConfig> = {
  '3T': {
    code: '3T',
    name: '3º Turno',
    startTime: '00:00',
    endTime: '06:29',
    totalMinutes: 390,
  },
  '1T': {
    code: '1T',
    name: '1º Turno',
    startTime: '06:30',
    endTime: '15:29',
    totalMinutes: 540,
  },
  '2T': {
    code: '2T',
    name: '2º Turno',
    startTime: '15:30',
    endTime: '00:00',
    totalMinutes: 510,
  },
};

export const DEFAULT_DOWNTIME_CATEGORIES: string[] = [
  'Mecânica',
  'Elétrica / Automação',
  'Operacional',
  'Setup / Troca de SKU',
  'Falta de Material / Embalagem',
  'Qualidade / Ajuste de Processo',
  'Limpeza / CIP',
  'Utilidades (Ar / Água / Energia)',
  'Outros',
];

export const UNSCHEDULED_REASON_PRESETS: string[] = [
  'Sem demanda / Programação PCP',
  'Manutenção Preventiva Programada',
  'Limpeza Geral / Sanitização (CIP)',
  'Falta Programada de Insumo',
  'Feriado / Folga Coletiva',
  'Treinamento / DDS Geral',
];

export const DEFAULT_LINES: ProductionLine[] = [];

export const DEFAULT_SKUS: SkuItem[] = [];

export function createInitialAppState(): AppState {
  return {
    lines: [],
    skus: [],
    shiftConfigs: DEFAULT_SHIFT_CONFIGS,
    downtimeCategories: DEFAULT_DOWNTIME_CATEGORIES,
    records: {},
    theme: 'light',
  };
}
