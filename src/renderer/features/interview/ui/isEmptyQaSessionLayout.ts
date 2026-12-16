import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import type { ReplayLoadStatus } from 'renderer/application/types/InterviewReplayTypes';

/**
 * 新会话且没有可展示的 QA/复盘内容时，让空态占据可用工作区高度。
 * 搜索无结果、加载/错误状态及已有复盘内容都保留常规布局。
 */
export const isEmptyQaSessionLayout = (input: {
  cards: InterviewViewState['cards'];
  cardQuery?: string;
  cardsStatus?: ReplayLoadStatus;
  hasReviewArtifacts: boolean;
}) => {
  const hasCards =
    (input.cards?.all.length ?? 0) > 0 || (input.cards?.totalCount ?? 0) > 0;

  return (
    !hasCards &&
    !input.cardQuery?.trim() &&
    input.cardsStatus !== 'loading' &&
    input.cardsStatus !== 'error' &&
    !input.hasReviewArtifacts
  );
};
