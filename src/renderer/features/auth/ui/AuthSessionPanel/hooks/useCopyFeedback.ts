// Clipboard feedback hook for auth session settings section.
import { useEffect, useRef, useState } from 'react';

import { buildCopySuccessMessage } from '../model/authSessionUiModel';

export const useCopyFeedback = () => {
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const copyNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyNoticeTimerRef.current !== null) {
        window.clearTimeout(copyNoticeTimerRef.current);
      }
    };
  }, []);

  const setCopyFeedback = (label: string): void => {
    setCopyNotice(buildCopySuccessMessage(label));
    if (copyNoticeTimerRef.current !== null) {
      window.clearTimeout(copyNoticeTimerRef.current);
    }
    copyNoticeTimerRef.current = window.setTimeout(() => {
      setCopyNotice(null);
      copyNoticeTimerRef.current = null;
    }, 1600);
  };

  const copyValue = async (
    value: string | null,
    label: string
  ): Promise<void> => {
    if (!value || !navigator?.clipboard?.writeText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopyFeedback(label);
    } catch {
      // Ignore clipboard failures; copy is best-effort in settings details.
    }
  };

  return {
    copyNotice,
    copyValue,
  };
};
