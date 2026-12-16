import * as React from 'react';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { PracticeAttemptService } from 'renderer/application/domain/reviewPlan/PracticeAttemptService';
import { isCancelledError } from 'renderer/application/flows/ai/aiRequestErrors';
import type {
  PracticeAttempt,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import type { UsePracticeSpeechSessionResult } from './hooks/usePracticeSpeechSession';

const generatingReview = (): CardReviewMetadata => ({
  version: 2,
  status: 'generating',
  inputCompleteness: 'with_candidate_answer',
  inputHash: '',
  intent: '',
  expectedCapabilities: [],
  reviewFocus: '',
});

export interface UseReviewPracticeSessionReviewActionsInput {
  service: PracticeAttemptService;
  cardId: string;
  card?: ReviewPracticeCard | null;
  attempts: PracticeAttempt[];
  currentAttempt?: PracticeAttempt;
  currentAttemptRef: React.MutableRefObject<PracticeAttempt | undefined>;
  setCurrentAttempt: React.Dispatch<
    React.SetStateAction<PracticeAttempt | undefined>
  >;
  reviewsByAttemptId: Record<string, CardReviewMetadata>;
  setReviewsByAttemptId: React.Dispatch<
    React.SetStateAction<Record<string, CardReviewMetadata>>
  >;
  setGenerateAiReview: React.Dispatch<React.SetStateAction<boolean>>;
  setRevealed: React.Dispatch<React.SetStateAction<boolean>>;
  practiceSpeech: Pick<UsePracticeSpeechSessionResult, 'stopForReveal'>;
}

/** 题内 AI 复盘请求的生成、取消和揭晓后触发逻辑。 */
export const useReviewPracticeSessionReviewActions = ({
  service,
  cardId,
  card,
  attempts,
  currentAttempt,
  currentAttemptRef,
  setCurrentAttempt,
  reviewsByAttemptId,
  setReviewsByAttemptId,
  setGenerateAiReview,
  setRevealed,
  practiceSpeech,
}: UseReviewPracticeSessionReviewActionsInput) => {
  const reviewBeforeGenerationRef = React.useRef<
    Record<string, CardReviewMetadata | undefined>
  >({});
  const revealInFlight = React.useRef(false);
  const [isRevealing, setIsRevealing] = React.useState(false);
  const [revealFailed, setRevealFailed] = React.useState(false);

  const markGenerating = (attemptId: string) => {
    reviewBeforeGenerationRef.current[attemptId] =
      reviewsByAttemptId[attemptId];
    setReviewsByAttemptId(value => ({
      ...value,
      [attemptId]: generatingReview(),
    }));
  };

  const onRetryAttemptReview = async (attemptId: string) => {
    if (!card) return;
    const attempt =
      attemptId === currentAttempt?.id
        ? (currentAttemptRef.current ?? currentAttempt)
        : attempts.find(item => item.id === attemptId);
    if (!attempt?.answerText?.trim()) return;
    markGenerating(attemptId);
    try {
      const result = await service.generateReview({ attempt, card });
      delete reviewBeforeGenerationRef.current[attemptId];
      if (attemptId === currentAttempt?.id) {
        currentAttemptRef.current = result.attempt;
        setCurrentAttempt(result.attempt);
      }
      setReviewsByAttemptId(value => ({
        ...value,
        [attemptId]: result.review,
      }));
    } catch (error) {
      if (isCancelledError(error)) return;
      throw error;
    }
  };

  const onCancelAttemptReview = (attemptId: string) => {
    service.cancelReview(cardId);
    setReviewsByAttemptId(value => {
      const next = { ...value };
      const previous = reviewBeforeGenerationRef.current[attemptId];
      if (previous) next[attemptId] = previous;
      else delete next[attemptId];
      delete reviewBeforeGenerationRef.current[attemptId];
      return next;
    });
  };

  const onRevealReference = async (options: {
    generateAiReview: boolean;
  }) => {
    if (!card || !currentAttempt || revealInFlight.current) return;
    revealInFlight.current = true;
    setIsRevealing(true);
    setRevealFailed(false);
    setGenerateAiReview(options.generateAiReview);
    let savedAttempt: PracticeAttempt;
    try {
      await practiceSpeech.stopForReveal();
      const latestAttempt = currentAttemptRef.current ?? currentAttempt;
      savedAttempt = await service.saveAnswer(latestAttempt, latestAttempt.answerText ?? '');
    } catch {
      setRevealFailed(true);
      return;
    } finally {
      revealInFlight.current = false;
      setIsRevealing(false);
    }
    currentAttemptRef.current = savedAttempt;
    setCurrentAttempt(savedAttempt);
    setRevealed(true);
    if (!options.generateAiReview || !savedAttempt.answerText?.trim()) return;
    markGenerating(savedAttempt.id);
    // 先让揭晓态与入池基线完成一次渲染，再启动可能较慢的 AI 请求。
    await new Promise<void>(resolve => window.setTimeout(resolve, 0));
    try {
      const result = await service.generateReview({
        attempt: savedAttempt,
        card,
      });
      delete reviewBeforeGenerationRef.current[savedAttempt.id];
      currentAttemptRef.current = result.attempt;
      setCurrentAttempt(result.attempt);
      setReviewsByAttemptId(value => ({
        ...value,
        [savedAttempt.id]: result.review,
      }));
    } catch (error) {
      if (isCancelledError(error)) return;
      throw error;
    }
  };

  return {
    isRevealing,
    revealFailed,
    onCancelAttemptReview,
    onRevealReference,
    onRetryAttemptReview,
  };
};
