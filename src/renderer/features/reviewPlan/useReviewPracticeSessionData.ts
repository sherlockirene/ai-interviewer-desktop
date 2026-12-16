import * as React from 'react';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { PracticeAttemptService } from 'renderer/application/domain/reviewPlan/PracticeAttemptService';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  PracticeAttempt,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import { formatCardNextReviewLabel } from './model/cardGrowthMapper';

interface UseReviewPracticeSessionDataInput {
  facade: ReviewPlanFacade;
  service: PracticeAttemptService;
  cardId: string;
  planId: string;
  planVersionId?: string;
  practiceMode: 'scheduled' | 'reinforcement' | 'consolidation' | 'exam';
  interactionMode: 'practice' | 'detail';
  onAttemptChange?: (attempt: PracticeAttempt) => void;
}

export interface ReviewPracticeSessionData {
  card: ReviewPracticeCard | null | undefined;
  setCard: React.Dispatch<
    React.SetStateAction<ReviewPracticeCard | null | undefined>
  >;
  attempts: PracticeAttempt[];
  currentAttempt: PracticeAttempt | undefined;
  setCurrentAttempt: React.Dispatch<
    React.SetStateAction<PracticeAttempt | undefined>
  >;
  currentAttemptRef: React.MutableRefObject<PracticeAttempt | undefined>;
  revealed: boolean;
  setRevealed: React.Dispatch<React.SetStateAction<boolean>>;
  generateAiReview: boolean;
  setGenerateAiReview: React.Dispatch<React.SetStateAction<boolean>>;
  answerTextForAvailability: string;
  setAnswerTextForAvailability: React.Dispatch<React.SetStateAction<string>>;
  selectedAttemptId: string;
  setSelectedAttemptId: React.Dispatch<React.SetStateAction<string>>;
  selectedRating: NonNullable<PracticeAttempt['selfRating']> | null;
  setSelectedRating: React.Dispatch<
    React.SetStateAction<NonNullable<PracticeAttempt['selfRating']> | null>
  >;
  reviewsByAttemptId: Record<string, CardReviewMetadata>;
  setReviewsByAttemptId: React.Dispatch<
    React.SetStateAction<Record<string, CardReviewMetadata>>
  >;
  nextReviewLabel: string | undefined;
  nextReviewAtTimestamp: number | undefined;
}

/** 加载单卡事实，并集中管理切换题目时必须重置的会话状态。 */
export const useReviewPracticeSessionData = ({
  facade,
  service,
  cardId,
  planId,
  planVersionId,
  practiceMode,
  interactionMode,
  onAttemptChange,
}: UseReviewPracticeSessionDataInput): ReviewPracticeSessionData => {
  const [card, setCard] = React.useState<ReviewPracticeCard | null>();
  const [attempts, setAttempts] = React.useState<PracticeAttempt[]>([]);
  const [currentAttempt, setCurrentAttempt] = React.useState<PracticeAttempt>();
  const [revealed, setRevealed] = React.useState(false);
  const [generateAiReview, setGenerateAiReview] = React.useState(true);
  const [answerTextForAvailability, setAnswerTextForAvailability] =
    React.useState('');
  const [selectedAttemptId, setSelectedAttemptId] = React.useState('');
  const [selectedRating, setSelectedRating] = React.useState<NonNullable<
    PracticeAttempt['selfRating']
  > | null>(null);
  const [reviewsByAttemptId, setReviewsByAttemptId] = React.useState<
    Record<string, CardReviewMetadata>
  >({});
  const [nextReviewLabel, setNextReviewLabel] = React.useState<string>();
  const [nextReviewAtTimestamp, setNextReviewAtTimestamp] =
    React.useState<number>();
  const currentAttemptRef = React.useRef<PracticeAttempt | undefined>(
    undefined
  );

  const onAttemptChangeRef = React.useRef(onAttemptChange);
  onAttemptChangeRef.current = onAttemptChange;

  React.useEffect(() => {
    currentAttemptRef.current = currentAttempt;
  }, [currentAttempt]);

  React.useEffect(() => {
    let active = true;
    // 同一容器推进下一张卡时，所有题目级交互状态必须从未揭晓重新开始。
    setCard(undefined);
    setAttempts([]);
    setCurrentAttempt(undefined);
    currentAttemptRef.current = undefined;
    setRevealed(interactionMode === 'detail');
    setGenerateAiReview(true);
    setAnswerTextForAvailability('');
    setSelectedAttemptId('');
    setSelectedRating(null);
    setReviewsByAttemptId({});
    setNextReviewLabel(undefined);
    setNextReviewAtTimestamp(undefined);
    void Promise.all([
      facade.getPracticeCard(cardId),
      facade.listPracticeAttempts(cardId),
      facade.listCardMemoryStates([cardId]),
    ]).then(async ([nextCard, nextAttempts, memoryStates]) => {
      if (!active) return;
      setCard(nextCard);
      setAttempts(nextAttempts);
      const memory = memoryStates.find(item => item.cardId === cardId);
      setNextReviewLabel(
        memory ? formatCardNextReviewLabel(memory.dueAt) : undefined
      );
      setNextReviewAtTimestamp(memory?.dueAt);
      if (!nextCard) return;
      const latestAttempt = [...nextAttempts].sort(
        (left, right) => right.startedAt - left.startedAt
      )[0];
      const current =
        interactionMode === 'detail'
          ? (latestAttempt ?? {
              id: `preview:${nextCard.cardId}`,
              cardId: nextCard.cardId,
              planId,
              practiceMode,
              planVersionId,
              answerText: '',
              audioBindings: [],
              cardSnapshot: {
                cardId: nextCard.cardId,
                contentVersion: nextCard.contentVersion,
                questionText: nextCard.questionText,
                summary: nextCard.summary,
                keyPoints: nextCard.keyPoints,
                explanation: nextCard.explanation,
                capturedAt: Date.now(),
              },
              status: 'abandoned' as const,
              startedAt: Date.now(),
            })
          : await service.openDraft({
              card: nextCard,
              planId,
              planVersionId,
              practiceMode,
            });
      const reviewEntries = await Promise.all(
        nextAttempts.flatMap(attempt =>
          attempt.aiReviewArtifactId
            ? [
                facade
                  .getArtifact(attempt.aiReviewArtifactId)
                  .then(artifact => [attempt.id, artifact?.payload] as const),
              ]
            : []
        )
      );
      if (!active) return;
      setCurrentAttempt(current);
      onAttemptChangeRef.current?.(current);
      setAnswerTextForAvailability(current.answerText ?? '');
      setSelectedAttemptId(current.id);
      setReviewsByAttemptId(
        Object.fromEntries(
          reviewEntries.filter(
            (entry): entry is readonly [string, CardReviewMetadata] =>
              typeof entry[1] === 'object' && entry[1] !== null
          )
        )
      );
    });
    return () => {
      active = false;
    };
  }, [
    cardId,
    facade,
    interactionMode,
    planId,
    planVersionId,
    practiceMode,
    service,
  ]);

  return {
    card,
    setCard,
    attempts,
    currentAttempt,
    setCurrentAttempt,
    currentAttemptRef,
    revealed,
    setRevealed,
    generateAiReview,
    setGenerateAiReview,
    answerTextForAvailability,
    setAnswerTextForAvailability,
    selectedAttemptId,
    setSelectedAttemptId,
    selectedRating,
    setSelectedRating,
    reviewsByAttemptId,
    setReviewsByAttemptId,
    nextReviewLabel,
    nextReviewAtTimestamp,
  };
};
