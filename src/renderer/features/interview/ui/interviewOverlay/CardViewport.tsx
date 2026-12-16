// CardViewport renders the active card container with navigation and animation.
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { ReplayLoadStatus } from 'renderer/application/types/InterviewReplayTypes';
import { LoadingIndicator } from 'renderer/shared/ui/LoadingIndicator';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { InterviewSurfaceVariant } from '../interviewSurface';
import { DockTimeline } from './DockTimeline';

type CardDirection = 'next' | 'prev';
type TimelineStatus = 'idle' | 'generating' | 'partial' | 'done' | 'error';

export interface CardViewportProps {
  activeCardIndex: number;
  cardCount: number;
  totalCount: number;
  isSingleCard: boolean;
  timelineItems: Array<{
    cardId: string;
    status: TimelineStatus;
    questionPreview?: string;
    absoluteIndex: number;
  }>;
  /** 组合页面是否展示 Docker；隐藏时仍保留共享卡片容器。 */
  showTimeline?: boolean;
  /** 内容由卡片内部滚动，或交给所属页面的唯一外层滚动区。 */
  contentScrollMode?: 'contained' | 'page';
  cardViewportAutoFocus?: boolean;
  onSelectCardIndex: (index: number) => void;
  onLoadMoreCards?: () => void;
  timelineLabel: string;
  timelinePositionLabel: string;
  timelinePreviewLabel: string;
  viewportLabel: string;
  viewMode?: 'standard' | 'teleprompter' | 'focus';
  children: React.ReactNode;
  cardsStatus?: ReplayLoadStatus;
  /** 中文：卡片容器所属的视觉表面；QA 模式与外层结果卡共享表面。 */
  surfaceVariant?: InterviewSurfaceVariant;
}

export const CardViewport = ({
  activeCardIndex,
  cardCount,
  totalCount,
  isSingleCard,
  timelineItems,
  showTimeline = true,
  contentScrollMode = 'contained',
  cardViewportAutoFocus = false,
  onSelectCardIndex,
  onLoadMoreCards,
  timelineLabel,
  timelinePositionLabel,
  timelinePreviewLabel,
  viewportLabel,
  viewMode = 'standard',
  children,
  cardsStatus,
  surfaceVariant = 'default',
}: CardViewportProps) => {
  const { t } = useTranslation('interview');
  const isEmpty = cardCount === 0;
  const isQaCard = surfaceVariant === 'qa-card';
  const [slideDirection, setSlideDirection] =
    React.useState<CardDirection | null>(null);
  const [isSlideActive, setIsSlideActive] = React.useState(false);
  const animationFrameRef = React.useRef<number | null>(null);
  const focusTargetRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (!slideDirection) {
      return;
    }
    setIsSlideActive(false);
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
    }
    animationFrameRef.current = window.requestAnimationFrame(() => {
      setIsSlideActive(true);
    });
    return () => {
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [activeCardIndex, slideDirection]);

  React.useEffect(() => {
    if (!cardViewportAutoFocus) {
      return;
    }
    focusTargetRef.current?.focus();
  }, [cardViewportAutoFocus]);

  const transitionBase =
    'transition-transform transition-opacity duration-200 ease-out';
  const transitionEnter =
    slideDirection === 'next'
      ? 'translate-x-6 opacity-0'
      : slideDirection === 'prev'
        ? '-translate-x-6 opacity-0'
        : 'translate-x-0 opacity-100';
  const transitionActive = 'translate-x-0 opacity-100';
  const transitionClass =
    slideDirection && !isSlideActive ? transitionEnter : transitionActive;

  return (
    <div
      aria-label={viewportLabel}
      data-card-viewport-surface={surfaceVariant}
      className={[
        'relative flex flex-col',
        isQaCard ? 'p-0' : 'rounded-2xl p-3',
        contentScrollMode === 'page'
          ? 'overflow-visible'
          : 'h-full overflow-hidden',
        isQaCard ? '' : UI_SURFACE.surface1,
        isQaCard ? '' : UI_SURFACE.ring,
      ].join(' ')}
    >
      <button
        ref={focusTargetRef}
        type="button"
        aria-label={viewportLabel}
        className="sr-only"
      />
      {showTimeline ? (
        <DockTimeline
          activeCardIndex={activeCardIndex}
          cardCount={cardCount}
          totalCount={totalCount}
          isSingleCard={isSingleCard}
          timelineItems={timelineItems}
          onSelectCardIndex={onSelectCardIndex}
          onLoadMoreCards={onLoadMoreCards}
          timelineLabel={timelineLabel}
          timelinePositionLabel={timelinePositionLabel}
          cardsStatus={cardsStatus}
        />
      ) : null}
      {isEmpty ? (
        cardsStatus === 'loading' ? (
          <div className="relative flex h-full flex-col gap-2">
            <div className="flex items-center justify-center flex-1">
              <LoadingIndicator
                variant="shimmer"
                size="md"
                label={t('loading.cards')}
                orientation="vertical"
              />
            </div>
          </div>
        ) : (
          <div
            aria-label={t('overlay.emptyCard')}
            className="relative flex h-full flex-col gap-3"
          >
            <div
              className={[
                'flex-1 rounded-xl p-4',
                UI_SURFACE.surface2,
                UI_SURFACE.ring,
              ].join(' ')}
            >
              <div className="h-3 w-24 rounded-full bg-[var(--ui-surface-raised)]" />
              <div className="mt-4 space-y-2">
                <div className="h-3 w-4/5 rounded-full bg-[var(--ui-surface-raised)]" />
                <div className="h-3 w-3/5 rounded-full bg-[var(--ui-surface-raised)]" />
                <div className="h-3 w-2/3 rounded-full bg-[var(--ui-surface-raised)]" />
              </div>
            </div>
            <div
              className={[
                'flex-1 rounded-xl p-4',
                UI_SURFACE.surface2,
                UI_SURFACE.ring,
              ].join(' ')}
            >
              <div className="h-3 w-20 rounded-full bg-[var(--ui-surface-raised)]" />
              <div className="mt-4 space-y-2">
                <div className="h-3 w-5/6 rounded-full bg-[var(--ui-surface-raised)]" />
                <div className="h-3 w-2/3 rounded-full bg-[var(--ui-surface-raised)]" />
              </div>
            </div>
          </div>
        )
      ) : (
        <div
          className={[
            'relative flex flex-col',
            isQaCard ? 'gap-0' : 'gap-2',
            contentScrollMode === 'page'
              ? 'overflow-visible'
              : 'min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            transitionBase,
            transitionClass,
          ].join(' ')}
          onTransitionEnd={() => setSlideDirection(null)}
        >
          {React.Children.map(children, child =>
            React.isValidElement(child) && typeof child.type !== 'string'
              ? React.cloneElement(child, { viewMode } as React.Attributes)
              : child
          )}
        </div>
      )}
    </div>
  );
};
