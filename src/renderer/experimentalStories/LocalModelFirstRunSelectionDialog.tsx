// 中文：首启用途选择浮层；仅管理实验选择，不调用真实下载服务。
import { X } from 'lucide-react';
import type { CapabilityId, OcrModelId } from './localModelFirstRunCatalog';
import {
  LOCAL_MODEL_FIRST_RUN_COPY as COPY,
  LOCAL_MODEL_FIRST_RUN_CAPABILITIES,
  TESSERACT_SIZE_MIB_VALUE,
  formatLocalModelSizeMiB,
  getSelectedLocalModelSizeMiB,
} from './localModelFirstRunCatalog';

/** 中文：用户在选择界面中能触发的本地模型实验动作。 */
export interface LocalModelFirstRunSelectionDialogProps {
  /** 中文：当前勾选的能力用途。 */
  selected: readonly CapabilityId[];
  /** 中文：当前截图识字使用的资源方案。 */
  ocrModel: OcrModelId;
  /** 中文：切换某项本地能力是否需要下载。 */
  onToggleCapability: (id: CapabilityId, checked: boolean) => void;
  /** 中文：选择截图识字所使用的本地引擎。 */
  onOcrModelChange: (model: OcrModelId) => void;
  /** 中文：关闭选择界面并留在主页面。 */
  onLater: () => void;
  /** 中文：确认已勾选的本地资源。 */
  onDownload: () => void;
}

export function LocalModelFirstRunSelectionDialog({
  selected,
  ocrModel,
  onToggleCapability,
  onOcrModelChange,
  onLater,
  onDownload,
}: LocalModelFirstRunSelectionDialogProps) {
  const totalSizeMiB = getSelectedLocalModelSizeMiB(selected, ocrModel);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
      <dialog
        open
        aria-labelledby="local-model-dialog-title"
        aria-modal="true"
        className="relative m-0 flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-0 text-[var(--ui-text-primary)] shadow-xl"
        data-testid="local-model-selection-dialog"
      >
        <header className="flex items-start gap-4 border-b border-[var(--ui-border)] px-6 py-5">
          <div className="min-w-0 flex-1">
            <h2
              className="text-base font-semibold text-[var(--ui-text-primary)]"
              id="local-model-dialog-title"
            >
              {COPY.dialogTitle}
            </h2>
            <p className="mt-1.5 text-sm leading-5 text-[var(--ui-text-secondary)]">
              {COPY.dialogDescription}
            </p>
          </div>
          <button
            type="button"
            aria-label={COPY.later}
            className="rounded-md p-1.5 text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-raised)] hover:text-[var(--ui-text-primary)]"
            onClick={onLater}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 space-y-2.5 overflow-y-auto px-6 py-4">
          {LOCAL_MODEL_FIRST_RUN_CAPABILITIES.map(capability => {
            const Icon = capability.icon;
            const isSelected = selected.includes(capability.id);
            const isOcr = capability.id === 'ocr';
            const isTesseract = isOcr && ocrModel === 'tesseract';
            const modelName = isTesseract
              ? COPY.tesseract
              : capability.modelName;
            const sizeMiB = isTesseract
              ? TESSERACT_SIZE_MIB_VALUE
              : capability.sizeMiB;
            const inputId = `local-model-capability-${capability.id}`;

            return (
              <fieldset
                key={capability.id}
                aria-labelledby={`${inputId}-title`}
                className={`mx-0 flex min-w-0 gap-3 rounded-lg border p-3.5 transition-colors ${
                  isSelected
                    ? 'border-[var(--ui-action)] bg-[var(--ui-surface-raised)]'
                    : 'border-[var(--ui-border)]'
                }`}
              >
                <input
                  id={inputId}
                  aria-label={capability.name}
                  checked={isSelected}
                  className="mt-1 h-4 w-4 shrink-0 accent-[var(--ui-action)]"
                  type="checkbox"
                  onChange={event =>
                    onToggleCapability(capability.id, event.target.checked)
                  }
                />
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]">
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <strong
                      className="text-sm font-medium text-[var(--ui-text-primary)]"
                      id={`${inputId}-title`}
                    >
                      {capability.name}
                    </strong>
                    <span className="rounded border border-[var(--ui-border)] px-1.5 py-0.5 text-[10px] text-[var(--ui-text-secondary)]">
                      {COPY.local}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs leading-4 text-[var(--ui-text-secondary)]">
                    {capability.description}
                  </span>
                  {isOcr ? (
                    <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--ui-text-secondary)]">
                      <span>{COPY.model}</span>
                      <select
                        aria-label={`${capability.name}${COPY.model}`}
                        className="min-w-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-xs text-[var(--ui-text-primary)] outline-none focus-visible:border-[var(--ui-action)]"
                        value={ocrModel}
                        onChange={event =>
                          onOcrModelChange(event.target.value as OcrModelId)
                        }
                      >
                        <option value="ppocr">
                          {COPY.ppocr} ·{' '}
                          {formatLocalModelSizeMiB(capability.sizeMiB)}
                        </option>
                        <option value="tesseract">
                          {COPY.tesseract} ·{' '}
                          {formatLocalModelSizeMiB(TESSERACT_SIZE_MIB_VALUE)}
                        </option>
                      </select>
                    </label>
                  ) : (
                    <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--ui-text-secondary)]">
                      <span className="text-[var(--ui-text-primary)]">
                        {modelName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatLocalModelSizeMiB(sizeMiB)}</span>
                    </span>
                  )}
                </span>
              </fieldset>
            );
          })}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ui-border)] px-6 py-4">
          <span className="text-xs text-[var(--ui-text-secondary)]">
            {COPY.selected} {selected.length} 项 · 共{' '}
            {formatLocalModelSizeMiB(totalSizeMiB)}
          </span>
          <span className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-md border border-[var(--ui-border)] px-3 py-2 text-xs text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-raised)]"
              onClick={onLater}
            >
              {COPY.later}
            </button>
            <button
              type="button"
              className={`rounded-md border px-3 py-2 text-xs font-medium disabled:cursor-not-allowed ${
                selected.length === 0
                  ? 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]'
                  : 'border-transparent bg-[var(--ui-action)] text-[var(--ui-action-foreground)] hover:bg-[var(--ui-action-hover)]'
              }`}
              data-testid="download-local-models"
              disabled={selected.length === 0}
              onClick={onDownload}
            >
              {COPY.download}
            </button>
          </span>
        </footer>
      </dialog>
    </div>
  );
}
