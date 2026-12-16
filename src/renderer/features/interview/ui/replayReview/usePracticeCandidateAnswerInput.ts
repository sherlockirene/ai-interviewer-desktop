// 专注练习回答区的 DOM 输入与临时转写同步。
import * as React from 'react';

import {
  readCandidateAnswerInputText,
  syncCandidateAnswerInput,
} from './candidateAnswerInputDom';

interface UsePracticeCandidateAnswerInputOptions {
  enabled: boolean;
  answerRef: React.MutableRefObject<string>;
  answerRevision: string;
  cardId: string;
  partialTranscript?: string;
  readOnly: boolean;
  onInput: (text: string) => void;
}

export const usePracticeCandidateAnswerInput = ({
  enabled,
  answerRef,
  answerRevision,
  cardId,
  partialTranscript,
  readOnly,
  onInput,
}: UsePracticeCandidateAnswerInputOptions) => {
  const inputRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    if (!enabled) return;
    const input = inputRef.current;
    if (!input) return;
    syncCandidateAnswerInput(
      input,
      answerRef.current,
      partialTranscript,
      readOnly
    );
  }, [answerRevision, cardId, enabled, partialTranscript, readOnly]);

  const handleInput = (event: React.FormEvent<HTMLDivElement>) => {
    onInput(readCandidateAnswerInputText(event.currentTarget));
  };

  return { inputRef, handleInput };
};
