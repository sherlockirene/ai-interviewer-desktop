// Custom hook for line-by-line typewriter effect.
// Each line is displayed character by character, and once a line is complete, it becomes stable.
// New lines are appended below, pushing previous lines up without affecting their stability.
import { useEffect, useState, useRef, useCallback } from 'react';

type UseLineTypewriterOptions = {
  speed?: number; // ms per character
  maxVisibleLines?: number; // max lines to display (show last N lines)
};

const DEFAULT_SPEED = 30; // 30ms per character
const DEFAULT_MAX_VISIBLE_LINES = 10; // Show last 10 lines

/**
 * Hook that displays text line by line with typewriter effect.
 * Each line is typed out character by character, then becomes stable.
 * New lines push previous lines up without re-animating them.
 * Uses cumulative approach - completed lines are never re-computed.
 */
export const useLineTypewriter = (
  fullText: string,
  options: UseLineTypewriterOptions = {}
): {
  lines: string[];
  isComplete: boolean;
} => {
  const {
    speed = DEFAULT_SPEED,
    maxVisibleLines = DEFAULT_MAX_VISIBLE_LINES,
  } = options;

  // Use refs to track state that shouldn't trigger re-renders but needs to persist
  const completedLinesRef = useRef<string[]>([]);
  const prevIncomingLinesRef = useRef<string[]>([]);
  const fullTextRef = useRef('');

  // Current line being typed (index in incomingLines)
  const [currentLineIndex, setCurrentLineIndex] = useState(0);
  // How many characters of current line are displayed
  const [currentLineDisplayedLength, setCurrentLineDisplayedLength] = useState(0);
  // Render counter for forcing updates
  const [renderVersion, setRenderVersion] = useState(0);

  // Parse incoming text into lines - memoized to avoid recreation
  const incomingLines = useCallback(() => {
    if (!fullText) return [];
    return fullText.split('\n').filter(line => line.trim().length > 0);
  }, [fullText]);

  // Detect if this is a completely new content (not just extending)
  const isNewContent = useCallback((currLines: string[]) => {
    const prev = prevIncomingLinesRef.current;
    // If we had content and now we have significantly different content
    if (prev.length > 0 && currLines.length > 0) {
      // Check if first line changed completely (new content)
      if (prev[0] && currLines[0] && !currLines[0].startsWith(prev[0].slice(0, 20))) {
        return true;
      }
    }
    return false;
  }, []);

  // Initialize or reset on significant content changes
  useEffect(() => {
    const currLines = incomingLines();

    // Reset when text is empty
    if (currLines.length === 0) {
      if (prevIncomingLinesRef.current.length > 0) {
        completedLinesRef.current = [];
        setCurrentLineIndex(0);
        setCurrentLineDisplayedLength(0);
        prevIncomingLinesRef.current = [];
        setRenderVersion(v => v + 1);
      }
      fullTextRef.current = fullText;
      return;
    }

    // Check for new content that should reset everything
    if (isNewContent(currLines)) {
      completedLinesRef.current = [];
      setCurrentLineIndex(0);
      setCurrentLineDisplayedLength(0);
      prevIncomingLinesRef.current = [...currLines];
      setRenderVersion(v => v + 1);
      fullTextRef.current = fullText;
      return;
    }

    // Normal case: extending existing content
    const prevCount = prevIncomingLinesRef.current.length;
    const currCount = currLines.length;

    if (currCount > prevCount) {
      // New lines added - complete the previous current line and move on
      if (currentLineIndex < prevCount && prevCount > 0) {
        // Add all newly completed lines (avoid duplicates)
        const newCompletedLines = currLines.slice(prevCount - 1, currCount - 1)
          .filter(line => !completedLinesRef.current.includes(line));
        if (newCompletedLines.length > 0) {
          completedLinesRef.current = [
            ...completedLinesRef.current.slice(-maxVisibleLines + newCompletedLines.length),
            ...newCompletedLines,
          ];
        }
      }
      setCurrentLineIndex(currCount - 1);
      setCurrentLineDisplayedLength(0);
      setRenderVersion(v => v + 1);
    } else if (currCount > 0 && currentLineIndex >= currCount) {
      // Content became shorter, clamp to valid range
      setCurrentLineIndex(Math.max(0, currCount - 1));
      setCurrentLineDisplayedLength(
        Math.min(currentLineDisplayedLength, currLines[Math.max(0, currCount - 1)].length)
      );
    }

    prevIncomingLinesRef.current = [...currLines];
    fullTextRef.current = fullText;
  }, [fullText, incomingLines, isNewContent, maxVisibleLines]);

  // Typewriter animation
  useEffect(() => {
    const currLines = incomingLines();
    if (currLines.length === 0 || currentLineIndex >= currLines.length) {
      return;
    }

    const currentLine = currLines[currentLineIndex] ?? '';
    const targetLength = currentLine.length;

    if (currentLineDisplayedLength >= targetLength) {
      // Line is complete
      if (currentLineIndex < currLines.length - 1) {
        // Move to next line (avoid duplicates)
        if (!completedLinesRef.current.includes(currentLine)) {
          completedLinesRef.current = [
            ...completedLinesRef.current.slice(-maxVisibleLines + 1),
            currentLine,
          ];
        }
        setCurrentLineIndex(prev => prev + 1);
        setCurrentLineDisplayedLength(0);
        setRenderVersion(v => v + 1);
      }
      return;
    }

    const timerId = setInterval(() => {
      setCurrentLineDisplayedLength(prev => {
        const next = prev + 2;
        return next >= targetLength ? targetLength : next;
      });
    }, speed);

    return () => clearInterval(timerId);
  }, [currentLineIndex, currentLineDisplayedLength, incomingLines, speed, maxVisibleLines]);

  // Build displayed lines - combine completed lines with current partially-displayed line
  const displayedLines = (() => {
    const result: string[] = [...completedLinesRef.current];

    const currLines = incomingLines();
    if (currentLineIndex < currLines.length) {
      const currentLine = currLines[currentLineIndex] ?? '';
      const displayedText = currentLine.slice(0, currentLineDisplayedLength);
      // Only add if not already in result (avoid duplication)
      if (displayedText && !result.includes(displayedText)) {
        result.push(displayedText);
      }
    }

    // Apply max visible lines
    if (result.length > maxVisibleLines) {
      return result.slice(-maxVisibleLines);
    }
    return result;
  })();

  const currLinesForComplete = incomingLines();
  const isComplete = currentLineIndex >= currLinesForComplete.length - 1 &&
    currentLineDisplayedLength >= (currLinesForComplete[currentLineIndex]?.length ?? 0);

  return {
    lines: displayedLines,
    isComplete,
  };
};