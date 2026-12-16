import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import { ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react';
// Awaiting-state renderer for field-by-field streaming AnswerArea output.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { AiStreamState } from 'renderer/domain/ai/contracts';
import type {
  DisplayField,
  DisplaySection,
} from 'renderer/domain/display/DisplayModel';
import { mapAiAnswerToDisplayModel } from 'renderer/domain/display/adapters/mapAiAnswerToDisplayModel';
import { formatTokenTelemetry } from 'renderer/shared/ui/StatusBar/tokenTelemetryText';
import { renderDisplayField } from 'renderer/shared/ui/display/DisplayFieldRenderer';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { InterviewSurfaceVariant } from '../interviewSurface';
import { ImagePreview } from './ImagePreview';
import {
  ANSWER_AREA_MARKDOWN_TEXT,
  ANSWER_AREA_TEXT,
  STREAM_BADGE_CLASS,
} from './answerAreaText';
import { useLineTypewriter } from './useLineTypewriter';

const formatAwaitingTelemetry = (input: {
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  firstDeltaAt?: number;
}): string => {
  const segments: string[] = [];

  if (input.tokenTelemetry) {
    const tokenText = formatTokenTelemetry(input.tokenTelemetry);
    if (tokenText) {
      segments.push(tokenText);
    }
  }

  if (typeof input.firstDeltaAt === 'number') {
    segments.push(`${input.firstDeltaAt}ms`);
  }

  return segments.join(' · ');
};

type AnswerAreaAwaitingProps = {
  /** 中文：答案区所属的视觉表面；QA 卡片内不创建嵌套表面。 */
  surfaceVariant?: InterviewSurfaceVariant;
  streamState?: AiStreamState;
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  inputImages?: string[];
};

const renderFieldBadge = (
  /** 中文：当前字段所处的生成阶段。 */
  phase: 'pending' | 'streaming' | 'done',
  /** 中文：是否使用 QA 卡片的无胶囊紧凑状态文案。 */
  compact: boolean
): ReactNode => (
  <span
    className={[
      compact
        ? 'text-[length:var(--ui-font-size-10px)] tracking-wide'
        : 'rounded-full px-2 py-0.5 text-[length:var(--ui-font-size-10px)] uppercase tracking-wide ring-1',
      compact ? UI_SURFACE.textSubtle : STREAM_BADGE_CLASS[phase],
    ].join(' ')}
  >
    {ANSWER_AREA_TEXT.stream.field[phase]}
  </span>
);

export function AnswerAreaAwaiting({
  streamState,
  tokenTelemetry,
  inputImages,
  surfaceVariant = 'default',
}: AnswerAreaAwaitingProps) {
  const isQaCard = surfaceVariant === 'qa-card';
  const [explanationExpanded, setExplanationExpanded] = useState(true);
  const [reasoningExpanded, setReasoningExpanded] = useState(true);
  const [expandedListKeys, setExpandedListKeys] = useState<
    Record<string, boolean>
  >({});
  const [expandedPanelKeys, setExpandedPanelKeys] = useState<
    Record<string, boolean>
  >({});

  const telemetryText = formatAwaitingTelemetry({
    tokenTelemetry,
    firstDeltaAt: streamState?.firstDeltaAt,
  });
  const hasImages = inputImages && inputImages.length > 0;
  /** 中文：无父级流状态的首帧也要使用稳定的空增量，保证 Hook 顺序不变。 */
  const streamPartial = streamState?.partialAnswer ?? {
    summary: '',
    keyPoints: [],
    explanation: '',
    fieldStatus: {
      summary: 'pending' as const,
      keyPoints: 'pending' as const,
      explanation: 'pending' as const,
    },
  };
  const streamSummaryPreview = streamPartial.summary.trim();
  const streamKeyPointsPreview = streamPartial.keyPoints.filter(
    point => point.trim().length > 0
  );
  const streamExplanationPreview = streamPartial.explanation.trim();
  const streamReasoningFull = streamPartial.reasoning?.trim() ?? '';
  const displayModel = mapAiAnswerToDisplayModel({
    summary: streamSummaryPreview,
    keyPoints: streamKeyPointsPreview,
    explanation: streamExplanationPreview,
  });
  const getFirstField = (section?: DisplaySection): DisplayField | null =>
    section?.fields[0] ?? null;
  const summaryField = getFirstField(
    displayModel.sections.find(section => section.key === 'summary')
  );
  const keyPointsField = getFirstField(
    displayModel.sections.find(section => section.key === 'keyPoints')
  );
  const explanationField = getFirstField(
    displayModel.sections.find(section => section.key === 'explanation')
  );
  const { lines: reasoningLines, isComplete: isReasoningComplete } =
    useLineTypewriter(streamReasoningFull, {
      speed: 30,
      maxVisibleLines: 8,
    });

  // 判断是否完成流式传输
  const isStreamingComplete = streamState?.phase !== 'streaming';
  const fieldStatus = streamPartial.fieldStatus ?? {
    summary: 'pending',
    keyPoints: 'pending',
    explanation: 'pending',
  };

  // 流式完成后自动折叠 reasoning
  useEffect(() => {
    if (isReasoningComplete && isStreamingComplete && reasoningExpanded) {
      setReasoningExpanded(false);
    }
  }, [isReasoningComplete, isStreamingComplete]);
  const hasAnyStructuredContent =
    streamSummaryPreview.length > 0 ||
    streamKeyPointsPreview.length > 0 ||
    streamExplanationPreview.length > 0 ||
    reasoningLines.length > 0;
  const streamStatusLabel =
    streamState?.phase === 'fallback_batch'
      ? ANSWER_AREA_TEXT.stream.fallbackBatch
      : streamState?.phase === 'streaming'
        ? isQaCard
          ? ANSWER_AREA_TEXT.qa.streamingLabel
          : ANSWER_AREA_TEXT.stream.streaming
        : ANSWER_AREA_TEXT.stream.starting;

  if (!streamState) {
    return (
      <section
        data-answer-area-awaiting-surface={surfaceVariant}
        className={[
          isQaCard ? 'px-5 py-6' : 'rounded-2xl p-3',
          isQaCard ? '' : UI_SURFACE.surface1,
        ].join(' ')}
      >
        <div className={`flex gap-4 ${hasImages ? 'flex-row' : 'flex-col'}`}>
          {/* Left column - content */}
          <div className={`flex flex-col ${hasImages ? 'flex-1' : 'w-full'}`}>
            <p
              className={`inline-flex items-center gap-2 text-sm font-medium ${UI_SURFACE.textPrimary}`}
            >
              {isQaCard ? (
                <span
                  className="mt-0.5 h-2 w-2 rounded-full bg-[var(--ui-status-info)]"
                  aria-hidden="true"
                />
              ) : (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {isQaCard
                ? ANSWER_AREA_TEXT.qa.requestingLabel
                : ANSWER_AREA_TEXT.stream.starting}
            </p>
            <p className={`mt-1.5 text-sm leading-6 ${UI_SURFACE.textSubtle}`}>
              {isQaCard
                ? ANSWER_AREA_TEXT.qa.requestingDetail
                : ANSWER_AREA_TEXT.stream.waiting}
            </p>
          </div>

          {/* Right column - Image Preview (only when images exist) */}
          {hasImages ? (
            <div className="w-48 flex-shrink-0">
              <ImagePreview images={inputImages ?? []} />
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section
      data-answer-area-awaiting-surface={surfaceVariant}
      className={[
        isQaCard ? 'px-5 py-5' : 'rounded-2xl p-3',
        isQaCard ? '' : UI_SURFACE.surface1,
      ].join(' ')}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p
          className={`inline-flex items-center gap-2 text-xs ${UI_SURFACE.textMuted}`}
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {streamStatusLabel}
        </p>
        {isQaCard && streamState.phase === 'streaming' ? (
          <span
            className={`text-[length:var(--ui-font-size-11px)] ${UI_SURFACE.textSubtle}`}
          >
            {ANSWER_AREA_TEXT.qa.streamingDetail}
          </span>
        ) : null}
        {telemetryText && (
          <span className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
            {telemetryText}
          </span>
        )}
      </div>

      <div
        className={
          isQaCard
            ? 'mt-4'
            : 'mt-2 rounded-xl bg-[var(--ui-surface-card)] p-3 shadow-[inset_0_1px_0_var(--ui-border)]'
        }
      >
        {/* Main content area - two column layout when images exist */}
        <div className={`flex gap-4 ${hasImages ? 'flex-row' : 'flex-col'}`}>
          {/* Left column - streaming content */}
          <div className={`flex flex-col ${hasImages ? 'flex-1' : 'w-full'}`}>
            {streamState.phase === 'fallback_batch' ? (
              <p className={`mt-1 text-xs ${UI_SURFACE.textSubtle}`}>
                {ANSWER_AREA_TEXT.stream.fallbackHint}
              </p>
            ) : null}
            {!hasAnyStructuredContent ? (
              <p className={`mt-1.5 text-sm ${UI_SURFACE.textMuted}`}>
                {ANSWER_AREA_TEXT.stream.waiting}
              </p>
            ) : null}

            {/* Reasoning - Thinking process */}
            {streamReasoningFull ? (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setReasoningExpanded(!reasoningExpanded)}
                  className="flex w-full items-center justify-between"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <h4
                      className={`text-[length:var(--ui-font-size-10px)] font-medium tracking-wide ${UI_SURFACE.textMuted} ${!isStreamingComplete && !isQaCard ? 'animate-pulse' : ''}`}
                      style={{ opacity: 0.6 }}
                    >
                      {ANSWER_AREA_TEXT.reasoning}
                    </h4>
                    {!isStreamingComplete && !isQaCard && (
                      <Sparkles className="h-3 w-3 animate-pulse text-[var(--ui-text-secondary)]" />
                    )}
                  </span>
                  {reasoningExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5 text-[var(--ui-text-secondary)]" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--ui-text-secondary)]" />
                  )}
                </button>
                {reasoningExpanded && (
                  <div className="mt-1">
                    {reasoningLines.map((line, index) => (
                      <p
                        key={`${index}-${line}`}
                        className={`text-[length:var(--ui-font-size-11px)] leading-relaxed ${UI_SURFACE.textMuted}`}
                        style={{ opacity: 0.7 }}
                      >
                        {line}
                        {index === reasoningLines.length - 1 &&
                          !isReasoningComplete &&
                          !isStreamingComplete &&
                          !isQaCard && (
                            <span className="inline-flex h-2 w-2 flex-none items-center justify-center">
                              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ui-surface-raised)]" />
                            </span>
                          )}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            <div className="mt-2">
              <div className="flex items-center justify-between gap-2">
                <h4
                  className={`text-[length:var(--ui-font-size-10px)] uppercase tracking-wide ${UI_SURFACE.textSubtle}`}
                >
                  {ANSWER_AREA_TEXT.summary}
                </h4>
                {renderFieldBadge(fieldStatus.summary, isQaCard)}
              </div>
              {summaryField ? (
                <div className="mt-1.5 text-[length:var(--ui-font-size-13px)]">
                  {renderDisplayField(
                    summaryField,
                    'summary',
                    {
                      expandedListKeys,
                      setExpandedListKeys,
                      expandedPanelKeys,
                      setExpandedPanelKeys,
                    },
                    {
                      showLabel: false,
                      renderTextAsMarkdown: true,
                      markdownText: {
                        ...ANSWER_AREA_MARKDOWN_TEXT,
                        linkPrefix: 'Open link: ',
                        placeholder:
                          ANSWER_AREA_TEXT.stream.previewSummaryEmpty,
                      },
                    }
                  )}
                </div>
              ) : (
                <p className={`mt-1.5 text-sm ${UI_SURFACE.textMuted}`}>
                  {ANSWER_AREA_TEXT.stream.previewSummaryEmpty}
                </p>
              )}
            </div>
            <div className="mt-2">
              <div className="flex items-center justify-between gap-2">
                <h4
                  className={`text-[length:var(--ui-font-size-10px)] uppercase tracking-wide ${UI_SURFACE.textSubtle}`}
                >
                  {ANSWER_AREA_TEXT.keyPoints}
                </h4>
                {renderFieldBadge(fieldStatus.keyPoints, isQaCard)}
              </div>
              {keyPointsField ? (
                <div className={`mt-1.5 ${UI_SURFACE.textSecondary}`}>
                  {renderDisplayField(
                    keyPointsField,
                    'keyPoints',
                    {
                      expandedListKeys,
                      setExpandedListKeys,
                      expandedPanelKeys,
                      setExpandedPanelKeys,
                    },
                    {
                      showLabel: false,
                      renderListItemAsMarkdown: true,
                      markdownText: {
                        ...ANSWER_AREA_MARKDOWN_TEXT,
                        linkPrefix: 'Open link: ',
                        placeholder:
                          ANSWER_AREA_TEXT.stream.previewKeyPointsEmpty,
                      },
                    }
                  )}
                </div>
              ) : (
                <p className={`mt-1.5 text-sm ${UI_SURFACE.textMuted}`}>
                  {ANSWER_AREA_TEXT.stream.previewKeyPointsEmpty}
                </p>
              )}
            </div>
          </div>

          {/* Right column - Image Preview (only when images exist) */}
          {hasImages ? (
            <div className="w-48 flex-shrink-0">
              <ImagePreview images={inputImages ?? []} />
            </div>
          ) : null}
        </div>

        {/* Explanation section - full width below */}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setExplanationExpanded(!explanationExpanded)}
            className="flex w-full items-center justify-between gap-2 hover:opacity-80"
          >
            <h4
              className={`text-[length:var(--ui-font-size-10px)] uppercase tracking-wide ${UI_SURFACE.textSubtle}`}
            >
              {ANSWER_AREA_TEXT.explanation.heading}
            </h4>
            <div className="flex items-center gap-1.5">
              {fieldStatus.explanation !== 'done' ? (
                renderFieldBadge(fieldStatus.explanation, isQaCard)
              ) : explanationExpanded ? (
                <ChevronUp className="h-3 w-3 text-[var(--ui-text-secondary)]" />
              ) : (
                <ChevronDown className="h-3 w-3 text-[var(--ui-text-secondary)]" />
              )}
            </div>
          </button>
          {explanationField ? (
            <div className="mt-1.5 text-[length:var(--ui-font-size-13px)]">
              {renderDisplayField(
                explanationField,
                'explanation',
                {
                  expandedListKeys,
                  setExpandedListKeys,
                  expandedPanelKeys,
                  setExpandedPanelKeys,
                },
                {
                  showLabel: false,
                  renderTextAsMarkdown: true,
                  markdownText: {
                    ...ANSWER_AREA_MARKDOWN_TEXT,
                    linkPrefix: 'Open link: ',
                    placeholder:
                      ANSWER_AREA_TEXT.stream.previewExplanationEmpty,
                  },
                }
              )}
            </div>
          ) : (
            <p className={`mt-1.5 text-sm ${UI_SURFACE.textMuted}`}>
              {ANSWER_AREA_TEXT.stream.previewExplanationEmpty}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
