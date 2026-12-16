import * as React from 'react';

import { REPLAY_REVIEW_TEXT } from './replayReviewText';
import { usePracticeCandidateAnswerInput } from './usePracticeCandidateAnswerInput';
import './CandidateAnswerEditor.css';

const CANDIDATE_ANSWER_AUTOSAVE_DELAY_MS = 700;

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export type CandidateAnswerEditorProps = {
  /** 当前卡片 ID；自动保存时原样传回，用于写入对应 card.metadata。 */
  cardId: string;
  /** 候选人实际回答文本；缺失时编辑器显示为空。 */
  value?: string;
  /** 持久化实际回答；可返回 Promise 以反馈保存结果。 */
  onSave: (cardId: string, text: string) => void | Promise<void>;
  /** 每次编辑立即上报内存草稿；不替代防抖持久化。 */
  onDraftChange?: (cardId: string, text: string) => void;
  /** 附着于实际回答文本的可选音频证据。 */
  audioEvidence?: React.ReactNode;
  /** 覆盖默认标题；复习练习使用“你的回答”，普通面试复盘保持原文案。 */
  title?: string;
  /** 覆盖默认说明；复习练习使用面向作答的提示，普通面试复盘保持原文案。 */
  placeholder?: string;
  /** 历史回答只读展示时禁止编辑和自动保存。 */
  readOnly?: boolean;
  /** 尚未确认的实时转写，仅作为回答区内草稿显示。 */
  partialTranscript?: string;
  /** 专注练习使用与普通复盘分离的回答材质和行内转写布局。 */
  layout?: 'standard' | 'practice';
  /** 接受外部在当前草稿末尾追加的已保存语音结果。 */
  acceptExternalAppend?: boolean;
};

export const CandidateAnswerEditor = ({
  cardId,
  value = '',
  onSave,
  onDraftChange,
  audioEvidence,
  title = REPLAY_REVIEW_TEXT.candidateAnswer.title,
  placeholder = REPLAY_REVIEW_TEXT.candidateAnswer.placeholder,
  readOnly = false,
  partialTranscript,
  layout = 'standard',
  acceptExternalAppend = false,
}: CandidateAnswerEditorProps) => {
  const isPracticeLayout = layout === 'practice';
  const [draft, setDraft] = React.useState(value);
  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>('idle');
  const cardIdRef = React.useRef(cardId);
  const draftRef = React.useRef(value);
  const persistedValueRef = React.useRef(value);
  const dirtyRef = React.useRef(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = React.useRef<string | null>(null);
  const onSaveRef = React.useRef(onSave);
  onSaveRef.current = onSave;

  const clearSaveTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const persistPendingDraft = React.useCallback(
    (updateStatus = true) => {
      clearSaveTimer();
      if (!dirtyRef.current) return;

      const savingCardId = cardIdRef.current;
      const savingText = draftRef.current;
      const saveKey = `${savingCardId}\u0000${savingText}`;
      if (pendingSaveRef.current === saveKey) return;

      pendingSaveRef.current = saveKey;
      if (updateStatus) setSaveStatus('saving');

      let result: void | Promise<void>;
      try {
        result = onSaveRef.current(savingCardId, savingText);
      } catch {
        pendingSaveRef.current = null;
        if (updateStatus) setSaveStatus('error');
        return;
      }

      void Promise.resolve(result).then(
        () => {
          if (pendingSaveRef.current === saveKey) {
            pendingSaveRef.current = null;
          }
          if (
            cardIdRef.current === savingCardId &&
            draftRef.current === savingText
          ) {
            persistedValueRef.current = savingText;
            dirtyRef.current = false;
            if (updateStatus) setSaveStatus('saved');
          }
        },
        () => {
          if (pendingSaveRef.current === saveKey) {
            pendingSaveRef.current = null;
          }
          if (
            cardIdRef.current === savingCardId &&
            draftRef.current === savingText
          ) {
            dirtyRef.current = true;
            if (updateStatus) setSaveStatus('error');
          }
        }
      );
    },
    [clearSaveTimer]
  );

  React.useLayoutEffect(() => {
    if (cardIdRef.current !== cardId) {
      persistPendingDraft();
      cardIdRef.current = cardId;
      draftRef.current = value;
      persistedValueRef.current = value;
      dirtyRef.current = false;
      pendingSaveRef.current = null;
      setDraft(value);
      setSaveStatus('idle');
      return;
    }

    if (value === draftRef.current) {
      persistedValueRef.current = value;
      dirtyRef.current = false;
      return;
    }

    if (
      acceptExternalAppend &&
      dirtyRef.current &&
      value.length > draftRef.current.length &&
      value.startsWith(draftRef.current)
    ) {
      clearSaveTimer();
      persistedValueRef.current = value;
      draftRef.current = value;
      dirtyRef.current = false;
      setDraft(value);
      setSaveStatus('saved');
      return;
    }

    if (!dirtyRef.current && pendingSaveRef.current === null) {
      persistedValueRef.current = value;
      draftRef.current = value;
      setDraft(value);
      setSaveStatus('idle');
    }
  }, [
    acceptExternalAppend,
    cardId,
    clearSaveTimer,
    persistPendingDraft,
    value,
  ]);

  React.useEffect(() => {
    const flushBeforePageHide = () => persistPendingDraft(false);
    window.addEventListener('pagehide', flushBeforePageHide);
    window.addEventListener('beforeunload', flushBeforePageHide);
    return () => {
      window.removeEventListener('pagehide', flushBeforePageHide);
      window.removeEventListener('beforeunload', flushBeforePageHide);
      persistPendingDraft(false);
    };
  }, [persistPendingDraft]);

  const handleDraftChange = (text: string) => {
    if (readOnly) return;
    if (!isPracticeLayout) setDraft(text);
    draftRef.current = text;
    onDraftChange?.(cardIdRef.current, text);
    dirtyRef.current = text !== persistedValueRef.current;
    clearSaveTimer();

    if (!dirtyRef.current) {
      setSaveStatus('saved');
      return;
    }

    setSaveStatus('dirty');
    timerRef.current = setTimeout(
      () => persistPendingDraft(),
      CANDIDATE_ANSWER_AUTOSAVE_DELAY_MS
    );
  };

  const practiceInput = usePracticeCandidateAnswerInput({
    enabled: isPracticeLayout,
    answerRef: draftRef,
    answerRevision: draft,
    cardId,
    partialTranscript,
    readOnly,
    onInput: handleDraftChange,
  });

  const statusText =
    saveStatus === 'saving'
      ? REPLAY_REVIEW_TEXT.candidateAnswer.saving
      : saveStatus === 'saved'
        ? REPLAY_REVIEW_TEXT.candidateAnswer.saved
        : saveStatus === 'error'
          ? REPLAY_REVIEW_TEXT.candidateAnswer.saveFailed
          : REPLAY_REVIEW_TEXT.candidateAnswer.autoSave;

  return (
    <section
      className={
        isPracticeLayout
          ? 'practice-answer-editor flex flex-col gap-3'
          : 'flex flex-col gap-2.5'
      }
      data-candidate-answer-editor
      data-candidate-answer-variant={layout}
    >
      {!isPracticeLayout && (
        <div
          className={
            isPracticeLayout
              ? 'practice-answer-editor__heading'
              : 'flex items-center justify-between gap-2'
          }
        >
          <h3 className="text-xs font-semibold text-[var(--ui-text-primary)]">
            {title}
          </h3>
          {!readOnly ? (
            <span
              aria-live="polite"
              className={[
                'text-[length:var(--ui-font-size-11px)]',
                saveStatus === 'error'
                  ? 'text-[var(--ui-status-error)]'
                  : 'text-[var(--ui-text-subtle)]',
              ].join(' ')}
            >
              {statusText}
            </span>
          ) : null}
        </div>
      )}
      {!isPracticeLayout && audioEvidence ? (
        <div
          className={isPracticeLayout ? 'practice-answer-editor__controls' : ''}
          data-candidate-answer-audio-evidence
        >
          {audioEvidence}
        </div>
      ) : null}
      {isPracticeLayout ? (
        <div
          className="practice-answer-editor__surface"
          data-candidate-answer-surface
        >
          {!readOnly && (
            <span aria-live="polite" className="practice-answer-editor__save">
              {statusText}
            </span>
          )}
          <div
            aria-label={title}
            aria-multiline="true"
            aria-readonly={readOnly}
            data-candidate-answer-input="true"
            data-placeholder={placeholder}
            contentEditable={readOnly ? false : 'plaintext-only'}
            tabIndex={0}
            ref={practiceInput.inputRef}
            onInput={practiceInput.handleInput}
            onBlur={() => persistPendingDraft()}
            role="textbox"
            className="practice-answer-editor__input"
            spellCheck={false}
          />
          {audioEvidence && (
            <div
              className="practice-answer-editor__controls"
              data-candidate-answer-audio-evidence
            >
              {audioEvidence}
            </div>
          )}
        </div>
      ) : (
        <textarea
          data-candidate-answer-input="true"
          value={draft}
          readOnly={readOnly}
          onChange={event => handleDraftChange(event.currentTarget.value)}
          onInput={event => handleDraftChange(event.currentTarget.value)}
          onBlur={() => persistPendingDraft()}
          placeholder={placeholder}
          className={[
            'ui-field w-full rounded-lg px-3 py-2 text-sm',
            readOnly ? 'cursor-default text-[var(--ui-text-primary)]' : '',
          ].join(' ')}
        />
      )}
    </section>
  );
};
