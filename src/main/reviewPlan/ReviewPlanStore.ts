// 复习计划 SQLite 真相源的主进程访问入口。
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { app } from 'electron';
import type { Logger } from 'lib/logger/Logger';
import type {
  CardMemoryState,
  CardReviewLog,
  CommitPracticeReviewInput,
  CommitReviewPlanVersionInput,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlan,
  ReviewPlanArtifact,
  ReviewPlanEvaluation,
  ReviewPlanExamResult,
  ReviewPlanGenerationJob,
  ReviewPlanGraphCheckpoint,
  ReviewPlanListQuery,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
  ReviewPracticeCard,
  ReviewPracticeSession,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import type { CardQuestionSpeechStorage } from 'shared/tts/cardQuestionSpeech';
import { createCardQuestionSpeechStore } from './cardQuestionSpeechStore';
import { initializeReviewPlanDatabase } from './reviewPlanDbInit';
import { createReviewPlanStoreCatalog } from './reviewPlanStoreCatalog';
import { createReviewPlanStoreWrites } from './reviewPlanStoreWrites';
import { createReviewPracticeSessionStore } from './reviewPracticeSessionStore';

/** ReviewPlanStore 可替换的基础设施依赖。 */
export interface ReviewPlanStoreDependencies {
  /** 测试或组合层提供的 SQLite 连接。 */
  db?: Database.Database;
  /** 生产环境数据库路径解析器。 */
  resolveDbPath?: () => string;
}

/** 复习计划本地存储公开能力。 */
export interface ReviewPlanStore extends CardQuestionSpeechStorage {
  /** 删除题卡语音版本，避免删除证据后重新出现。 */
  deleteCardQuestionSpeech: (cardId: string, assetId: string) => Promise<void>;
  /** 按生成顺序读取题卡的朗读版本。 */
  getCardQuestionSpeechHistory: (
    cardId: string
  ) => Promise<
    import('shared/tts/cardQuestionSpeech').CardQuestionSpeechAsset[]
  >;
  /** 保存可跨关闭恢复的复习方向提案。 */
  saveStudyDirectionProposal: (
    proposal: StudyDirectionProposal
  ) => Promise<StudyDirectionProposal>;
  /** 按标识读取复习方向提案。 */
  getStudyDirectionProposal: (
    proposalId: string
  ) => Promise<StudyDirectionProposal | null>;
  /** 保存复用公共解析链路产生的结构化 AI 产物。 */
  saveArtifact: (artifact: ReviewPlanArtifact) => Promise<ReviewPlanArtifact>;
  /** 按标识读取结构化 AI 产物。 */
  getArtifact: (artifactId: string) => Promise<ReviewPlanArtifact | null>;
  /** 幂等保存或单向推进一个调整补丁。 */
  savePendingPatch: (
    record: ReviewPlanPendingPatchRecord
  ) => Promise<ReviewPlanPendingPatchRecord>;
  /** 按标识读取调整补丁及已校验动作。 */
  getPendingPatch: (
    patchId: string
  ) => Promise<ReviewPlanPendingPatchRecord | null>;
  /** 读取计划最近一次调整补丁。 */
  getLatestPendingPatch: (
    planId: string
  ) => Promise<ReviewPlanPendingPatchRecord | null>;
  /** 按计划版本和输入指纹恢复已经持久化的调整补丁。 */
  getPendingPatchByInputFingerprint: (
    planId: string,
    baseVersionId: string,
    inputFingerprint: string
  ) => Promise<ReviewPlanPendingPatchRecord | null>;
  /** 创建生成态长期计划；相同标识重复调用保持幂等。 */
  createPlan: (plan: ReviewPlan) => Promise<ReviewPlan>;
  /** 按最近更新时间列出全部长期计划。 */
  listPlans: (query?: ReviewPlanListQuery) => Promise<ReviewPlan[]>;
  /** 读取长期计划当前生效版本及其完整从属结构。 */
  getCurrentPlanBundle: (
    planId: string
  ) => Promise<ReviewPlanVersionBundle | null>;
  /** 更新长期计划状态，不隐式修改当前版本。 */
  updatePlanStatus: (
    planId: string,
    status: ReviewPlan['status'],
    updatedAt: number
  ) => Promise<ReviewPlan | null>;
  /** 归档计划并保留全部计划与练习数据。 */
  archivePlan: (
    planId: string,
    updatedAt: number
  ) => Promise<ReviewPlan | null>;
  /** 恢复计划到归档前的生命周期状态。 */
  restorePlan: (
    planId: string,
    updatedAt: number
  ) => Promise<ReviewPlan | null>;
  /** 永久删除计划定义与专属工作流，保留卡片、练习、音频、复盘和记忆。 */
  deletePlan: (planId: string) => Promise<boolean>;
  /** 原子提交并激活一个不可变计划版本。 */
  commitPlanVersion: (
    input: CommitReviewPlanVersionInput
  ) => Promise<ReviewPlanVersionBundle>;
  /** 保存一次草稿或完成态真实练习。 */
  savePracticeAttempt: (attempt: PracticeAttempt) => Promise<PracticeAttempt>;
  /** 以乐观版本锁保存全局卡片记忆状态。 */
  saveCardMemoryState: (
    state: CardMemoryState,
    expectedVersion?: number
  ) => Promise<CardMemoryState>;
  /** 原子保存完成练习、FSRS 状态和状态迁移日志。 */
  commitPracticeReview: (
    input: CommitPracticeReviewInput
  ) => Promise<PracticeAttempt>;
  /** 保存某个本地日期的确定性队列快照。 */
  saveDailyQueueSnapshot: (
    snapshot: DailyQueueSnapshot
  ) => Promise<DailyQueueSnapshot>;
  /** 保存只含游标和业务标识的 Graph checkpoint。 */
  saveGraphCheckpoint: (
    checkpoint: ReviewPlanGraphCheckpoint
  ) => Promise<ReviewPlanGraphCheckpoint>;
  /** 按线程标识恢复最近保存的轻量 Graph 游标。 */
  getGraphCheckpoint: (
    threadId: string
  ) => Promise<ReviewPlanGraphCheckpoint | null>;
  /** 创建或推进可恢复的完整计划生成任务。 */
  saveGenerationJob: (
    job: ReviewPlanGenerationJob
  ) => Promise<ReviewPlanGenerationJob>;
  /** 按标识读取生成任务。 */
  getGenerationJob: (jobId: string) => Promise<ReviewPlanGenerationJob | null>;
  /** 按最近更新时间列出全部生成任务。 */
  listGenerationJobs: () => Promise<ReviewPlanGenerationJob[]>;
  /** 按输入指纹幂等保存一次计划评估。 */
  saveEvaluation: (
    evaluation: ReviewPlanEvaluation
  ) => Promise<ReviewPlanEvaluation>;
  /** 读取计划最近一次已持久化评估。 */
  getLatestEvaluation: (planId: string) => Promise<ReviewPlanEvaluation | null>;
  /** 按全局卡片标识读取复习所需的原子内容。 */
  getPracticeCard: (cardId: string) => Promise<ReviewPracticeCard | null>;
  /** 按新到旧读取一张卡的历次练习。 */
  listPracticeAttempts: (cardId: string) => Promise<PracticeAttempt[]>;
  /** 批量读取卡片的全局记忆状态。 */
  listCardMemoryStates: (cardIds: string[]) => Promise<CardMemoryState[]>;
  /** 批量读取卡片的不可变 FSRS 状态迁移日志。 */
  listCardReviewLogs: (cardIds: string[]) => Promise<CardReviewLog[]>;
  /** 读取指定本地日期的持久化队列快照。 */
  getDailyQueueSnapshot: (
    queueDate: string
  ) => Promise<DailyQueueSnapshot | null>;
  /** 按考试标识幂等保存一次统一结算结果。 */
  saveExamResult: (
    planId: string,
    planVersionId: string,
    result: ReviewPlanExamResult
  ) => Promise<ReviewPlanExamResult>;
  /** 按计划读取考试历史，旧记录缺失展示字段时在映射边界兼容。 */
  listExamResults: (planId: string) => Promise<ReviewPlanExamResult[]>;
  /** 创建或单向推进一轮可恢复的专注复习会话。 */
  savePracticeSession: (
    session: ReviewPracticeSession
  ) => Promise<ReviewPracticeSession>;
  /** 按会话标识恢复专注复习进度。 */
  getPracticeSession: (
    sessionId: string
  ) => Promise<ReviewPracticeSession | null>;
  /** 读取某计划最近一轮尚未完成的专注复习会话。 */
  getActivePracticeSession: (
    planId: string
  ) => Promise<ReviewPracticeSession | null>;
}

/** 创建与回放卡片共享同一个 SQLite 文件的计划存储。 */
export const createReviewPlanStore = (
  /** 日志与可替换数据库依赖。 */ config: {
    logger: Logger;
    deps?: ReviewPlanStoreDependencies;
  }
): ReviewPlanStore => {
  const db =
    config.deps?.db ??
    new Database(
      config.deps?.resolveDbPath?.() ??
        join(app.getPath('userData'), 'interview-replay.sqlite')
    );
  initializeReviewPlanDatabase(db, config.logger);
  return {
    ...createCardQuestionSpeechStore(db),
    ...createReviewPlanStoreWrites(db),
    ...createReviewPlanStoreCatalog(db),
    ...createReviewPracticeSessionStore(db),
  };
};
