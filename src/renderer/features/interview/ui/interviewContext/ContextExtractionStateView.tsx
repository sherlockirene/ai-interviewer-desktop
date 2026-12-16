// Shared visual states for resume and job extraction cards.
// File Size and Split Recommendation: 将加载、错误和结果视图拆分为独立组件，保留 ContextExtractionStateView 为入口。

import type { TaskResultQuality } from 'lib/ai/resultQuality/taskResultQuality';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import {
  AlertCircle,
  CheckCircle2,
  FilePenLine,
  LoaderCircle,
  RefreshCw,
} from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import { formatTokenTelemetry } from 'renderer/shared/ui/StatusBar/tokenTelemetryText';
import { TokenUsageDisplay } from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import { StreamTextViewer } from './SharedExtractionComponents';
import { hasVisibleContextResult } from './contextResultVisibility';
import { getProviderFromTelemetry, toDisplayUsage } from './tokenUsageUtils';
import { InterviewContextWordCloudPanel } from './wordCloud/InterviewContextWordCloudPanel';

/** 上下文提取卡所属的业务侧。 */
export type ContextExtractionEntity = 'resume' | 'job';

/** 上下文卡当前展示的生命周期阶段。 */
export type ContextExtractionViewPhase = 'loading' | 'error' | 'result';

/** 结果阶段的业务终态；只影响提示语，不改变结果数据。 */
export type ContextExtractionResultOutcome =
  | 'complete'
  | 'partial'
  | 'persistence_failed';

/** 标题旁状态图标需要表达的有限状态集合。 */
export type ContextExtractionIndicatorState =
  | 'loading'
  | 'error'
  | 'partial'
  | 'complete';

/** 上下文卡标题旁状态图标参数。 */
export type ContextExtractionStatusIconProps = {
  /** 当前卡片对应的状态。 */
  state: ContextExtractionIndicatorState;
};

/** 上下文卡完整度小标记参数。 */
export type ContextQualityBadgeProps = {
  /** 当前提取结果的版本化质量快照；旧数据可能没有。 */
  quality?: TaskResultQuality | null;
};

/** 上下文提取状态内容参数；不包含卡片领域编辑按钮。 */
export type ContextExtractionStateViewProps = {
  /** 当前内容属于简历还是岗位。 */
  entity: ContextExtractionEntity;
  /** 当前要展示 loading、错误还是结果内容。 */
  phase: ContextExtractionViewPhase;
  /** 结果阶段的业务终态。 */
  outcome?: ContextExtractionResultOutcome;
  /** 解析后可展示的结构字段；由真实词云组件消费。 */
  structuredInfo?: Record<string, unknown>;
  /** 任务层清洗后的一句话摘要。 */
  summary?: string | null;
  /** 任务层产出的完整度质量快照。 */
  quality?: TaskResultQuality | null;
  /** 当前请求的 token telemetry 快照。 */
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  /** 当前请求的性能快照。 */
  performance?: AiPerformanceMetrics | null;
  /** 当前请求实际使用的模型名称。 */
  model?: string;
  /** 当前请求已经收到的原始文本增量。 */
  streamText?: string;
  /** 当前请求已经收到的 reasoning 增量。 */
  streamReasoning?: string;
  /** 结构化详情区域；由简历/岗位卡决定是否展开。 */
  details?: React.ReactNode;
  /** 结构化详情当前是否展开。 */
  structuredDetailsExpanded?: boolean;
  /** 点击词云时切换结构化详情。 */
  onToggleStructuredDetails?: () => void;
  /** 错误态的重试动作。 */
  onRetry?: () => void;
  /** 错误态返回上传页修改原始信息的动作。 */
  onReturnToUpload?: () => void;
};

const getContextText = (entity: ContextExtractionEntity) =>
  entity === 'resume'
    ? INTERVIEW_CONTEXT_TEXT.resume
    : INTERVIEW_CONTEXT_TEXT.job;

/** 渲染卡片唯一的 loading/错误/完成状态图标。 */
export const ContextExtractionStatusIcon: React.FC<
  ContextExtractionStatusIconProps
> = ({ state }) => {
  if (state === 'loading') {
    return (
      <span
        data-context-status-icon={state}
        data-loading-indicator
        className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ui-surface-raised)] text-[var(--ui-status-info)]"
      >
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      </span>
    );
  }

  if (state === 'error') {
    return (
      <span
        data-context-status-icon={state}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]"
      >
        <AlertCircle className="h-4 w-4" aria-hidden="true" />
      </span>
    );
  }

  if (state === 'partial') {
    return (
      <span
        data-context-status-icon={state}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]"
      >
        <AlertCircle className="h-4 w-4" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      data-context-status-icon={state}
      className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]"
    >
      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
    </span>
  );
};

/** 将质量契约中的核心完整度压缩为标题旁的小型标记。 */
export const ContextQualityBadge: React.FC<ContextQualityBadgeProps> = ({
  quality,
}) => {
  const { t } = useTranslation('interview');
  if (!quality) return null;

  const percentage = Math.max(0, Math.min(100, quality.corePercentage));
  const isComplete = quality.state === 'complete';
  const StatusIcon = isComplete ? CheckCircle2 : AlertCircle;
  return (
    <span
      data-context-quality-badge
      aria-label={`${t('contextPanel.quality.coreCompleteness')}${percentage}%`}
      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ui-border)] px-2 py-1 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)]"
    >
      <StatusIcon
        className={`h-3.5 w-3.5 ${isComplete ? 'text-[var(--ui-status-success)]' : 'text-[var(--ui-status-warning)]'}`}
        aria-hidden="true"
      />
      <span className="tabular-nums">{percentage}%</span>
    </span>
  );
};

const ContextTokenEstimate = ({
  entity,
  tokenTelemetry,
  performance,
}: {
  /** 当前 token 预估属于简历还是岗位。 */
  entity: ContextExtractionEntity;
  /** 当前请求的 token 估算快照。 */
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  /** 当前请求的性能快照。 */
  performance?: AiPerformanceMetrics | null;
}) => {
  const { t } = useTranslation('interview');
  const text = getContextText(entity);
  const tokenText = formatTokenTelemetry(tokenTelemetry ?? null);
  const firstTokenLatency = performance?.firstTokenLatencyMs;

  return (
    <div
      data-context-token-estimate
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--ui-border)] pt-3"
    >
      <span className="text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-secondary)]">
        {text.status.tokenEstimateLabel}
      </span>
      <p
        data-context-token-values
        aria-live="polite"
        className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]"
      >
        {tokenText || text.status.waitingEstimate}
        {typeof firstTokenLatency === 'number'
          ? ` · ${firstTokenLatency >= 1000 ? t('contextPanel.status.firstTokenLatencySeconds', { value: (firstTokenLatency / 1000).toFixed(1) }) : t('contextPanel.status.firstTokenLatency', { value: Math.round(firstTokenLatency) })}`
          : ''}
      </p>
    </div>
  );
};

const ContextLoadingState = ({
  entity,
  tokenTelemetry,
  performance,
  streamText,
  streamReasoning,
}: ContextExtractionStateViewProps) => {
  const text = getContextText(entity);
  const hasStreamText = Boolean(streamText?.trim());
  const hasReasoning = Boolean(streamReasoning?.trim());

  return (
    <div
      data-context-loading-state
      aria-busy="true"
      className="flex min-h-[420px] items-center justify-center px-7 py-10"
    >
      <div className="w-full max-w-md">
        <div className="mb-6">
          <p className="text-sm font-medium text-[var(--ui-text-primary)]">
            {text.status.loadingTitle}
          </p>
          <p className="mt-2 text-xs leading-5 text-[var(--ui-text-subtle)]">
            {text.status.loadingDetail}
          </p>
        </div>

        <ContextTokenEstimate
          entity={entity}
          tokenTelemetry={tokenTelemetry}
          performance={performance}
        />

        {hasStreamText ? (
          <div data-context-live-output className="mt-4">
            <StreamTextViewer
              streamText={streamText ?? ''}
              structured
              isLoading={false}
              label={text.status.liveOutput}
              dataAttrPrefix={entity}
            />
          </div>
        ) : hasReasoning ? (
          <div data-context-reasoning-output className="mt-4">
            <StreamTextViewer
              streamText={streamReasoning ?? ''}
              isLoading={false}
              label={text.status.liveAnalysis}
              dataAttrPrefix={`${entity}-reasoning`}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-3" aria-hidden="true">
            <div className="h-3 w-[88%] animate-pulse rounded bg-[var(--ui-surface-raised)]" />
            <div className="h-3 w-[72%] animate-pulse rounded bg-[var(--ui-surface-raised)]" />
            <div className="h-3 w-[80%] animate-pulse rounded bg-[var(--ui-surface-raised)]" />
            <div className="h-3 w-[58%] animate-pulse rounded bg-[var(--ui-surface-raised)]" />
          </div>
        )}
      </div>
    </div>
  );
};

const ContextErrorState = ({
  entity,
  onRetry,
  onReturnToUpload,
}: ContextExtractionStateViewProps) => {
  const text = getContextText(entity);
  return (
    <div
      data-context-error-state
      className="flex min-h-[240px] flex-col items-center justify-center px-6 py-7 text-center"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="mt-5 text-base font-medium text-[var(--ui-text-primary)]">
        {text.status.errorTitle}
      </h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-[var(--ui-text-secondary)]">
        {text.status.errorDetail}
      </p>
      <div
        data-context-error-actions
        className="mt-6 flex flex-wrap justify-center gap-2"
      >
        <button
          type="button"
          data-context-retry
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--ui-surface-raised)] px-3.5 py-2 text-sm font-medium text-[var(--ui-text-subtle)] transition-transform active:scale-[0.98]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {text.status.errorActionRetry}
        </button>
        <button
          type="button"
          data-context-return-upload
          onClick={onReturnToUpload}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--ui-border)] px-3.5 py-2 text-sm text-[var(--ui-text-primary)] transition-colors hover:bg-[var(--ui-neutral-hover)] active:scale-[0.98]"
        >
          <FilePenLine className="h-4 w-4" aria-hidden="true" />
          {text.status.errorActionEdit}
        </button>
      </div>
    </div>
  );
};

const ContextResultState = ({
  entity,
  phase,
  onRetry,
  outcome = 'complete',
  structuredInfo,
  summary,
  quality,
  tokenTelemetry,
  performance,
  model,
  streamText,
  streamReasoning,
  details,
  structuredDetailsExpanded = false,
  onToggleStructuredDetails,
}: ContextExtractionStateViewProps) => {
  const { t } = useTranslation('interview');
  const text = getContextText(entity);
  const [showReasoning, setShowReasoning] = useState(false);
  const visibleSummary = summary?.trim();
  const hasStructuredInfo =
    !!structuredInfo && Object.keys(structuredInfo).length > 0;
  const hasStreamText = Boolean(streamText?.trim());
  const hasReasoning = Boolean(streamReasoning?.trim());
  const displayUsage = toDisplayUsage(tokenTelemetry);

  return (
    <div data-context-result-state className="space-y-0 px-4">
      <div
        data-context-expand-region={
          onToggleStructuredDetails ? entity : undefined
        }
        data-context-cloud-toggle={
          onToggleStructuredDetails ? entity : undefined
        }
        role={onToggleStructuredDetails ? 'button' : undefined}
        tabIndex={onToggleStructuredDetails ? 0 : undefined}
        aria-expanded={
          onToggleStructuredDetails ? structuredDetailsExpanded : undefined
        }
        aria-label={
          onToggleStructuredDetails
            ? structuredDetailsExpanded
              ? INTERVIEW_CONTEXT_TEXT.collapseHint
              : INTERVIEW_CONTEXT_TEXT.expandHint
            : undefined
        }
        onClick={onToggleStructuredDetails}
        onKeyDown={event => {
          if (
            onToggleStructuredDetails &&
            (event.key === 'Enter' || event.key === ' ')
          ) {
            event.preventDefault();
            onToggleStructuredDetails();
          }
        }}
        className={[
          onToggleStructuredDetails
            ? 'group cursor-pointer rounded-xl transition-[filter] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ui-status-info)]'
            : '',
        ].join(' ')}
      >
        {hasStructuredInfo ? (
          <div data-context-cloud-region className="-mx-4 pt-1">
            <InterviewContextWordCloudPanel
              entity={entity}
              structuredInfo={structuredInfo}
              frame="embedded"
              appearance="original-garden"
              lightTreatment="edge"
            />
          </div>
        ) : null}
        {/* 中文：摘要与词云共享同一交互区；结果区沿用卡片内边距。 */}
        <footer
          data-context-result-footer
          className="mt-1 min-h-0 border-t-0 pb-4 pt-2"
        >
          {visibleSummary ? (
            <div data-context-quality-summary>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-subtle)]">
                  {text.status.summaryLabel}
                </p>
                {onToggleStructuredDetails ? (
                  <span
                    aria-hidden="true"
                    data-context-expand-hint={entity}
                    className="shrink-0 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    {structuredDetailsExpanded
                      ? INTERVIEW_CONTEXT_TEXT.collapseHint
                      : INTERVIEW_CONTEXT_TEXT.expandHint}
                  </span>
                ) : null}
              </div>
              <p
                data-context-summary
                className="mt-1 text-sm leading-6 text-[var(--ui-text-primary)]"
              >
                {visibleSummary}
              </p>
            </div>
          ) : null}
          {!visibleSummary && onToggleStructuredDetails ? (
            <div className="flex justify-end">
              <span
                aria-hidden="true"
                data-context-expand-hint={entity}
                className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                {structuredDetailsExpanded
                  ? INTERVIEW_CONTEXT_TEXT.collapseHint
                  : INTERVIEW_CONTEXT_TEXT.expandHint}
              </span>
            </div>
          ) : null}
          {outcome === 'partial' ? (
            <p
              data-context-partial-notice
              className="mt-2 text-xs leading-5 text-[var(--ui-status-warning)]"
            >
              {text.status.partialHint}
            </p>
          ) : null}
          {outcome === 'persistence_failed' ? (
            <p
              data-context-persistence-notice
              className="mt-2 text-xs leading-5 text-[var(--ui-status-warning)]"
            >
              {text.status.notSaved}
            </p>
          ) : null}
        </footer>
      </div>

      {details}

      {phase === 'error' ? (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--ui-border)] py-3 text-sm text-[var(--ui-status-error)]">
          <span>{text.status.errorTitle}</span>
          <button
            type="button"
            data-context-retry
            onClick={onRetry}
            className="rounded-md bg-[var(--ui-surface-raised)] px-3 py-2 text-[var(--ui-text-primary)]"
          >
            {text.status.errorActionRetry}
          </button>
        </div>
      ) : null}

      {hasStreamText ? (
        <div data-context-live-output className="mt-4">
          <StreamTextViewer
            streamText={streamText ?? ''}
            isLoading={false}
            label={text.status.liveOutput}
            dataAttrPrefix={entity}
          />
        </div>
      ) : null}
      {hasReasoning ? (
        <div className="mt-3">
          <button
            type="button"
            data-context-reasoning-toggle
            onClick={() => setShowReasoning(current => !current)}
            className="flex items-center gap-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)] transition-colors hover:text-[var(--ui-text-primary)]"
          >
            <span>{t('display.reasoningLabel')}</span>
            <span>{showReasoning ? '▲' : '▼'}</span>
          </button>
          {showReasoning ? (
            <pre
              data-stream-content
              className="mt-2 h-[320px] custom-scrollbar minimal overflow-x-auto overflow-y-auto rounded-lg bg-[var(--ui-surface-base)] px-3 py-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)] whitespace-pre-wrap"
              style={{ lineHeight: '20px' }}
            >
              {streamReasoning}
            </pre>
          ) : null}
        </div>
      ) : null}

      {structuredDetailsExpanded && displayUsage ? (
        <div
          data-context-token-usage
          className="mt-4 border-t border-[var(--ui-border)] pt-3 pb-5"
        >
          <TokenUsageDisplay
            usage={displayUsage}
            provider={getProviderFromTelemetry(tokenTelemetry)}
            model={model}
            performance={performance ?? undefined}
          />
        </div>
      ) : null}
    </div>
  );
};

/** 统一渲染简历和岗位的提取中、错误和结果状态。 */
export const ContextExtractionStateView: React.FC<
  ContextExtractionStateViewProps
> = props => {
  const hasVisibleContent = hasVisibleContextResult({
    extractedInfo: props.structuredInfo,
    compactSummary: props.summary ?? undefined,
    extractionQuality: props.quality ?? undefined,
  });

  if (props.phase === 'loading') {
    return <ContextLoadingState {...props} />;
  }

  if (props.phase === 'error' && !hasVisibleContent) {
    return <ContextErrorState {...props} />;
  }

  return (
    <ContextResultState
      {...props}
      outcome={props.phase === 'error' ? 'complete' : props.outcome}
    />
  );
};
