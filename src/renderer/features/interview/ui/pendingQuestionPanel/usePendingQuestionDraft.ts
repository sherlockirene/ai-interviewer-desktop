// Pending question draft and transcript state management.

import type { AiQuestionInput } from 'lib/ai/types';
import * as React from 'react';
import {
  deriveTextareaMetrics,
  deriveTranscriptState,
} from './pendingQuestionDraft.state';
import { applyPendingQuestionDraftAction } from './pendingQuestionDraftActions';

export const STT_ACTIONS = ['overwrite', 'merge', 'ignore', 'undo'] as const;
export type SttAction = (typeof STT_ACTIONS)[number];

type UsePendingQuestionDraftArgs = {
  pendingQuestionText: string;
  partialTranscript: string;
  finalTranscript: string;
  inlinePartial?: boolean;
  onChange?: (text: string) => void;
  onGetAnswer?: (question: string, aiInput?: AiQuestionInput) => void;
  resolveAiInput?: (question: string) => AiQuestionInput | undefined;
  onOverwrite?: (value: string) => void;
  onMerge?: (value: string) => void;
  onClear?: () => void;
  onIgnore?: () => void;
  onUndo?: () => void;
  onResetTranscript?: () => void;
  shouldSkipBlurCommit?: (text: string) => boolean;
};

type UsePendingQuestionDraftResult = {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  sttActionRef: React.RefObject<HTMLButtonElement | null>;
  draftText: string;
  editorText: string;
  provisionalText: string;
  liveTranscript: string;
  activeSttAction: SttAction;
  textareaHeight: number | null;
  isTextareaScrollable: boolean;
  hasTranscript: boolean;
  trimmedDraft: string;
  setActiveSttAction: (action: SttAction) => void;
  setDraftTextValue: (value: string) => void;
  clearDraftAfterSubmit: () => void;
  handleDraftChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  handleDraftBlur: () => void;
  handleGetAnswer: () => void;
  handleClearQuestion: () => void;
  handleApplySttAction: (action: SttAction) => void;
  handleTranscriptKeyDown: React.KeyboardEventHandler<HTMLFieldSetElement>;
};

export const usePendingQuestionDraft = ({
  pendingQuestionText,
  partialTranscript,
  finalTranscript,
  inlinePartial = false,
  onChange,
  onGetAnswer,
  resolveAiInput,
  onOverwrite,
  onMerge,
  onClear,
  onIgnore,
  onUndo,
  onResetTranscript,
  shouldSkipBlurCommit,
}: UsePendingQuestionDraftArgs): UsePendingQuestionDraftResult => {
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const sttActionRef = React.useRef<HTMLButtonElement | null>(null);
  const [draftText, setDraftText] = React.useState(pendingQuestionText);
  const [liveTranscript, setLiveTranscript] = React.useState('');
  const lastPartialRef = React.useRef('');
  const lastFinalRef = React.useRef('');
  const [activeSttAction, setActiveSttAction] =
    React.useState<SttAction>('overwrite');
  const [textareaHeight, setTextareaHeight] = React.useState<number | null>(
    null
  );
  const [isTextareaScrollable, setIsTextareaScrollable] = React.useState(false);

  React.useEffect(() => {
    setDraftText(pendingQuestionText);
  }, [pendingQuestionText]);

  React.useEffect(() => {
    const state = deriveTranscriptState({
      nextPartial: partialTranscript,
      nextFinal: finalTranscript,
      lastPartial: lastPartialRef.current,
      lastFinal: lastFinalRef.current,
    });
    lastPartialRef.current = state.lastPartial;
    lastFinalRef.current = state.lastFinal;
    if (state.kind === 'noop') {
      return;
    }
    if (
      state.kind === 'reset' ||
      state.kind === 'final' ||
      state.kind === 'partial'
    ) {
      setLiveTranscript(state.liveTranscript);
      if (state.kind !== 'reset') {
        setActiveSttAction(state.activeSttAction);
      }
    }
  }, [finalTranscript, partialTranscript]);

  React.useEffect(() => {
    if (!liveTranscript) {
      return;
    }
    sttActionRef.current?.focus();
  }, [liveTranscript]);

  const hasTranscript = Boolean(liveTranscript);
  const trimmedDraft = draftText.trim();
  const inlinePartialText = inlinePartial ? partialTranscript.trim() : '';
  const editorText = draftText;

  React.useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    const metrics = deriveTextareaMetrics(textarea);
    setTextareaHeight(metrics.measured);
    setIsTextareaScrollable(metrics.isScrollable);
    textarea.style.height = `${metrics.measured}px`;
  }, [editorText]);

  const resetTranscript = React.useCallback(() => {
    lastPartialRef.current = '';
    lastFinalRef.current = '';
    setLiveTranscript('');
    if (hasTranscript) {
      onResetTranscript?.();
    }
  }, [onResetTranscript, hasTranscript]);

  const handleDraftChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextValue = event.target.value;
    setDraftText(nextValue);
    if (inlinePartialText) {
      resetTranscript();
    }
  };

  const handleDraftBlur = React.useCallback(() => {
    if (shouldSkipBlurCommit?.(draftText)) {
      return;
    }
    onChange?.(draftText);
  }, [draftText, onChange, shouldSkipBlurCommit]);

  const setDraftTextValue = React.useCallback(
    (value: string) => {
      setDraftText(value);
      onChange?.(value);
    },
    [onChange]
  );

  const clearDraftAfterSubmit = React.useCallback(() => {
    setDraftText('');
  }, []);

  const handleGetAnswer = () => {
    const aiInput = resolveAiInput?.(trimmedDraft);
    if (!trimmedDraft && !aiInput) {
      return;
    }
    if (aiInput) {
      onGetAnswer?.(trimmedDraft, aiInput);
      resetTranscript();
      return;
    }
    onGetAnswer?.(trimmedDraft);
    resetTranscript();
  };

  const handleClearQuestion = () => {
    setDraftText('');
    resetTranscript();
    onClear?.();
  };

  const handleOverwrite = React.useCallback(() => {
    if (!hasTranscript) {
      return;
    }
    setDraftText(liveTranscript);
    onOverwrite?.(liveTranscript);
  }, [hasTranscript, liveTranscript, onOverwrite]);

  const handleMerge = React.useCallback(() => {
    if (!hasTranscript) {
      return;
    }
    const nextValue = draftText
      ? `${draftText}\n${liveTranscript}`
      : liveTranscript;
    setDraftText(nextValue);
    onMerge?.(nextValue);
  }, [draftText, hasTranscript, liveTranscript, onMerge]);

  const handleIgnore = React.useCallback(() => {
    resetTranscript();
    onIgnore?.();
  }, [onIgnore, resetTranscript]);

  const handleUndo = React.useCallback(() => {
    resetTranscript();
    onUndo?.();
  }, [onUndo, resetTranscript]);

  const handleApplySttAction = React.useCallback(
    (action: SttAction) => {
      applyPendingQuestionDraftAction(action, {
        onOverwrite: handleOverwrite,
        onMerge: handleMerge,
        onUndo: handleUndo,
        onIgnore: handleIgnore,
      });
    },
    [handleIgnore, handleMerge, handleOverwrite, handleUndo]
  );

  const handleTranscriptKeyDown: React.KeyboardEventHandler<
    HTMLFieldSetElement
  > = event => {
    if (!hasTranscript) {
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const currentIndex = STT_ACTIONS.indexOf(activeSttAction);
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const nextIndex =
        (currentIndex + direction + STT_ACTIONS.length) % STT_ACTIONS.length;
      setActiveSttAction(STT_ACTIONS[nextIndex]);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      handleApplySttAction(activeSttAction);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setActiveSttAction('ignore');
      handleIgnore();
    }
  };

  return {
    textareaRef,
    sttActionRef,
    draftText,
    editorText,
    provisionalText: inlinePartialText,
    liveTranscript,
    activeSttAction,
    textareaHeight,
    isTextareaScrollable,
    hasTranscript,
    trimmedDraft,
    setActiveSttAction,
    setDraftTextValue,
    clearDraftAfterSubmit,
    handleDraftChange,
    handleDraftBlur,
    handleGetAnswer,
    handleClearQuestion,
    handleApplySttAction,
    handleTranscriptKeyDown,
  };
};
