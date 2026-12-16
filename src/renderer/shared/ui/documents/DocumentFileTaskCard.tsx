// 中文：不同业务入口共用的文件卡片材质、真实进度条与紧凑图标操作。
import {
  Eye,
  FileImage,
  FileText,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';

/** 中文：共享文件卡片上的通用动作；业务语义由调用方提供。 */
export interface DocumentFileTaskAction {
  /** 中文：稳定动作身份，供样式与验收定位使用。 */
  id: 'pause' | 'resume' | 'remove' | 'cancel' | 'retry' | 'preview';
  /** 中文：本地化按钮名称，同时作为屏幕阅读器标签。 */
  label: string;
  /** 中文：用户触发的 Application 动作。 */
  onClick: () => void;
  /** 中文：例如 OCR 页边界尚未完成时暂时禁用暂停。 */
  disabled?: boolean;
}

/** 中文：进度仅接受真实已知范围；无总量时以不定进度显示。 */
export interface DocumentFileTaskProgress {
  /** 中文：可访问进度名称，使用当前本地化阶段文案。 */
  label: string;
  /** 中文：面向视觉展示的本地化数量摘要；屏幕阅读器仍读取 label。 */
  summary?: string;
  /** 中文：已完成页数或已确认分块数；无值时为不定进度。 */
  current?: number;
  /** 中文：总页数或总分块数；无值时为不定进度。 */
  total?: number;
}

/** 中文：跨简历、岗位和知识导入复用的文件卡片展示参数。 */
export interface DocumentFileTaskCardProps {
  /** 中文：当前导入文件名，仅展示且可选择复制。 */
  fileName: string;
  /** 中文：当前阶段的短状态，不拼入技术错误详情。 */
  status: string;
  /** 中文：导入阶段标识，仅用于自动化与验收定位。 */
  state?: string;
  /** 中文：传入真实页/块范围或留空显示不定进度。 */
  progress?: DocumentFileTaskProgress;
  /** 中文：业务入口可组合 OCR 提示、页范围或其他专属控件。 */
  children?: ReactNode;
  /** 中文：当前阶段允许的微型动作列表。 */
  actions?: DocumentFileTaskAction[];
  /** 中文：状态文字语气；缺省按文档阶段映射，便于一致区分成功与异常。 */
  statusTone?: 'neutral' | 'success' | 'warning' | 'error';
  /** 中文：可选稳定标识由业务入口供 Full Application 验收使用。 */
  testId?: string;
  /** 中文：卡片用于独立区域；行样式用于已包含在区域卡片中的队列。 */
  appearance?: 'card' | 'row';
  /** 中文：可选的标题旁状态标签，供知识资料等场景复用。 */
  headerBadges?: ReactNode;
  /** 中文：状态已在标题标签中显示时隐藏重复状态行。 */
  inlineStatus?: boolean;
}

const getFileExtension = (fileName: string): string => {
  const extension = fileName.split('.').at(-1)?.trim().toUpperCase();
  return extension && extension.length <= 6 ? extension : 'FILE';
};

/** 中文：文件状态与操作使用一致的低对比卡片，不拥有业务任务或状态。 */
export const DocumentFileTaskCard = ({
  fileName,
  status,
  state,
  progress,
  children,
  actions = [],
  statusTone,
  testId,
  appearance = 'card',
  headerBadges,
  inlineStatus = false,
}: DocumentFileTaskCardProps) => {
  const extension = getFileExtension(fileName);
  const ImageIcon = ['PNG', 'JPG', 'JPEG'].includes(extension)
    ? FileImage
    : FileText;
  const determinate = Boolean(
    progress &&
      progress.current !== undefined &&
      progress.total !== undefined &&
      progress.total > 0
  );
  const progressValue = determinate
    ? Math.min(
        100,
        Math.max(0, ((progress?.current ?? 0) / (progress?.total ?? 1)) * 100)
      )
    : undefined;
  const surfaceClass =
    appearance === 'row'
      ? 'space-y-2 py-2 text-sm text-[var(--ui-text-primary)]'
      : 'mt-3 space-y-2 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3 text-sm text-[var(--ui-text-primary)]';
  const resolvedStatusTone =
    statusTone ??
    (['ready', 'preview'].includes(state ?? '')
      ? 'success'
      : ['failed', 'error'].includes(state ?? '')
        ? 'error'
        : [
              'partial',
              'paused',
              'waiting_ocr',
              'cancelled',
              'interrupted',
            ].includes(state ?? '')
          ? 'warning'
          : 'neutral');
  const statusClass =
    resolvedStatusTone === 'success'
      ? 'text-[var(--ui-status-success)]'
      : resolvedStatusTone === 'error'
        ? 'text-[var(--ui-status-error)]'
        : resolvedStatusTone === 'warning'
          ? 'text-[var(--ui-status-warning)]'
          : 'text-[var(--ui-text-secondary)]';

  return (
    <section
      data-testid={testId ?? 'document-file-card'}
      data-document-import-phase={state}
      className={surfaceClass}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 flex-col items-center justify-center gap-0 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-1 text-[var(--ui-text-secondary)]"
        >
          <ImageIcon size={16} strokeWidth={1.7} />
          <span className="max-w-full truncate text-[length:var(--ui-font-size-9px)] font-medium leading-3 text-[var(--ui-text-secondary)]">
            {extension}
          </span>
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="select-text break-all text-sm font-medium leading-5">
              {fileName}
            </p>
            {headerBadges}
          </div>
          {!inlineStatus && (
            <p
              data-document-file-status
              data-status-tone={resolvedStatusTone}
              aria-live="polite"
              className={`text-xs leading-4 ${statusClass}`}
            >
              {status}
            </p>
          )}
        </div>
        {actions.length ? (
          <div className="flex shrink-0 items-center gap-1">
            {actions.map(action => {
              const Icon =
                action.id === 'pause'
                  ? Pause
                  : action.id === 'resume'
                    ? Play
                    : action.id === 'retry'
                      ? RotateCcw
                      : action.id === 'preview'
                        ? Eye
                        : X;
              return (
                <button
                  key={action.id}
                  type="button"
                  aria-label={action.label}
                  title={action.label}
                  data-document-task-action={action.id}
                  disabled={action.disabled}
                  onClick={action.onClick}
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-transparent text-[var(--ui-text-secondary)] transition-colors hover:border-[var(--ui-border)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ui-action)] disabled:cursor-not-allowed disabled:opacity-45"
                  data-document-import-action={action.id}
                  data-document-import-cancel={
                    action.id === 'cancel' ? '' : undefined
                  }
                  data-document-import-retry={
                    action.id === 'retry' ? '' : undefined
                  }
                >
                  <Icon aria-hidden="true" size={15} strokeWidth={1.8} />
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      {progress ? (
        <div className="space-y-1">
          {progress.summary ? (
            <p className="text-xs leading-4 text-[var(--ui-text-secondary)]">
              {progress.summary}
            </p>
          ) : null}
          <div
            role="progressbar"
            aria-label={progress.label}
            aria-valuemin={determinate ? 0 : undefined}
            aria-valuemax={determinate ? 100 : undefined}
            aria-valuenow={progressValue}
            tabIndex={0}
            data-document-file-progress={
              determinate ? 'determinate' : 'indeterminate'
            }
            className="h-1 overflow-hidden rounded-full bg-[var(--ui-neutral-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-action)]"
          >
            <div
              className={`h-full rounded-full bg-[var(--ui-action)] transition-[width] duration-200 ${
                determinate
                  ? ''
                  : 'w-1/3 motion-safe:animate-[document-progress-sweep_1.6s_ease-in-out_infinite]'
              }`}
              style={
                determinate ? { width: `${progressValue ?? 0}%` } : undefined
              }
            />
          </div>
        </div>
      ) : null}
      {children ? (
        <div className="space-y-2 text-xs text-[var(--ui-text-secondary)]">
          {children}
        </div>
      ) : null}
    </section>
  );
};
