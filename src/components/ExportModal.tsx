import React, { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, FileText, Image as ImageIcon, Loader2, Share2, X } from 'lucide-react';
import {
  DayMetrics,
  ProductionLine,
  ShiftCode,
  ShiftConfig,
  ShiftRecord,
  SkuItem,
} from '../types/oee';
import {
  calculateHourlyMetrics,
  calculatePareto,
  calculateShiftMetrics,
  formatDateBR,
} from '../utils/oeeCalculations';
import { buildShiftSharePackage, downloadSharePackage } from '../utils/importExportTransfer';
import { ExecutiveReportTemplate, ReportScope } from './ExecutiveReportTemplate';

interface ExportModalProps {
  open: boolean;
  record: ShiftRecord;
  dayRecords: ShiftRecord[];
  dayMetrics: DayMetrics;
  line: ProductionLine | undefined;
  allLines: ProductionLine[];
  allSkus: SkuItem[];
  shiftConfigs: Record<ShiftCode, ShiftConfig>;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  record,
  dayRecords,
  dayMetrics,
  line,
  allLines,
  allSkus,
  shiftConfigs,
  onClose,
}) => {
  const [scope, setScope] = useState<ReportScope>('shift');
  const [busy, setBusy] = useState<'pdf' | 'png' | 'xlsx' | 'json' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  if (!open) return null;

  const baseFileName = `Relatorio_OEE_${line?.code || 'Linha'}_${record.date}_${
    scope === 'shift' ? record.shiftCode : 'DIA'
  }`;

  const handleExportPng = async () => {
    if (!reportRef.current) return;
    setBusy('png');
    setFeedback(null);
    try {
      const dataUrl = await toPng(reportRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#FFFFFF',
      });
      const link = document.createElement('a');
      link.download = `${baseFileName}.png`;
      link.href = dataUrl;
      link.click();
      setFeedback('Imagem PNG gerada com sucesso no modelo padronizado.');
    } catch {
      setFeedback('Não foi possível gerar a imagem. Tente novamente.');
    } finally {
      setBusy(null);
    }
  };

  const handleExportPdf = async () => {
    if (!reportRef.current) return;
    setBusy('pdf');
    setFeedback(null);
    try {
      const dataUrl = await toPng(reportRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#FFFFFF',
      });

      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const usableW = pageW - margin * 2;
      const usableH = pageH - margin * 2;

      const imgRatio = img.height / img.width;
      const renderedH = usableW * imgRatio;

      if (renderedH <= usableH) {
        pdf.addImage(dataUrl, 'PNG', margin, margin, usableW, renderedH);
      } else {
        // Fit cleanly across pages if full-day report is tall
        let heightLeft = renderedH;
        let position = margin;
        pdf.addImage(dataUrl, 'PNG', margin, position, usableW, renderedH);
        heightLeft -= usableH;

        while (heightLeft > 0) {
          position = heightLeft - renderedH + margin;
          pdf.addPage();
          pdf.addImage(dataUrl, 'PNG', margin, position, usableW, renderedH);
          heightLeft -= usableH;
        }
      }

      pdf.save(`${baseFileName}.pdf`);
      setFeedback('Relatório PDF salvo com sucesso.');
    } catch {
      setFeedback('Não foi possível gerar o PDF. Tente novamente.');
    } finally {
      setBusy(null);
    }
  };

  const handleExportExcel = () => {
    setBusy('xlsx');
    setFeedback(null);
    try {
      const wb = XLSX.utils.book_new();
      const orderedShifts: ShiftCode[] = ['3T', '1T', '2T'];
      const targetRecords =
        scope === 'shift'
          ? [record]
          : orderedShifts
              .map((sc) => dayRecords.find((r) => r.shiftCode === sc))
              .filter((r): r is ShiftRecord => Boolean(r));

      const shiftMetrics = calculateShiftMetrics(record);

      // Sheet 1: Resumo Executivo
      const summaryRows = [
        ['RELATÓRIO GERENCIAL — CALCULADORA DE OEE'],
        [],
        ['Linha', line ? `${line.code} — ${line.name}` : record.lineId],
        ['Data', formatDateBR(record.date)],
        ['Escopo', scope === 'shift' ? `Turno ${record.shiftCode}` : 'Dia Completo (3T + 1T + 2T)'],
        ['SKU Principal', `${record.skuCode} — ${record.skuName}`],
        ['Lote Inicial', record.lotNumber || '—'],
        ['Ordem de Produção', record.orderNumber || '—'],
        ['Tmax (un/min)', record.tmax],
        ['PUN (un/caixa)', record.pun],
        ['Meta OEE (%)', record.metaOee],
        [],
        ['INDICADORES PRINCIPAIS', 'VALOR'],
        [
          scope === 'shift' ? 'OEE do Turno (%)' : 'OEE do Dia (%)',
          scope === 'shift'
            ? shiftMetrics.oeePercent !== null
              ? Number(shiftMetrics.oeePercent.toFixed(2))
              : 'N/A'
            : dayMetrics.oeePercent !== null
            ? Number(dayMetrics.oeePercent.toFixed(2))
            : 'N/A',
        ],
        [
          'Disponibilidade (%)',
          scope === 'shift'
            ? shiftMetrics.availabilityPercent !== null
              ? Number(shiftMetrics.availabilityPercent.toFixed(2))
              : 'N/A'
            : dayMetrics.availabilityPercent !== null
            ? Number(dayMetrics.availabilityPercent.toFixed(2))
            : 'N/A',
        ],
        [
          'Performance (%)',
          scope === 'shift'
            ? shiftMetrics.performancePercent !== null
              ? Number(shiftMetrics.performancePercent.toFixed(2))
              : 'N/A'
            : dayMetrics.performancePercent !== null
            ? Number(dayMetrics.performancePercent.toFixed(2))
            : 'N/A',
        ],
        [
          'Caixas Produzidas',
          scope === 'shift' ? shiftMetrics.totalGoodBoxes : dayMetrics.totalGoodBoxes,
        ],
        [
          'Total Paradas (min)',
          scope === 'shift' ? shiftMetrics.downtimeMinutes : dayMetrics.downtimeMinutes,
        ],
        [
          'OEE Consolidado do Dia (%)',
          dayMetrics.oeePercent !== null ? Number(dayMetrics.oeePercent.toFixed(2)) : 'N/A',
        ],
      ];

      const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
      wsSummary['!cols'] = [{ wch: 28 }, { wch: 36 }];
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumo Executivo');

      // Sheet 2: Hora a Hora
      const hourlySheetData = targetRecords.flatMap((rec) => {
        let runningLot = rec.lotNumber || '';
        let runningOrder = rec.orderNumber || '';
        return rec.entries.map((entry) => {
          const hm = calculateHourlyMetrics(entry, rec);
          const isUnsched = rec.isShiftUnscheduled || entry.isUnscheduled;
          if (entry.lotChanged && entry.lotNumber?.trim()) {
            runningLot = entry.lotNumber;
          }
          if (entry.orderChanged && entry.orderNumber?.trim()) {
            runningOrder = entry.orderNumber;
          }
          return {
            Data: formatDateBR(rec.date),
            Linha: line?.code || rec.lineId,
            Turno: rec.shiftCode,
            'Faixa Horária': entry.label,
            'Duração (min)': entry.durationMinutes,
            SKU: entry.skuCode || rec.skuCode,
            'Trocou Lote?': entry.lotChanged ? 'Sim' : 'Não',
            Lote: runningLot || '—',
            'Trocou Ordem?': entry.orderChanged ? 'Sim' : 'Não',
            Ordem: runningOrder || '—',
            'Tmax (un/min)': hm.effectiveTmax,
            'PUN (un/cx)': hm.effectivePun,
            'Meta OEE (%)': hm.effectiveMetaOee,
            'Capacidade 100% (cx)': isUnsched ? 0 : Math.round(hm.cap100Boxes),
            'Meta (cx)': isUnsched ? 0 : Math.round(hm.targetBoxes),
            'Caixas Produzidas': isUnsched ? 'Desprogramado' : entry.producedBoxes ?? '',
            'OEE (%)': isUnsched
              ? 'Desprogramado'
              : hm.oeePercent !== null
              ? Number(hm.oeePercent.toFixed(2))
              : '',
            'Paradas (min)': hm.downtimeMinutes,
            'Velocidade Reduzida?': entry.reducedSpeed ? 'Sim' : 'Não',
            'Motivo Vel. Reduzida': entry.reducedSpeedReason || '',
            'Impacto / Observação': entry.impactNote,
            'Justificativa Desprogramação': rec.isShiftUnscheduled
              ? rec.shiftUnscheduledReason
              : entry.unscheduledReason,
          };
        });
      });

      const wsHourly = XLSX.utils.json_to_sheet(hourlySheetData);
      wsHourly['!cols'] = [
        { wch: 12 },
        { wch: 10 },
        { wch: 8 },
        { wch: 15 },
        { wch: 13 },
        { wch: 14 },
        { wch: 14 },
        { wch: 12 },
        { wch: 13 },
        { wch: 20 },
        { wch: 12 },
        { wch: 18 },
        { wch: 12 },
        { wch: 12 },
        { wch: 14 },
        { wch: 30 },
        { wch: 30 },
      ];
      XLSX.utils.book_append_sheet(wb, wsHourly, 'Hora a Hora');

      // Sheet 3: Paradas Detalhadas
      const stopsRows = targetRecords.flatMap((rec) =>
        rec.entries.flatMap((entry) => {
          const tmax = entry.tmax && entry.tmax > 0 ? entry.tmax : rec.tmax;
          const pun = entry.pun && entry.pun > 0 ? entry.pun : rec.pun;
          const bpm = pun > 0 ? tmax / pun : 0;
          return entry.stops.map((stop) => ({
            Data: formatDateBR(rec.date),
            Linha: line?.code || rec.lineId,
            Turno: rec.shiftCode,
            'Faixa Horária': entry.label,
            Motivo: stop.category,
            'Duração (min)': stop.minutes,
            'Caixas Perdidas (est.)': Math.round(bpm * stop.minutes),
            Descrição: stop.impactDescription || '—',
          }));
        })
      );

      const wsStops = XLSX.utils.json_to_sheet(
        stopsRows.length > 0
          ? stopsRows
          : [{ Info: 'Nenhuma parada apontada neste período.' }]
      );
      wsStops['!cols'] = [
        { wch: 12 },
        { wch: 10 },
        { wch: 8 },
        { wch: 15 },
        { wch: 26 },
        { wch: 14 },
        { wch: 20 },
        { wch: 38 },
      ];
      XLSX.utils.book_append_sheet(wb, wsStops, 'Paradas');

      // Sheet 4: Pareto
      const pareto = calculatePareto(targetRecords);
      const paretoRows = pareto.map((p) => ({
        Motivo: p.category,
        Ocorrências: p.occurrences,
        'Minutos Perdidos': p.minutes,
        'Caixas Perdidas (est.)': Math.round(p.lostBoxes),
        'Participação (%)': Number(p.sharePercent.toFixed(1)),
        'Acumulado (%)': Number(p.cumulativePercent.toFixed(1)),
      }));
      const wsPareto = XLSX.utils.json_to_sheet(
        paretoRows.length > 0 ? paretoRows : [{ Info: 'Sem dados de Pareto.' }]
      );
      wsPareto['!cols'] = [
        { wch: 28 },
        { wch: 13 },
        { wch: 18 },
        { wch: 22 },
        { wch: 16 },
        { wch: 16 },
      ];
      XLSX.utils.book_append_sheet(wb, wsPareto, 'Pareto de Paradas');

      XLSX.writeFile(wb, `${baseFileName}.xlsx`);
      setFeedback('Planilha Excel (.xlsx) exportada com sucesso.');
    } catch {
      setFeedback('Erro ao gerar planilha Excel.');
    } finally {
      setBusy(null);
    }
  };

  const handleExportShareFile = () => {
    setBusy('json');
    setFeedback(null);
    try {
      const targetRecords =
        scope === 'shift'
          ? [record]
          : dayRecords.filter(
              (r) =>
                r.isShiftUnscheduled ||
                r.entries.some((e) => e.producedBoxes !== null || e.isUnscheduled || e.stops.length > 0)
            );
      const pkg = buildShiftSharePackage(
        targetRecords.length > 0 ? targetRecords : [record],
        allLines,
        allSkus
      );
      downloadSharePackage(pkg, `${baseFileName}.json`);
      setFeedback('Arquivo de turno (.json) gerado! Outro operador pode importá-lo nos 3 pontinhos.');
    } catch {
      setFeedback('Erro ao gerar arquivo de compartilhamento.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-5xl max-h-[92vh] rounded-[24px] bg-white dark:bg-[#19191C] border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="export-modal-title"
              className="font-display text-lg font-bold text-zinc-950 dark:text-white"
            >
              Exportar Relatório Gerencial
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Modelo padronizado fixo (independente do tema claro/escuro) pronto para reporte à liderança.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setScope('shift')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  scope === 'shift'
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Turno {record.shiftCode}
              </button>
              <button
                type="button"
                onClick={() => setScope('day')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  scope === 'day'
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Dia Completo
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar exportação"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="px-6 py-3.5 bg-zinc-50 dark:bg-zinc-900/60 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleExportPdf}
              className="h-10 px-4 rounded-xl bg-[#FF4F24] hover:bg-[#E54118] text-white text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {busy === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              Baixar PDF (A4)
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={handleExportPng}
              className="h-10 px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:opacity-90 text-xs font-semibold flex items-center gap-2 transition-opacity disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {busy === 'png' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
              Baixar Imagem (PNG)
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={handleExportExcel}
              className="h-10 px-4 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {busy === 'xlsx' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-[#16A34A] dark:text-[#B6F022]" />
              )}
              Baixar Excel (.xlsx)
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={handleExportShareFile}
              className="h-10 px-4 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {busy === 'json' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4 text-[#FF4F24]" />
              )}
              Arquivo p/ Importar (.json)
            </button>
          </div>

          {feedback && (
            <span className="text-xs font-medium text-[#15803D] dark:text-[#B6F022]">
              {feedback}
            </span>
          )}
        </div>

        {/* Live Standardized Report Preview */}
        <div className="flex-1 overflow-auto p-6 bg-zinc-200/70 dark:bg-zinc-950 flex justify-center">
          <div className="shadow-lg rounded-lg overflow-hidden h-fit">
            <ExecutiveReportTemplate
              ref={reportRef}
              scope={scope}
              record={record}
              dayRecords={dayRecords}
              dayMetrics={dayMetrics}
              line={line}
              shiftConfigs={shiftConfigs}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
