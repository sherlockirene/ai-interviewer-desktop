// E02 目标卡在专注复习中的四个操作态展示模型：作答中、揭晓后、切到历史回答、
// 完成评级。四态共享同一张卡片与历史回答，唯一差异是当前 Attempt 的复盘与揭晓
// 进度，供成长曲线在“复习前/后”产生真实可观察的数据点变化。
import type {
  PracticeAttemptDisplayModel,
  PracticeCardDisplayModel,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import {
  WORKSPACE_TARGET_CARD_ID,
  WORKSPACE_TARGET_CARD_TITLE,
} from './reviewPlanDomainSnapshot';
import { ONE_DAY_MS, STORY_NOW } from './storyClock';
import { buildStoryReadyReview } from './storyReview';

/** 目标卡今日这次回答的单卡复盘：揭晓后成为成长曲线的“最近”数据点。 */
const currentReview = buildStoryReadyReview({
  score: 80,
  generatedAt: STORY_NOW,
  inputHash: 'cache-today',
});

/** 目标卡第 1 次回答的单卡复盘：成长曲线的“首次”数据点。 */
const firstReview = buildStoryReadyReview({
  score: 45,
  generatedAt: STORY_NOW - 27 * ONE_DAY_MS,
  inputHash: 'cache-first',
});

/** 目标卡第 2 次回答的单卡复盘。 */
const secondReview = buildStoryReadyReview({
  score: 50,
  generatedAt: STORY_NOW - 24 * ONE_DAY_MS,
  inputHash: 'cache-second',
});

/** 目标卡第 3 次（最近一次历史）回答的单卡复盘。 */
const historicalReview = buildStoryReadyReview({
  score: 75,
  generatedAt: STORY_NOW - 2 * ONE_DAY_MS,
  inputHash: 'cache-history',
});

/** 目标卡最终回答按语音停顿切成的确认片段：简短展示功能，不铺长文。 */
const FINAL_ANSWER_SEGMENTS = ['先更新数据库再删缓存，', '失败重试。'] as const;

/** 取前 count 段已确认文字。 */
const confirmedText = (count: number): string =>
  FINAL_ANSWER_SEGMENTS.slice(0, count).join('');

/** 当前尚未保存、可继续编辑的本次回答。 */
const currentAttempt: PracticeAttemptDisplayModel = {
  id: 'attempt-cache-today',
  label: '本次回答',
  status: 'idle',
  isCurrent: true,
  answerText: confirmedText(FINAL_ANSWER_SEGMENTS.length),
  audioBindings: { questionSource: [], candidateAnswerSource: [] },
  contentVersionLabel: '参考答案版本 3',
  detailRows: ['当前计划：后端面试冲刺', '本次用时：1 分 42 秒'],
};

/** 已完成且带完整单卡复盘的三次历史回答：与领域快照同 id、同分、同自评。 */
const firstAttempt: PracticeAttemptDisplayModel = {
  id: 'attempt-cache-first',
  label: '第 1 次 · 7 月 3 日',
  status: 'done',
  isCurrent: false,
  answerText:
    '更新数据库之后再同步更新缓存，如果失败就多重试几次，应该就能保持一致。',
  audioBindings: { questionSource: [], candidateAnswerSource: [] },
  contentVersionLabel: '参考答案版本 1',
  detailRows: ['自评：重来', '练习用时：3 分 05 秒', 'AI 总分：45'],
  review: firstReview,
  selfRating: 'again',
};

const secondAttempt: PracticeAttemptDisplayModel = {
  id: 'attempt-cache-second',
  label: '第 2 次 · 7 月 6 日',
  status: 'done',
  isCurrent: false,
  answerText:
    '用旁路缓存：先更新数据库再删除缓存，删除失败就重试，还可以加告警。',
  audioBindings: { questionSource: [], candidateAnswerSource: [] },
  contentVersionLabel: '参考答案版本 2',
  detailRows: ['自评：困难', '练习用时：2 分 40 秒', 'AI 总分：50'],
  review: secondReview,
  selfRating: 'hard',
};

const historicalAttempt: PracticeAttemptDisplayModel = {
  id: 'attempt-cache-history',
  label: '第 3 次 · 7 月 28 日',
  status: 'done',
  isCurrent: false,
  answerText:
    '采用旁路缓存：更新数据库后删除缓存，删除失败写入任务表重试，并对账兜底。',
  audioBindings: {
    questionSource: [],
    candidateAnswerSource: [
      {
        segmentId: 'segment-cache-history-1',
        audioParty: 'local',
        semanticRole: 'candidate_answer_source',
        durationSec: 42,
        effectiveSpeechSec: 38,
        storageRef: 'story://cache-history/candidate-1',
        capturedAt: STORY_NOW - 2 * ONE_DAY_MS,
        boundAt: STORY_NOW - 2 * ONE_DAY_MS,
        captureConfig: { provider: 'story', kind: 'candidate_answer' },
        processingState: { status: 'ready', version: 1 },
      },
    ],
  },
  contentVersionLabel: '参考答案版本 2',
  detailRows: ['自评：掌握', '练习用时：2 分 14 秒', 'AI 总分：75'],
  review: historicalReview,
  selfRating: 'good',
};

/** 历史回答按新到旧排列，供各操作态共享。 */
const historyAttempts: PracticeAttemptDisplayModel[] = [
  historicalAttempt,
  secondAttempt,
  firstAttempt,
];

/** 四个操作态共享的基线：作答中、参考答案隐藏、当前回答尚无复盘。 */
const baseFixture: PracticeCardDisplayModel = {
  status: 'ready',
  card: {
    id: WORKSPACE_TARGET_CARD_ID,
    sourceLabel: '后端工程师模拟面试 · 缓存一致性',
    questionText: WORKSPACE_TARGET_CARD_TITLE,
    audioBindings: { questionSource: [], candidateAnswerSource: [] },
    summary:
      '先明确业务能接受的一致性等级，再用旁路缓存、可靠删除和异步补偿控制不一致窗口。',
    keyPoints: [
      '写路径优先提交数据库，再删除缓存，避免旧值被并发读回。',
      '删除失败必须进入可靠消息或任务表，消费者按幂等键持续重试。',
      '用 binlog 订阅、对账任务和指标告警兜底，量化不一致窗口。',
    ],
    explanation:
      '高价值回答应先说明一致性目标与业务代价，再覆盖正常路径、并发竞争、失败恢复与可观测性。',
    contentVersion: 3,
  },
  queueProgress: { current: 1, total: 5, remainingMinutes: 9 },
  referenceVisibility: 'hidden',
  reviewPreference: { generateAiReview: true, canGenerateAiReview: true },
  attemptHistory: {
    selectedAttemptId: currentAttempt.id,
    items: [currentAttempt, ...historyAttempts],
  },
  speech: {
    mode: 'continuous_session',
    availability: 'available',
    captureStatus: 'idle',
    recognitionStatus: 'idle',
    devices: [
      { id: 'macbook-mic', label: 'MacBook Pro 麦克风', selected: true },
    ],
  },
  rating: { selectedRating: null, canSubmit: false },
  attemptCount: 3,
};

/** 第 6 幕：正在作答，参考答案与本次复盘尚未揭晓。 */
export const practiceCardAnsweringFixture = baseFixture;

/** 第 6 幕视频专用定格：语音采集尚未开始（stop 前状态）、回答为空，
 * 点击后的捕获态与转写揭示由舞台 beforeMeasure 帧驱动。 */
export const practiceCardVideoAnsweringFixture: PracticeCardDisplayModel = {
  ...baseFixture,
  attemptHistory: {
    ...baseFixture.attemptHistory,
    items: [{ ...currentAttempt, answerText: '' }, ...historyAttempts],
  },
  speech: {
    ...baseFixture.speech,
    captureStatus: 'idle',
    recognitionStatus: 'idle',
    partialTranscript: undefined,
  },
};

/** STT 实时转译播放节奏：每步推进一次草稿或确认一段文字。 */
export const PRACTICE_STT_STEP_INTERVAL_MS = 700;

/** 实时转译脚本的一步：已确认落入回答区的文字 + 正在识别的临时草稿。 */
export interface PracticeSttTranscriptStep {
  /** 已经 final、累积进回答区的文字；始终是最终回答的前缀。 */
  answerText: string;
  /** 连续识别尚未 final 的临时草稿，逐步逼近下一段确认文字。 */
  partialTranscript: string;
}

/** 确定性 STT 转译脚本：草稿逐步出现、成段确认，最终拼出完整回答。 */
export const PRACTICE_STT_TRANSCRIPT_STEPS: readonly PracticeSttTranscriptStep[] =
  [
    { answerText: '', partialTranscript: '先更新数据' },
    { answerText: '', partialTranscript: '先更新数据库再删除缓存' },
    { answerText: '', partialTranscript: '先更新数据库再删缓存，' },
    { answerText: confirmedText(1), partialTranscript: '失败重试' },
    { answerText: confirmedText(1), partialTranscript: '失败重试。' },
    { answerText: confirmedText(2), partialTranscript: '收尾' },
  ];

/** 按脚本步序生成「实时转写进行中」的展示模型；越界即回落到作答完成态。 */
export const buildPracticeCardCapturingFixture = (
  stepIndex: number
): PracticeCardDisplayModel => {
  const step = PRACTICE_STT_TRANSCRIPT_STEPS[stepIndex];
  if (!step) {
    return practiceCardAnsweringFixture;
  }
  return {
    ...baseFixture,
    attemptHistory: {
      selectedAttemptId: currentAttempt.id,
      items: [
        { ...currentAttempt, answerText: step.answerText },
        ...historyAttempts,
      ],
    },
    speech: {
      ...baseFixture.speech,
      captureStatus: 'capturing',
      recognitionStatus: 'recognizing',
      partialTranscript: step.partialTranscript,
    },
  };
};

/** 第 6 幕定格帧：转写进行到中段，草稿可见、回答已确认一段。 */
export const practiceCardCapturingStillFixture: PracticeCardDisplayModel =
  buildPracticeCardCapturingFixture(3);

/** 第 7 幕：揭晓参考答案，当前回答的单卡复盘已就位，累积次数计入本次。 */
export const practiceCardRevealedFixture: PracticeCardDisplayModel = {
  ...baseFixture,
  referenceVisibility: 'revealed',
  attemptHistory: {
    ...baseFixture.attemptHistory,
    items: [{ ...currentAttempt, review: currentReview }, ...historyAttempts],
  },
  rating: {
    selectedRating: null,
    canSubmit: true,
    answerEvidence: 'text',
  },
  attemptCount: 4,
};

/** 第 8 幕：从底部切换到历史回答，成长概览与趋势保持在上方。 */
export const practiceCardHistoryFixture: PracticeCardDisplayModel = {
  ...practiceCardRevealedFixture,
  attemptHistory: {
    ...practiceCardRevealedFixture.attemptHistory,
    selectedAttemptId: historicalAttempt.id,
  },
};

/** 第 9 幕：完成本次评级（掌握），可保存并回到总览。 */
export const practiceCardRatedFixture: PracticeCardDisplayModel = {
  ...practiceCardRevealedFixture,
  rating: {
    selectedRating: 'good',
    canSubmit: true,
    answerEvidence: 'text',
    calibrationMessage: '自评与 AI 复盘将共同保留，但排期只采用最终自评。',
  },
};

/** 第 10 幕：过程蒙太奇中的中间卡（题号推进由帧驱动，fixture 定格 2/5）。 */
export const practiceCardProgressFixture: PracticeCardDisplayModel = {
  ...practiceCardRatedFixture,
  queueProgress: { current: 2, total: 5, remainingMinutes: 8 },
};

/** 第 11 幕：最后一张卡（5/5），评分可用，保存并下一张后自动返回总览。 */
export const practiceCardFinalFixture: PracticeCardDisplayModel = {
  ...practiceCardRatedFixture,
  queueProgress: { current: 5, total: 5, remainingMinutes: 2 },
};
