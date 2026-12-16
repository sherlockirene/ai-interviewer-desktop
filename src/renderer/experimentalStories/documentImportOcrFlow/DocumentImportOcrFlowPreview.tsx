import {
  Check,
  CircleAlert,
  Cloud,
  Cpu,
  FileText,
  Image,
  LoaderCircle,
  Pause,
  ScanText,
  Settings2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';

/** 中文：Storybook 用来切换的导入路径；不代表生产 Provider 注册状态。 */
export type DocumentImportOcrScenario =
  | 'local-auto'
  | 'paid-confirmation'
  | 'unavailable';

/** 中文：视觉预览参数；正式任务状态仍由 Application 管理。 */
export interface DocumentImportOcrFlowPreviewProps {
  /** 中文：当前要演示的 OCR 生命周期分支。 */
  scenario?: DocumentImportOcrScenario;
}

/** 中文：单页状态卡片需要的展示信息。 */
interface PageStatusProps {
  /** 中文：PDF 中从 1 开始的页码。 */
  page: number;
  /** 中文：页面类型，用于区分文字页、扫描图像页和空白页。 */
  kind: 'text' | 'scan' | 'blank';
  /** 中文：页面当前的处理状态。 */
  status: 'complete' | 'waiting' | 'processing' | 'unavailable' | 'skipped';
  /** 中文：该页被识别到的可读内容或跳过原因。 */
  detail: string;
}

const COPY = {
  title: '文档导入',
  subtitle: '解析结果与下一步处理',
  file: 'mixed-three-page.pdf',
  fileType: 'PDF',
  pages: '3 页',
  remove: '移除文件',
  parsedCount: '已提取 1 页',
  extractedHeading: '逐页解析',
  extractedDescription: '先提取文字层；仅对没有文字层的扫描页使用 OCR。',
  scanPage: '扫描页',
  textPage: '文字页',
  blankPage: '空白页',
  pageLabel: (page: number) => `第 ${page} 页`,
  extracted: '文字已提取',
  waiting: '待识别',
  processing: '识别中',
  unavailablePage: '模型未就绪',
  skipped: '已跳过',
  nextAction: '下一步',
  targetPage: '识别范围',
  targetPageValue: '第 2 页 · 共 3 页',
  capability: '识别能力',
  serviceLabel: '服务',
  modelLabel: '模型',
  localService: '本地 OCR',
  localModel: 'PP-OCRv6 Small',
  cloudService: '示例云端 OCR',
  cloudModel: '示例视觉模型',
  missingService: '未选择',
  missingModel: '未部署',
  localSource: '免费 · 离线',
  cloudSource: '按量计费',
  localProcessing: '正在本地识别第 2 页',
  paidProcessing: '正在识别第 2 页',
  waitingReason: '第 1 页文字已提取；第 3 页为空白，无需处理。',
  paidReason: '将发送第 2 页图像至所选服务，并按量计费。',
  privacyLine: '确认前不会上传图像或产生费用。',
  confirm: '确认并识别第 2 页',
  confirmCost: '按量计费',
  pause: '暂停识别',
  progress: '文字提取页数',
  localAuto: '本地模型已就绪，自动开始识别。',
  unavailableTitle: '需要先准备 OCR 模型',
  unavailableDetail: '第 2 页是扫描图像；当前没有已部署的 OCR 模型。',
  configure: '前往设置部署模型',
  configureDone: '请在设置 → OCR 中选择并部署模型。',
  details: '识别设置',
  textExcerpt: '中文简历 · 项目经验：这是混合文档的文本页。',
  scanDetail: '检测到图像，没有可直接提取的文字层。',
  blankDetail: '未检测到文字或图像，自动跳过。',
  pageNumber: (page: number) => String(page).padStart(2, '0'),
} as const;

const MUTED_TAG =
  'inline-flex items-center rounded-md border border-[var(--ui-border)] bg-[var(--ui-neutral-hover)]/35 px-2 py-1 text-[11px] leading-4 text-[var(--ui-text-secondary)]';

/** 中文：按处理顺序展示每页的解析发现、状态与跳过原因。 */
const PageStatus = ({ page, kind, status, detail }: PageStatusProps) => {
  const isComplete = status === 'complete';
  const isProcessing = status === 'processing';
  const isUnavailable = status === 'unavailable';
  const isSkipped = status === 'skipped';
  const kindText =
    kind === 'text'
      ? COPY.textPage
      : kind === 'scan'
        ? COPY.scanPage
        : COPY.blankPage;
  const statusText = isComplete
    ? COPY.extracted
    : isProcessing
      ? COPY.processing
      : isUnavailable
        ? COPY.unavailablePage
        : isSkipped
          ? COPY.skipped
          : COPY.waiting;

  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border px-3.5 py-3 ${
        isProcessing
          ? 'border-[var(--ui-action)]/45 bg-[var(--ui-action)]/5'
          : isComplete
            ? 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)]/35'
            : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)]/35'
      }`}
      aria-label={`${COPY.pageLabel(page)}，${kindText}，${statusText}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            kind === 'text'
              ? 'bg-[var(--ui-action)]/10 text-[var(--ui-action)]'
              : 'bg-[var(--ui-neutral-hover)] text-[var(--ui-text-secondary)]'
          }`}
        >
          {kind === 'scan' ? (
            <Image aria-hidden="true" size={18} strokeWidth={1.7} />
          ) : (
            <FileText aria-hidden="true" size={18} strokeWidth={1.7} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-xs font-semibold tabular-nums text-[var(--ui-text-tertiary)]">
              {COPY.pageNumber(page)}
            </span>
            <p className="text-sm font-medium text-[var(--ui-text-primary)]">
              {kindText}
            </p>
            {kind === 'scan' ? <span className={MUTED_TAG}>OCR</span> : null}
          </div>
          <p className="mt-1 truncate text-xs text-[var(--ui-text-secondary)]">
            {detail}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2">
        {isComplete ? (
          <Check
            aria-label={statusText}
            className="text-[var(--ui-action)]"
            size={16}
            strokeWidth={2.2}
          />
        ) : isProcessing ? (
          <LoaderCircle
            aria-label={statusText}
            className="animate-spin text-[var(--ui-action)] motion-reduce:animate-none"
            size={16}
          />
        ) : isUnavailable ? (
          <CircleAlert
            aria-label={statusText}
            className="text-[var(--ui-text-tertiary)]"
            size={16}
          />
        ) : null}
        <span
          className={`whitespace-nowrap text-xs font-medium ${
            isProcessing
              ? 'text-[var(--ui-action)]'
              : isUnavailable
                ? 'text-[var(--ui-text-secondary)]'
                : 'text-[var(--ui-text-tertiary)]'
          }`}
        >
          {statusText}
        </span>
      </div>
      {isProcessing ? (
        <div
          aria-hidden="true"
          className="document-import-ocr-preview__indeterminate-track col-span-2 h-1 overflow-hidden rounded-full bg-[var(--ui-neutral-hover)]"
        >
          <div className="document-import-ocr-preview__indeterminate-bar h-full rounded-full bg-[var(--ui-action)]" />
        </div>
      ) : null}
    </li>
  );
};

/** 中文：用文件页状态组和操作侧栏构成宽屏工作区，适配不同 OCR 路由。 */
export const DocumentImportOcrFlowPreview = ({
  scenario = 'paid-confirmation',
}: DocumentImportOcrFlowPreviewProps) => {
  const [confirmed, setConfirmed] = useState(false);
  const [openedSettings, setOpenedSettings] = useState(false);
  const isUnavailable = scenario === 'unavailable';
  const isLocal = scenario === 'local-auto';
  const isProcessing =
    isLocal || (scenario === 'paid-confirmation' && confirmed);
  const service = isUnavailable
    ? COPY.missingService
    : isLocal
      ? COPY.localService
      : COPY.cloudService;
  const model = isUnavailable
    ? COPY.missingModel
    : isLocal
      ? COPY.localModel
      : COPY.cloudModel;
  const source = isLocal ? COPY.localSource : COPY.cloudSource;
  const currentPageStatus = isUnavailable
    ? 'unavailable'
    : isProcessing
      ? 'processing'
      : 'waiting';
  const pageStatusSummary = `1 ${COPY.extracted} · 1 ${isUnavailable ? COPY.unavailablePage : isProcessing ? COPY.processing : COPY.waiting} · 1 ${COPY.skipped}`;
  const progressSummary = isUnavailable
    ? '第 2 页待处理 · 共 3 页'
    : isProcessing
      ? '第 2 页识别中 · 共 3 页'
      : '第 2 页待确认 · 共 3 页';

  return (
    <main className="min-h-screen w-full bg-[var(--ui-surface-base)] px-5 py-8 text-[var(--ui-text-primary)] sm:px-8 lg:px-10 lg:py-10">
      <section className="mx-auto w-full max-w-[1440px] overflow-hidden rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ui-border)] px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-medium text-[var(--ui-text-tertiary)]">
              {COPY.title}
            </p>
            <h1 className="mt-1 text-base font-semibold text-[var(--ui-text-primary)]">
              {COPY.subtitle}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs tabular-nums text-[var(--ui-text-secondary)]">
              {COPY.parsedCount} <span aria-hidden="true">·</span>{' '}
              {progressSummary}
            </span>
            <div
              role="progressbar"
              aria-label={COPY.progress}
              aria-valuemin={0}
              aria-valuemax={3}
              aria-valuenow={1}
              tabIndex={0}
              className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--ui-neutral-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-action)] sm:w-36"
            >
              <div className="h-full w-1/3 rounded-full bg-[var(--ui-action)]" />
            </div>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ui-border)] bg-[var(--ui-surface-raised)]/35 px-5 py-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] text-[var(--ui-text-secondary)]">
              <FileText aria-hidden="true" size={20} strokeWidth={1.7} />
            </span>
            <div className="min-w-0">
              <h2 className="break-all text-sm font-semibold text-[var(--ui-text-primary)]">
                {COPY.file}
              </h2>
              <div className="mt-1 flex items-center gap-2 text-xs text-[var(--ui-text-tertiary)]">
                <span>{COPY.fileType}</span>
                <span aria-hidden="true">·</span>
                <span>{COPY.pages}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label={COPY.remove}
            title={COPY.remove}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--ui-text-tertiary)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ui-action)]"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <div className="document-import-ocr-preview__columns">
          <section
            aria-labelledby="document-pages-heading"
            className="px-5 py-6 sm:px-7 md:py-7"
          >
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2
                  id="document-pages-heading"
                  className="text-sm font-semibold text-[var(--ui-text-primary)]"
                >
                  {COPY.extractedHeading}
                </h2>
                <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
                  {COPY.extractedDescription}
                </p>
              </div>
              <span className="text-xs tabular-nums text-[var(--ui-text-tertiary)]">
                {pageStatusSummary}
              </span>
            </div>

            <ol className="grid gap-2">
              <PageStatus
                page={1}
                kind="text"
                status="complete"
                detail={COPY.textExcerpt}
              />
              <PageStatus
                page={2}
                kind="scan"
                status={currentPageStatus}
                detail={COPY.scanDetail}
              />
              <PageStatus
                page={3}
                kind="blank"
                status="skipped"
                detail={COPY.blankDetail}
              />
            </ol>
          </section>

          <aside className="document-import-ocr-preview__details flex flex-col border-t border-[var(--ui-border)] px-5 py-6 sm:px-5 lg:px-7 lg:py-7">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ui-neutral-hover)]/70 text-[var(--ui-text-secondary)]">
                  {isUnavailable ? (
                    <Settings2 aria-hidden="true" size={16} />
                  ) : isLocal ? (
                    <Cpu aria-hidden="true" size={16} />
                  ) : (
                    <Cloud aria-hidden="true" size={16} />
                  )}
                </span>
                <h2 className="text-sm font-semibold text-[var(--ui-text-primary)]">
                  {isUnavailable ? COPY.details : COPY.nextAction}
                </h2>
              </div>
              {!isUnavailable ? (
                <span className={MUTED_TAG}>{isLocal ? '本地' : '云端'}</span>
              ) : null}
            </div>

            {isUnavailable ? (
              <div className="mt-5 flex flex-1 flex-col">
                <div className="flex items-start gap-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)]/45 p-4">
                  <CircleAlert
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-[var(--ui-text-secondary)]"
                    size={18}
                  />
                  <div>
                    <p className="text-sm font-medium text-[var(--ui-text-primary)]">
                      {COPY.unavailableTitle}
                    </p>
                    <p className="mt-1.5 text-xs leading-5 text-[var(--ui-text-secondary)]">
                      {COPY.unavailableDetail}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-[var(--ui-neutral-hover)]/35 px-3 py-2.5">
                    <p className="text-[11px] text-[var(--ui-text-tertiary)]">
                      {COPY.serviceLabel}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[var(--ui-text-secondary)]">
                      {COPY.missingService}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[var(--ui-neutral-hover)]/35 px-3 py-2.5">
                    <p className="text-[11px] text-[var(--ui-text-tertiary)]">
                      {COPY.modelLabel}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[var(--ui-text-secondary)]">
                      {COPY.missingModel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenedSettings(true)}
                  className="mt-auto inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--ui-action)] px-4 text-sm font-medium text-[var(--ui-action-contrast)] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-action)]"
                >
                  {openedSettings ? COPY.configureDone : COPY.configure}
                  <Settings2 aria-hidden="true" size={15} />
                </button>
              </div>
            ) : (
              <>
                <div className="mt-5 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)]/45 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[var(--ui-text-tertiary)]">
                      {COPY.targetPage}
                    </span>
                    <span className="text-xs font-medium text-[var(--ui-text-primary)]">
                      {COPY.targetPageValue}
                    </span>
                  </div>
                  <div className="my-3 h-px bg-[var(--ui-border)]" />
                  <div className="flex items-start gap-3">
                    <ScanText
                      aria-hidden="true"
                      className="mt-0.5 shrink-0 text-[var(--ui-text-secondary)]"
                      size={18}
                    />
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--ui-text-tertiary)]">
                        {COPY.capability}
                      </p>
                      <p className="mt-1 text-sm font-medium text-[var(--ui-text-primary)]">
                        {service}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className={MUTED_TAG}>{model}</span>
                        <span className={MUTED_TAG}>{source}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {isProcessing ? (
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-[var(--ui-action)]/8 px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <LoaderCircle
                        aria-hidden="true"
                        className="shrink-0 animate-spin text-[var(--ui-action)] motion-reduce:animate-none"
                        size={15}
                      />
                      <span className="truncate text-xs font-medium text-[var(--ui-text-primary)]">
                        {isLocal ? COPY.localProcessing : COPY.paidProcessing}
                      </span>
                    </div>
                    {isLocal ? (
                      <button
                        type="button"
                        aria-label={COPY.pause}
                        title={COPY.pause}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ui-action)]"
                      >
                        <Pause aria-hidden="true" size={14} />
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-3 text-xs leading-5 text-[var(--ui-text-secondary)]">
                    {COPY.waitingReason}
                  </p>
                )}

                {!isLocal && !confirmed ? (
                  <div className="mt-auto pt-5">
                    <div className="mb-3 flex items-start gap-2 rounded-lg bg-[var(--ui-neutral-hover)]/40 px-3 py-2.5">
                      <ShieldCheck
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 text-[var(--ui-text-tertiary)]"
                        size={15}
                      />
                      <div>
                        <p className="text-xs font-medium text-[var(--ui-text-primary)]">
                          {COPY.paidReason}
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--ui-text-tertiary)]">
                          {COPY.privacyLine}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmed(true)}
                      className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--ui-action)] px-4 text-sm font-medium text-[var(--ui-action-contrast)] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-action)]"
                    >
                      {COPY.confirm}
                    </button>
                    <p className="mt-2 text-center text-[11px] text-[var(--ui-text-tertiary)]">
                      {COPY.confirmCost}
                    </p>
                  </div>
                ) : isLocal ? (
                  <p className="mt-auto pt-4 text-xs text-[var(--ui-text-tertiary)]">
                    {COPY.localAuto}
                  </p>
                ) : null}
              </>
            )}
          </aside>
        </div>
      </section>
    </main>
  );
};
