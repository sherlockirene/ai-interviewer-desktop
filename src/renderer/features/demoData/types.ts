import type {
  InterviewCardCreateInput,
  InterviewSessionCreateInput,
} from 'shared/interview-replay/types';

/**
 * Card data for a demo session.
 * `interviewId` is omitted because it's injected during seeding (same as session.id).
 * `createdAt` is replaced with `createdAtOffsetMs` (relative to session.startedAt).
 * `cardId` must be pre-defined (e.g., 'demo-bytedance-fe-001-card-1').
 */
export type DemoCard = Omit<
  InterviewCardCreateInput,
  'interviewId' | 'createdAt'
> & {
  createdAtOffsetMs: number;
};

/**
 * A complete demo session with its cards.
 * The session's `metadata.interviewContext` must contain full ResumeInfo + JobDescriptionInfo.
 */
export type DemoSession = {
  session: InterviewSessionCreateInput;
  cards: DemoCard[];
};

/** 深度示例支持的复盘或评分视角。 */
export type DemoReviewMode = 'candidate' | 'interviewer';

/** 写入会话 metadata.demoData 的内置示例来源信息。 */
export type DemoDataProvenance = {
  /** 生成当前持久化结构的示例数据版本。 */
  version: number;
  /** 内置数据来源；用于与真实用户会话明确区分。 */
  origin: 'builtin';
  /** 当前会话已完整物化的复盘与评分视角。 */
  modes: DemoReviewMode[];
};
