import { Activity, AlertTriangle, BookOpen, Library } from 'lucide-react';
// StatusBar renders compact indicators for STT, AI, and memory states.
import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import {
  type AiTaskUserFacingStateRegistry,
  getAiTaskUserFacingStateRegistry,
} from 'renderer/application/flows/ai/aiTaskUserFacingState';
import {
  AI_TASK_RECENT_STATUS_WINDOW_MS,
  aggregateAiTaskUserFacingStatus,
} from 'renderer/application/flows/ai/aiTaskUserFacingStatus';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { cn } from 'renderer/shared/utils/cn';
import { useOcrAvailability } from 'renderer/shared/hooks/useOcrAvailability';
import {
  STATUS_BAR_TEXT,
  aiLabelMap,
  micLabelMap,
  sttLabelMap,
} from './statusBarMessages';
import { getStatusToneViewModel, getStatusTooltip } from './statusBarViewModel';

export type MicState = 'idle' | 'capturing' | 'error';
export type STTState = 'idle' | 'capturing' | 'error';
export type MemoryState = 'off' | 'on' | 'checking' | 'error';
export type AIState = 'idle' | 'awaiting' | 'generated' | 'error';

// Props define the minimal status signals shown in the header.
export interface StatusBarProps {
  micState: MicState;
  sttState: STTState;
  micErrorMessage?: string;
  sttErrorMessage?: string;
  shortTermMemoryEnabled?: boolean;
  longTermMemoryState?: MemoryState;
  longTermMemoryDetail?: string;
  // tokenTelemetry removed - now shown in component-specific headers
  hints?: string[];
  /** When provided, shows a tour restart button left of the hint area. */
  onTourRestart?: () => void;
  /** Show the tour restart button even when onTourRestart is not set. */
  showTourRestart?: boolean;
  /** 打开全局复习计划页面。 */
  onOpenReviewPlans?: () => void;
  /** 中文：长期记忆状态之后展示的可选轻量任务状态。 */
  afterLongTermMemoryStatus?: ReactNode;
  /** 中文：状态栏订阅的公共 AI 活动注册表；生产缺省使用 Renderer 单例。 */
  userFacingStateRegistry?: AiTaskUserFacingStateRegistry;
}

export function StatusBar({
  micState,
  sttState,
  micErrorMessage,
  sttErrorMessage,
  shortTermMemoryEnabled = false,
  longTermMemoryState = 'off',
  longTermMemoryDetail,
  hints,
  onTourRestart,
  showTourRestart,
  onOpenReviewPlans,
  afterLongTermMemoryStatus,
  userFacingStateRegistry = getAiTaskUserFacingStateRegistry(),
}: StatusBarProps) {
  const [memoryDetailVisible, setMemoryDetailVisible] = useState(false);
  const [ocrDetailVisible, setOcrDetailVisible] = useState(false);
  const ocrAvailability = useOcrAvailability();
  const memoryDetailId = useId();
  const taskSnapshots = useSyncExternalStore(
    userFacingStateRegistry.subscribe,
    userFacingStateRegistry.getAll,
    userFacingStateRegistry.getAll
  );
  const [, refreshRecentTerminal] = useState(0);
  useEffect(() => {
    const now = Date.now();
    const remainingTimes = taskSnapshots.flatMap(snapshot => {
      if (snapshot.status === 'running') return [];
      const occurredAt = Date.parse(snapshot.occurredAt);
      if (!Number.isFinite(occurredAt)) return [];
      const remaining = occurredAt + AI_TASK_RECENT_STATUS_WINDOW_MS - now;
      return remaining > 0 ? [remaining] : [];
    });
    if (remainingTimes.length === 0) return undefined;
    const timer = window.setTimeout(
      () => refreshRecentTerminal(value => value + 1),
      Math.min(...remainingTimes) + 10
    );
    return () => window.clearTimeout(timer);
  }, [taskSnapshots]);
  const aiAggregate = aggregateAiTaskUserFacingStatus(taskSnapshots);
  const effectiveAiState: AIState =
    aiAggregate.status === 'failed' ||
    aiAggregate.status === 'persistence_failed'
      ? 'error'
      : aiAggregate.status === 'running'
        ? 'awaiting'
        : aiAggregate.status === 'completed' || aiAggregate.status === 'partial'
          ? 'generated'
          : 'idle';
  const effectiveAiLabel =
    aiAggregate.status === 'idle'
      ? aiLabelMap[effectiveAiState]
      : aiAggregate.label;
  const effectiveAiErrorMessage =
    aiAggregate.status === 'failed' ||
    aiAggregate.status === 'persistence_failed'
      ? aiAggregate.label
      : undefined;
  const {
    micTone,
    sttTone,
    aiTone,
    shortMemoryTone,
    longMemoryTone,
    shortMemoryLabel,
    longMemoryLabel,
    hasError,
  } = getStatusToneViewModel({
    micState,
    sttState,
    aiState: effectiveAiState,
    shortTermMemoryEnabled,
    longTermMemoryState,
    longTermMemoryDetail,
  });
  const { t } = useTranslation('interview');

  const [hintIndex, setHintIndex] = useState(0);
  const displayHint =
    hints && hints.length > 0
      ? hints[hintIndex % hints.length]
      : STATUS_BAR_TEXT.hint.label;
  const handleHintClick = () => {
    const total = hints && hints.length > 0 ? hints.length : 1;
    setHintIndex(prev => (prev + 1) % total);
  };

  return (
    <div
      className={[
        'flex flex-wrap items-center justify-between gap-2 px-3 py-1 mt-2',
        'text-[length:var(--ui-font-size-11px)]',
        UI_SURFACE.surface1,
        UI_SURFACE.ring,
        UI_SURFACE.textMuted,
      ].join(' ')}
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <span className={cn('h-2 w-2 rounded-full', micTone)} />
          <span className="select-text">{micLabelMap[micState]}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={cn('h-2 w-2 rounded-full', sttTone)} />
          <span className="select-text">{sttLabelMap[sttState]}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={cn('h-2 w-2 rounded-full', aiTone)} />
          <span className="select-text">{effectiveAiLabel}</span>
        </div>
        <div className="relative flex items-center gap-1.5" onMouseEnter={() => setOcrDetailVisible(true)} onMouseLeave={() => setOcrDetailVisible(false)} onFocus={() => setOcrDetailVisible(true)} onBlur={() => setOcrDetailVisible(false)} tabIndex={ocrAvailability === 'unavailable' ? 0 : undefined}>
          <span className={cn('h-2 w-2 rounded-full', ocrAvailability === 'available' ? 'bg-[var(--ui-status-success)]' : ocrAvailability === 'unavailable' ? 'bg-destructive' : 'bg-muted-foreground')} />
          <span>{t(`statusBar.ocr.${ocrAvailability}Label`)}</span>
          {ocrAvailability === 'unavailable' && ocrDetailVisible && <span role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-50 mb-2 w-max max-w-72 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-popover)] px-3 py-2 text-xs text-[var(--ui-text-primary)] shadow-[var(--ui-panel-shadow)]">{t('statusBar.ocr.unavailable')}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <span className={cn('h-2 w-2 rounded-full', shortMemoryTone)} />
          <span className="select-text">{shortMemoryLabel}</span>
        </div>
        <div
          className="relative flex items-center gap-1.5"
          tabIndex={longTermMemoryState === 'error' ? 0 : undefined}
          aria-describedby={
            longTermMemoryState === 'error' && memoryDetailVisible
              ? memoryDetailId
              : undefined
          }
          onMouseEnter={() => setMemoryDetailVisible(true)}
          onMouseLeave={() => setMemoryDetailVisible(false)}
          onFocus={() => setMemoryDetailVisible(true)}
          onBlur={() => setMemoryDetailVisible(false)}
          onKeyDown={event => {
            if (event.key === 'Escape') setMemoryDetailVisible(false);
          }}
        >
          <span className={cn('h-2 w-2 rounded-full', longMemoryTone)} />
          <span className="select-text">{longMemoryLabel}</span>
          {longTermMemoryState === 'error' && memoryDetailVisible && (
            <span
              id={memoryDetailId}
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-0 z-50 mb-2 w-max max-w-72 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-popover)] px-3 py-2 text-xs text-[var(--ui-text-primary)] shadow-[var(--ui-panel-shadow)]"
            >
              {longTermMemoryDetail ??
                STATUS_BAR_TEXT.memory.longTerm.errorDetail}
            </span>
          )}
        </div>
        {afterLongTermMemoryStatus}
        {/* Token telemetry removed - now shown in component-specific headers */}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenReviewPlans}
          title={STATUS_BAR_TEXT.tooltip.reviewPlans}
          data-testid="review-plan-entry-button"
          data-product-tour="review-plan-entry"
          className={cn(
            'cursor-pointer transition-colors bg-transparent border-none p-0',
            'text-muted-foreground hover:text-[var(--ui-text-primary)]',
            !onOpenReviewPlans && 'hidden'
          )}
        >
          <Library className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={onTourRestart}
          title={t('statusBar.tooltip.restartTour')}
          data-testid="tour-restart-button"
          className={cn(
            'cursor-pointer transition-colors bg-transparent border-none p-0',
            'text-muted-foreground hover:text-[var(--ui-text-primary)]',
            !(onTourRestart || showTourRestart) && 'hidden'
          )}
        >
          <BookOpen className="h-3 w-3" />
        </button>
        <span
          className="flex items-center"
          title={ocrAvailability === 'unavailable' ? t('statusBar.ocr.unavailable') : getStatusTooltip({
            micState,
            sttState,
            aiState: effectiveAiState,
            micErrorMessage,
            sttErrorMessage,
            aiErrorMessage: effectiveAiErrorMessage,
            longTermMemoryState,
            longTermMemoryDetail,
          })}
        >
          {hasError || ocrAvailability === 'unavailable' ? (
            <AlertTriangle className="h-3 w-3 text-destructive" />
          ) : (
            <Activity className="h-3 w-3 text-muted-foreground" />
          )}
        </span>
        <button
          type="button"
          data-testid="shortcut-hint"
          className="text-muted-foreground cursor-pointer hover:text-[var(--ui-text-primary)] transition-colors bg-transparent border-none p-0"
          onClick={handleHintClick}
          title={t('statusBar.tooltip.cycleHints')}
        >
          {displayHint}
        </button>
      </div>
    </div>
  );
}
