import { AlertTriangle, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
// Final answer renderer for generated/idle AnswerArea output.
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type {
  DisplayField,
  DisplaySection,
} from 'renderer/domain/display/DisplayModel';
import { TokenUsageDisplay } from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';
import { renderDisplayField } from 'renderer/shared/ui/display/DisplayFieldRenderer';
import { Markdown } from 'renderer/shared/ui/primitives';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { InterviewSurfaceVariant } from '../interviewSurface';
import type { AnswerPayload } from './AnswerArea.types';
import { ImagePreview } from './ImagePreview';
import { ContextUsageIndicator } from './ContextUsageIndicator';
import { buildAnswerAreaDisplayContent } from './answerAreaDisplayModel';
import { ANSWER_AREA_MARKDOWN_TEXT, ANSWER_AREA_TEXT } from './answerAreaText';
import { TeleprompterPanel } from './teleprompter/TeleprompterPanel';
import { TeleprompterSettingsPopup } from './teleprompter/TeleprompterSettingsPopup';
import type { TeleprompterViewMode } from './teleprompter/TeleprompterViewToggle';
import { useTeleprompterSettings } from './teleprompter/useTeleprompterSettings';

/** 中文：答案区结果状态；部分失败仍沿用结果渲染，不切换为空错误页。 */
type AnswerAreaResultStatus = 'completed' | 'partial_failure';

type AnswerAreaResultProps = {
  answer?: AnswerPayload;
  /** 中文：答案区所属的视觉表面；QA 卡片内只渲染内容。 */
  surfaceVariant?: InterviewSurfaceVariant;
  /** 中文：当前结果是否来自保留的部分结果。 */
  resultStatus?: AnswerAreaResultStatus;
  /** 中文：结果正文可用但持久化失败时显示局部警告。 */
  persistenceFailed?: boolean;
  isExplanationOpen: boolean;
  onToggleExplanation: () => void;
  viewMode?: TeleprompterViewMode;
  onViewModeChange?: (mode: TeleprompterViewMode) => void;
};

export function AnswerAreaResult({
  answer,
  surfaceVariant = 'default',
  resultStatus = 'completed',
  persistenceFailed = false,
  isExplanationOpen,
  onToggleExplanation,
  viewMode = 'standard',
  onViewModeChange,
}: AnswerAreaResultProps) {
  const isQaCard = surfaceVariant === 'qa-card';
  const { t } = useTranslation('interview');
  const displayContent = React.useMemo(
    () => buildAnswerAreaDisplayContent(answer),
    [answer]
  );
  const summarySection = displayContent.displayModel.sections.find(
    section => section.key === 'summary'
  );
  const keyPointsSection = displayContent.displayModel.sections.find(
    section => section.key === 'keyPoints'
  );
  const explanationSection = displayContent.displayModel.sections.find(
    section => section.key === 'explanation'
  );
  const reasoningSection = displayContent.displayModel.sections.find(
    section => section.key === 'reasoning'
  );
  const getFirstField = (section?: DisplaySection): DisplayField | null =>
    section?.fields[0] ?? null;
  const summaryField = getFirstField(summarySection);
  const keyPointsField = getFirstField(keyPointsSection);
  const explanationField = getFirstField(explanationSection);
  const reasoningField = getFirstField(reasoningSection);
  const [isReasoningOpen, setIsReasoningOpen] = React.useState(false);
  const [expandedListKeys, setExpandedListKeys] = React.useState<
    Record<string, boolean>
  >({});
  const [expandedPanelKeys, setExpandedPanelKeys] = React.useState<
    Record<string, boolean>
  >({});

  const hasReasoning = Boolean(
    reasoningField && reasoningField.kind === 'text'
  );

  const renderMemorySearchStatus = () =>
    answer?.memorySearchStatus === 'degraded' ? (
      <span
        data-testid="answer-area-memory-search-degraded"
        className="inline-flex shrink-0 items-center gap-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]"
      >
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{ANSWER_AREA_TEXT.qa.memorySearchDegraded}</span>
      </span>
    ) : null;

  const renderResultNotice = () => {
    if (resultStatus === 'partial_failure') {
      return (
        <div
          data-testid="answer-area-partial-failure"
          className={
            isQaCard
              ? 'mb-4 border-l-2 border-[var(--ui-status-warning-border)] pl-4'
              : 'mb-3 rounded-lg border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2'
          }
        >
          <div className="flex items-start gap-2">
            {isQaCard ? (
              <AlertTriangle
                className="mt-0.5 h-4 w-4 flex-none text-[var(--ui-status-warning)]"
                aria-hidden="true"
              />
            ) : null}
            <div>
              <p className={`text-sm font-medium ${UI_SURFACE.textPrimary}`}>
                {ANSWER_AREA_TEXT.qa.partialFailureLabel}
              </p>
              <p className={`mt-1 text-sm leading-6 ${UI_SURFACE.textSubtle}`}>
                {ANSWER_AREA_TEXT.qa.partialFailureDetail}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (!persistenceFailed) {
      return null;
    }

    return (
      <div
        data-testid="answer-area-persistence-warning"
        className={
          isQaCard
            ? 'mb-4 border-l-2 border-[var(--ui-status-warning-border)] pl-4 text-xs text-[var(--ui-status-warning)]'
            : 'mb-3 rounded-lg border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2 text-xs text-[var(--ui-status-warning)]'
        }
      >
        {ANSWER_AREA_TEXT.notSaved}
      </div>
    );
  };

  // Get teleprompter settings from store
  const {
    width,
    fontSize,
    lineHeight,
    autoScroll,
    scrollSpeed,
    setTeleprompterWidth,
    setTeleprompterFontSize,
    setTeleprompterLineHeight,
    setTeleprompterAutoScroll,
    setTeleprompterScrollSpeed,
    repeatScroll,
    repeatDelay,
    setTeleprompterRepeatScroll,
    setTeleprompterRepeatDelay,
  } = useTeleprompterSettings();

  // Render standard view content
  const renderStandardContent = () => (
    <>
      {/* Main content area - two column layout when images exist */}
      <div
        className={`flex gap-4 ${answer?.inputImages?.length ? 'flex-row' : 'flex-col'}`}
      >
        {/* Left column - Summary and Key Points */}
        <div
          className={`flex flex-col ${answer?.inputImages?.length ? 'flex-1' : 'w-full'}`}
        >
          {/* Reasoning - Thinking process */}
          {hasReasoning ? (
            <div className="mb-2">
              <button
                type="button"
                data-testid="thinking-toggle"
                onClick={() => setIsReasoningOpen(current => !current)}
                className="flex w-full items-center justify-between"
              >
                <h4
                  className={`text-[length:var(--ui-font-size-10px)] font-medium tracking-wide ${UI_SURFACE.textMuted}`}
                  style={{ opacity: 0.6 }}
                >
                  {ANSWER_AREA_TEXT.reasoning}
                </h4>
                {isReasoningOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-[var(--ui-text-secondary)]" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--ui-text-secondary)]" />
                )}
              </button>
              {isReasoningOpen && (
                <div className="mt-1">
                  <Markdown
                    content={
                      reasoningField && reasoningField.kind === 'text'
                        ? reasoningField.value
                        : ''
                    }
                    text={{
                      ...ANSWER_AREA_MARKDOWN_TEXT,
                      linkPrefix: 'Open link: ',
                      placeholder: ANSWER_AREA_TEXT.empty.summary,
                    }}
                    className={`text-[length:var(--ui-font-size-11px)] ${UI_SURFACE.textMuted}`}
                    compact={true}
                    inheritFontSize={true}
                  />
                </div>
              )}
            </div>
          ) : null}

          <div>
            <h2
              className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${UI_SURFACE.textMuted}`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {ANSWER_AREA_TEXT.summary}
            </h2>
            <div className="mt-2 text-[length:var(--ui-font-size-15px)]">
              {summaryField ? (
                renderDisplayField(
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
                      placeholder: ANSWER_AREA_TEXT.empty.summary,
                    },
                  }
                )
              ) : (
                <Markdown
                  content={ANSWER_AREA_TEXT.empty.summary}
                  text={{
                    ...ANSWER_AREA_MARKDOWN_TEXT,
                    linkPrefix: 'Open link: ',
                    placeholder: ANSWER_AREA_TEXT.empty.summary,
                  }}
                  compact={true}
                />
              )}
            </div>
          </div>

          <div className="mt-4">
            <h3
              className={`text-xs font-semibold uppercase tracking-wide ${UI_SURFACE.textMuted}`}
            >
              {ANSWER_AREA_TEXT.keyPoints}
            </h3>
            {keyPointsField ? (
              <div className={`mt-2.5 ${UI_SURFACE.textSecondary}`}>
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
                      placeholder: ANSWER_AREA_TEXT.empty.keyPoints,
                    },
                  }
                )}
              </div>
            ) : (
              <p className={`mt-2 select-text text-sm ${UI_SURFACE.textMuted}`}>
                {ANSWER_AREA_TEXT.empty.keyPoints}
              </p>
            )}
          </div>
        </div>

        {/* Right column - Image Preview (only when images exist) */}
        {answer?.inputImages?.length ? (
          <div className="w-48 flex-shrink-0">
            <ImagePreview images={answer.inputImages} />
          </div>
        ) : null}
      </div>

      {/* Explanation section - full width below */}
      <div className="mt-4">
        <button
          type="button"
          onClick={onToggleExplanation}
          className={[
            'flex w-full items-center justify-between gap-2 py-0.5 text-xs',
            'font-semibold uppercase tracking-wide transition-opacity',
            UI_SURFACE.textSubtle,
            'hover:opacity-85',
          ].join(' ')}
          aria-expanded={isExplanationOpen}
        >
          <span className="inline-flex items-center gap-2">
            {ANSWER_AREA_TEXT.explanation.heading}
            <span
              className={`text-[length:var(--ui-font-size-10px)] normal-case ${UI_SURFACE.textSubtle}`}
            >
              {isExplanationOpen
                ? ANSWER_AREA_TEXT.explanation.hide
                : ANSWER_AREA_TEXT.explanation.show}
            </span>
          </span>
          {isExplanationOpen ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {isExplanationOpen ? (
          <div className="mt-1.5 text-sm">
            {explanationField ? (
              renderDisplayField(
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
                    placeholder: ANSWER_AREA_TEXT.explanation.placeholder,
                  },
                }
              )
            ) : (
              <Markdown
                content={ANSWER_AREA_TEXT.explanation.placeholder}
                text={{
                  ...ANSWER_AREA_MARKDOWN_TEXT,
                  linkPrefix: 'Open link: ',
                  placeholder: ANSWER_AREA_TEXT.explanation.placeholder,
                }}
                compact={true}
              />
            )}
          </div>
        ) : null}
      </div>

      {/* Token Usage - displayed at the bottom */}
      <TokenUsageDisplay
        usage={answer?.finalTokenUsage}
        provider={answer?.provider}
        model={answer?.model}
        performance={answer?.performance}
        footerContent={answer?.memorySearchStatus === 'degraded' || answer?.contextUsage ? <span className="inline-flex flex-wrap items-center gap-3">{renderMemorySearchStatus()}{answer?.contextUsage ? <ContextUsageIndicator usage={answer.contextUsage} /> : null}</span> : undefined}
      />
    </>
  );

  // Standard view
  if (viewMode === 'standard') {
    return (
      <section
        data-answer-area-surface={surfaceVariant}
        className={[
          'relative',
          isQaCard ? 'px-5 pt-3' : 'rounded-2xl px-4',
          isQaCard ? '' : UI_SURFACE.surface1,
        ].join(' ')}
      >
        {renderResultNotice()}
        {renderStandardContent()}
      </section>
    );
  }

  // Teleprompter view - in InterviewReplay, this is handled by InterviewReplayOverlaySection
  // We just render standard content here
  if (viewMode === 'teleprompter') {
    return (
      <section
        data-answer-area-surface={surfaceVariant}
        className={[
          'relative',
          isQaCard ? 'px-5 pt-3' : 'rounded-2xl px-4',
          isQaCard ? '' : UI_SURFACE.surface1,
        ].join(' ')}
      >
        {renderResultNotice()}
        {renderStandardContent()}
      </section>
    );
  }

  // Focus mode - teleprompter fills the entire answer area (no fixed positioning)
  if (viewMode === 'focus') {
    return (
      <section
        data-answer-area-surface={surfaceVariant}
        className={['relative rounded-2xl', UI_SURFACE.surface1].join(' ')}
      >
        {/* Focus mode overlay - fills answer area using absolute positioning relative to this container */}
        <div className="absolute inset-0 z-10 rounded-2xl bg-[var(--ui-surface-base)] backdrop-blur-sm border border-[var(--ui-border)] overflow-hidden">
          {/* Header with title, settings and close buttons */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--ui-border)] bg-[var(--ui-surface-card)]">
            <span className="text-xs font-medium text-[var(--ui-text-secondary)]">
              {t('display.teleprompterFocusMode')}
            </span>
            <div className="flex items-center gap-2">
              {/* Settings button */}
              <TeleprompterSettingsPopup
                width={width}
                fontSize={fontSize}
                lineHeight={lineHeight}
                autoScroll={autoScroll}
                scrollSpeed={scrollSpeed}
                onWidthChange={setTeleprompterWidth}
                onFontSizeChange={setTeleprompterFontSize}
                onLineHeightChange={setTeleprompterLineHeight}
                onAutoScrollChange={setTeleprompterAutoScroll}
                onScrollSpeedChange={setTeleprompterScrollSpeed}
                repeatScroll={repeatScroll}
                repeatDelay={repeatDelay}
                onRepeatScrollChange={setTeleprompterRepeatScroll}
                onRepeatDelayChange={setTeleprompterRepeatDelay}
              />
              {/* Close button */}
              <button
                type="button"
                onClick={() => onViewModeChange?.('standard')}
                className={[
                  'flex items-center justify-center',
                  'h-8 w-8 rounded-lg',
                  'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]',
                  'hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
                  'transition',
                  'border border-[var(--ui-border)]',
                ].join(' ')}
                aria-label={t('overlay.focusMode.closeFocusMode')}
                title={t('overlay.focusMode.closeFocusMode')}
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          </div>

          {/* Teleprompter content - fills remaining space */}
          <div className="h-[calc(100%-48px)] overflow-hidden">
            <TeleprompterPanel
              answer={answer}
              width={width}
              fontSize={fontSize}
              lineHeight={lineHeight}
              autoScroll={autoScroll}
              scrollSpeed={scrollSpeed}
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
            />
          </div>
        </div>

        {/* Standard content - hidden underneath but takes up space */}
        <div className="invisible">{renderStandardContent()}</div>
      </section>
    );
  }

  return null;
}
