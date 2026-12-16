import { createI18nTextProxy } from 'i18n/proxyText';
import { Sparkles, X } from 'lucide-react';
import * as React from 'react';
import { BulletList, Markdown } from 'renderer/shared/ui/primitives';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { AnswerPayload } from '../AnswerArea.types';
import type {
  TeleprompterFontSize,
  TeleprompterLineHeight,
} from './useTeleprompterSettings';

const TELEPROMPTER_PANEL_TEXT_FALLBACK = {
  summary: 'Summary',
  keyPoints: 'Key Points',
  explanation: 'Explanation',
  reasoning: 'Thinking',
  empty: {
    summary: 'Summary will appear here.',
    keyPoints: 'Key points will appear here.',
  },
  code: {
    fallbackLabel: 'code',
    copy: 'Copy',
    copied: 'Copied',
    copyAria: 'Copy code block',
  },
  closeAria: 'Close (Esc)',
} as const;

export const TELEPROMPTER_PANEL_TEXT = createI18nTextProxy(
  'interview',
  'teleprompterPanel',
  TELEPROMPTER_PANEL_TEXT_FALLBACK
);

const TELEPROMPTER_MARKDOWN_TEXT = {
  codeFallbackLabel: TELEPROMPTER_PANEL_TEXT.code.fallbackLabel,
  copy: TELEPROMPTER_PANEL_TEXT.code.copy,
  copied: TELEPROMPTER_PANEL_TEXT.code.copied,
  copyAria: TELEPROMPTER_PANEL_TEXT.code.copyAria,
  linkPrefix: 'Open link: ',
} as const;

export type TeleprompterScrollDriver = 'runtime' | 'program';
export type TeleprompterHeightMode = 'fill' | 'adaptive';

type TeleprompterPanelProps = {
  answer?: AnswerPayload;
  width: number;
  fontSize: TeleprompterFontSize;
  lineHeight: TeleprompterLineHeight;
  autoScroll?: boolean;
  scrollSpeed?: number;
  repeatScroll?: boolean;
  repeatDelay?: number;
  heightMode?: TeleprompterHeightMode;
  /** 宣传片可由 Program 独占 scrollTop；正常应用仍使用 runtime。 */
  scrollDriver?: TeleprompterScrollDriver;
  className?: string;
  showCloseButton?: boolean;
  onClose?: () => void;
};

const fontSizeClass: Record<TeleprompterFontSize, string> = {
  sm: 'text-sm',
  base: 'text-base',
  lg: 'text-lg',
};

const lineHeightClass: Record<TeleprompterLineHeight, string> = {
  compact: 'leading-snug',
  comfortable: 'leading-relaxed',
  relaxed: 'leading-loose',
};

const getAnswerContentKey = (answer?: AnswerPayload): string => {
  if (!answer) {
    return '';
  }
  return JSON.stringify({
    summary: answer.summary,
    keyPoints: answer.keyPoints,
    explanation: answer.explanation ?? '',
    reasoning: answer.reasoning ?? '',
  });
};

// Convert scroll speed (1-20) to pixels per frame
const speedToPixelsPerFrame = (speed: number): number => {
  // Speed 1 = 0.1px/frame (very slow), Speed 20 = 3px/frame (fast)
  return Math.max(0.1, speed * 0.15);
};

/**
 * Renders answer content in a narrow, centered, scrollable panel.
 * Designed for teleprompter-style reading to help maintain eye contact during interviews.
 */
export function TeleprompterPanel({
  answer,
  width,
  fontSize,
  lineHeight,
  autoScroll = false,
  scrollSpeed = 5,
  repeatScroll = false,
  repeatDelay = 4,
  heightMode = 'fill',
  scrollDriver = 'runtime',
  className,
  showCloseButton = false,
  onClose,
}: TeleprompterPanelProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = React.useState(false);
  const animationRef = React.useRef<number | null>(null);
  const lastScrollTopRef = React.useRef<number>(0);
  const initialDelayTimerRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const initialDelayDoneRef = React.useRef(false);
  const isPausedRef = React.useRef(false);
  const [isWaitingRepeat, setIsWaitingRepeat] = React.useState(false);
  const repeatElapsedRef = React.useRef(0);
  const repeatIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(
    null
  );
  const isRewindingRef = React.useRef(false);

  const keyPoints = answer?.keyPoints ?? [];
  const summaryText = answer?.summary ?? TELEPROMPTER_PANEL_TEXT.empty.summary;
  const explanationText = answer?.explanation ?? '';

  const hasExplanation = explanationText.trim().length > 0;
  const hasKeyPoints = keyPoints.length > 0;

  const fontClass = fontSizeClass[fontSize];
  const lineClass = lineHeightClass[lineHeight];
  const answerContentKey = React.useMemo(
    () => getAnswerContentKey(answer),
    [answer]
  );

  const clearRepeatCountdown = React.useCallback(() => {
    if (repeatIntervalRef.current) {
      clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
    repeatElapsedRef.current = 0;
    setIsWaitingRepeat(false);
    isRewindingRef.current = false;
  }, []);

  // ESC key handler
  React.useEffect(() => {
    if (!showCloseButton || !onClose) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showCloseButton, onClose]);

  // When answer changes (card / interview switch), reset delay and scroll position
  React.useEffect(() => {
    initialDelayDoneRef.current = false;
    setIsPaused(false);
    isPausedRef.current = false;
    clearRepeatCountdown();
    if (scrollDriver === 'runtime' && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [answerContentKey, clearRepeatCountdown, scrollDriver]);

  // Keep isPausedRef in sync with isPaused state
  React.useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // Auto-scroll implementation (with 1s initial delay for content to render)
  React.useEffect(() => {
    const scrollContainer = scrollRef.current;
    if (!scrollContainer) return;

    // Cancel any existing animation / delay timer
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    if (initialDelayTimerRef.current) {
      clearTimeout(initialDelayTimerRef.current);
      initialDelayTimerRef.current = null;
    }
    // Clear repeat countdown (safe — this effect only re-runs when
    // autoScroll/scrollSpeed/answerContentKey/repeatScroll/repeatDelay change,
    // NOT on isPaused hover changes)
    clearRepeatCountdown();

    if (!autoScroll || scrollDriver === 'program') {
      return;
    }

    const scrollStep = () => {
      if (!scrollContainer) return;

      // Skip scroll update when paused (hover / manual scroll), but keep loop alive
      if (isPausedRef.current) {
        animationRef.current = requestAnimationFrame(scrollStep);
        return;
      }

      const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
      if (scrollHeight <= clientHeight + 1) {
        animationRef.current = null;
        return;
      }
      const maxScroll = scrollHeight - clientHeight;

      // Reached bottom
      if (scrollTop >= maxScroll - 1) {
        if (repeatScroll) {
          startRepeatCountdown();
        } else {
          animationRef.current = null;
        }
        return;
      }

      // Check if user manually scrolled (scrollTop changed unexpectedly)
      // Skip detection during rewind phase
      if (
        !isRewindingRef.current &&
        Math.abs(scrollTop - lastScrollTopRef.current) > 5 &&
        lastScrollTopRef.current !== 0
      ) {
        // User manually scrolled, pause auto-scroll
        setIsPaused(true);
        isPausedRef.current = true;
        return;
      }

      // Auto scroll
      const pixelsPerFrame = speedToPixelsPerFrame(scrollSpeed);
      scrollContainer.scrollTop += pixelsPerFrame;
      lastScrollTopRef.current = scrollContainer.scrollTop;

      animationRef.current = requestAnimationFrame(scrollStep);
    };

    const startRepeatCountdown = () => {
      repeatElapsedRef.current = 0;
      const totalMs = repeatDelay * 1000;

      repeatIntervalRef.current = setInterval(() => {
        // Skip counting when paused (hover / manual scroll)
        if (isPausedRef.current) return;

        repeatElapsedRef.current += 100;
        if (repeatElapsedRef.current >= totalMs) {
          // Countdown complete — start rewind
          if (repeatIntervalRef.current) {
            clearInterval(repeatIntervalRef.current);
            repeatIntervalRef.current = null;
          }
          setIsWaitingRepeat(false);
          isRewindingRef.current = true;
          animationRef.current = requestAnimationFrame(rewindStep);
        }
      }, 100);

      setIsWaitingRepeat(true);
    };

    const rewindStep = () => {
      if (!scrollContainer) return;

      // Pause during rewind — keep loop alive
      if (isPausedRef.current) {
        animationRef.current = requestAnimationFrame(rewindStep);
        return;
      }

      if (scrollContainer.scrollTop <= 0) {
        // Rewind complete — resume normal scrolling
        scrollContainer.scrollTop = 0;
        lastScrollTopRef.current = 0;
        isRewindingRef.current = false;
        animationRef.current = requestAnimationFrame(scrollStep);
        return;
      }

      const pixelsPerFrame = speedToPixelsPerFrame(scrollSpeed) * 3;
      scrollContainer.scrollTop = Math.max(
        0,
        scrollContainer.scrollTop - pixelsPerFrame
      );
      lastScrollTopRef.current = scrollContainer.scrollTop;
      animationRef.current = requestAnimationFrame(rewindStep);
    };

    const startScrolling = () => {
      if (scrollContainer.scrollHeight <= scrollContainer.clientHeight + 1) {
        return;
      }
      lastScrollTopRef.current = scrollContainer.scrollTop;
      animationRef.current = requestAnimationFrame(scrollStep);
    };

    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            const hasOverflow =
              scrollContainer.scrollHeight > scrollContainer.clientHeight + 1;

            if (!hasOverflow) {
              if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
                animationRef.current = null;
              }
              clearRepeatCountdown();
              scrollContainer.scrollTop = 0;
              return;
            }

            if (
              initialDelayDoneRef.current &&
              !isPausedRef.current &&
              !animationRef.current &&
              !repeatIntervalRef.current
            ) {
              startScrolling();
            }
          });

    resizeObserver?.observe(scrollContainer);
    if (scrollContainer.firstElementChild) {
      resizeObserver?.observe(scrollContainer.firstElementChild);
    }

    // Wait 1s on first activation so Markdown content has time to render,
    // otherwise scrollHeight may be too small and the loop stops immediately.
    if (!initialDelayDoneRef.current) {
      initialDelayTimerRef.current = setTimeout(() => {
        initialDelayDoneRef.current = true;
        startScrolling();
      }, 1000);
      return () => {
        resizeObserver?.disconnect();
        if (initialDelayTimerRef.current) {
          clearTimeout(initialDelayTimerRef.current);
        }
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
        }
        clearRepeatCountdown();
      };
    }

    startScrolling();

    return () => {
      resizeObserver?.disconnect();
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      clearRepeatCountdown();
    };
  }, [
    autoScroll,
    scrollSpeed,
    answerContentKey,
    repeatScroll,
    repeatDelay,
    clearRepeatCountdown,
    scrollDriver,
  ]);

  // Reset pause state when autoScroll is toggled on; clear repeat when toggled off
  React.useEffect(() => {
    if (scrollDriver === 'program') return;
    if (autoScroll) {
      setIsPaused(false);
      isPausedRef.current = false;
    } else {
      clearRepeatCountdown();
    }
  }, [autoScroll, clearRepeatCountdown, scrollDriver]);

  React.useEffect(() => {
    return () => {
      clearRepeatCountdown();
    };
  }, [clearRepeatCountdown]);

  // Handle mouse enter/leave for pause on hover
  const handleMouseEnter = () => {
    if (autoScroll && scrollDriver === 'runtime') {
      setIsPaused(true);
    }
  };

  const handleMouseLeave = () => {
    if (autoScroll && scrollDriver === 'runtime') {
      setIsPaused(false);
    }
  };

  return (
    <div
      ref={scrollRef}
      data-testid="teleprompter-scroll"
      data-scroll-driver={scrollDriver}
      className={[
        heightMode === 'adaptive'
          ? 'h-auto min-h-[18rem] max-h-[min(44rem,calc(100vh-10rem))] overflow-y-auto custom-scrollbar minimal bg-transparent'
          : 'h-full overflow-y-auto custom-scrollbar minimal bg-transparent',
        'flex flex-col items-center',
        'px-4 py-6',
        fontClass,
        lineClass,
        className ?? '',
      ].join(' ')}
      style={{
        width: '100%',
        maxWidth: `${width}px`,
        margin: '0 auto',
        overscrollBehavior: 'contain',
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Close button for focus mode - icon button in top-right corner */}
      {showCloseButton && onClose && (
        <button
          type="button"
          onClick={onClose}
          className={[
            'absolute right-3 top-3 z-10',
            'flex items-center justify-center',
            'h-8 w-8 rounded-lg',
            'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]',
            'hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
            'transition',
            'border border-[var(--ui-border)]',
          ].join(' ')}
          aria-label={TELEPROMPTER_PANEL_TEXT.closeAria}
          title={TELEPROMPTER_PANEL_TEXT.closeAria}
        >
          <X className="h-4 w-4" />
        </button>
      )}

      {/* Centered content container */}
      <div className="mx-auto w-full max-w-3xl">
        {/* Summary Section */}
        <div className="mb-6">
          <h2
            className={[
              'mb-3 inline-flex items-center gap-1.5',
              'text-xs font-semibold uppercase tracking-wide',
              UI_SURFACE.textMuted,
            ].join(' ')}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {TELEPROMPTER_PANEL_TEXT.summary}
          </h2>
          <Markdown
            content={summaryText}
            text={{
              ...TELEPROMPTER_MARKDOWN_TEXT,
              placeholder: TELEPROMPTER_PANEL_TEXT.empty.summary,
            }}
            className="select-text"
            compact={true}
            inheritFontSize={true}
            inheritLineHeight={true}
          />
        </div>

        {/* Key Points Section */}
        <div className="mb-6">
          <h3
            className={[
              'mb-3 text-xs font-semibold uppercase tracking-wide',
              UI_SURFACE.textMuted,
            ].join(' ')}
          >
            {TELEPROMPTER_PANEL_TEXT.keyPoints}
          </h3>
          {hasKeyPoints ? (
            <BulletList
              className={UI_SURFACE.textSecondary}
              items={keyPoints}
              renderItem={point => (
                <Markdown
                  content={point}
                  text={{
                    ...TELEPROMPTER_MARKDOWN_TEXT,
                    placeholder: TELEPROMPTER_PANEL_TEXT.empty.keyPoints,
                  }}
                  compact={true}
                  inheritFontSize={true}
                  inheritLineHeight={true}
                />
              )}
            />
          ) : (
            <p className={`select-text ${UI_SURFACE.textMuted}`}>
              {TELEPROMPTER_PANEL_TEXT.empty.keyPoints}
            </p>
          )}
        </div>

        {/* Explanation Section */}
        {hasExplanation ? (
          <div className="mb-6">
            <h3
              className={[
                'mb-3 text-xs font-semibold uppercase tracking-wide',
                UI_SURFACE.textMuted,
              ].join(' ')}
            >
              {TELEPROMPTER_PANEL_TEXT.explanation}
            </h3>
            <Markdown
              content={explanationText}
              text={{
                ...TELEPROMPTER_MARKDOWN_TEXT,
                placeholder: TELEPROMPTER_PANEL_TEXT.empty.keyPoints,
              }}
              className="select-text"
              compact={true}
              inheritFontSize={true}
              inheritLineHeight={true}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
