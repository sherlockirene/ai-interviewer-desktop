// 跨业务页面复用的 token 用量和请求性能展示组件。

import type { AiUsage } from 'lib/ai/types';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import { getProviderModelDisplayName } from 'shared/ai/modelDisplayNames';

/** 页面展示使用的输入、输出 token 及可选多模态明细。 */
export type DisplayUsage = {
  /** 中文：最终展示的输入 token 数。 */
  input: number;
  /** 中文：最终展示的输出 token 数。 */
  output: number;
} & Partial<
  Pick<
    AiUsage,
    | 'textInputTokens'
    | 'imageInputTokens'
    | 'audioInputTokens'
    | 'videoInputTokens'
    | 'cachedInputTokens'
  >
>;

/** 根据是否存在多模态明细选择紧凑或详细布局。 */
export const detectUsageDisplayMode = (
  /** 中文：待展示的 token 用量。 */
  usage: DisplayUsage
): 'simple' | 'multimodal' => {
  if (
    usage.textInputTokens !== undefined ||
    usage.imageInputTokens !== undefined ||
    usage.audioInputTokens !== undefined ||
    usage.videoInputTokens !== undefined ||
    usage.cachedInputTokens !== undefined
  ) {
    return 'multimodal';
  }
  return 'simple';
};

const SimpleUsageDisplay = ({
  /** 中文：当前页面需要展示的基础 token 用量。 */
  usage,
}: {
  usage: DisplayUsage;
}) => {
  const { t } = useTranslation('interview');
  return (
    <div className="flex items-center gap-3">
      <span className="flex items-center gap-1">
        <span>{t('display.tokenInput')}</span>
        <span
          className="font-medium text-[var(--ui-text-secondary)]"
          data-testid="token-usage-input"
        >
          {usage.input}
        </span>
      </span>
      <span className="flex items-center gap-1">
        <span>{t('display.tokenOutput')}</span>
        <span
          className="font-medium text-[var(--ui-text-secondary)]"
          data-testid="token-usage-output"
        >
          {usage.output}
        </span>
      </span>
    </div>
  );
};

const MultimodalUsageDisplay = ({
  /** 中文：当前页面需要展示的多模态 token 用量。 */
  usage,
}: {
  usage: DisplayUsage;
}) => {
  const { t } = useTranslation('interview');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-medium text-[var(--ui-text-secondary)]">
        {t('display.tokenInput')}
      </span>
      {usage.textInputTokens !== undefined && (
        <span className="flex items-center gap-1">
          <span>{t('display.tokenText')}</span>
          <span
            className="font-medium text-[var(--ui-text-secondary)]"
            data-testid="token-usage-text-input"
          >
            {usage.textInputTokens}
          </span>
        </span>
      )}
      {usage.imageInputTokens !== undefined && (
        <span className="flex items-center gap-1">
          <span>{t('display.tokenImage')}</span>
          <span
            className="font-medium text-[var(--ui-text-secondary)]"
            data-testid="token-usage-image-input"
          >
            {usage.imageInputTokens}
          </span>
        </span>
      )}
      {usage.audioInputTokens !== undefined && (
        <span className="flex items-center gap-1">
          <span>{t('display.tokenAudio')}</span>
          <span
            className="font-medium text-[var(--ui-text-secondary)]"
            data-testid="token-usage-audio-input"
          >
            {usage.audioInputTokens}
          </span>
        </span>
      )}
      {usage.videoInputTokens !== undefined && (
        <span className="flex items-center gap-1">
          <span>{t('display.tokenVideo')}</span>
          <span
            className="font-medium text-[var(--ui-text-secondary)]"
            data-testid="token-usage-video-input"
          >
            {usage.videoInputTokens}
          </span>
        </span>
      )}
      {usage.cachedInputTokens !== undefined && (
        <span className="flex items-center gap-1">
          <span>{t('display.tokenCached')}</span>
          <span
            className="font-medium text-[var(--ui-status-success)]"
            data-testid="token-usage-cached-input"
          >
            {usage.cachedInputTokens}
          </span>
        </span>
      )}
      <span className="flex items-center gap-1">
        <span>{t('display.tokenOutput')}</span>
        <span
          className="font-medium text-[var(--ui-text-secondary)]"
          data-testid="token-usage-output"
        >
          {usage.output}
        </span>
      </span>
    </div>
  );
};

const PerformanceDetails = ({
  /** 中文：当前请求的领域性能指标。 */
  performance,
}: {
  performance: AiPerformanceMetrics;
}) => {
  const { t } = useTranslation('interview');
  return (
    <div className="mt-2 border-t border-[var(--ui-border)] pt-2">
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]">
        <div className="flex justify-between">
          <span>{t('display.tokenTotalDuration')}</span>
          <span className="font-medium text-[var(--ui-text-primary)]">
            {performance.totalDurationMs}ms
          </span>
        </div>
        <div className="flex justify-between">
          <span>{t('display.tokenFirstToken')}</span>
          <span className="font-medium text-[var(--ui-text-primary)]">
            {performance.firstTokenLatencyMs ?? '-'}ms
          </span>
        </div>
        {performance.lastDeltaAt && (
          <div className="flex justify-between">
            <span>{t('display.tokenLastDelta')}</span>
            <span className="font-medium text-[var(--ui-text-primary)]">
              {new Date(performance.lastDeltaAt).toLocaleTimeString()}
            </span>
          </div>
        )}
        <div className="flex justify-between">
          <span>{t('display.tokenDeltaCount')}</span>
          <span className="font-medium text-[var(--ui-text-primary)]">
            {performance.streamDeltaCount}
          </span>
        </div>
        <div className="flex justify-between">
          <span>{t('display.tokenFallback')}</span>
          <span
            className={
              performance.streamFallbackOccurred
                ? 'font-medium text-[var(--ui-status-warning)]'
                : 'font-medium text-[var(--ui-text-primary)]'
            }
          >
            {performance.streamFallbackOccurred
              ? t('display.yes')
              : t('display.no')}
          </span>
        </div>
        {performance.promptTokens !== undefined && (
          <div className="flex justify-between">
            <span>{t('display.tokenPromptTokens')}</span>
            <span className="font-medium text-[var(--ui-text-primary)]">
              {performance.promptTokens}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

/** 展示 token 用量，并可展开查看当前请求性能。 */
export const TokenUsageDisplay = ({
  /** 中文：要展示的 token 用量；缺省时整个组件不渲染。 */
  usage,
  /** 中文：实际完成请求的 Provider 展示信息。 */
  provider,
  /** 中文：实际完成请求的模型名称。 */
  model,
  /** 中文：当前业务请求的性能指标。 */
  performance,
  /** 中文：与 token 用量并列展示的答案状态等尾部信息。 */
  footerContent,
}: {
  usage?: DisplayUsage;
  provider?: { id: string; displayName: string };
  model?: string;
  performance?: AiPerformanceMetrics;
  /** 中文：显示在 token 用量同行的附加状态；无用量时仍保留底部信息区。 */
  footerContent?: ReactNode;
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const { t } = useTranslation('interview');

  if (!usage && !footerContent) return null;
  const mode = usage ? detectUsageDisplayMode(usage) : undefined;
  const hasPerformance = usage !== undefined && performance !== undefined;

  return (
    <div
      className="mt-3 flex flex-col gap-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
      data-testid="token-usage-display"
    >
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {usage ? (
            <>
              {provider && (
                <span className="font-medium text-[var(--ui-text-secondary)]">
                  {provider.displayName}
                </span>
              )}
              {model && (
                <span className="text-[var(--ui-text-subtle)]">
                  {getProviderModelDisplayName(provider?.id, model)}
                </span>
              )}
              {mode === 'multimodal' ? (
                <MultimodalUsageDisplay usage={usage} />
              ) : (
                <SimpleUsageDisplay usage={usage} />
              )}
            </>
          ) : null}
          {footerContent}
        </div>
        {hasPerformance && (
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1 text-[var(--ui-text-secondary)] transition-colors hover:text-[var(--ui-text-primary)]"
            aria-label={
              isExpanded ? t('display.hideDetails') : t('display.showDetails')
            }
            aria-expanded={isExpanded}
          >
            <span>{t('display.details')}</span>
            {isExpanded ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        )}
      </div>
      {isExpanded && hasPerformance && (
        <PerformanceDetails performance={performance} />
      )}
    </div>
  );
};

export default TokenUsageDisplay;
