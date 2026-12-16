// Custom hook for typewriter effect - displays text character by character.
import { useEffect, useState } from 'react';

type UseTypewriterOptions = {
  speed?: number; // ms per character
  maxVisibleLength?: number; // max characters to display (show last N chars)
};

const DEFAULT_SPEED = 10; // 10ms per character (约每秒 100 字符，快速阅读)
const DEFAULT_MAX_VISIBLE_LENGTH = 150; // 约 3-4 行，保持紧凑

/**
 * Hook that displays text with a typewriter effect.
 * @param fullText - The complete text to display
 * @param options - Configuration options
 * @returns The text to display (with typewriter effect applied)
 */
export const useTypewriter = (
  fullText: string,
  options: UseTypewriterOptions = {}
): string => {
  const {
    speed = DEFAULT_SPEED,
    maxVisibleLength = DEFAULT_MAX_VISIBLE_LENGTH,
  } = options;
  const [displayedLength, setDisplayedLength] = useState(0);
  const [targetLength, setTargetLength] = useState(fullText.length);

  // Reset displayed length when fullText changes significantly
  useEffect(() => {
    const newTargetLength = fullText.length;
    // If text becomes shorter or is new content, reset
    if (newTargetLength < displayedLength || newTargetLength > targetLength + 50) {
      setDisplayedLength(Math.min(displayedLength, newTargetLength));
    }
    setTargetLength(newTargetLength);
  }, [fullText, displayedLength, targetLength]);

  // Typewriter animation
  useEffect(() => {
    if (displayedLength >= targetLength || targetLength === 0) {
      return;
    }

    const timer = setInterval(() => {
      setDisplayedLength(prev => {
        const next = prev + 3; // Show 3 chars per tick for smoother effect
        return next >= targetLength ? targetLength : next;
      });
    }, speed);

    return () => clearInterval(timer);
  }, [displayedLength, targetLength, speed]);

  // Apply max visible length and ellipsis
  const displayedText = fullText.slice(0, displayedLength);
  if (displayedText.length > maxVisibleLength) {
    return `...${displayedText.slice(-maxVisibleLength)}`;
  }
  return displayedText;
};
