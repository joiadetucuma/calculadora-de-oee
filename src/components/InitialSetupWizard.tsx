import React, { useState } from 'react';
import { ArrowRight, Factory, FileUp, Package } from 'lucide-react';
import { ProductionLine, SkuItem } from '../types/oee';
import { calcCap100Boxes, calcTargetBoxes, formatNumber } from '../utils/oeeCalculations';

interface InitialSetupWizardProps {
  existingLines: ProductionLine[];
  onCompleteNewLineAndSku: (
    line: Omit<ProductionLine, 'id'>,
    sku: Omit<SkuItem, 'id' | 'lineId'>
  ) => void;
  onCompleteFirstSkuForExistingLine: (sku: Omit<SkuItem, 'id'>) => void;
  onOpenImport: () => void;
}

export const InitialSetupWizard: React.FC<InitialSetupWizardProps> = ({
  existingLines,
  onCompleteNewLineAndSku,
  onCompleteFirstSkuForExistingLine,
  onOpenImport,
}) => {
  const needsLine = existingLines.length === 0;

  // Line fields
  const [lineCode, setLineCode] = useState('');
  const [lineName, setLineName] = useState('');
  const [selectedExistingLineId, setSelectedExistingLineId] = useState(
    existingLines[0]?.id || ''
  );

  // SKU fields
  const [skuCode, setSkuCode] = useState('');
  const [skuName, setSkuName] = useState('');
  const [skuTmax, setSkuTmax] = useState('');
  const [skuPun, setSkuPun] = useState('');
  const [skuMeta, setSkuMeta] = useState('');

  const [error, setError] = useState('');

  const tmaxNum = Number(skuTmax) || 0;
  const punNum = Number(skuPun) || 0;
  const metaNum = Number(skuMeta) || 0;
  const previewCap = calcCap100Boxes(tmaxNum, punNum, 60);
  const previewTarget = calcTargetBoxes(previewCap, metaNum);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanSkuCode = skuCode.trim().toUpperCase();
    const cleanSkuName = skuName.trim();

    if (needsLine) {
      const cleanLineCode = lineCode.trim().toUpperCase();
      const cleanLineName = lineName.trim();
      if (!cleanLineCode || !cleanLineName) {
        setError('Preencha o código e a descrição da linha de produção.');
        return;
      }
      if (!cleanSkuCode || !cleanSkuName) {
        setError('Preencha o código e a descrição do primeiro SKU.');
        return;
      }
      if (tmaxNum <= 0 || punNum <= 0) {
        setError('Informe Tmax e PUN maiores que zero.');
        return;
      }
      if (metaNum < 1 || metaNum > 100) {
        setError('Informe uma Meta OEE entre 1% e 100%.');
        return;
      }

      onCompleteNewLineAndSku(
        { code: cleanLineCode, name: cleanLineName },
        {
          code: cleanSkuCode,
          name: cleanSkuName,
          tmax: tmaxNum,
          pun: punNum,
          defaultMetaOee: metaNum,
        }
      );
      return;
    }

    const targetLineId = selectedExistingLineId || existingLines[0]?.id;
    if (!targetLineId) {
      setError('Selecione uma linha de produção.');
      return;
    }
    if (!cleanSkuCode || !cleanSkuName) {
      setError('Preencha o código e a descrição do SKU.');
      return;
    }
    if (tmaxNum <= 0 || punNum <= 0) {
      setError('Informe Tmax e PUN maiores que zero.');
      return;
    }
    if (metaNum < 1 || metaNum > 100) {
      setError('Informe uma Meta OEE entre 1% e 100%.');
      return;
    }

    onCompleteFirstSkuForExistingLine({
      lineId: targetLineId,
      code: cleanSkuCode,
      name: cleanSkuName,
      tmax: tmaxNum,
      pun: punNum,
      defaultMetaOee: metaNum,
    });
  };

  return (
    <section
      aria-label="Configuração inicial"
      className="max-w-2xl mx-auto py-4 sm:py-8"
    >
      <div className="bento-card bg-white dark:bg-[#19191C] border border-zinc-200/90 dark:border-zinc-800/90 p-6 sm:p-8 shadow-sm">
        {/* Header */}
        <div className="space-y-2 pb-6 border-b border-zinc-100 dark:border-zinc-800">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
            {needsLine ? 'Configuração Inicial' : 'Cadastre seu Primeiro SKU'}
          </h1>
          <p className="text-sm sm:text-[15px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {needsLine
              ? 'Para começar a apontar o OEE, cadastre sua primeira linha de produção e pelo menos 1 SKU. Todos os campos com * são obrigatórios.'
              : 'Cadastre pelo menos 1 SKU para a sua linha antes de iniciar o apontamento hora a hora. Todos os campos com * são obrigatórios.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* Step 1: Production Line */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-zinc-950 dark:text-white">
              <Factory className="w-4 h-4 text-[#FF4F24]" />
              <span>1. Linha de Produção</span>
            </div>

            {needsLine ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="setup-line-code"
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                  >
                    Código da linha *
                  </label>
                  <input
                    id="setup-line-code"
                    type="text"
                    required
                    value={lineCode}
                    onChange={(e) => setLineCode(e.target.value)}
                    placeholder="Ex: L119"
                    className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[15px] font-semibold text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                  />
                </div>
                <div className="sm:col-span-8">
                  <label
                    htmlFor="setup-line-name"
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                  >
                    Nome / Descrição da linha *
                  </label>
                  <input
                    id="setup-line-name"
                    type="text"
                    required
                    value={lineName}
                    onChange={(e) => setLineName(e.target.value)}
                    placeholder="Ex: Linha 119 — Envase"
                    className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[15px] text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="setup-existing-line"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  Linha selecionada *
                </label>
                <select
                  id="setup-existing-line"
                  required
                  value={selectedExistingLineId}
                  onChange={(e) => setSelectedExistingLineId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[15px] font-semibold text-zinc-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                >
                  {existingLines.map((line) => (
                    <option key={line.id} value={line.id}>
                      {line.code} — {line.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Step 2: First SKU */}
          <div className="pt-5 border-t border-zinc-100 dark:border-zinc-800 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-zinc-950 dark:text-white">
              <Package className="w-4 h-4 text-[#FF4F24]" />
              <span>2. Primeiro SKU da Linha</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-4">
                <label
                  htmlFor="setup-sku-code"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  Código do SKU *
                </label>
                <input
                  id="setup-sku-code"
                  type="text"
                  required
                  value={skuCode}
                  onChange={(e) => setSkuCode(e.target.value)}
                  placeholder="Ex: SKU-100"
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[15px] font-semibold text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                />
              </div>

              <div className="sm:col-span-8">
                <label
                  htmlFor="setup-sku-name"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  Descrição do produto *
                </label>
                <input
                  id="setup-sku-name"
                  type="text"
                  required
                  value={skuName}
                  onChange={(e) => setSkuName(e.target.value)}
                  placeholder="Ex: Produto 500ml (Cx 12)"
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[15px] text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor="setup-sku-tmax"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  Tmax (un/min) *
                </label>
                <input
                  id="setup-sku-tmax"
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={skuTmax}
                  onChange={(e) => setSkuTmax(e.target.value)}
                  placeholder="Ex: 100"
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[15px] font-semibold tabular-nums text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-sku-pun"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  PUN (un/caixa) *
                </label>
                <input
                  id="setup-sku-pun"
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={skuPun}
                  onChange={(e) => setSkuPun(e.target.value)}
                  placeholder="Ex: 12"
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[15px] font-semibold tabular-nums text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-sku-meta"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  Meta OEE (%) *
                </label>
                <input
                  id="setup-sku-meta"
                  type="number"
                  required
                  min={1}
                  max={100}
                  step="0.5"
                  value={skuMeta}
                  onChange={(e) => setSkuMeta(e.target.value)}
                  placeholder="Ex: 85"
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[15px] font-semibold tabular-nums text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF4F24]/50"
                />
              </div>
            </div>

            {previewCap > 0 && (
              <div className="px-4 py-3 rounded-xl bg-zinc-100/90 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span className="text-zinc-600 dark:text-zinc-400">
                  100% OEE:{' '}
                  <strong className="text-sm font-bold text-zinc-950 dark:text-white">
                    {formatNumber(previewCap, 0)} cx/h
                  </strong>
                </span>
                <span className="text-zinc-600 dark:text-zinc-400">
                  Meta ({metaNum > 0 ? `${metaNum}%` : '—'}):{' '}
                  <strong className="text-sm font-bold text-[#15803D] dark:text-[#B6F022]">
                    {metaNum > 0 ? `${formatNumber(previewTarget, 0)} cx/h` : '—'}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-sm font-medium text-[#DC2626] dark:text-[#EF4444]">
              {error}
            </div>
          )}

          {/* Primary Submit */}
          <div className="pt-2 space-y-3">
            <button
              type="submit"
              className="w-full h-12 px-5 rounded-xl bg-[#FF4F24] hover:bg-[#E54118] text-white text-sm sm:text-base font-bold shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Cadastrar e Iniciar Apontamento</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenImport}
              className="w-full h-10 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FileUp className="w-4 h-4" />
              <span>Já possui um arquivo de turno ou backup? Importar dados</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};
