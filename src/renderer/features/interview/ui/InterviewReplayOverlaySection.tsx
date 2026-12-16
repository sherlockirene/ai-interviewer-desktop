import * as React from 'react';
import type {
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { ReplayLoadStatus } from 'renderer/application/types/InterviewReplayTypes';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import type { AiTaskRequestController } from '../../../application/flows/ai/aiTaskRequestController';
import { FocusReplayOverlaySection } from './FocusReplayOverlaySection';
import { InterviewOverlay } from './InterviewOverlay';
import type { TeleprompterScrollDriver } from './answerArea/teleprompter/TeleprompterPanel';
import {
  type TeleprompterViewMode,
  TeleprompterViewToggle,
} from './answerArea/teleprompter/TeleprompterViewToggle';
import { useTeleprompterSettings } from './answerArea/teleprompter/useTeleprompterSettings';
import type { InterviewSurfaceVariant } from './interviewSurface';
import { TeleprompterResizablePanel } from './teleprompter/TeleprompterResizablePanel';

export interface InterviewReplayOverlaySectionProps {
  overlayViewState: InterviewViewState;
  selectedSessionId?: string | null;
  /** 中文：当前卡片的通用请求控制器；只传递给相关问答展示叶子。 */
  taskController?: AiTaskRequestController;
  isAlwaysOnTop: boolean;
  onOverlayAction: (action: InterviewUserAction) => void;
  onLoadMoreCards?: () => void;
  viewMode?: TeleprompterViewMode;
  /** 标准 QA 可由所属页面限制高度并统一滚动，内部内容自然排版。 */
  contentScrollMode?: 'contained' | 'page';
  /** 提词器/聚焦模式按内容收高，长内容由提词器自身滚动。 */
  adaptiveHeight?: boolean;
  onViewModeChange?: (mode: TeleprompterViewMode) => void;
  showViewToggle?: boolean;
  cardsStatus?: ReplayLoadStatus;
  /** 问题文本上方的可选辅助内容；仅标准问答布局消费。 */
  questionAudioEvidence?: React.ReactNode;
  /** 无卡片时嵌入既有空态卡片的可选操作内容。 */
  emptyStateContent?: React.ReactNode;
  /** 请求主屏幕展示当前卡片的删除确认框。 */
  onRequestCardDelete?: (input: {
    cardId: string;
    questionText: string;
  }) => void;
  /** 视频 Program 可独占提词器滚动；缺省保留真实应用的计时器滚动。 */
  teleprompterScrollDriver?: TeleprompterScrollDriver;
  /** 中文：QA 结果卡的视觉表面变体；默认接入已验收的单卡视觉。 */
  surfaceVariant?: InterviewSurfaceVariant;
}

export const InterviewReplayOverlaySection = ({
  overlayViewState,
  selectedSessionId = null,
  taskController,
  isAlwaysOnTop,
  onOverlayAction,
  onLoadMoreCards,
  viewMode: controlledViewMode,
  contentScrollMode = 'contained',
  adaptiveHeight = false,
  onViewModeChange,
  showViewToggle = true,
  cardsStatus,
  questionAudioEvidence,
  emptyStateContent,
  onRequestCardDelete,
  teleprompterScrollDriver,
  surfaceVariant = 'qa-card',
}: InterviewReplayOverlaySectionProps) => {
  useAiRenderLifecycleDiagnostics('interview-replay-overlay-section');
  // View mode can be controlled by parent (replay action bar) or managed locally.
  const [internalViewMode, setInternalViewMode] =
    React.useState<TeleprompterViewMode>('standard');
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onViewModeChange ?? setInternalViewMode;
  const teleprompterProfile = viewMode === 'focus' ? 'focus' : 'normal';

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
    panelWidthPercent,
    setTeleprompterPanelWidthPercent,
    repeatScroll,
    repeatDelay,
    setTeleprompterRepeatScroll,
    setTeleprompterRepeatDelay,
  } = useTeleprompterSettings({ profile: teleprompterProfile });

  // Left panel width percentage (50-80), corresponds to teleprompter width 20%-50%
  const [leftWidthPercent, setLeftWidthPercent] = React.useState(() => {
    // Calculate left width based on saved panelWidthPercent
    return Math.max(50, Math.min(80, 100 - panelWidthPercent));
  });

  // Track resizing state to prevent store sync from overwriting drag values
  const [isResizing, setIsResizing] = React.useState(false);

  // Handle resize callback - start of drag
  const handleResize = React.useCallback((newLeftPercent: number) => {
    setIsResizing(true); // Start dragging
    setLeftWidthPercent(newLeftPercent);
  }, []);

  // Handle resize end callback - persist to store
  const handleResizeEnd = React.useCallback(() => {
    setIsResizing(false); // Drag ended
    const newPanelWidthPercent = Math.round(100 - leftWidthPercent);
    // Clamp to 20-50 range
    const clampedPanelWidth = Math.max(20, Math.min(50, newPanelWidthPercent));
    setTeleprompterPanelWidthPercent(clampedPanelWidth);
  }, [leftWidthPercent, setTeleprompterPanelWidthPercent]);

  // Sync when store value changes (other window/session)
  // Skip sync during resizing to prevent overwriting user drag values
  React.useEffect(() => {
    if (isResizing) return; // Skip sync during drag
    const newLeftWidth = Math.max(50, Math.min(80, 100 - panelWidthPercent));
    setLeftWidthPercent(newLeftWidth);
  }, [panelWidthPercent, isResizing]);

  // Get active card's answer for teleprompter
  const activeCard = overlayViewState.cards?.all.find(
    card => card.cardId === overlayViewState.cards?.activeCardId
  );
  const answer = activeCard?.answer;

  // Teleprompter mode: split layout with standard content on left, teleprompter on right
  if (viewMode === 'teleprompter') {
    return (
      <div
        data-overlay-section-root
        className={
          adaptiveHeight
            ? 'flex min-h-0 flex-col'
            : 'flex h-full min-h-0 flex-col'
        }
      >
        {showViewToggle ? (
          <div className="mb-2 flex items-center justify-end">
            <TeleprompterViewToggle
              viewMode={viewMode}
              onViewModeChange={setViewMode}
            />
          </div>
        ) : null}
        {/* Main content area - split layout with resize capability */}
        <div
          className={
            adaptiveHeight
              ? 'flex min-h-0 gap-3 overflow-hidden'
              : 'flex min-h-0 flex-1 gap-3 overflow-hidden'
          }
        >
          {/* Left side - InterviewOverlay with independent scrolling */}
          <div
            className={
              adaptiveHeight
                ? 'min-h-0 min-w-0 max-h-[min(44rem,calc(100vh-10rem))] overflow-y-auto custom-scrollbar minimal'
                : 'min-h-0 min-w-0 overflow-y-auto custom-scrollbar minimal'
            }
            style={{ width: `${leftWidthPercent}%` }}
            data-left-panel
          >
            <InterviewOverlay
              viewState={overlayViewState}
              selectedSessionId={selectedSessionId}
              taskController={taskController}
              isAlwaysOnTop={isAlwaysOnTop}
              onUserAction={onOverlayAction}
              onLoadMoreCards={onLoadMoreCards}
              showStatusBar={false}
              showMissingAnswerError={true}
              showPendingQuestionPanel={false}
              viewMode="standard"
              contentScrollMode={adaptiveHeight ? 'page' : 'contained'}
              cardsStatus={cardsStatus}
              questionAudioEvidence={questionAudioEvidence}
              emptyStateContent={emptyStateContent}
              onRequestCardDelete={onRequestCardDelete}
              surfaceVariant={surfaceVariant}
            />
          </div>

          {/* Right side - extracted component */}
          <TeleprompterResizablePanel
            leftWidthPercent={leftWidthPercent}
            onResize={handleResize}
            onResizeEnd={handleResizeEnd}
            answer={answer}
            width={width}
            fontSize={fontSize}
            lineHeight={lineHeight}
            autoScroll={autoScroll}
            scrollSpeed={scrollSpeed}
            heightMode={adaptiveHeight ? 'adaptive' : 'fill'}
            onWidthChange={setTeleprompterWidth}
            onFontSizeChange={setTeleprompterFontSize}
            onLineHeightChange={setTeleprompterLineHeight}
            onAutoScrollChange={setTeleprompterAutoScroll}
            onScrollSpeedChange={setTeleprompterScrollSpeed}
            repeatScroll={repeatScroll}
            repeatDelay={repeatDelay}
            scrollDriver={teleprompterScrollDriver}
            onRepeatScrollChange={setTeleprompterRepeatScroll}
            onRepeatDelayChange={setTeleprompterRepeatDelay}
          />
        </div>
      </div>
    );
  }

  // Focus mode: simplified layout with teleprompter as main content
  if (viewMode === 'focus') {
    return (
      <FocusReplayOverlaySection
        overlayViewState={overlayViewState}
        selectedSessionId={selectedSessionId}
        taskController={taskController}
        onOverlayAction={onOverlayAction}
        onRequestCardDelete={onRequestCardDelete}
        setViewMode={setViewMode}
        width={width}
        fontSize={fontSize}
        lineHeight={lineHeight}
        autoScroll={autoScroll}
        scrollSpeed={scrollSpeed}
        repeatScroll={repeatScroll}
        repeatDelay={repeatDelay}
        adaptiveHeight={adaptiveHeight}
        onWidthChange={setTeleprompterWidth}
        onFontSizeChange={setTeleprompterFontSize}
        onLineHeightChange={setTeleprompterLineHeight}
        onAutoScrollChange={setTeleprompterAutoScroll}
        onScrollSpeedChange={setTeleprompterScrollSpeed}
        onRepeatScrollChange={setTeleprompterRepeatScroll}
        onRepeatDelayChange={setTeleprompterRepeatDelay}
      />
    );
  }

  // Standard mode: normal layout
  return (
    <div
      data-overlay-section-root
      className={[
        'flex min-h-0 flex-col',
        contentScrollMode === 'contained' ? 'h-full' : '',
      ].join(' ')}
    >
      {/* Header with view toggle */}
      {showViewToggle ? (
        <div className="mb-2 flex items-center justify-end">
          <TeleprompterViewToggle
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />
        </div>
      ) : null}
      {/* 页面持有 QA 高度上限时，内部不再创建第二层滚动或填充高度。 */}
      <div
        className={
          contentScrollMode === 'page'
            ? 'overflow-visible'
            : 'min-h-0 flex-1 overflow-y-auto custom-scrollbar minimal'
        }
        data-overlay-standard-content
      >
        <InterviewOverlay
          viewState={overlayViewState}
          selectedSessionId={selectedSessionId}
          taskController={taskController}
          isAlwaysOnTop={isAlwaysOnTop}
          onUserAction={onOverlayAction}
          onLoadMoreCards={onLoadMoreCards}
          showStatusBar={false}
          showMissingAnswerError={true}
          showPendingQuestionPanel={false}
          viewMode={viewMode}
          contentScrollMode={contentScrollMode}
          cardsStatus={cardsStatus}
          questionAudioEvidence={questionAudioEvidence}
          emptyStateContent={emptyStateContent}
          onRequestCardDelete={onRequestCardDelete}
          surfaceVariant={surfaceVariant}
        />
      </div>
    </div>
  );
};
