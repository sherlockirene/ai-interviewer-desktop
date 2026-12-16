import { FilePenLine, RotateCcw, X } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { AiTaskPresentationScope } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import type {
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import { useShortcutActionWiring } from 'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring';
import { useAiTaskPresentationState } from 'renderer/shared/ai/useAiTaskPresentationState';
import { toAiAnswerStateView } from '../../../application/flows/ai/aiTaskAnswerView';
import type { AiTaskRequestController } from '../../../application/flows/ai/aiTaskRequestController';
import { useAiTaskRequestState } from '../../../hooks/useAiTaskRequestState';
import type { AnswerPayload } from './answerArea/AnswerArea.types';
import { TeleprompterPanel } from './answerArea/teleprompter/TeleprompterPanel';
import { TeleprompterSettingsPopup } from './answerArea/teleprompter/TeleprompterSettingsPopup';
import type { TeleprompterViewMode } from './answerArea/teleprompter/TeleprompterViewToggle';
import type {
  TeleprompterFontSize,
  TeleprompterLineHeight,
} from './answerArea/teleprompter/useTeleprompterSettings';
import { CardActionsMenu } from './interviewOverlay/CardActionsMenu';
import { DockTimeline } from './interviewOverlay/DockTimeline';
import { toPresentationAnswer } from './interviewOverlay/InterviewOverlayStates';

type FocusTimelineStatus = 'idle' | 'generating' | 'partial' | 'done' | 'error';

function resolveFocusTimelineStatus({
  answerStatus,
  hasAnswer,
  isActive,
  isGenerating,
}: {
  answerStatus?: 'done' | 'partial';
  hasAnswer: boolean;
  isActive: boolean;
  isGenerating: boolean;
}): FocusTimelineStatus {
  if (isActive && isGenerating) {
    return 'generating';
  }
  if (answerStatus === 'partial') {
    return 'partial';
  }
  if (answerStatus === 'done' || hasAnswer) {
    return 'done';
  }
  return 'idle';
}

export type AiTaskTeleprompterPanelProps = {
  /** 中文：当前已保存或正在展示的答案；没有公共快照时作为回退。 */
  answer?: AnswerPayload;
  /** 中文：当前提词器对应的完整 AI 请求作用域。 */
  presentationScope?: AiTaskPresentationScope | null;
  /** 中文：测试或隔离窗口使用的公共页面快照注册表。 */
  presentationRegistry?: import(
    'renderer/application/flows/ai/aiTaskPresentationStore'
  ).AiTaskPresentationRegistry;
  /** 中文：提词器可视宽度。 */
  width: number;
  /** 中文：提词器字体大小。 */
  fontSize: TeleprompterFontSize;
  /** 中文：提词器行高模式。 */
  lineHeight: TeleprompterLineHeight;
  /** 中文：是否自动滚动。 */
  autoScroll?: boolean;
  /** 中文：自动滚动速度。 */
  scrollSpeed?: number;
  /** 中文：到底后是否循环滚动。 */
  repeatScroll?: boolean;
  /** 中文：循环滚动的等待秒数。 */
  repeatDelay?: number;
  /** 中文：内容短时自然收高，超限后成为自动滚动视口。 */
  heightMode?: 'fill' | 'adaptive';
};

/** 中文：焦点模式的答案叶子；仅它订阅本请求的公共展示快照。 */
export function AiTaskTeleprompterPanel({
  answer,
  presentationScope = null,
  presentationRegistry,
  width,
  fontSize,
  lineHeight,
  autoScroll,
  scrollSpeed,
  repeatScroll,
  repeatDelay,
  heightMode = 'fill',
}: AiTaskTeleprompterPanelProps) {
  const presentationSnapshot = useAiTaskPresentationState(
    presentationScope,
    presentationRegistry
  );
  const presentationAnswer = toPresentationAnswer(presentationSnapshot?.result);

  return (
    <TeleprompterPanel
      answer={presentationAnswer ?? answer}
      width={width}
      fontSize={fontSize}
      lineHeight={lineHeight}
      autoScroll={autoScroll}
      scrollSpeed={scrollSpeed}
      repeatScroll={repeatScroll}
      repeatDelay={repeatDelay}
      heightMode={heightMode}
    />
  );
}

export interface FocusReplayOverlaySectionProps {
  overlayViewState: InterviewViewState;
  /** 中文：当前复盘会话 ID，用于隔离同卡片编号的跨会话请求。 */
  selectedSessionId?: string | null;
  /** 中文：当前卡片的通用请求控制器，用于精确读取提词器答案快照。 */
  taskController?: AiTaskRequestController;
  onOverlayAction: (action: InterviewUserAction) => void;
  /** 请求主屏幕展示当前卡片的删除确认框。 */
  onRequestCardDelete?: (input: {
    cardId: string;
    questionText: string;
  }) => void;
  setViewMode: (mode: TeleprompterViewMode) => void;
  width: number;
  fontSize: TeleprompterFontSize;
  lineHeight: TeleprompterLineHeight;
  autoScroll: boolean;
  scrollSpeed: number;
  repeatScroll: boolean;
  repeatDelay: number;
  adaptiveHeight?: boolean;
  onWidthChange: (width: number) => void;
  onFontSizeChange: (fontSize: TeleprompterFontSize) => void;
  onLineHeightChange: (lineHeight: TeleprompterLineHeight) => void;
  onAutoScrollChange: (autoScroll: boolean) => void;
  onScrollSpeedChange: (scrollSpeed: number) => void;
  onRepeatScrollChange: (repeatScroll: boolean) => void;
  onRepeatDelayChange: (repeatDelay: number) => void;
}

export function FocusReplayOverlaySection({
  overlayViewState,
  selectedSessionId = null,
  taskController,
  onOverlayAction,
  onRequestCardDelete,
  setViewMode,
  width,
  fontSize,
  lineHeight,
  autoScroll,
  scrollSpeed,
  repeatScroll,
  repeatDelay,
  adaptiveHeight = false,
  onWidthChange,
  onFontSizeChange,
  onLineHeightChange,
  onAutoScrollChange,
  onScrollSpeedChange,
  onRepeatScrollChange,
  onRepeatDelayChange,
}: FocusReplayOverlaySectionProps) {
  const { t } = useTranslation('interview');
  const cards = overlayViewState.cards?.all ?? [];
  const totalCount = Math.max(
    overlayViewState.cards?.totalCount ?? 0,
    cards.length
  );
  const activeCardId = overlayViewState.cards?.activeCardId;
  const activeCard = activeCardId
    ? cards.find(card => card.cardId === activeCardId)
    : null;
  const answer = activeCard?.answer;
  const requestState = useAiTaskRequestState(taskController);
  const aiState = toAiAnswerStateView(
    requestState,
    taskController?.getPresentationSnapshot()
  );
  const presentationScope: AiTaskPresentationScope | null =
    taskController?.getCurrentPresentationScope() ?? null;
  const questionText = activeCard?.questionText ?? '';
  const isGenerating =
    aiState.status === 'requesting' || aiState.status === 'streaming';
  const canRegenerateAnswer = Boolean(
    activeCardId && questionText && !isGenerating
  );
  const handleRegenerateAnswer = React.useCallback(() => {
    if (!activeCardId || !questionText || isGenerating) {
      return;
    }
    onOverlayAction({
      type: 'AI_REQUEST_ANSWER',
      question: questionText,
      cardId: activeCardId,
    });
  }, [activeCardId, isGenerating, onOverlayAction, questionText]);

  useShortcutActionWiring({
    onAiRegenerate: handleRegenerateAnswer,
  });

  React.useEffect(() => {
    void window.App?.shortcut?.setContext?.({
      hasLastAnswer: canRegenerateAnswer,
    });
    return () => {
      void window.App?.shortcut?.setContext?.({ hasLastAnswer: false });
    };
  }, [canRegenerateAnswer]);

  const focusTimelineEntries = React.useMemo(
    () =>
      cards.map((card, index) => ({ card, originalIndex: index })).reverse(),
    [cards]
  );
  const activeFocusCardIndex = focusTimelineEntries.findIndex(
    entry => entry.card.cardId === activeCardId
  );
  const focusTimelineItems = focusTimelineEntries.map(
    ({ card, originalIndex }) => ({
      cardId: card.cardId,
      status: resolveFocusTimelineStatus({
        answerStatus: card.answerStatus,
        hasAnswer: Boolean(card.answer),
        isActive: card.cardId === activeCardId,
        isGenerating,
      }),
      questionPreview: card.questionText,
      absoluteIndex: originalIndex + 1,
    })
  );
  const selectFocusCardIndex = (index: number) => {
    const card = focusTimelineEntries[index]?.card;
    if (!card) {
      return;
    }
    onOverlayAction({
      type: 'SELECT_CARD',
      cardId: card.cardId,
    });
  };

  return (
    <div
      data-overlay-section-root
      className={adaptiveHeight ? 'flex flex-col' : 'flex h-full flex-col'}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-3 py-2">
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-xs text-[var(--ui-text-primary)]"
            title={questionText}
          >
            {questionText || 'No question'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewMode('standard')}
            className={[
              'flex h-7 w-7 items-center justify-center rounded-md',
              'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
              'transition-colors',
            ].join(' ')}
            aria-label={t('overlay.focusMode.editQuestion')}
            title={t('overlay.focusMode.editQuestion')}
          >
            <FilePenLine className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="regenerate-answer-focus-button"
            onClick={handleRegenerateAnswer}
            disabled={!canRegenerateAnswer}
            className={[
              'flex h-7 w-7 items-center justify-center rounded-md',
              'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
              'transition-colors',
              'disabled:cursor-not-allowed disabled:opacity-30',
              isGenerating && 'animate-pulse',
            ].join(' ')}
            aria-label={t('overlay.focusMode.regenerateAnswer')}
            title={t('overlay.focusMode.regenerateAnswer')}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {activeCard ? (
            <CardActionsMenu
              cardId={activeCard.cardId}
              questionText={questionText}
              answer={answer}
              onDeleteCard={cardId =>
                onOverlayAction({ type: 'DELETE_CARD', cardId })
              }
              onRequestDelete={onRequestCardDelete}
            />
          ) : null}
          <div className="ml-1 border-l border-[var(--ui-border)] pl-1">
            <TeleprompterSettingsPopup
              width={width}
              fontSize={fontSize}
              lineHeight={lineHeight}
              autoScroll={autoScroll}
              scrollSpeed={scrollSpeed}
              onWidthChange={onWidthChange}
              onFontSizeChange={onFontSizeChange}
              onLineHeightChange={onLineHeightChange}
              onAutoScrollChange={onAutoScrollChange}
              onScrollSpeedChange={onScrollSpeedChange}
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
              onRepeatScrollChange={onRepeatScrollChange}
              onRepeatDelayChange={onRepeatDelayChange}
            />
          </div>
          <button
            type="button"
            data-testid="focus-mode-exit-btn"
            onClick={() => setViewMode('standard')}
            className={[
              'flex h-7 w-7 items-center justify-center rounded-md',
              'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
              'transition-colors',
            ].join(' ')}
            aria-label={t('overlay.focusMode.exitFocusMode')}
            title={t('overlay.focusMode.exitFocusMode')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        data-testid="focus-mode-main-row"
        className={
          adaptiveHeight
            ? 'relative flex min-h-0 overflow-hidden'
            : 'relative flex min-h-0 flex-1 overflow-hidden'
        }
        style={{ overscrollBehavior: 'contain' }}
      >
        {cards.length > 1 && (
          <div
            data-testid="focus-mode-dock-rail"
            className="flex h-full w-14 shrink-0 items-center justify-center border-r border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-1"
          >
            <DockTimeline
              activeCardIndex={Math.max(0, activeFocusCardIndex)}
              cardCount={focusTimelineEntries.length}
              totalCount={totalCount}
              isSingleCard={focusTimelineEntries.length <= 1}
              timelineItems={focusTimelineItems}
              onSelectCardIndex={selectFocusCardIndex}
              timelineLabel="Focus card timeline"
              timelinePositionLabel="{current} / {total}"
              tooltipText={{
                format: (index, preview, item) => {
                  const displayIndex = item?.absoluteIndex ?? index + 1;
                  return `${t('overlay.focusMode.cardIndex', {
                    index: displayIndex,
                  })}${preview ? ` · ${preview}` : ''}`;
                },
              }}
              dockAlignment="center"
              orientation="vertical"
              nodeVariant="bar"
            />
          </div>
        )}
        <div className="min-w-0 flex-1 overflow-hidden">
          <AiTaskTeleprompterPanel
            answer={answer}
            presentationScope={presentationScope}
            width={width}
            fontSize={fontSize}
            lineHeight={lineHeight}
            autoScroll={autoScroll}
            scrollSpeed={scrollSpeed}
            repeatScroll={repeatScroll}
            repeatDelay={repeatDelay}
            heightMode={adaptiveHeight ? 'adaptive' : 'fill'}
          />
        </div>
      </div>
    </div>
  );
}
