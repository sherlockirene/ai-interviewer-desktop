// 复习练习、音频引用、FSRS 状态和今日队列契约。

import type { SttProviderId } from '../stt/types';

/** 复习业务按全局 cardId 读取的原子卡片内容。 */
export interface ReviewPracticeCard {
  /** 真实原子卡片标识。 */
  cardId: string;
  /** 可选的来源面试会话；来源被删除后为空。 */
  sourceSessionId?: string;
  /** 当前问题正文。 */
  questionText: string;
  /** 当前参考答案摘要。 */
  summary?: string;
  /** 当前参考答案要点。 */
  keyPoints?: string[];
  /** 当前参考答案解释。 */
  explanation?: string;
  /** 卡片生产元数据，包含问题音频绑定等既有信息。 */
  metadata: Record<string, unknown>;
  /** 卡片内容版本，用于冻结历次练习快照。 */
  contentVersion: number;
}

/** 复习卡内容快照，保证历史练习对应当时的参考答案。 */
export interface PracticeCardSnapshot {
  /** 被快照的真实卡片标识。 */
  cardId: string;
  /** 本次练习使用的卡片内容版本。 */
  contentVersion: number;
  /** 本次练习看到的问题文本。 */
  questionText: string;
  /** 本次练习使用的参考答案摘要。 */
  summary?: string;
  /** 本次练习使用的参考答案要点。 */
  keyPoints?: string[];
  /** 本次练习使用的参考答案解释。 */
  explanation?: string;
  /** 快照写入时间。 */
  capturedAt: number;
}

/** PracticeAttempt 持有的可播放音频引用。 */
export interface PracticeAudioBinding {
  /** 音频片段唯一标识。 */
  segmentId: string;
  /** 底层音频文件引用，不包含原始音频正文。 */
  storageRef: string;
  /** 原始音频时长，单位秒。 */
  durationSec: number;
  /** 音频中有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
  /** 音频捕获完成时间。 */
  capturedAt: number;
  /** 音频绑定到本次练习的时间。 */
  boundAt: number;
  /** 本次音频冻结使用的 STT provider。 */
  providerId: SttProviderId;
  /** 文件转写成功后的片段文字。 */
  transcriptionText?: string;
  /** 当前转写文字最近一次写入实际回答的时间；缺失表示尚未写入。 */
  transcriptionAppliedAt?: number;
  /** 文件转写失败时的稳定产品错误码。 */
  transcriptionErrorCode?: string;
}

/** 一张卡的单次真实练习记录。 */
export interface PracticeAttempt {
  /** 本次练习唯一标识，也是重复保存幂等键。 */
  id: string;
  /** 被练习的原子卡片。 */
  cardId: string;
  /** 本次练习来源计划；自由练习可为空。 */
  planId?: string;
  /** 正式排期、阶段补强、巩固练习或不推进 FSRS 的模拟考试；旧记录默认正式练习。 */
  practiceMode?:
    | 'scheduled'
    | 'reinforcement'
    | 'consolidation'
    | 'exam';
  /** 开始练习时使用的不可变计划版本。 */
  planVersionId?: string;
  /** 本次用户实际回答文字。 */
  answerText?: string;
  /** 附着于本次实际回答的音频片段。 */
  audioBindings: PracticeAudioBinding[];
  /** 用户揭晓参考答案后确认的最终自评。 */
  selfRating?: 'again' | 'hard' | 'good' | 'easy';
  /** 可选 AI 单卡复盘的持久化产物标识。 */
  aiReviewArtifactId?: string;
  /** 本次练习实际使用的卡片内容快照。 */
  cardSnapshot: PracticeCardSnapshot;
  /** 本次练习草稿、完成或放弃状态。 */
  status: 'draft' | 'completed' | 'abandoned';
  /** 本次练习开始时间。 */
  startedAt: number;
  /** 本次练习完成时间。 */
  completedAt?: number;
}

/** 可无损映射 ts-fsrs Card 的持久化记忆状态。 */
export interface CardMemoryState {
  /** 关联的真实卡片标识。 */
  cardId: string;
  /** FSRS 卡片状态。 */
  state: 'new' | 'learning' | 'review' | 'relearning';
  /** 当前算法计算的下次到期时间。 */
  dueAt: number;
  /** 当前记忆稳定度。 */
  stability: number;
  /** 当前卡片难度。 */
  difficulty: number;
  /** 距离上次有效复习经过的天数。 */
  elapsedDays: number;
  /** 上次调度得到的复习间隔天数。 */
  scheduledDays: number;
  /** 当前短期学习或重新学习步骤索引。 */
  learningSteps: number;
  /** 当前卡片累计有效复习次数。 */
  repetitions: number;
  /** 当前卡片累计遗忘次数。 */
  lapses: number;
  /** 最近一次有效复习时间。 */
  lastReviewedAt?: number;
  /** 当前状态使用的调度算法版本。 */
  schedulerVersion: string;
  /** 防止并发覆盖的状态版本。 */
  version: number;
}

/** 一次不可变的 FSRS 状态变更日志。 */
export interface CardReviewLog {
  /** 复习日志唯一标识。 */
  id: string;
  /** 被更新的真实卡片。 */
  cardId: string;
  /** 产生该日志的完成态练习。 */
  attemptId: string;
  /** 用户最终确认并映射给 FSRS 的评价。 */
  rating: 'again' | 'hard' | 'good' | 'easy';
  /** 本次状态迁移发生时间。 */
  reviewedAt: number;
  /** 状态迁移前的记忆状态版本。 */
  stateBefore: CardMemoryState;
  /** 状态迁移后的记忆状态版本。 */
  stateAfter: CardMemoryState;
  /** 生成本次状态迁移的算法版本。 */
  schedulerVersion: string;
}

/** 完成一次复习时需要在同一事务写入的完整事实。 */
export interface CommitPracticeReviewInput {
  /** 已冻结回答、自评和完成时间的练习记录。 */
  attempt: PracticeAttempt;
  /** FSRS 根据本次自评计算出的新记忆状态。 */
  memoryState: CardMemoryState;
  /** 记录状态前后变化的不可变复习日志。 */
  reviewLog: CardReviewLog;
  /** 调度前读取到的记忆状态版本；首次复习为 0。 */
  expectedMemoryVersion: number;
}

/** 卡片进入今日队列的可解释原因。 */
export type DailyQueueReasonCode =
  | 'overdue'
  | 'due'
  | 'near_due'
  /** 超出当天范围的正式复习排期。 */
  | 'scheduled'
  /** 模拟考试中未通过，已确认需要回到重点强化。 */
  | 'exam_failed'
  | 'stage_priority'
  | 'new_card';

/** 队列卡片在程序建议日程中的位置；建议只影响提示，不限制提前复习。 */
export interface DailyQueueRecommendation {
  /** 当前卡片是否建议今天完成，或仅可提前完成。 */
  kind: 'today' | 'ahead';
  /** 从计划首日开始计数的建议日序号。 */
  dayIndex: number;
}

/** 某天队列中的单张去重卡片。 */
export interface DailyQueueItem {
  /** 队列项唯一标识。 */
  id: string;
  /** 队列所属本地日期，格式为 YYYY-MM-DD。 */
  queueDate: string;
  /** 当前队列项引用的真实卡片。 */
  cardId: string;
  /** 促使该卡片入队的激活计划。 */
  planIds: string[];
  /** 当前卡片在相关计划版本中对应的阶段标识。 */
  stageIds: string[];
  /** 卡片入队和排序的稳定原因码。 */
  reasonCodes: DailyQueueReasonCode[];
  /** 当前即可练习，或仅用于解释今天稍后的排期。 */
  availability: 'ready' | 'later';
  /** 已有记忆卡的精确可练时间；新卡可为空。 */
  availableAt?: number;
  /** 当日队列中的稳定排序值。 */
  rank: number;
  /** 预计完成该卡片需要的分钟数。 */
  estimatedMinutes: number;
  /** 程序建议的练习日程位置；不影响卡片可执行性。 */
  recommendation?: DailyQueueRecommendation;
  /**
   * 当前队列项进入专注会话时使用的练习模式；旧快照缺失时由原因码兼容推断。
   */
  practiceMode?: 'scheduled' | 'reinforcement';
  /** 生成队列时读取的卡片记忆状态版本。 */
  memoryVersion: number;
  /** 生成当前排序的确定性规则版本。 */
  ruleVersion: string;
}

/** 一天的确定性队列快照。 */
export interface DailyQueueSnapshot {
  /** 队列快照唯一标识。 */
  id: string;
  /** 队列所属本地日期，格式为 YYYY-MM-DD。 */
  queueDate: string;
  /** 按 rank 排序的队列项。 */
  items: DailyQueueItem[];
  /** 生成时通过激活计划和记忆状态筛出的去重候选卡总数。 */
  candidateCount?: number;
  /** 受新卡或每日总量上限影响、未进入当日队列的候选卡数。 */
  deferredCount?: number;
  /** 队列生成时间。 */
  generatedAt: number;
  /** 队列使用的确定性规则版本。 */
  ruleVersion: string;
}
