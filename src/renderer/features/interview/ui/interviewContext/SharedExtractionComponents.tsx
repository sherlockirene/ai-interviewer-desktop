import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import { ExtractionThinkingHeader } from './ExtractionThinkingHeader';

export type ActionIcon = 'edit' | 'upload' | 'done' | 'cancel' | 'stop';

const renderActionIcon = (icon: ActionIcon) => {
  switch (icon) {
    case 'edit':
      return (
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
          <path
            d="M13.75 3.75l2.5 2.5M5 15l2.5-.5L15.5 6.5a1.768 1.768 0 000-2.5l-.5-.5a1.768 1.768 0 00-2.5 0L4.5 11.5 4 14z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'upload':
      return (
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
          <path
            d="M10 13V4m0 0L6.75 7.25M10 4l3.25 3.25M4.75 14.75h10.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'done':
      return (
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
          <path
            d="M5.5 10.25l3 3 6-6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'cancel':
      return (
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
          <path
            d="M6 6l8 8M14 6l-8 8"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'stop':
      return (
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
          <rect
            x="5.75"
            y="5.75"
            width="8.5"
            height="8.5"
            rx="1.25"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      );
  }
};

export const ActionIconButton = (input: {
  ariaLabel: string;
  icon: ActionIcon;
  onClick?: () => void;
  testId?: string;
  dataAttr?: string;
}) => {
  const dataProps: Record<string, boolean> = {};
  if (input.dataAttr) {
    dataProps[`data-${input.dataAttr}`] = true;
  }
  return (
    <button
      type="button"
      aria-label={input.ariaLabel}
      title={input.ariaLabel}
      data-testid={input.testId}
      {...dataProps}
      onClick={input.onClick}
      className="rounded-md p-1.5 text-[var(--ui-text-subtle)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
    >
      {renderActionIcon(input.icon)}
    </button>
  );
};

export const StreamTextViewer: React.FC<{
  streamText: string;
  isLoading: boolean;
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  performance?: AiPerformanceMetrics | null;
  label?: string;
  dataAttrPrefix?: string;
  /** 中文：提取结构化输出时，优先展示已经完成的文本值。 */
  structured?: boolean;
}> = ({
  streamText,
  isLoading,
  tokenTelemetry,
  performance,
  label,
  dataAttrPrefix = 'stream',
  structured = false,
}) => {
  const { t } = useTranslation('interview');
  const [showRaw, setShowRaw] = useState(false);
  const outputRef = useRef<HTMLPreElement>(null);
  const following = useRef(true);
  useLayoutEffect(() => {
    const output = outputRef.current;
    if (output && following.current) output.scrollTop = output.scrollHeight;
  }, [streamText]);
  if (!streamText) return null;

  // 只展示有 JSON 分隔符确认结束的字符串值，未完成内容保留在原始视图。
  const values =
    structured && /^\s*\{/.test(streamText)
      ? [...streamText.matchAll(/"(?:\\.|[^"\\])*"(?=\s*[,}\]])/gu)].flatMap(
          match => {
            try {
              const value = JSON.parse(match[0]);
              return typeof value === 'string' && value.trim() ? [value] : [];
            } catch {
              return [];
            }
          }
        )
      : [];
  const readableText = values.join('\n');

  return (
    <div>
      <ExtractionThinkingHeader
        isLoading={isLoading}
        tokenTelemetry={tokenTelemetry}
        performance={performance}
        label={label}
      />
      {structured && readableText && (
        <div className="flex justify-end">
          <button
            type="button"
            className="text-xs text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)]"
            onClick={() => setShowRaw(value => !value)}
          >
            {showRaw
              ? t('contextPanel.status.viewReadable')
              : t('contextPanel.status.viewRaw')}
          </button>
        </div>
      )}
      <pre
        ref={outputRef}
        onScroll={event => {
          const element = event.currentTarget;
          following.current =
            element.scrollHeight - element.clientHeight - element.scrollTop <=
            24;
        }}
        data-testid={`${dataAttrPrefix}-stream-preview`}
        {...{ [`data-${dataAttrPrefix}-stream-preview`]: true }}
        className={`mt-2 max-h-[200px] min-h-[80px] custom-scrollbar minimal overflow-x-auto overflow-y-auto rounded-lg border border-[var(--ui-border)] bg-[var(--ui-neutral-hover)] px-3 py-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)] whitespace-pre-wrap break-words ${structured && readableText && !showRaw ? 'font-sans' : ''}`}
        style={{ lineHeight: '20px' }}
      >
        {structured && readableText && !showRaw ? readableText : streamText}
      </pre>
    </div>
  );
};
