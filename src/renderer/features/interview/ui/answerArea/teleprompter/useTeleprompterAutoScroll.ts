// useTeleprompterAutoScroll - Hook for managing auto-scroll behavior in teleprompter mode.
import { useEffect, useRef, useState, useCallback } from 'react';
import { createI18nTextProxy } from 'i18n/proxyText';

const TELEPROMPTER_AUTO_SCROLL_TEXT_FALLBACK = {
  status: {
    paused: 'Paused',
    playing: 'Scrolling',
    completed: 'Completed',
  },
} as const;

export const TELEPROMPTER_AUTO_SCROLL_TEXT = createI18nTextProxy(
  'interview',
  'teleprompterAutoScroll',
  TELEPROMPTER_AUTO_SCROLL_TEXT_FALLBACK
);

type UseTeleprompterAutoScrollProps = {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  autoScroll: boolean;
  scrollSpeed: number;
  contentKey?: string;
};

export type UseTeleprompterAutoScrollReturn = {
  isPaused: boolean;
  isAtBottom: boolean;
  handleScroll: () => void;
  handleMouseEnter: () => void;
  handleMouseLeave: () => void;
  pause: () => void;
  resume: () => void;
};

const SCROLL_INTERVAL = 50; // ms between scroll updates
const PAUSE_AFTER_MANUAL_SCROLL = 1500; // ms to pause after manual scroll

/**
 * Calculates the scroll increment based on speed (1-10).
 * Speed 1 = 0.5px per tick, Speed 10 = 3px per tick
 */
function calculateScrollIncrement(speed: number): number {
  // Map 1-10 to 0.5-3 pixels per tick
  const minSpeed = 0.5;
  const maxSpeed = 3;
  return minSpeed + ((speed - 1) / 9) * (maxSpeed - minSpeed);
}

/**
 * Hook for managing auto-scroll behavior in teleprompter mode.
 * Supports pause on hover, pause on manual scroll, and auto-stop at bottom.
 */
export function useTeleprompterAutoScroll({
  scrollRef,
  autoScroll,
  scrollSpeed,
  contentKey,
}: UseTeleprompterAutoScrollProps): UseTeleprompterAutoScrollReturn {
  const [isPaused, setIsPaused] = useState(false);
  const [isAtBottom, setIsAtBottom] = useState(false);
  const isHoveredRef = useRef(false);
  const manualScrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastContentKeyRef = useRef(contentKey);

  // Check if scrolled to bottom
  const checkIsAtBottom = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return false;

    const scrollBottom = element.scrollTop + element.clientHeight;
    // Allow small tolerance for rounding
    return scrollBottom >= element.scrollHeight - 2;
  }, [scrollRef]);

  // Handle scroll event (manual scroll detection)
  const handleScroll = useCallback(() => {
    if (!autoScroll) return;

    // Check if at bottom
    const atBottom = checkIsAtBottom();
    setIsAtBottom(atBottom);

    // Don't treat as manual scroll if we're at the bottom
    if (atBottom) return;

    // Clear existing timeout
    if (manualScrollTimeoutRef.current) {
      clearTimeout(manualScrollTimeoutRef.current);
    }

    // Pause auto-scroll
    if (!isHoveredRef.current) {
      setIsPaused(true);
    }

    // Resume after delay
    manualScrollTimeoutRef.current = setTimeout(() => {
      if (!isHoveredRef.current) {
        setIsPaused(false);
      }
    }, PAUSE_AFTER_MANUAL_SCROLL);
  }, [autoScroll, checkIsAtBottom]);

  // Handle mouse enter
  const handleMouseEnter = useCallback(() => {
    isHoveredRef.current = true;
    if (autoScroll) {
      setIsPaused(true);
    }
  }, [autoScroll]);

  // Handle mouse leave
  const handleMouseLeave = useCallback(() => {
    isHoveredRef.current = false;
    if (autoScroll) {
      setIsPaused(false);
    }
  }, [autoScroll]);

  // Manual pause/resume functions
  const pause = useCallback(() => {
    setIsPaused(true);
  }, []);

  const resume = useCallback(() => {
    setIsPaused(false);
  }, []);

  // Reset when content changes
  useEffect(() => {
    if (contentKey !== lastContentKeyRef.current) {
      lastContentKeyRef.current = contentKey;
      setIsAtBottom(false);
      setIsPaused(false);
      // Reset scroll position to top
      if (scrollRef.current) {
        scrollRef.current.scrollTop = 0;
      }
    }
  }, [contentKey, scrollRef]);

  // Auto-scroll effect
  useEffect(() => {
    if (!autoScroll) {
      setIsPaused(false);
      setIsAtBottom(false);
      return;
    }

    const intervalId = setInterval(() => {
      const element = scrollRef.current;
      if (!element) return;

      // Don't scroll if paused or at bottom
      if (isPaused || isAtBottom) return;

      // Check if we're at bottom before scrolling
      if (checkIsAtBottom()) {
        setIsAtBottom(true);
        return;
      }

      // Perform scroll
      const increment = calculateScrollIncrement(scrollSpeed);
      element.scrollTop += increment;

      // Check again after scroll
      if (checkIsAtBottom()) {
        setIsAtBottom(true);
      }
    }, SCROLL_INTERVAL);

    return () => {
      clearInterval(intervalId);
    };
  }, [autoScroll, isPaused, isAtBottom, scrollSpeed, scrollRef, checkIsAtBottom]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (manualScrollTimeoutRef.current) {
        clearTimeout(manualScrollTimeoutRef.current);
      }
    };
  }, []);

  return {
    isPaused,
    isAtBottom,
    handleScroll,
    handleMouseEnter,
    handleMouseLeave,
    pause,
    resume,
  };
}
