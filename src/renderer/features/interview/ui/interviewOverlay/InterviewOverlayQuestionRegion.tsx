// 独立的问题区边界：QA 流式答案变化时不重新执行问题和卡片操作区。
import { memo, useCallback, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';
import { QuestionArea } from '../QuestionArea';
import type { InterviewSurfaceVariant } from '../interviewSurface';
import { CardActionsMenu } from './CardActionsMenu';
import type { ReplayCardCopyAnswer } from './cardActions';

export type InterviewOverlayQuestionRegionProps = {
  /** 中文：当前卡片的问题文本。 */
  finalizedQuestion: string;
  /** 中文：用户编辑问题时提交的新文本。 */
  onQuestionChange: (value: string) => void;
  /** 中文：请求生成当前问题答案的动作入口。 */
  onGenerateAnswer: (question: string) => void;
  /** 中文：取消当前答案生成请求的动作入口。 */
  onStopAnswer: () => void;
  /** 中文：当前卡片是否处于请求中；请求开始和结束时允许问题区更新。 */
  isAwaiting: boolean;
  /** 中文：当前答案区的展示模式，由外层页面统一传入。 */
  viewMode: 'standard' | 'teleprompter' | 'focus';
  /** 中文：当前卡片 ID；为空时不显示卡片操作菜单。 */
  cardId?: string;
  /** 中文：卡片操作菜单使用的问题文本快照。 */
  cardQuestionText?: string;
  /** 中文：用于复制卡片的已保存答案，不读取高频流式增量。 */
  answerForActions?: ReplayCardCopyAnswer | null;
  /** 中文：当前卡片复盘或评分状态。 */
  reviewStatus?: 'idle' | 'generating' | 'ready' | 'stale' | 'error';
  /** 中文：卡片菜单触发普通复盘还是面试官评分。 */
  reviewActionKind: 'review' | 'assessment';
  /** 中文：向业务层发送卡片复盘、删除等用户意图。 */
  onUserAction: (action: InterviewUserAction) => void;
  /** 中文：请求主屏显示删除确认框。 */
  onRequestCardDelete?: (input: {
    cardId: string;
    questionText: string;
  }) => void;
  /** 中文：问题上方的可选音频证据内容。 */
  audioEvidence?: ReactNode;
  /** 中文：问题区所属的视觉表面；QA 卡片内不创建嵌套卡片。 */
  surfaceVariant?: InterviewSurfaceVariant;
};

const InterviewOverlayQuestionRegionComponent = ({
  finalizedQuestion,
  onQuestionChange,
  onGenerateAnswer,
  onStopAnswer,
  isAwaiting,
  viewMode,
  cardId,
  cardQuestionText,
  answerForActions,
  reviewStatus = 'idle',
  reviewActionKind,
  onUserAction,
  onRequestCardDelete,
  audioEvidence,
  surfaceVariant = 'default',
}: InterviewOverlayQuestionRegionProps) => {
  const handleGenerateReview = useCallback(
    (cardId: string, options?: { force: boolean }) => {
      onUserAction({
        type: 'GENERATE_CARD_REVIEW',
        cardId,
        force: options?.force,
      });
    },
    [onUserAction]
  );

  const handleDeleteCard = useCallback(
    (cardId: string) => {
      onUserAction({ type: 'DELETE_CARD', cardId });
    },
    [onUserAction]
  );

  const cardActions = useMemo(() => {
    if (!cardId) {
      return undefined;
    }
    return (
      <CardActionsMenu
        cardId={cardId}
        questionText={cardQuestionText ?? finalizedQuestion}
        answer={answerForActions}
        reviewStatus={reviewStatus}
        reviewActionKind={reviewActionKind}
        onGenerateReview={handleGenerateReview}
        onDeleteCard={handleDeleteCard}
        onRequestDelete={onRequestCardDelete}
      />
    );
  }, [
    answerForActions,
    cardId,
    cardQuestionText,
    handleDeleteCard,
    handleGenerateReview,
    onRequestCardDelete,
    reviewActionKind,
    reviewStatus,
    finalizedQuestion,
  ]);

  return (
    <QuestionArea
      finalizedQuestion={finalizedQuestion}
      onQuestionChange={onQuestionChange}
      onGenerateAnswer={onGenerateAnswer}
      onStopAnswer={onStopAnswer}
      isAwaiting={isAwaiting}
      audioEvidence={audioEvidence}
      viewMode={viewMode}
      cardActions={cardActions}
      surfaceVariant={surfaceVariant}
    />
  );
};

/**
 * 中文：请求中忽略菜单答案快照变化；请求结束或卡片切换时仍比较答案，
 * 保证复制菜单最终能看到最新持久化结果。
 */
const areQuestionRegionPropsEqual = (
  previous: InterviewOverlayQuestionRegionProps,
  next: InterviewOverlayQuestionRegionProps
): boolean => {
  if (
    previous.finalizedQuestion !== next.finalizedQuestion ||
    previous.cardId !== next.cardId ||
    previous.cardQuestionText !== next.cardQuestionText ||
    previous.onQuestionChange !== next.onQuestionChange ||
    previous.onGenerateAnswer !== next.onGenerateAnswer ||
    previous.onStopAnswer !== next.onStopAnswer ||
    previous.isAwaiting !== next.isAwaiting ||
    previous.viewMode !== next.viewMode ||
    previous.surfaceVariant !== next.surfaceVariant ||
    previous.reviewStatus !== next.reviewStatus ||
    previous.reviewActionKind !== next.reviewActionKind ||
    previous.onUserAction !== next.onUserAction ||
    previous.onRequestCardDelete !== next.onRequestCardDelete ||
    previous.audioEvidence !== next.audioEvidence
  ) {
    return false;
  }

  return next.isAwaiting
    ? true
    : previous.answerForActions === next.answerForActions;
};

export const InterviewOverlayQuestionRegion = memo(
  InterviewOverlayQuestionRegionComponent,
  areQuestionRegionPropsEqual
);
