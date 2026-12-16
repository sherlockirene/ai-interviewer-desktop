import {
  AlertCircle,
  Check,
  Circle,
  LoaderCircle,
  ScanText,
} from 'lucide-react';
// 中文：业务中立的文件任务卡片；阶段细节由入口文案与业务动作注入。
import { useState } from 'react';
import { UtilityActionButton } from 'renderer/shared/ui/primitives/UtilityActionButton';
import {
  type DocumentFileTaskAction,
  DocumentFileTaskCard,
} from './DocumentFileTaskCard';
import { DocumentLayoutWarning } from './DocumentLayoutWarning';
import type {
  DocumentImportControl,
  DocumentImportViewState,
} from './documentImportTypes';

/** 中文：共享状态卡片需要的文案，不依赖业务或翻译实例。 */
export interface DocumentImportStatusText {
  /** 中文：每种导入阶段的短文案。 */
  phase: Record<DocumentImportViewState['phase'], string>;
  /** 中文：真实已处理页数与总页数的文案。 */
  pages: (completed: number, total: number) => string;
  /** 中文：失败页清单文案，不包含错误详情。 */
  failedPages: (pages: number[]) => string;
  /** 中文：混合识别后提醒检查页内阅读顺序。 */
  layoutWarning?: (pages: number[]) => string;
  /** 中文：长文档只显示需核对的页数，可展开查看页号。 */
  layoutWarningMany?: (count: number) => string;
  /** 中文：OCR Provider 与来源的组合展示。 */
  ocrRoute: (provider: string, source: string) => string;
  /** 中文：OCR 尚未配置时的简短指引。 */
  ocrConfigure: string;
  /** 中文：暂停后解析重跑或 OCR 接续的提示。 */
  pausedDescription: Record<'parsing' | 'ocr', string>;
  /** 中文：三种 OCR 来源的计费提示。 */
  source: Record<'local' | 'byok' | 'server', string>;
  /** 中文：逐页分析和 OCR 确认侧栏所需的短文案。 */
  pageDetails?: {
    /** 中文：逐页摘要区标题。 */
    heading: string;
    /** 中文：页面类型的短标签。 */
    kind: Record<'text' | 'scan' | 'blank', string> & { mixed?: string };
    /** 中文：页面处理状态的短标签。 */
    status: Record<
      'complete' | 'pending' | 'processing' | 'failed' | 'skipped',
      string
    >;
    /** 中文：页号展示格式。 */
    pageNumber: (page: number) => string;
    /** 中文：OCR 目标页范围摘要。 */
    target: (pages: number[]) => string;
    /** 中文：页数较多时概括 OCR 范围，逐页明细仍在列表中。 */
    targetMany?: (count: number) => string;
    /** 中文：模型信息的字段名。 */
    modelLabel: string;
    /** 中文：没有公开模型名时的占位。 */
    modelUnavailable: string;
    /** 中文：收费路由在确认前展示的数据与费用提示。 */
    confirmOcr: (pages: number[]) => string;
    /** 中文：多页付费 OCR 的确认动作。 */
    confirmOcrMany?: (count: number) => string;
    /** 中文：本地 OCR 的启动动作。 */
    startOcr: (pages: number[]) => string;
    /** 中文：多页本地 OCR 的启动动作。 */
    startOcrMany?: (count: number) => string;
    /** 中文：不同来源的简短隐私与费用说明。 */
    consent: Record<'local' | 'byok' | 'server', string>;
    /** 中文：OCR 处理中显示的短状态。 */
    processingSummary: string;
  };
  /** 中文：解析阶段用户请求暂停后的状态提示。 */
  pausing: string;
  /** 中文：暂停导入动作。 */
  pause: string;
  /** 中文：恢复导入动作。 */
  resume: string;
  /** 中文：移除当前文件导入任务。 */
  remove: string;
  /** 中文：取消当前文件读取。 */
  cancel: string;
  /** 中文：显式重试动作。 */
  retry: string;
  /** 中文：接受部分结果动作。 */
  acceptPartial: string;
  /** 中文：确认后继续 OCR 的动作。 */
  continueOcr: string;
  /** 中文：文本编码字段名。 */
  encoding: string;
  /** 中文：UTF-8 编码展示名。 */
  utf8: string;
  /** 中文：GB18030 编码展示名。 */
  gb18030: string;
  /** 中文：仅原始 PDF 仍可用时显示的可选页范围输入和动作。 */
  pageOcr?: {
    /** 中文：原始页范围输入标签。 */
    pageRangeLabel: string;
    /** 中文：用户输入例子，不会在 UI 拆分或校验页码。 */
    pageRangePlaceholder: string;
    /** 中文：提交页范围给 Application 的动作。 */
    action: string;
  };
}

/** 中文：Application 的安全投影、业务回调与已翻译文案。 */
export interface DocumentImportStatusProps {
  /** 中文：导入快照与用户动作回调，不含底层解析器。 */
  control?: DocumentImportControl;
  /** 中文：当前入口提供的完整展示文案。 */
  text: DocumentImportStatusText;
  /** 中文：队列可选平铺行外观；未设置时保留独立任务卡片。 */
  appearance?: 'card' | 'row';
}

const ACTION_CLASS =
  'rounded px-2 py-1 text-xs text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]';

/** 中文：按阶段呈现真实进度、文件身份和安全暂停/恢复入口。 */
export const DocumentImportStatus = ({
  control,
  text,
  appearance = 'card',
}: DocumentImportStatusProps) => {
  const [pageRange, setPageRange] = useState('');
  if (!control || control.state.phase === 'idle') return null;
  const { state } = control;
  const canRetry = ['failed', 'cancelled', 'partial'].includes(state.phase);
  const needsEncoding =
    state.errorReason === 'document_encoding_required' ||
    state.errorReason === 'invalid_encoding';
  const actions: DocumentFileTaskAction[] = [];
  if (['parsing', 'ocr'].includes(state.phase) && control.onPauseImport) {
    actions.push({
      id: 'pause',
      label: state.pauseRequested ? text.pausing : text.pause,
      disabled: state.pauseRequested,
      onClick: control.onPauseImport,
    });
  }
  if (state.phase === 'paused' && control.onResumeImport) {
    actions.push({
      id: 'resume',
      label: text.resume,
      onClick: control.onResumeImport,
    });
  }
  if (state.phase === 'validating' && control.onCancelImport) {
    actions.push({
      id: 'cancel',
      label: text.cancel,
      onClick: control.onCancelImport,
    });
  }
  if (canRetry && control.onRetryImport) {
    actions.push({
      id: 'retry',
      label: text.retry,
      onClick: control.onRetryImport,
    });
  }
  if (control.onRemoveImport) {
    actions.push({
      id: 'remove',
      label: text.remove,
      onClick: control.onRemoveImport,
    });
  }

  const progress =
    state.phase === 'parsing'
      ? { label: text.phase.parsing }
      : state.phase === 'ocr' ||
          (state.phase === 'paused' && state.pausedStage === 'ocr')
        ? (() => {
            const targets = state.ocrTargetPages?.length
              ? new Set(state.ocrTargetPages)
              : undefined;
            const scanPages = state.pages?.filter(page =>
              targets
                ? targets.has(page.pageNumber)
                : page.kind === 'scan' || page.kind === 'mixed'
            );
            if (scanPages?.length) {
              const completed = scanPages.filter(
                page => page.status === 'complete'
              ).length;
              return {
                label: text.phase.ocr,
                summary: text.pages(completed, scanPages.length),
                current: completed,
                total: scanPages.length,
              };
            }
            return {
              label: text.phase.ocr,
              current: state.completedPages,
              total: state.totalPages,
            };
          })()
        : undefined;
  const pageSummaryEnabled = Boolean(
    text.pageDetails &&
      state.pages?.length &&
      ['waiting_ocr', 'ocr', 'partial', 'paused'].includes(state.phase)
  );
  const pageDetails = text.pageDetails;
  const pagesForDisplay = state.pages ?? [];
  const pendingPageNumbers = pagesForDisplay
    .filter(
      page =>
        (page.kind === 'scan' || page.kind === 'mixed') &&
        page.status === 'pending'
    )
    .map(page => page.pageNumber);
  const activePageNumber =
    state.phase === 'ocr' ? pendingPageNumbers[0] : undefined;
  const hasOcrConfirmation = Boolean(
    state.phase === 'waiting_ocr' &&
      state.ocrSource &&
      pendingPageNumbers.length > 0
  );
  const status =
    state.phase === 'ocr' && state.pauseRequested
      ? text.pausing
      : text.phase[state.phase];

  return (
    <DocumentFileTaskCard
      fileName={state.fileName ?? ''}
      state={state.phase}
      status={status}
      progress={progress}
      actions={actions}
      appearance={appearance}
    >
      {state.completedPages !== undefined &&
      state.totalPages !== undefined &&
      state.phase !== 'waiting_ocr' &&
      !pageSummaryEnabled ? (
        <p>{text.pages(state.completedPages, state.totalPages)}</p>
      ) : null}
      {state.failedPages?.length ? (
        <p data-document-import-failed-pages>
          {text.failedPages(state.failedPages)}
        </p>
      ) : null}
      {state.layoutWarningPages?.length && text.layoutWarning ? (
        <DocumentLayoutWarning
          pages={state.layoutWarningPages}
          describe={text.layoutWarning}
          summarize={text.layoutWarningMany}
        />
      ) : null}
      {pageSummaryEnabled && pageDetails ? (
        <div
          className={
            hasOcrConfirmation
              ? 'grid items-start gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(220px,0.8fr)] md:gap-4'
              : 'space-y-3'
          }
        >
          {!hasOcrConfirmation ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              {state.ocrSource ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="rounded border border-[var(--ui-border)] px-2 py-1 text-[11px] text-[var(--ui-text-secondary)]">
                    {text.ocrRoute(
                      state.ocrProviderName ?? '',
                      text.source[state.ocrSource]
                    )}
                  </span>
                  <span className="text-[11px] text-[var(--ui-text-secondary)]">
                    {pageDetails.modelLabel} ·{' '}
                    {state.ocrModelName ?? pageDetails.modelUnavailable}
                  </span>
                </div>
              ) : state.phase === 'waiting_ocr' ? (
                <span className="text-[var(--ui-text-secondary)]">
                  {text.ocrConfigure}
                </span>
              ) : null}
              {state.phase === 'ocr' && activePageNumber !== undefined ? (
                <span className="rounded border border-[var(--ui-border)] px-2 py-1 text-[11px] text-[var(--ui-action)]">
                  {pageDetails.status.processing} · #
                  {pageDetails.pageNumber(activePageNumber)}
                </span>
              ) : null}
              {state.phase === 'ocr' ? (
                <span className="text-[var(--ui-text-secondary)]">
                  {pageDetails.processingSummary}
                </span>
              ) : state.phase === 'paused' ? (
                <span className="text-[var(--ui-text-secondary)]">
                  {text.pausedDescription[state.pausedStage ?? 'parsing']}
                </span>
              ) : null}
              {state.phase === 'waiting_ocr' &&
              pendingPageNumbers.length > 0 ? (
                <span className="text-[11px] text-[var(--ui-text-subtle)]">
                  {pendingPageNumbers.length > 6 && pageDetails.targetMany
                    ? pageDetails.targetMany(pendingPageNumbers.length)
                    : pageDetails.target(pendingPageNumbers)}
                </span>
              ) : null}
            </div>
          ) : null}
          <section
            aria-label={pageDetails.heading}
            className="min-w-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)]/25 px-3"
          >
            <h4 className="border-b border-[var(--ui-border)] py-2 text-xs font-medium text-[var(--ui-text-primary)]">
              {pageDetails.heading}
            </h4>
            <ol
              aria-label={pageDetails.heading}
              className="max-h-56 divide-y divide-[var(--ui-border)] overflow-y-auto"
            >
              {pagesForDisplay.map(page => {
                const isProcessing = page.pageNumber === activePageNumber;
                const currentStatus = isProcessing ? 'processing' : page.status;
                const StatusIcon =
                  currentStatus === 'complete'
                    ? Check
                    : currentStatus === 'processing'
                      ? LoaderCircle
                      : currentStatus === 'failed'
                        ? AlertCircle
                        : currentStatus === 'skipped'
                          ? Circle
                          : ScanText;
                return (
                  <li
                    key={page.pageNumber}
                    className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-2 py-2"
                  >
                    <span className="rounded bg-[var(--ui-neutral-hover)]/65 px-1.5 py-1 text-center font-mono text-[10px] leading-none text-[var(--ui-text-secondary)]">
                      {pageDetails.pageNumber(page.pageNumber)}
                    </span>
                    <span className="min-w-0 truncate text-xs text-[var(--ui-text-primary)]">
                      {page.kind === 'mixed'
                        ? (pageDetails.kind.mixed ?? pageDetails.kind.scan)
                        : pageDetails.kind[page.kind]}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] ${
                        isProcessing
                          ? 'text-[var(--ui-action)]'
                          : currentStatus === 'complete'
                            ? 'text-[var(--ui-text-secondary)]'
                            : currentStatus === 'failed'
                              ? 'text-[var(--ui-status-error)]'
                              : 'text-[var(--ui-text-subtle)]'
                      }`}
                    >
                      <StatusIcon
                        aria-hidden="true"
                        size={13}
                        className={
                          isProcessing
                            ? 'animate-spin motion-reduce:animate-none'
                            : undefined
                        }
                      />
                      {pageDetails.status[currentStatus]}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          {hasOcrConfirmation ? (
            <section className="flex min-w-0 flex-col gap-3 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)]/25 p-3">
              <div className="space-y-2">
                {state.ocrSource ? (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="rounded border border-[var(--ui-border)] px-2 py-1 text-[11px] text-[var(--ui-text-secondary)]">
                      {text.ocrRoute(
                        state.ocrProviderName ?? '',
                        text.source[state.ocrSource]
                      )}
                    </span>
                    <span className="text-[11px] text-[var(--ui-text-secondary)]">
                      {pageDetails.modelLabel} ·{' '}
                      {state.ocrModelName ?? pageDetails.modelUnavailable}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ui-text-secondary)]">
                    {text.ocrConfigure}
                  </p>
                )}
                {state.phase === 'waiting_ocr' ? (
                  <p className="text-xs leading-4 text-[var(--ui-text-secondary)]">
                    {state.ocrSource
                      ? pageDetails.consent[state.ocrSource]
                      : null}
                  </p>
                ) : state.phase === 'ocr' ? (
                  <p className="text-xs leading-4 text-[var(--ui-text-secondary)]">
                    {pageDetails.processingSummary}
                  </p>
                ) : null}
                {state.phase === 'waiting_ocr' && pendingPageNumbers.length ? (
                  <p className="text-[11px] text-[var(--ui-text-subtle)]">
                    {pendingPageNumbers.length > 6 && pageDetails.targetMany
                      ? pageDetails.targetMany(pendingPageNumbers.length)
                      : pageDetails.target(pendingPageNumbers)}
                  </p>
                ) : null}
              </div>
              {state.phase === 'waiting_ocr' &&
              state.ocrSource &&
              pendingPageNumbers.length > 0 &&
              control.onContinueOcr ? (
                <button
                  type="button"
                  data-document-import-continue-ocr
                  onClick={control.onContinueOcr}
                  className="inline-flex min-h-8 items-center justify-center rounded-md bg-[var(--ui-action)] px-3 py-1.5 text-xs font-medium text-[var(--ui-action-foreground)] transition-colors hover:bg-[var(--ui-action-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-action)]"
                >
                  {state.ocrSource === 'local'
                    ? pendingPageNumbers.length > 6 && pageDetails.startOcrMany
                      ? pageDetails.startOcrMany(pendingPageNumbers.length)
                      : pageDetails.startOcr(pendingPageNumbers)
                    : pendingPageNumbers.length > 6 &&
                        pageDetails.confirmOcrMany
                      ? pageDetails.confirmOcrMany(pendingPageNumbers.length)
                      : pageDetails.confirmOcr(pendingPageNumbers)}
                </button>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : state.phase === 'waiting_ocr' ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {state.ocrSource
              ? text.ocrRoute(
                  state.ocrProviderName ?? '',
                  text.source[state.ocrSource]
                )
              : text.ocrConfigure}
          </span>
          {control.onContinueOcr ? (
            <button
              type="button"
              data-document-import-continue-ocr
              onClick={control.onContinueOcr}
              className={ACTION_CLASS}
            >
              {text.continueOcr}
            </button>
          ) : null}
        </div>
      ) : null}
      {state.phase === 'paused' && !pageSummaryEnabled ? (
        <p>{text.pausedDescription[state.pausedStage ?? 'parsing']}</p>
      ) : null}
      {state.phase === 'partial' && control.onAcceptPartial ? (
        <UtilityActionButton
          variant="secondary"
          data-document-import-accept-partial
          onClick={control.onAcceptPartial}
        >
          {text.acceptPartial}
        </UtilityActionButton>
      ) : null}
      {state.phase === 'preview' &&
      state.canReRecognizePages &&
      control.onRequestOcrPages &&
      text.pageOcr ? (
        <div
          data-document-import-page-ocr
          className="flex flex-wrap items-end gap-3 border-t border-[var(--ui-border)] pt-3"
        >
          <label className="flex min-w-40 flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--ui-text-secondary)]">
              {text.pageOcr.pageRangeLabel}
            </span>
            <input
              type="text"
              value={pageRange}
              placeholder={text.pageOcr.pageRangePlaceholder}
              onChange={event => setPageRange(event.target.value)}
              className="ui-field min-h-8 rounded-md border border-[var(--ui-input-border)] bg-[var(--ui-surface-input)] px-2.5 text-xs text-[var(--ui-text-primary)]"
            />
          </label>
          <UtilityActionButton
            variant="secondary"
            onClick={() => control.onRequestOcrPages?.(pageRange)}
          >
            {text.pageOcr.action}
          </UtilityActionButton>
        </div>
      ) : null}
      {needsEncoding && control.onEncodingChange ? (
        <label className="flex items-center gap-2">
          {text.encoding}
          <select
            data-document-import-encoding
            value={state.encoding ?? 'utf-8'}
            onChange={event =>
              control.onEncodingChange?.(
                event.target.value === 'gb18030' ? 'gb18030' : 'utf-8'
              )
            }
            className="ui-field-bare rounded px-2 py-1"
          >
            <option value="utf-8">{text.utf8}</option>
            <option value="gb18030">{text.gb18030}</option>
          </select>
        </label>
      ) : null}
    </DocumentFileTaskCard>
  );
};
