import React, { useEffect, useState } from 'react';
import { Ban, X } from 'lucide-react';
import { UNSCHEDULED_REASON_PRESETS } from '../data/defaultData';

interface UnscheduleModalProps {
  open: boolean;
  targetLabel: string; // e.g., "Horário 08:30 – 09:30" or "Turno 1T completo"
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export const UnscheduleModal: React.FC<UnscheduleModalProps> = ({
  open,
  targetLabel,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  if (!open) return null;

  const canConfirm = reason.trim().length >= 3;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unschedule-modal-title"
    >
      <div className="w-full max-w-md rounded-[24px] bg-white dark:bg-[#19191C] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Ban className="w-4 h-4 text-[#FF4F24]" />
            <h3
              id="unschedule-modal-title"
              className="font-display text-base font-bold text-zinc-950 dark:text-white"
            >
              Desprogramar {targetLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Horas ou turnos desprogramados não penalizam o cálculo de OEE, mas exigem justificativa obrigatória para o relatório da liderança.
          </p>

          <div>
            <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2">
              Motivos frequentes (selecione ou digite abaixo)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {UNSCHEDULED_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`text-left px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    reason === preset
                      ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="unschedule-reason-input"
              className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Justificativa obrigatória *
            </label>
            <textarea
              id="unschedule-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Descreva o motivo da não programação..."
              className="w-full p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50 resize-none"
            />
          </div>
        </div>

        <div className="px-5 py-4 bg-zinc-50 dark:bg-zinc-900/60 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => canConfirm && onConfirm(reason.trim())}
            className="h-10 px-4 rounded-xl text-xs font-semibold bg-[#FF4F24] text-white hover:bg-[#E54118] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            Confirmar Desprogramação
          </button>
        </div>
      </div>
    </div>
  );
};
