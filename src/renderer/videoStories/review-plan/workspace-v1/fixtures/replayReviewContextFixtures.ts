// E02 方向页真实复盘上下文 fixture：还原「单卡复盘 + 整场复盘」这层完整程序页面，
// 让复习方向建议像真实 App 一样浮现在复盘报告下方，而不是孤立展示一个方向区块。
import { mergeCardReviewReady } from 'renderer/application/domain/replay/review';
import type { SessionReviewMetadata } from 'renderer/application/domain/replay/review';
import type { CardViewModel } from 'renderer/application/types/InterviewApplicationTypes';
import { candidateCardReviewFixtures } from 'renderer/videoStories/interview/journey-v1/candidateCardReviewFixtures';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import { STORY_NOW } from './storyClock';

/** 方向页上方的单卡复盘（问答卡片有内容），复用成熟单卡 ready 输出。 */
export const reviewPlanReplayCardReviewFixture: CardViewModel['review'] =
  mergeCardReviewReady(
    {},
    {
      inputHash: 'e02-review-plan-directions',
      inputCompleteness: 'with_candidate_answer',
      result: candidateCardReviewFixtures.medium.output,
      generatedAt: STORY_NOW,
    }
  ).review;

/** 方向页上方的整场复盘（v2 契约）；复习方向正是从这份报告下方浮现。 */
export const reviewPlanReplaySessionReviewFixture: Partial<SessionReviewMetadata> =
  {
    version: 2,
    status: 'ready',
    generatedAt: STORY_NOW,
    sourceCardCount: 5,
    sourceCardIds: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'],
    unreviewedCardIds: [],
    result: candidateSessionReviewReadyFixture,
  };
